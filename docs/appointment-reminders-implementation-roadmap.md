# Appointment Reminders — Complete Implementation Roadmap

This document is the single source of truth for **Vitalis Platform's Automatic 24-Hour & Manual Appointment Reminder Engine**. It follows Vitalis's **internal-first, Zero-PHI, adapter-extensible** notification architecture so reminders run cleanly in-app today (`IN_APP`) and automatically fan out to **Email, Web Push, WhatsApp Cloud API, and Google Calendar** the moment those external adapters are activated—without rewriting any clinical or scheduler code.

---

## 1. Architecture Overview (Zero-PHI & Multi-Channel Ready)

Both automated 1-day-before reminders (`APPOINTMENT_REMINDER_24H`) and specialist manual triggers (`APPOINTMENT_REMINDER_MANUAL`) route through the exact same hexagonal dispatcher (`dispatchDomainEvent()`):

```mermaid
sequenceDiagram
  autonumber
  participant Cron as Hourly Scheduler<br/>(Vercel Cron / pg_cron / GH Actions)
  participant Staff as Specialist UI<br/>(Table & Detail Dialog)
  participant Engine as Reminder Engine<br/>(lib/notifications/appointment-reminders.ts)
  participant Dispatch as dispatchDomainEvent()<br/>(Zero-PHI Allowlist + Policy)
  participant DB as PostgreSQL RPC<br/>(dispatch_notification_rpc)
  participant Portal as Patient Portal<br/>(Supabase Realtime Bell + Center)
  participant Outbox as Outbox Worker<br/>(notification_deliveries -> Email/Push/WhatsApp)

  Cron->>Engine: GET/POST /api/cron/appointment-reminders<br/>(Bearer CRON_SECRET)
  Engine->>DB: Query SCHEDULED/CONFIRMED visits in [now+1h, now+25h]
  Staff->>Dispatch: sendAppointmentReminderAction(appointmentId)<br/>(RBAC + Ownership Guard)
  Engine->>Dispatch: APPOINTMENT_REMINDER_24H<br/>(dedupeKey: appointmentId + scheduledAt)
  Dispatch->>DB: Atomic insert into notifications + queued outbox rows
  DB-->>Portal: Realtime in-app alert (Phase 1 — Live Today)
  DB-->>Outbox: Enqueued external deliveries when adapters are enabled (Phases 2–4)
```

### Non-Negotiable Privacy & Reliability Guarantees

1. **Zero-PHI by Construction:** Both `APPOINTMENT_REMINDER_24H` and `APPOINTMENT_REMINDER_MANUAL` only allow `{ practitionerName, dateLabel, serviceType }` in `NOTIFICATION_EVENT_CATALOG`. Clinical diagnoses, session notes, DNI/passport numbers, and treatment details are mechanically rejected by `sanitizeNotificationParams()`.
2. **Idempotent Deduplication:**
   - **Automatic 24h (`auto_24h`):** `appointment:reminder_24h:{appointmentId}:{YYYY-MM-DDTHH:MMZ}`. Guaranteed to fire **at most once** per scheduled slot even if the cron runs every 15–60 minutes. If the appointment is **rescheduled**, the new `scheduled_at` produces a fresh dedupe key (and the DB trigger resets `reminder_24h_sent_at`), so the patient automatically receives a new reminder 1 day before the rescheduled date.
   - **Manual (`manual`):** `appointment:reminder_manual:{appointmentId}:{YYYY-MM-DDTHH}` (1-hour UTC bucket). Prevents accidental double-clicks while allowing specialists to send a follow-up reminder later if needed.
3. **Zero Refactor for Future Channels:**
   - `APPOINTMENT_REMINDER_24H` already declares `eligibleExternalChannels: ["EMAIL", "WHATSAPP", "WEB_PUSH", "GOOGLE_CALENDAR"]`.
   - `APPOINTMENT_REMINDER_MANUAL` already declares `eligibleExternalChannels: ["EMAIL", "WHATSAPP", "WEB_PUSH"]`.
   - While no external adapter is registered/enabled in `lib/notifications/adapters/registry.ts`, `getEnabledExternalChannels()` returns `[]` and only internal portal notifications are written. The moment Phase 2–4 adapters are registered and enabled via env vars, `dispatchDomainEvent()` automatically evaluates each patient's `notification_preferences` (opt-in, mute, quiet hours) and queues outbox deliveries with zero changes to the reminder engine!

---

## 2. Phased Implementation Roadmap

### Phase 1 — Internal-First Automatic 24h Sweep & Specialist Manual Action (**SHIPPED**)

| Component | File | Status |
| :--- | :--- | :--- |
| Notification Event Types | `lib/notifications/types.ts` (`APPOINTMENT_REMINDER_24H`, `APPOINTMENT_REMINDER_MANUAL`) | Shipped |
| Zero-PHI Catalog & Allowlist | `lib/notifications/catalog.ts` | Shipped |
| Pure Window Eligibility & Runner | `lib/notifications/appointment-reminders.ts` | Shipped |
| Protected Cron Endpoint (`GET`/`POST`) | `app/api/cron/appointment-reminders/route.ts` | Shipped |
| Manual Specialist Server Action | `app/actions/appointments.ts` (`sendAppointmentReminderAction`) | Shipped |
| Table + Detail Dialog UI Buttons | `components/appointments/appointments-table.tsx`, `appointment-dialog.tsx`, `appointments-management-client.tsx` | Shipped |
| Custom Duotone Module Icon | `public/icons/module-appointment-reminder.svg` (`VitalisIcon name="appointmentReminder"`) | Shipped |
| EN/ES Translations (100% Parity) | `messages/en.json`, `messages/es.json` | Shipped |
| Optional DB Tracking & Cron Index | `lib/supabase/migrations/20261127_appointment_reminders_tracking.sql` | Shipped |
| Unit Tests | `lib/notifications/__tests__/notifications-core.test.ts` | Shipped |

#### Activating the Hourly 24h Scheduler (Pick One)

Set `CRON_SECRET` (a random 32+ byte secret) and `SUPABASE_SERVICE_ROLE_KEY` in your hosting environment, then wire any one of these three schedulers:

**Option A — Vercel Cron (`vitalis-platform/vercel.json`):**
```json
{
  "crons": [
    {
      "path": "/api/cron/appointment-reminders",
      "schedule": "0 * * * *"
    }
  ]
}
```
> Vercel automatically sends `Authorization: Bearer $CRON_SECRET` when `CRON_SECRET` is configured in Project Environment Variables.

**Option B — Supabase `pg_cron` + `pg_net` (runs directly inside Postgres):**
```sql
select cron.schedule(
  'vitalis-appointment-reminders-hourly',
  '0 * * * *',
  $$
  select net.http_post(
    url := 'https://your-vitalis-domain.com/api/cron/appointment-reminders',
    headers := jsonb_build_object(
      'Authorization', 'Bearer YOUR_CRON_SECRET',
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb
  );
  $$
);
```

**Option C — GitHub Actions Scheduled Workflow (`.github/workflows/appointment-reminders.yml`):**
```yaml
name: Vitalis Hourly Appointment Reminders
on:
  schedule:
    - cron: "0 * * * *"
  workflow_dispatch:
jobs:
  trigger:
    runs-on: ubuntu-latest
    steps:
      - name: Trigger 24h Reminder Sweep
        run: |
          curl -fsS -X POST \
            -H "Authorization: Bearer ${{ secrets.CRON_SECRET }}" \
            "${{ secrets.APP_BASE_URL }}/api/cron/appointment-reminders"
```

> **Safe Dry-Run Verification:** Test against staging/prod without writing any notifications using:
> `curl -H "Authorization: Bearer $CRON_SECRET" "https://your-domain/api/cron/appointment-reminders?dryRun=1"`

---

### Phase 2 — Transactional Email & Web Push Fan-Out (Next)

1. **Email Adapter (`lib/notifications/adapters/email-resend.ts`):**
   - Implement `NotificationChannelAdapter` (`channel: "EMAIL"`, `providerKey: "resend"`), enabled when `RESEND_API_KEY` and `NOTIFICATIONS_EMAIL_FROM` are set.
   - Render bilingual (`en`/`es`) Zero-PHI reminder emails using `payload.titleKey`, `payload.bodyKey`, `payload.params`, and a single deep-link CTA (`${APP_BASE_URL}/dashboard/appointments`) to confirm or reschedule inside the authenticated portal.
2. **Web Push Adapter (`lib/notifications/adapters/web-push-vapid.ts`):**
   - Persist browser push subscriptions in `public.push_subscriptions` (`user_id`, `endpoint`, `p256dh`, `auth`).
   - Send Zero-PHI push banners for users with `notification_preferences.web_push_enabled = true`.
3. **Outbox Drain Worker (`app/api/cron/notifications-outbox/route.ts`):**
   - Claim `QUEUED` rows from `public.notification_deliveries` where `next_retry_at <= now()` (`FOR UPDATE SKIP LOCKED`), call `adapter.send(payload)`, and apply `computeOutboxBackoffMs(attempt)` on retryable failures.
4. **Fallback for Patients Without a Portal Account:**
   - Extend `runDueAppointmentReminders()` and `sendAppointmentReminderAction()` so when `EMAIL` or `WHATSAPP` is active, reminders can also be addressed to verified `patients.email` / `patients.phone` contacts with explicit opt-in consent even if the patient has not yet activated a portal login.

---

### Phase 3 — WhatsApp Cloud API & Interactive Confirmation

1. **Meta Approved Utility Templates (Zero-PHI):**
   - `vitalis_appointment_reminder_24h_es` / `vitalis_appointment_reminder_24h_en`:
     - Variables: `{{1}} = practitionerName`, `{{2}} = serviceType`, `{{3}} = dateLabel`.
     - Quick-reply buttons: **Confirmar turno / Confirm visit** and **Reprogramar / Reschedule**.
2. **Opt-In Enforcement:**
   - Already enforced in `resolveTargetExternalChannels()` (`whatsapp_enabled && whatsapp_opt_in_at && whatsapp_phone_e164`).
3. **Inbound Webhook Handler (`app/api/webhooks/whatsapp/route.ts`):**
   - Verify `X-Hub-Signature-256`, record idempotency receipt in `public.integration_webhook_events`, and map a **Confirm** quick-reply directly to updating `appointments.status = 'CONFIRMED'` + notifying the practitioner via `APPOINTMENT_CONFIRMED`.

---

### Phase 4 — Multi-Window Cadence, Google Calendar Sync & No-Show Analytics

1. **Practice-Configurable Cadence (`practice_reminder_policies`):**
   - Allow clinics to enable optional multi-step cadences (e.g., `72h`, `24h`, and `2h` before visit) and customize quiet-hours overrides per practice timezone.
2. **Google Calendar Event Reminders:**
   - Sync native calendar popup reminders whenever a linked calendar event exists.
3. **Reminder Effectiveness Telemetry:**
   - Track confirmation conversion rate (`CONFIRMED` after `reminder_24h_sent_at`) and no-show reduction in `/dashboard/analytics`.

---

## 3. Environment Variables Reference

| Variable | Phase | Required For |
| :--- | :---: | :--- |
| `SUPABASE_SERVICE_ROLE_KEY` | Phase 1 | Admin client inside `/api/cron/appointment-reminders` |
| `CRON_SECRET` | Phase 1 | Timing-safe Bearer / `x-cron-secret` auth on cron routes |
| `RESEND_API_KEY`, `NOTIFICATIONS_EMAIL_FROM` | Phase 2 | Transactional Zero-PHI reminder emails |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Phase 2 | Browser Web Push notifications |
| `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET` | Phase 3 | Meta WhatsApp Cloud API & webhook verification |

---

## 4. Database Migration & Verification Checklist

1. Apply optional tracking & index migration:
   ```bash
   cd vitalis-platform
   pnpm db:migrate lib/supabase/migrations/20261127_appointment_reminders_tracking.sql
   ```
2. Verify TypeScript & test suite (Zero-PHI allowlist, window logic, dedupe keys, EN/ES parity):
   ```bash
   cd vitalis-platform && pnpm typecheck && pnpm test
   ```
3. Verify manual trigger in UI:
   - Log in as a Specialist or Clinical Director → open `/dashboard/appointments`.
   - Click **"Send Reminder" / "Enviar recordatorio"** on an upcoming `SCHEDULED` or `CONFIRMED` appointment row (or inside its Detail Dialog).
   - Confirm the patient receives the live alert in their header bell & `/dashboard/notifications`, and clicking again within the same hour gracefully returns the duplicate-protection info notice.
