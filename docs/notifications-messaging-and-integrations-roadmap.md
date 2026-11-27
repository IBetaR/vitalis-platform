# Notifications, Messaging & External Integrations Architecture (Roadmap)

> **Status:** Production Architecture Blueprint & Implementation Roadmap  
> **Strategy:** **Internal-First, Pluggable-External** — launch with a rock-solid, zero-vendor-lock-in in-platform Notifications Center (`AppHeader.notificationsSlot`, Supabase PostgreSQL + RLS + Realtime + Transactional Outbox), while preparing clean hexagonal adapters, webhook idempotency, and event contracts for **Payment Gateways** (Binance Pay, Stripe, MercadoPago, Bank/Pago Móvil), **Transactional Email**, **PWA Web Push**, **Google Calendar**, and **WhatsApp Cloud API**.

---

## 1. Core Architectural Principles & Healthcare Privacy Rules

1. **Internal-First, Adapter-Driven Design (Zero Lock-In):**
   - Domain server actions (`app/actions/*.ts`) **never** call external SDKs (Resend, Meta WhatsApp, Google Calendar, Binance Pay, Stripe) directly.
   - Instead, actions emit a strongly typed `DomainEvent` to `dispatchDomainEvent()` (`lib/notifications/dispatch.ts`).
   - Phase 1 activates only the **`IN_APP` adapter**; external providers plug into the exact same transactional outbox (`public.notification_deliveries`) via feature-flagged `NotificationChannelAdapter` implementations with zero refactoring of clinical or financial code.
2. **Mechanical Zero-PHI Guard Over External Channels:**
   - External channels (Email, Web Push, Google Calendar, WhatsApp, external webhooks) must **never** receive diagnoses, clinical notes, DNI/tax IDs, or decrypted consent text.
   - Enforce a **per-event Zod allowlist** (`PHI_SAFE_PARAMS_ALLOWLIST`) inside `dispatchDomainEvent()` that rejects disallowed keys (e.g., `diagnosis`, `clinical_notes`, `document_number`, `consent_main_content`) before writing `notifications.params` or outbox payloads.
   - External messages only deliver neutral action prompts (e.g., *"You have a pending informed consent — open Vitalis Portal to review and sign"*).
3. **Database as Single Source of Truth & Strict Idempotency:**
   - Every inbound integration (payment gateways, WhatsApp bot actions, Google Calendar sync) lands in an HMAC-verified API route, writes to an idempotent inbox (`public.integration_webhook_events`), and updates domain tables through existing database invariants (`trg_check_appointment_overlap`, `trg_enforce_dental_consent_immutability`, `financial_transactions`, `security_audit_logs`).
4. **Encrypted In-Platform Direct Messaging:**
   - Care-team and patient-practitioner message bodies are encrypted at rest with AES-256-GCM via `lib/security/encryption.ts` and restricted by Supabase RLS (`patient_assignments` + `patients.user_id`).
5. **Locale-Agnostic Storage & Safe Deep Links:**
   - Notifications persist i18n keys (`title_key`, `body_key`) + sanitized `params jsonb`, rendered dynamically in each recipient's `next-intl` locale (`en` / `es` / future locales).
   - Every `action_url` is validated through `sanitizeNextPath()` (`lib/auth/redirect-utils.ts`) to guarantee relative in-app paths only (preventing open-redirect phishing).
6. **Non-Blocking Clinical UX:**
   - Notification dispatching must never fail a clinical save or payment settlement; wrap post-commit dispatch in safe error logging and rely on the outbox worker for retries and dead-letter recovery.

---

## 2. Scalable Hexagonal Architecture (Internal Core + External Adapters)

```mermaid
flowchart LR
  subgraph Domain["1. Vitalis Domain Actions & Schedulers"]
    Act["Server Actions\n(Appointments, Consents, Quotes,\nPayments, Inventory, Licenses, Auth)"]
    Cron["Scheduled Triggers\n(24h/2h Reminders, 30d License,\n48h Pending Consent, Watch Renew)"]
  end

  subgraph Core["2. Internal Notification Engine (lib/notifications/)"]
    Bus["dispatchDomainEvent()\nZod PHI Guard + Dedupe Key"]
    Policy["Routing & Policy Engine\n(Role, Severity, Quiet Hours,\nUser Prefs, Feature Flags)"]
  end

  subgraph DB["3. PostgreSQL + RLS (Single Source of Truth)"]
    Notif["public.notifications\n(In-App Bell + Inbox + Realtime)"]
    Outbox["public.notification_deliveries\n(Transactional Outbox + DLQ)"]
    WebhookIn["public.integration_webhook_events\n(Inbound Idempotent Inbox)"]
  end

  subgraph Workers["4. Outbox Worker & Pluggable Adapters"]
    Worker["Outbox Processor\n(FOR UPDATE SKIP LOCKED\nExponential Backoff + Jitter)"]
    Push["Web Push Adapter\n(PWA / Service Worker)"]
    Email["Email Adapter\n(Resend / SMTP / SES)"]
    GCal["Calendar Adapter\n(Google Calendar OAuth2)"]
    WA["WhatsApp Adapter\n(Meta Cloud API Templates)"]
    Pay["Payment & Billing Sync\n(Binance Pay / Stripe /\nMercadoPago / Bank)"]
  end

  Act --> Bus
  Cron --> Bus
  Bus --> Policy
  Policy --> Notif
  Policy --> Outbox
  Outbox --> Worker
  Worker --> Push
  Worker --> Email
  Worker --> GCal
  Worker --> WA

  Pay -->|"HMAC Webhook /api/webhooks/payments/*"| WebhookIn
  GCal -->|"Webhook /api/webhooks/google-calendar"| WebhookIn
  WA -->|"HMAC Webhook /api/webhooks/whatsapp"| WebhookIn
  WebhookIn -->|"Verified Domain Reconciliation"| Act
```

### Channel Adapter Interface (`lib/notifications/adapters/types.ts`)

Every delivery channel implements one minimal, testable contract:

```ts
export type NotificationChannel =
  | "IN_APP"
  | "WEB_PUSH"
  | "EMAIL"
  | "WHATSAPP"
  | "GOOGLE_CALENDAR"

export interface DeliveryPayload {
  deliveryId: string
  notificationId: string
  recipientUserId: string
  eventType: NotificationEventType
  category: NotificationCategory
  severity: NotificationSeverity
  titleKey: string
  bodyKey: string
  params: Record<string, string | number | boolean>
  actionUrl: string | null
  locale: "en" | "es"
  idempotencyKey: string
}

export interface ChannelSendResult {
  status: "SENT" | "RETRYABLE_FAILURE" | "PERMANENT_FAILURE" | "SKIPPED"
  providerMessageId?: string
  errorCode?: string
  errorMessage?: string
}

export interface NotificationChannelAdapter {
  readonly channel: NotificationChannel
  readonly providerKey: string
  isEnabled(): boolean
  send(payload: DeliveryPayload): Promise<ChannelSendResult>
}
```

---

## 3. Complete Vitalis Event Catalog & Codebase Hook Map

| Category | Event Type | Exact Hook Point (`app/actions/` or Cron) | Target Recipients | Default Channels (Internal → External) |
| :--- | :--- | :--- | :--- | :--- |
| **Appointments** | `APPOINTMENT_CREATED`, `APPOINTMENT_RESCHEDULED`, `APPOINTMENT_CONFIRMED`, `APPOINTMENT_CANCELLED`, `APPOINTMENT_COMPLETED_THANK_YOU` | `app/actions/appointments.ts` | Assigned practitioner, Patient (`patients.user_id`), Clinical Assistant | **P1:** `IN_APP` · **P2+:** `WEB_PUSH`, `EMAIL`, `GOOGLE_CALENDAR`, `WHATSAPP` |
| **Appointments** | `APPOINTMENT_REMINDER_24H`, `APPOINTMENT_REMINDER_2H`, `APPOINTMENT_OVERLAP_CONFLICT` | Scheduled reminder job & `appointments.ts` | Patient, Assigned practitioner | **P1:** `IN_APP` · **P2+:** `EMAIL`, `WHATSAPP`, `WEB_PUSH` |
| **Informed Consents** | `CONSENT_ISSUED` (`PENDING_PATIENT_SIGNATURE`), `CONSENT_SIGNED`, `CONSENT_DECLINED`, `CONSENT_REVOKED`, `CONSENT_EXPIRING_48H` | `app/actions/dental-consents.ts` & reminder job | Patient (on issue/expiring), Issuing practitioner (on sign/decline/revoke) | **P1:** `IN_APP` (`ACTION_REQUIRED`) · **P2+:** `EMAIL`, `WHATSAPP` |
| **Treatment Quotes** | `QUOTE_PROPOSED`, `QUOTE_APPROVED`, `QUOTE_DECLINED`, `QUOTE_ITEM_SETTLED` | `app/actions/dental-quotes.ts` | Patient (on propose/settle), Practitioner (on approve/decline) | **P1:** `IN_APP` · **P2+:** `EMAIL`, `WHATSAPP` |
| **Payments & Ledger** | `PAYMENT_SETTLED`, `INVOICE_GENERATED`, `PRO_BONO_INVOICE_ISSUED`, `PAYMENT_WEBHOOK_RECEIVED`, `PAYMENT_RECONCILIATION_MISMATCH`, `PARTNER_BATCH_OVERDUE` | `app/actions/financial.ts`, `dental-odontogram.ts`, `invoices-ledger.ts`, `/api/webhooks/payments/*` | Practitioner, `FINANCE_ADMIN`, Patient (receipt), `SYSTEM_ADMIN` (on mismatch) | **P1:** `IN_APP` · **P2+:** `EMAIL` (receipt/alert), `WEB_PUSH` |
| **Inventory & Practices** | `INVENTORY_LOW_STOCK`, `INVENTORY_INSUFFICIENT_WARNING`, `INVENTORY_PRICE_ADJUSTED` | `app/actions/practices.ts`, `app/actions/dental-odontogram.ts` | Practice owner/practitioner, `CLINICAL_ASSISTANT`, `FINANCE_ADMIN` | **P1:** `IN_APP` (`WARNING`) · **P2+:** `EMAIL` digest |
| **Credentials & Onboarding** | `LICENSE_SUBMITTED`, `LICENSE_VERIFIED`, `LICENSE_REJECTED`, `LICENSE_EXPIRING_30D`, `PATIENT_PORTAL_LINKED` | `app/actions/practitioner-licenses.ts`, `patients.ts`, `users.ts` | Practitioner, `CLINICAL_DIRECTOR` / Dept Head, `SYSTEM_ADMIN`, Patient (welcome) | **P1:** `IN_APP` · **P2+:** `EMAIL` |
| **Security & Governance** | `FORBIDDEN_ACCESS_SPIKE`, `DECRYPTION_FAILURE`, `WEBHOOK_SIGNATURE_INVALID`, `OUTBOX_DEAD_LETTER` | `lib/auth/server-guard.ts`, `/api/webhooks/*`, Outbox Worker | `SYSTEM_ADMIN`, `AUDITOR` | **P1:** `IN_APP` (`CRITICAL`) · **P2+:** `EMAIL` immediate |
| **Direct Messages** | `DIRECT_MESSAGE_RECEIVED` (collapsed by `group_key = thread:<id>`) | Future `app/actions/messages.ts` | Thread participants (excluding sender & muted users) | **P1/P2:** `IN_APP` (Realtime), `WEB_PUSH`, `EMAIL` digest (no body) |
| **Questionnaires & Intake** | `QUESTIONNAIRE_SUBMITTED`, `QUESTIONNAIRE_ESCALATED`, `QUESTIONNAIRE_LOW_CSAT`, `QUESTIONNAIRE_RESOLVED`, `REWARD_UNLOCKED` *(see [Universal Questionnaire Guide](./universal_questionnaire_intake_engine_agent_implementation_guide.md))* | `app/actions/questionnaires.ts`, `app/actions/loyalty.ts` | Assigned practitioner, `CLINICAL_DIRECTOR` / `SYSTEM_ADMIN` (on complaint or CSAT `< 60`), Respondent/Patient (on resolved or voucher unlocked) | **P1:** `IN_APP` (Realtime + Action Queue) · **P2+:** `EMAIL`, `WEB_PUSH`, `WHATSAPP` |

### Routing & Severity Override Policy

| Severity | Visual Accent (`VitalisIcon` / Badge) | Respects Quiet Hours? | Can User Mute Category? | External Escalation |
| :--- | :--- | :---: | :---: | :--- |
| `INFO` | Sky / Teal | Yes | Yes | Optional / Digest |
| `ACTION_REQUIRED` | Violet / Emerald | Optional (default Yes) | No (for Consents / Quotes) | Immediate Email / Push / WA (if opted in) |
| `WARNING` | Amber | Yes | Yes | Immediate In-App + Daily Digest |
| `CRITICAL` | Rose (`CRITICAL`) | **Never** (bypasses quiet hours) | **Never** | Immediate In-App + Email to Admins/Auditors |

---

## 4. Production Data Model (Supabase PostgreSQL + RLS + Indexes)

### 4.1 Core Internal Notifications (`Phase 1` — Migration 1)

#### `public.notifications`
| Column | Type | Purpose & Constraints |
| :--- | :--- | :--- |
| `id` | `uuid PRIMARY KEY DEFAULT gen_random_uuid()` | Unique notification identifier |
| `event_id` | `uuid NOT NULL` | Groups fan-out rows triggered by the same root domain event |
| `recipient_user_id` | `uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE` | Strictly scoped recipient |
| `actor_user_id` | `uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL` | User/system that caused the event (nullable for cron/webhooks) |
| `event_type` | `text NOT NULL` | Strongly typed event name (e.g., `CONSENT_ISSUED`, `PAYMENT_SETTLED`) |
| `category` | `text NOT NULL CHECK (...)` | `APPOINTMENT` \| `CONSENT` \| `QUOTE` \| `PAYMENT` \| `INVENTORY` \| `VALIDATION` \| `ISSUE` \| `MESSAGE` |
| `severity` | `text NOT NULL CHECK (...)` | `INFO` \| `ACTION_REQUIRED` \| `WARNING` \| `CRITICAL` |
| `title_key` | `text NOT NULL` | `next-intl` translation key under `Notifications.*` |
| `body_key` | `text NOT NULL` | `next-intl` translation key under `Notifications.*` |
| `params` | `jsonb NOT NULL DEFAULT '{}'::jsonb` | PHI-free interpolation params validated by allowlist |
| `action_url` | `text NULL` | Validated relative path (e.g., `/dashboard#portal-consents`) |
| `reference_table` | `text NULL` | Source table (`appointments`, `dental_informed_consents`, `financial_transactions`, etc.) |
| `reference_id` | `uuid NULL` | Source record UUID |
| `dedupe_key` | `text NULL` | Prevents duplicate alerts for the same event/window (unique partial index with `recipient_user_id`) |
| `group_key` | `text NULL` | Allows UI collapsing (e.g., `thread:<id>`, `quote:<id>`) |
| `read_at` | `timestamptz NULL` | Timestamp marked read |
| `archived_at` | `timestamptz NULL` | Soft-archived from active inbox |
| `expires_at` | `timestamptz NULL` | Optional TTL for ephemeral reminders |
| `created_at` | `timestamptz NOT NULL DEFAULT now()` | Creation timestamp |

**Performance Indexes:**
- `idx_notifications_recipient_unread`: `(recipient_user_id, created_at DESC) WHERE read_at IS NULL AND archived_at IS NULL` *(O(1) bell badge count)*
- `idx_notifications_recipient_inbox`: `(recipient_user_id, created_at DESC) WHERE archived_at IS NULL` *(fast cursor pagination)*
- `uq_notifications_recipient_dedupe`: `UNIQUE (recipient_user_id, dedupe_key) WHERE dedupe_key IS NOT NULL` *(hard idempotency guard)*

**RLS & Immutability Trigger:**
- `SELECT`: `recipient_user_id = auth.uid()`
- `UPDATE`: `recipient_user_id = auth.uid()` paired with a `BEFORE UPDATE` trigger enforcing that authenticated clients may **only** mutate `read_at` and `archived_at` (all other columns are immutable).
- `INSERT` / `DELETE`: Disallowed for regular clients; inserts execute via `SECURITY DEFINER` RPC (`public.dispatch_notification_rpc`) or service role inside server actions.

#### `public.notification_preferences`
- `user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE`
- `preferred_locale text NOT NULL DEFAULT 'es' CHECK (preferred_locale IN ('en', 'es'))` *(used by background workers when no browser cookie exists!)*
- `in_app_enabled boolean NOT NULL DEFAULT true`
- `web_push_enabled boolean NOT NULL DEFAULT false`
- `email_enabled boolean NOT NULL DEFAULT true`
- `email_digest_frequency text NOT NULL DEFAULT 'IMMEDIATE' CHECK (email_digest_frequency IN ('IMMEDIATE', 'DAILY', 'OFF'))`
- `whatsapp_enabled boolean NOT NULL DEFAULT false`
- `whatsapp_phone_e164 text NULL`
- `whatsapp_opt_in_at timestamptz NULL`
- `quiet_hours jsonb NULL` *(e.g. `{"enabled": true, "start": "22:00", "end": "07:00", "timezone": "America/Argentina/Buenos_Aires"}`)*
- `muted_categories text[] NOT NULL DEFAULT '{}'`
- `updated_at timestamptz NOT NULL DEFAULT now()`
- **RLS:** `user_id = auth.uid()` for `SELECT`, `INSERT`, `UPDATE`.

#### `public.notification_deliveries` *(Transactional Outbox + DLQ)*
- `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
- `event_id uuid NOT NULL`
- `notification_id uuid NOT NULL REFERENCES public.notifications(id) ON DELETE CASCADE`
- `recipient_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE`
- `channel text NOT NULL CHECK (channel IN ('WEB_PUSH', 'EMAIL', 'WHATSAPP', 'GOOGLE_CALENDAR'))`
- `provider_key text NOT NULL` *(e.g., `resend`, `meta_whatsapp`, `google_calendar`, `web_push`)*
- `idempotency_key text NOT NULL UNIQUE` *(e.g., `${event_id}:${recipient_user_id}:${channel}`)*
- `payload_sanitized jsonb NOT NULL` *(PHI-free snapshot frozen at enqueue time)*
- `status text NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED', 'PROCESSING', 'SENT', 'FAILED', 'DEAD_LETTER', 'SKIPPED'))`
- `provider_message_id text NULL`
- `attempts int NOT NULL DEFAULT 0`
- `max_attempts int NOT NULL DEFAULT 5`
- `locked_at timestamptz NULL`, `locked_by text NULL` *(for `FOR UPDATE SKIP LOCKED` worker claims)*
- `next_retry_at timestamptz NOT NULL DEFAULT now()`
- `last_error_code text NULL`, `last_error text NULL`
- `sent_at timestamptz NULL`, `created_at timestamptz NOT NULL DEFAULT now()`
- **Worker Poll Index:** `idx_notification_deliveries_poll ON (next_retry_at) WHERE status IN ('QUEUED', 'FAILED')`
- **RLS:** Admin/Auditor read-only (`SYSTEM_ADMIN`, `AUDITOR`) for delivery telemetry & DLQ replay; never exposed to regular users.

### 4.2 Inbound Webhook Idempotency Inbox (`Phase 2+` — Payments, WhatsApp, Google Calendar)

#### `public.integration_webhook_events`
- `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
- `provider text NOT NULL` (`BINANCE_PAY` | `STRIPE` | `MERCADOPAGO` | `BANK_WEBHOOK` | `WHATSAPP_CLOUD` | `GOOGLE_CALENDAR` | `RESEND_INBOUND`)
- `external_event_id text NOT NULL` *(provider's unique webhook/order/wamid ID)*
- `event_type text NOT NULL`
- `signature_verified boolean NOT NULL DEFAULT false`
- `payload_hash_sha256 text NOT NULL` *(audit integrity proof without storing raw sensitive secrets)*
- `payload_sanitized jsonb NOT NULL`
- `processing_status text NOT NULL DEFAULT 'RECEIVED' CHECK (processing_status IN ('RECEIVED', 'PROCESSED', 'IGNORED', 'FAILED'))`
- `linked_table text NULL`, `linked_record_id uuid NULL`
- `error_message text NULL`
- `received_at timestamptz NOT NULL DEFAULT now()`, `processed_at timestamptz NULL`
- **Unique Constraint:** `UNIQUE (provider, external_event_id)` *(guarantees duplicate webhook deliveries are safely ignored!)*

### 4.3 Encrypted Direct Messaging (`Phase 2`)
- **`public.direct_message_threads`:** `id`, `thread_type` (`PATIENT_CARE` | `INTERNAL_CLINICAL` | `BILLING_SUPPORT`), `patient_id` (FK `patients`), `subject`, `created_by`, `last_message_at`, `closed_at`.
- **`public.direct_message_participants`:** `thread_id`, `user_id`, `last_read_at`, `muted` (`PRIMARY KEY (thread_id, user_id)`).
- **`public.direct_messages`:** `id`, `thread_id`, `sender_id`, `body_encrypted` (AES-256-GCM via `lib/security/encryption.ts`), `attachment_storage_path`, `created_at`, `deleted_at`.
- **RLS:** Strictly scoped to active `direct_message_participants`; `PATIENT` / `CLIENT_VIEWER` may only participate in `PATIENT_CARE` or `BILLING_SUPPORT` threads linked to their own `patients.user_id` and assigned practitioners (`patient_assignments`).

### 4.4 External Channel Connections & Push Subscriptions (`Phase 2–4`)
- **`public.notification_push_subscriptions`:** `id`, `user_id`, `endpoint UNIQUE`, `p256dh_key`, `auth_key`, `user_agent`, `is_active`, `last_used_at` (for mobile PWA Web Push).
- **`public.external_channel_connections`:** `id`, `user_id`, `provider` (`GOOGLE_CALENDAR` | `WHATSAPP_CLOUD` | `BINANCE_PAY` | `STRIPE` | `MERCADOPAGO`), `practice_id uuid NULL`, `external_account_id`, `access_token_encrypted`, `refresh_token_encrypted`, `token_expires_at`, `webhook_channel_id`, `webhook_expires_at`, `sync_cursor`, `is_active`, `last_synced_at`, `last_error`.
- **Appointment Sync Columns (future migration on `public.appointments`):** `external_calendar_event_id`, `external_calendar_provider`, `external_etag`, `reminder_24h_sent_at`, `reminder_2h_sent_at`, `booking_source` (`PORTAL` | `CLINIC` | `GOOGLE_CALENDAR` | `WHATSAPP_BOT`).

---

## 5. Payment Gateway & External API Integration Flow

Designed to plug directly into Vitalis Platform's existing **6-currency ledger** (`USD`, `USDT`, `USDC`, `ARS`, `VES`, `COP`), `financial_transactions`, `invoices`, and `dental_treatment_quotes`:

```mermaid
sequenceDiagram
  participant User as Patient / Clinic
  participant GW as Payment Gateway (Binance Pay / Stripe / MercadoPago)
  participant API as POST /api/webhooks/payments/[provider]
  participant Inbox as integration_webhook_events
  participant Ledger as financial_transactions + invoices
  participant Bus as dispatchDomainEvent()

  User->>GW: Pays checkout link / QR (reference_id = tx_or_quote_id)
  GW->>API: Signed Webhook (HMAC + timestamp + external_event_id)
  API->>API: Verify HMAC (timingSafeEqual) + timestamp skew <= 5m
  API->>Inbox: INSERT ON CONFLICT (provider, external_event_id) DO NOTHING
  alt Duplicate Event
    API-->>GW: 200 OK (already processed)
  else New Verified Event
    API->>Ledger: Reconcile amount + currency -> mark PAID + emit invoice
    alt Amount/Currency Match
      API->>Bus: Emit PAYMENT_SETTLED + INVOICE_GENERATED
      Bus-->>User: In-App + Email/Push receipt (PHI-free)
    else Mismatch / Discrepancy
      API->>Bus: Emit PAYMENT_RECONCILIATION_MISMATCH (CRITICAL)
      Bus-->>User: Alert FINANCE_ADMIN & SYSTEM_ADMIN
    end
    API-->>GW: 200 OK
  end
```

### Payment Integration Best Practices
1. **Checkout Session Link Generation (Future `POST /api/payments/create-checkout`):** Store `external_gateway_id` and `payment_reference` on `financial_transactions` (columns already supported by `ClinicalPaymentDialog` and `recordClinicalPaymentAction`!).
2. **Never Trust Client Redirects Alone:** Return URLs (`/dashboard/invoices?payment=success`) only display a *"Verifying settlement..."* banner; actual `payment_status = 'PAID'` transitions happen **exclusively** after server-verified webhook reconciliation or authenticated practitioner settlement.
3. **Zero-Amount Pro-Bono Bypass:** `$0` non-monetary donation sessions bypass external gateways entirely and still emit `PRO_BONO_INVOICE_ISSUED` + `INVOICE_GENERATED` internally.

---

## 6. Outbox Reliability, Concurrency & Observability

1. **Atomic Claim Query (`FOR UPDATE SKIP LOCKED`):**
   - Worker route (`POST /api/internal/notifications/process-outbox`, protected by a rotated `CRON_SECRET` Bearer token) claims up to `50` due rows (`status IN ('QUEUED', 'FAILED') AND next_retry_at <= now()`), marks them `PROCESSING` with `locked_by` + `locked_at`, and releases stale locks older than 5 minutes.
2. **Exponential Backoff with Jitter:**
   - Retry delays: `1m → 5m → 15m → 1h → 4h` (+ random `0–30s` jitter).
   - Permanent errors (invalid email, unsubscribed WhatsApp number, revoked OAuth token) immediately transition to `DEAD_LETTER` or `SKIPPED` without wasting retries, and flag `external_channel_connections.last_error`.
   - When a delivery hits `DEAD_LETTER` after `max_attempts`, emit an internal `OUTBOX_DEAD_LETTER` (`WARNING`) alert to `SYSTEM_ADMIN`.
3. **Rate Limiting & Quiet Hours:**
   - Non-`CRITICAL` deliveries queued during a user's `quiet_hours` simply set `next_retry_at` to the end of quiet hours (no lost notifications!).
4. **Retention & Housekeeping:**
   - Scheduled monthly cleanup archives read `INFO` notifications older than 90 days and purges `SENT` outbox rows older than 180 days while keeping `security_audit_logs` and `integration_webhook_events` intact for legal compliance.

---

## 7. In-Platform UI & Component Integration Plan

Vitalis Platform already has `notificationsSlot` in `components/layout/app-header.tsx`, the unified `<VitalisIcon />` design system (`components/ui/vitalis-icon.tsx`), and official **shadcn/ui AI Elements** primitives (`components/ui/message-scroller.tsx`, `message.tsx`, `bubble.tsx`, `marker.tsx`, `trace.tsx`, `item.tsx`) that power both real-time notifications today and encrypted clinician↔patient chat threads in Phase 2.

1. **Header Notification Bell (`components/notifications/notification-bell-client.tsx`):**
   - Server Component wrapper (`components/notifications/notification-bell-server.tsx`) loads the initial unread count and top 15 notifications on SSR and passes them into `AppHeader` (`notificationsSlot={<NotificationBellServer user={user} />}`) — zero layout shift.
   - Client Popover (`shadcn/ui` `Popover` + **Chat / `MessageScroller`** + **`Message` & `Bubble`** + **Checkpoint `Marker`**) subscribes to a single user-scoped Supabase Realtime channel (`notifications:recipient_user_id=eq.${user.id}`) and refreshes on `visibilitychange` (handles mobile Safari/Chrome backgrounded tabs).
   - Chronological **Checkpoint** separators (`NotificationCheckpoint` built on `Marker variant="separator"` + `Button size="xs"`) group notifications by day (`Today`, `Yesterday`, date) and provide an inline unread catch-up checkpoint.
   - Category icons reuse `<VitalisIcon />` (`appointments`, `consents`, `benefits`, `ledger`, `inventory`, `credentials`, `governance`, `activity`).
2. **Full Notifications Center (`/dashboard/notifications` — `components/notifications/notifications-center-view.tsx`):**
   - **Action Queue (`Trace` / `TraceCollapsible`):** Collapsible queue separating pending `ACTION_REQUIRED` / `CRITICAL` alerts from completed actions.
   - **Confirmation Prompts (`Item` + `Button`):** Unread `ACTION_REQUIRED` / `CRITICAL` notifications render structured human-in-the-loop action prompts with primary deep-link, mark-read, and archive controls.
   - **Live Feed (`MessageScroller` + `Message` + `Bubble` + `NotificationCheckpoint`):** Anchored scroll viewport with jump-to-latest button, category chips, unread-only filter, and live Realtime status `Marker`.
3. **Preferences & Integrations in `/dashboard/settings`:**
   - Add a **Notifications & Channels** card next to Account Identity & Security Credentials: per-category toggles, locale preference, quiet hours, PWA Web Push opt-in, and (in Phases 3–4) Google Calendar OAuth & WhatsApp opt-in controls.
4. **Encrypted Direct Messaging (`/dashboard/messages`, Phase 2):**
   - Mobile-first split-pane inbox (`Thread List` ↔ `Encrypted Chat`) strictly scoped by RLS (`PATIENT` ↔ assigned specialists; staff ↔ admins/finance).

---

## 8. Proposed Codebase Module Structure (`lib/notifications/`)

```text
vitalis-platform/
├── lib/notifications/
│   ├── types.ts                  # NotificationEventType, Category, Severity, DeliveryPayload
│   ├── catalog.ts                # Event metadata (titleKey, bodyKey, defaultSeverity, PHI-safe Zod param schemas)
│   ├── policy.ts                 # Recipient preferences, quiet-hours calculation, channel routing
│   ├── dispatch.ts               # dispatchDomainEvent() — validates PHI allowlist, writes IN_APP + outbox
│   ├── outbox-worker.ts          # Claim batch (SKIP LOCKED), execute adapters, backoff/DLQ handling
│   └── adapters/
│       ├── types.ts              # NotificationChannelAdapter interface
│       ├── registry.ts           # Feature-flagged adapter registry (env-driven)
│       ├── email-resend.ts       # Phase 2: Resend / SMTP transactional email adapter
│       ├── web-push.ts           # Phase 2: VAPID Web Push adapter (PWA)
│       ├── google-calendar.ts    # Phase 3: OAuth2 incremental calendar sync adapter
│       └── whatsapp-cloud.ts     # Phase 4: Meta Cloud API utility-template adapter
├── app/api/
│   ├── internal/notifications/
│   │   ├── process-outbox/route.ts    # Cron-triggered outbox worker (CRON_SECRET protected)
│   │   └── reminders/route.ts         # Cron-triggered 24h/2h appointment, 48h consent, 30d license alerts
│   └── webhooks/
│       ├── payments/[provider]/route.ts  # Phase 3: Binance Pay / Stripe / MercadoPago HMAC webhook
│       ├── google-calendar/route.ts      # Phase 3: Google Calendar push watch webhook
│       └── whatsapp/route.ts             # Phase 4: Meta WhatsApp Cloud API HMAC webhook
├── app/actions/
│   └── notifications.ts          # listNotificationsAction, markNotificationReadAction, updateNotificationPreferencesAction
└── components/notifications/
    ├── notification-bell-server.tsx
    ├── notification-bell-client.tsx
    ├── notifications-center-view.tsx
    └── notification-preferences-card.tsx
```

---

## 9. Phased Rollout & Verification Plan

| Phase | Scope | Concrete Deliverables | Verification Gate |
| :---: | :--- | :--- | :--- |
| **Phase 1** | **Internal-First Notifications Core** | SQL migration (`notifications`, `notification_preferences`, `notification_deliveries` + RLS + indexes + immutability trigger), `lib/notifications/` (`catalog.ts` with PHI Zod guard, `policy.ts`, `dispatch.ts`), hook into `appointments.ts`, `dental-consents.ts`, `dental-quotes.ts`, `financial.ts`, `dental-odontogram.ts`, `practices.ts`, `practitioner-licenses.ts`; wire `NotificationBellServer` into `AppHeader.notificationsSlot`, `/dashboard/notifications`, preferences card in `/dashboard/settings`, and EN/ES i18n keys. | Unit tests for PHI-param rejection, dedupe idempotency, RLS isolation (`recipient_user_id`), and EN/ES `messages-parity.test.ts`. |
| **Phase 2** | **Outbox Worker + Transactional Email + PWA Web Push + Encrypted Messages** | `POST /api/internal/notifications/process-outbox` (`FOR UPDATE SKIP LOCKED` + exponential backoff + DLQ), Resend/SMTP email adapter, VAPID Web Push adapter, cron reminders (`24h/2h` appointments, `48h` pending consents, `30d` license expiry), and `direct_message_*` AES-256-GCM `/dashboard/messages` inbox. | Outbox retry/DLQ unit tests, concurrent worker double-send test, AES-256-GCM round-trip + RLS participant tests. |
| **Phase 3** | **Payment Gateway Webhooks + Google Calendar Two-Way Sync** | `integration_webhook_events` idempotent inbox, `POST /api/webhooks/payments/[provider]` (Binance Pay, Stripe, MercadoPago HMAC verification + ledger reconciliation + mismatch alerts), `external_channel_connections` OAuth2 in `/dashboard/settings`, `POST /api/webhooks/google-calendar` (`syncToken` incremental sync + overlap conflict alerts). | HMAC signature & replay-skew tests, duplicate webhook idempotency tests, mismatch alert tests, overlap guard tests. |
| **Phase 4** | **WhatsApp Business Cloud API & Scoped AI Operational Assistant** | `POST /api/webhooks/whatsapp` (`X-Hub-Signature-256` + `wamid` dedupe), Meta Utility Templates (reminders, quick Confirm/Cancel, consent-ready, payment receipt), opt-in flow in Patient Portal/Settings, and strictly non-PHI tool-constrained AI booking assistant (`listAvailableSlots`, `requestAppointment`, `confirmOrCancelOwnAppointment`, `resendPortalLink`). | Opt-in gate tests, strict zero-PHI prompt/tool boundary tests, audit trail assertions for every bot action. |

---

## 10. Immediate Next Step (Ready to Build Phase 1)

When ready to begin implementation, **Phase 1** delivers immediate value to every Vitalis role with **zero external API keys required**:
1. Create migration `lib/supabase/migrations/<date>_notifications_core_and_outbox.sql`.
2. Build `lib/notifications/` (`types.ts`, `catalog.ts`, `policy.ts`, `dispatch.ts`, `adapters/types.ts`).
3. Wire `dispatchDomainEvent()` into existing Server Actions (consents, quotes, appointments, payments, inventory low-stock, licenses).
4. Wire `NotificationBell` into `components/layout/app-header.tsx`'s existing `notificationsSlot` and add `/dashboard/notifications` + Preferences UI in `/dashboard/settings`.
