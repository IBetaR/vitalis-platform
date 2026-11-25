# Notifications, Messaging & Omnichannel Integrations (Roadmap Proposal)

> **Status:** Architecture Proposal / Roadmap (not yet implemented).  
> **Goal:** Give every Vitalis profile (`SYSTEM_ADMIN`, `CLINICAL_DIRECTOR`, `FINANCE_ADMIN`, Clinical Specialists, `CLINICAL_ASSISTANT`, `AUDITOR`, `PATIENT`, `CLIENT_VIEWER`) a unified in-platform **Notifications & Messages Center** backed by privacy-safe external sync (Email, Google Calendar, and WhatsApp Business API).

---

## 1. Guiding Security & Healthcare Privacy Rules

1. **Zero PHI Over External Channels:** Email, Google Calendar event titles, and WhatsApp messages must **never** contain diagnoses, clinical notes, DNI/tax IDs, or encrypted consent text. External notifications only state generic action prompts (e.g., *"You have a pending informed consent from Dr. X — sign in to Vitalis Portal"*).
2. **Database as Single Source of Truth:** All external triggers (WhatsApp bookings, Google Calendar edits, payment webhooks) write through authenticated/HMAC-verified API routes into PostgreSQL — respecting existing guards (`trg_check_appointment_overlap`, `trg_enforce_dental_consent_immutability`, `financial_transactions` idempotency, and `security_audit_logs`).
3. **Encrypted In-Platform Messaging:** Direct message bodies between patients and care teams are encrypted at rest with `lib/security/encryption.ts` (AES-256-GCM) and scoped strictly by Supabase RLS (`patient_assignments` + `patients.user_id`).
4. **Language-Agnostic Event Storage:** Notifications store an i18n key (`title_key`, `body_key`) + safe `params jsonb`, rendered dynamically in each recipient's preferred `next-intl` locale (`en` / `es` / future `pt`).

---

## 2. Unified Event & Delivery Architecture

```mermaid
flowchart LR
  Sources["Domain Triggers<br/>(Appointments, Consents, Payments,<br/>Licenses, Security Issues, Direct Msg)"]
  Bus["Domain Event Dispatcher<br/>(lib/notifications/dispatch.ts)"]
  InApp["public.notifications<br/>(In-Platform Bell & Inbox + Realtime)"]
  Outbox["public.notification_deliveries<br/>(Idempotent Outbox + Retries)"]
  Email["Transactional Email<br/>(Resend / SMTP)"]
  GCal["Google Calendar API<br/>(OAuth2 Two-Way Sync)"]
  WA["WhatsApp Cloud API<br/>(Templates + Bot Webhook)"]

  Sources --> Bus
  Bus --> InApp
  Bus --> Outbox
  Outbox --> Email
  Outbox --> GCal
  Outbox --> WA
  GCal -->|"Webhook /api/webhooks/google-calendar"| Sources
  WA -->|"HMAC Webhook /api/webhooks/whatsapp"| Sources
```

---

## 3. Event Catalog by Profile Role

| Category | Trigger Event | Target Profiles | Default Channels |
| :--- | :--- | :--- | :--- |
| **Appointments** | Created, rescheduled, confirmed/cancelled by patient, 24h/2h reminder, overlap conflict (`PATIENT_APPOINTMENT_OVERLAP`) | Assigned practitioner, Patient, Clinical Assistant | In-App, Email, Google Calendar, WhatsApp |
| **Informed Consents** | Consent issued (`PENDING_PATIENT_SIGNATURE`), signed, declined, revoked, expiring soon | Patient (on issue), Issuing practitioner (on response/revoke) | In-App, Email (OTP link in Phase 2), WhatsApp |
| **Transactions & Payments** | Payment settled (`CASH`/`BANK_TRANSFER`/`BINANCE`), invoice generated, overdue partner batch invoice, webhook discrepancy | Practitioner, `FINANCE_ADMIN`, Patient (receipt), `SYSTEM_ADMIN` | In-App, Email |
| **Validations & Credentials** | Practitioner license submitted (`PENDING_VERIFICATION`), verified/rejected, license expiring in 30d | Practitioner, `CLINICAL_DIRECTOR` / Dept Head, `SYSTEM_ADMIN` | In-App, Email |
| **Security & System Issues** | `FORBIDDEN_ACCESS` spike, decryption failure, failed external webhook/sync job | `SYSTEM_ADMIN`, `AUDITOR` | In-App, Email |
| **Direct Messages** | New message in a care-team or patient-practitioner thread | Thread participants | In-App (Realtime), Email digest / WhatsApp ping (no body) |

---

## 4. Proposed Data Model (Supabase PostgreSQL + RLS)

### 4.1 In-Platform Notifications & Delivery Outbox
- **`public.notifications`**
  - `id uuid`, `recipient_user_id uuid` (FK `profiles`), `category text` (`APPOINTMENT` | `CONSENT` | `PAYMENT` | `VALIDATION` | `ISSUE` | `MESSAGE`), `severity text` (`INFO` | `ACTION_REQUIRED` | `WARNING` | `CRITICAL`), `title_key text`, `body_key text`, `params jsonb`, `action_url text`, `reference_table text`, `reference_id uuid`, `read_at timestamptz`, `archived_at timestamptz`, `created_at timestamptz`.
  - **RLS:** `recipient_user_id = auth.uid()` for `SELECT` and `UPDATE` (`read_at`/`archived_at` only). Inserts performed by server-side dispatcher / `SECURITY DEFINER` RPC.
- **`public.notification_preferences`**
  - `user_id uuid` PK (FK `profiles`), `in_app_enabled boolean`, `email_enabled boolean`, `whatsapp_enabled boolean`, `whatsapp_phone_e164 text`, `whatsapp_opt_in_at timestamptz`, `quiet_hours jsonb`, `muted_categories text[]`.
- **`public.notification_deliveries`** *(Transactional Outbox)*
  - `id uuid`, `notification_id uuid`, `channel text` (`EMAIL` | `WHATSAPP` | `GOOGLE_CALENDAR`), `idempotency_key text UNIQUE`, `status text` (`QUEUED` | `SENT` | `FAILED` | `DEAD_LETTER`), `provider_message_id text`, `attempts int`, `last_error text`, `next_retry_at timestamptz`, `sent_at timestamptz`.

### 4.2 Encrypted Direct Messaging
- **`public.direct_message_threads`**
  - `id uuid`, `thread_type text` (`PATIENT_CARE` | `INTERNAL_CLINICAL` | `BILLING_SUPPORT`), `patient_id uuid null` (FK `patients`), `subject text`, `created_by uuid`, `last_message_at timestamptz`, `closed_at timestamptz`.
- **`public.direct_message_participants`**
  - `thread_id uuid`, `user_id uuid` (FK `profiles`), `last_read_at timestamptz`, `muted boolean` (`PRIMARY KEY (thread_id, user_id)`).
- **`public.direct_messages`**
  - `id uuid`, `thread_id uuid`, `sender_id uuid` (FK `profiles`), `body_encrypted text` (AES-256-GCM via `encryptClinicalData`), `attachment_storage_path text null`, `created_at timestamptz`, `deleted_at timestamptz`.
  - **RLS:** Strictly limited to active `direct_message_participants` (and patients may only message practitioners linked in `patient_assignments`).

### 4.3 External Channel Connections (Google Calendar, Email, WhatsApp)
- **`public.external_channel_connections`**
  - `id uuid`, `user_id uuid` (FK `profiles`), `provider text` (`GOOGLE_CALENDAR` | `GMAIL` | `WHATSAPP_CLOUD`), `external_account_id text`, `access_token_encrypted text`, `refresh_token_encrypted text`, `token_expires_at timestamptz`, `webhook_channel_id text`, `webhook_expires_at timestamptz`, `sync_cursor text`, `is_active boolean`, `last_synced_at timestamptz`, `last_error text`.
- **Appointment Sync Columns (future migration on `public.appointments`):**
  - `external_calendar_event_id text`, `external_calendar_provider text`, `external_etag text`, `reminder_24h_sent_at timestamptz`, `reminder_2h_sent_at timestamptz`, `booking_source text` (`PORTAL` | `CLINIC` | `GOOGLE_CALENDAR` | `WHATSAPP_BOT`).

---

## 5. Channel-Specific Design Notes

### 5.1 In-Platform UI (`AppHeader` + `/dashboard/notifications` + `/dashboard/messages`)
- **Notification Bell Popover** in `components/layout/app-header-client.tsx`: Unread count badge (live via Supabase Realtime on `notifications`), quick filter (`All`, `Action Required`, `Payments`, `Appointments`, `Issues`), mark-as-read, and deep link to `action_url` (e.g., `/dashboard#portal-consents`, `/dashboard/appointments`, `/dashboard/invoices`, `/dashboard/users/[id]`).
- **Inbox Page (`/dashboard/messages`):** Split-pane encrypted direct messaging scoped by role (Patient ↔ Assigned Specialists; Specialist ↔ Clinical Director / Finance Admin).
- **Integrations Settings (`/dashboard/settings`):** Per-profile toggles for notification preferences, Google Calendar OAuth connect/disconnect + sync health status, and WhatsApp opt-in phone verification.

### 5.2 Email Sync & Transactional Delivery
- **Outbound (Primary):** Use **Resend** (or SMTP via `nodemailer` on a Node runtime route) consuming `notification_deliveries` for appointment reminders, consent links, license verification updates, and invoice PDFs.
- **Inbound / Email Sync (Optional):** Parse clinic appointment reply emails or `.ics` accept/decline responses via an inbound webhook (e.g., Resend Inbound / Gmail API watch) to update `appointments.status` (`CONFIRMED` / `CANCELLED`) while recording the sync event in `notifications` + `security_audit_logs`.

### 5.3 Google Calendar Two-Way Sync
- **OAuth 2.0 per Practitioner:** Minimal scopes (`calendar.events`, never full Drive/Gmail read unless explicitly opted in). Tokens stored AES-256-GCM encrypted in `external_channel_connections`.
- **Privacy-Preserving Event Mapping:**
  - Outbound (`Vitalis → Google Calendar`): Title uses `"Vitalis Appointment — [Initials or Code]"` (no diagnosis/procedure PHI in calendar title), start/end time, clinic location, and Vitalis deep link.
  - Inbound (`Google Calendar → Vitalis`): `POST /api/webhooks/google-calendar` fetches incremental changes via `syncToken`, detects moved/cancelled events, validates against `trg_check_appointment_overlap`, and creates a `WARNING` notification if a conflict requires manual resolution.
- **Channel Watch Renewal:** Scheduled cron refreshes Google push notification channels before their 7-day expiry.

### 5.4 WhatsApp Business Cloud API & AI Assistant Bot
- **Official Meta Cloud API Only:** Use pre-approved **Utility Templates** (required by Meta outside the 24h customer-service window) for appointment reminders, quick-reply `Confirm` / `Cancel` buttons, payment confirmation notices, and consent-ready alerts.
- **Webhook Security (`POST /api/webhooks/whatsapp`):** Verify `X-Hub-Signature-256` with `crypto.timingSafeEqual`, deduplicate by `wamid` (`idempotency_key`), and require patient opt-in (`whatsapp_opt_in_at IS NOT NULL`).
- **Scoped AI Bot (Optional Layer):** Strictly tool-constrained to non-PHI operational actions (`listAvailableSlots`, `requestAppointment`, `confirmOrCancelOwnAppointment`, `resendPortalLink`) — **never** answers medical questions or accesses `clinical_records`, `psychology_reports`, or `dental_records`. Every bot action creates an in-platform notification for the assigned specialist/assistant and an audit entry.

---

## 6. Phased Rollout Plan

| Phase | Scope | Key Deliverables |
| :---: | :--- | :--- |
| **Phase 1** | **In-Platform Notifications Center** | Migration (`notifications`, `notification_preferences`, `notification_deliveries`), `dispatchNotification()` helper wired into consents/appointments/payments/licenses/security errors, Header bell + Realtime unread count, `/dashboard/notifications`. |
| **Phase 2** | **Encrypted Direct Messages + Transactional Email** | Migration (`direct_message_*`), AES-256-GCM `/dashboard/messages` inbox, Resend/SMTP outbox worker, OTP-gated email magic links for non-portal dental consents. |
| **Phase 3** | **Google Calendar Two-Way Sync** | `external_channel_connections` OAuth flow in `/dashboard/settings`, `POST /api/webhooks/google-calendar`, incremental `syncToken` sync + overlap conflict alerts. |
| **Phase 4** | **WhatsApp Cloud API & Scoped AI Booking Bot** | `POST /api/webhooks/whatsapp` with HMAC verification, Meta Utility Templates for reminders & quick confirm/cancel, opt-in management, and tool-constrained AI booking assistant. |
