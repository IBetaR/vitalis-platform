# Universal Questionnaire, Feedback & FAQ Triage Engine (`shadcn/ui` Base Questionnaire)

> **Document Type:** Vitalis Platform Context-Aligned Blueprint & AI Coding Agent Implementation Guide (`docs/universal_questionnaire_intake_engine_agent_implementation_guide.md`)  
> **Primary Host Repository:** `vitalis-platform` (Vitalis Clinical & Health Governance — **Next.js 16 App Router, React 19, TypeScript, Tailwind CSS v4, shadcn/ui `radix-mira` + AI Elements, Supabase PostgreSQL 17 + RLS, next-intl `en`/`es`, Vitest**)  
> **Cross-Project Portability:** Schema-driven and `project_key`-isolated so the same core engine also works in `isentropix-platform` and future multi-tenant / SaaS apps  
> **UI Primitive:** Official `shadcn/ui` Base Questionnaire (`@/components/ui/questionnaire`, built on `@shadcn/react/questionnaire` — already available in `shadcn@^4.23.0`)  
> **Notifications Integration:** Directly wired into Vitalis Platform's **Phase 1 Internal-First Notifications Engine** (`lib/notifications/`, `dispatchDomainEvent()`, `public.dispatch_notification_rpc`) and ready for **Phases 2–4** (`Email`, `Web Push`, `Encrypted Care Threads`, `Google Calendar`, `WhatsApp Cloud API`) with zero downstream refactoring.

---

## 1. Current Vitalis Platform Context & Agent Execution Instructions

Before writing code, an AI coding agent implementing this guide inside `vitalis-platform/` **must align strictly with the live codebase** rather than inventing parallel clients, auth guards, or notification systems:

### 1.1 Live Host Stack & Existing Primitives (Already Installed)
| Layer | Live Location in `vitalis-platform/` | Notes for Agents |
| :--- | :--- | :--- |
| **Framework & Styling** | `package.json`, `components.json` (`style: "radix-mira"`) | Next.js `16.4.6`, React `19.3.1`, Tailwind CSS v4, `shadcn@^4.23.0`, `@shadcn/react`, `zod@^4.6.7`, `next-intl@^4.15.3`. |
| **Auth & RBAC Guards** | `lib/auth/server-guard.ts`, `lib/auth/permissions.ts` | Always use `requireActiveActor()`, `logAuditEvent()`, `AUDIT_ACTIONS`, and `hasExecutiveClinicalAccess()`. **Do NOT** import a non-existent `@/lib/supabase/admin`. |
| **Supabase Clients** | `lib/supabase/server.ts`, `lib/supabase/client.ts` | Authenticated Server Actions use `createClient()` from `@/lib/supabase/server`. Privileged cross-user writes use `SECURITY DEFINER` RPCs (e.g., `dispatch_notification_rpc`) or server-only `SUPABASE_SERVICE_ROLE_KEY` when strictly needed for anonymous public intake. |
| **Encryption & Signing** | `lib/security/encryption.ts`, `lib/security/document-signature.ts` | AES-256-GCM helpers (`encryptClinicalText`, `decryptClinicalText`) for sensitive freeform clinical/complaint notes; SHA-256 canonical signing for legal consents. |
| **Notifications Engine (Phase 1 Live)** | `lib/notifications/{types,catalog,policy,dispatch}.ts`, `lib/notifications/adapters/registry.ts`, `app/actions/notifications.ts` | Internal-first Realtime bell (`AppHeader`), `/dashboard/notifications` center, `/dashboard/settings` preferences, Zero-PHI allowlist (`FORBIDDEN_PHI_PARAM_KEYS`), transactional outbox (`notification_deliveries`), inbound webhook inbox (`integration_webhook_events`). Use workspace skill `/add-notification-event`. |
| **UI & AI Elements** | `components/ui/{vitalis-icon,dialog,alert-dialog,message-scroller,message,bubble,marker,trace,item,sheet,tabs,scroll-area,generic-empty-state}.tsx` | Use `<VitalisIcon />` (`public/icons/module-*.svg`) for module headers; reuse `Trace` (Queue), `Item` (Confirmation), `Message`/`Bubble`, and `Marker` (Checkpoint) inside the triage inbox. |
| **i18n & Parity Guard** | `messages/en.json`, `messages/es.json`, `lib/i18n/__tests__/messages-parity.test.ts` | **Zero hardcoded UI strings.** Every key under `"Questionnaires"` and `"Notifications.events"` must have 100% EN/ES key and `{placeholder}` parity. |
| **SQL Migrations & Runner** | `lib/supabase/migrations/YYYYMMDD_<slug>.sql`, `scripts/run-migration.js` | Apply via `pnpm db:migrate lib/supabase/migrations/<file>.sql` (or `--local`). **Always cast `p.role::text`** when calling `upper()` because `public.profiles.role` is a `user_role` enum! |
| **Legacy Intake Placeholder** | `components/dashboard/clinical-intake-panel.tsx` | Minimal placeholder card (`Admisión y Solicitudes Clínicas`) — replace or upgrade when `/dashboard/questionnaires` is shipped. |
| **Verification** | `pnpm typecheck && pnpm test` | Required gate (`pnpm lint` currently conflicts with `typescript@7` vs `typescript-eslint@8`; rely on `typecheck` + Vitest). |

### 1.2 Installing the Official `shadcn/ui` Base Questionnaire Primitive
```bash
cd vitalis-platform
pnpm exec shadcn add questionnaire
```
*(Note: `@shadcn/react`, `button`, `badge`, `card`, `dialog`, `alert-dialog`, `input`, `label`, `select`, `checkbox`, `tabs`, `textarea`, `alert`, `scroll-area`, `sheet`, `item`, `marker`, `message`, `bubble`, `message-scroller`, and `trace` are already installed. Add `switch` or `drawer` via `pnpm exec shadcn add` only if needed for the Template Builder.)*

### 1.3 Separation of Concerns (Zero Lock-In)
1. `components/questionnaire/universal-questionnaire.tsx` and `lib/supabase/migrations/YYYYMMDD_universal_questionnaires.sql` stay **100% project-agnostic** (`project_key` isolated).
2. All Vitalis-specific templates, scoring rules, Zero-PHI guards, RBAC checks, and `dispatchDomainEvent()` notification hooks live in `lib/questionnaire/presets/vitalis.ts`, `lib/questionnaire/registry.ts`, and `app/actions/questionnaires.ts`.

---

## 2. Supported Use Cases & Purposes (`QuestionnairePurpose`)

Every project can author, publish, and embed questionnaires across **6 standardized purposes**:

| Purpose (`purpose`) | **Vitalis Platform** (`vitalis`) Use Cases | **Isentropix / Future Apps** Use Cases | Automated Scoring, Routing & Notification Behavior |
| :--- | :--- | :--- | :--- |
| `SATISFACTION` | Post-appointment & post-treatment CSAT in Patient Portal (`/dashboard`), linked via `entity_type = 'APPOINTMENT'` or `'DENTAL_RECORD'` | Post-audit CSAT/NPS after `CLOSED` or `FOLLOW_UP` delivery; `/p/[slug]` feedback | Computes weighted CSAT (`0–100`). If `< 60`, sets `triage_status = 'ESCALATED'` and dispatches `QUESTIONNAIRE_LOW_CSAT` (`WARNING`, bypasses mute). |
| `DOUBT_INQUIRY` | Non-PHI patient questions on clinic hours, partner/insurance coverage, accepted currencies (`USD`, `USDT`, `USDC`, `ARS`, `VES`, `COP`), or portal usage | Pre-contract technical, database, encryption, or AI hiring questions | Routes to assigned specialist or front-desk triage inbox via `QUESTIONNAIRE_SUBMITTED` (`INFO`); Phase 2+ supports direct care thread / WhatsApp handoff. |
| `SERVICE_REQUEST` | Appointment request, dental/ortho quote inquiry, or corporate partner benefit onboarding | Pre-Contract Software Audit scoping (`Express` / `Standard` / `Continuity`), `/para-profesionales` request | Links `entity_id` to `appointments`, `dental_treatment_quotes`, or `partner_organizations` and dispatches `QUESTIONNAIRE_SUBMITTED` (`ACTION_REQUIRED` when urgent). |
| `RECOMMENDATION` | Clinic facility, scheduling UX, consent workflow, or patient portal improvement suggestions | Feature requests for `/dashboard` or specialist bench domains | Logs structured analytics feedback (`triage_status = 'NEW'`) for clinical governance reviews. |
| `COMPLAINT` | Formal patient/guardian care, wait-time, or billing/copay complaint | SLA, deliverable delay, or vendor-audit dispute escalation | Forces `triage_status = 'ESCALATED'`, dispatches `QUESTIONNAIRE_ESCALATED` (`CRITICAL` / `WARNING`, bypasses mute) to `CLINICAL_DIRECTOR` and `SYSTEM_ADMIN`. |
| `FAQ_TRIAGE` | Guided self-service (*"How to sign my SHA-256 consent?"*, *"How do cancelled appointments affect my balance?"*, *"Accepted currencies & copays"*) | Guided buyer-side audit decision tree (*"Express vs. Standard?"*) | Resolves localized `faqAnswer` cards immediately on screen without requiring staff reply; still logs anonymized volume analytics. |

---

## 3. High-Level Architecture (Linked to Vitalis Notifications & Roadmap)

```mermaid
flowchart TD
  subgraph Authoring["1. Template Definition Layer (DB + Code Seed)"]
    DBTpl["public.questionnaire_templates\n(project_key, slug, purpose, locale, definition jsonb)"]
    CodeSeed["lib/questionnaire/presets/\n(vitalis.ts | isentropix.ts)"]
  end

  subgraph UI["2. Reusable UI Engine (components/questionnaire/)"]
    UQ["UniversalQuestionnaire\n(shadcn/ui Base Questionnaire + next-intl + VitalisIcon)"]
    Cond["Conditional Branching & Skip Tracker"]
    Score["Weighted Score & Instant FAQ Resolver"]
  end

  subgraph Backend["3. Server Action, Security & Storage Layer"]
    Action["submitQuestionnaireResponseAction()\nZod + requireActiveActor / Public Guard + Zero-PHI Check"]
    Enc["AES-256-GCM (lib/security/encryption.ts)\nOptional encryption for sensitive freeform notes"]
    DBResp["public.questionnaire_responses\n(Role-Scoped RLS + security_audit_logs)"]
  end

  subgraph Notify["4. Vitalis Notifications Engine (Live Phase 1 -> Phase 4 Ready)"]
    Bus["dispatchDomainEvent() (lib/notifications/dispatch.ts)\nZero-PHI Allowlist + Dedupe + Quiet Hours"]
    RPC["public.dispatch_notification_rpc()"]
    P1["Phase 1 (LIVE): public.notifications\nRealtime Bell + /dashboard/notifications (AI Elements)"]
    Outbox["Phase 2-4 Ready: public.notification_deliveries\nPluggable Adapters: Email · Web Push · Calendar · WhatsApp"]
  end

  CodeSeed -->|"Seed / Fallback"| UQ
  DBTpl -->|"Dynamic CMS"| UQ
  UQ --> Cond --> Score --> Action
  Action --> Enc --> DBResp
  Action -->|"Non-blocking"| Bus
  Bus --> RPC
  RPC --> P1
  RPC -.->|"When adapters enabled"| Outbox
```

---

## 4. Notification Solution Integration (Ready Across All Roadmap Steps)

This engine plugs **directly** into Vitalis Platform's existing hexagonal notification core documented in [Notifications, Messaging & Integrations Roadmap](./notifications-messaging-and-integrations-roadmap.md) and maintained via the `/add-notification-event` skill.

### 4.1 Zero-PHI Event Catalog Additions (`lib/notifications/types.ts` & `catalog.ts`)

Add these 4 domain events using `/add-notification-event` when implementing the Questionnaire module:

| `NotificationEventType` | `category` | `defaultSeverity` | `bypassMute` / `bypassQuietHours` | `eligibleExternalChannels` | Strict Zero-PHI `allowedParamKeys` | Target Recipients |
| :--- | :--- | :--- | :---: | :--- | :--- | :--- |
| `QUESTIONNAIRE_SUBMITTED` | `MESSAGE` | `INFO` | No / No | `["EMAIL"]` | `["purpose", "templateSlug", "referenceCode"]` | Assigned practitioner (if `entity_id` links to an appointment/patient) or `CLINICAL_DIRECTOR` / `SYSTEM_ADMIN` |
| `QUESTIONNAIRE_ESCALATED` | `ISSUE` | `CRITICAL` *(for `COMPLAINT`)* or `WARNING` | **Yes** / **Yes** *(if `CRITICAL`)* | `["EMAIL", "WEB_PUSH"]` | `["purpose", "scoreLabel", "referenceCode"]` | `CLINICAL_DIRECTOR`, `SYSTEM_ADMIN`, and department head (`is_department_head = true`) |
| `QUESTIONNAIRE_LOW_CSAT` | `VALIDATION` | `WARNING` | **Yes** / No | `["EMAIL", "WEB_PUSH"]` | `["scoreLabel", "templateSlug", "referenceCode"]` | `CLINICAL_DIRECTOR`, `SYSTEM_ADMIN`, and assigned practitioner |
| `QUESTIONNAIRE_RESOLVED` | `MESSAGE` | `INFO` | No / No | `["EMAIL", "WHATSAPP"]` | `["purpose", "referenceCode"]` | Authenticated respondent (`respondent_user_id`, e.g., patient portal user) when staff marks `triage_status = 'RESOLVED'` |

> **Zero-PHI Guarantee:** Raw `answers`, `internal_notes`, `respondent_email`, `respondent_whatsapp`, patient diagnoses, or DNI values **MUST NEVER** enter `dispatchDomainEvent({ params })`. `sanitizeNotificationParams()` in `lib/notifications/catalog.ts` enforces the allowlist mechanically and throws on any forbidden PHI key (`FORBIDDEN_PHI_PARAM_KEYS`). Deep links (`actionUrl`) point strictly to validated internal routes (`/dashboard/questionnaires?response=<id>` for staff, `/dashboard#portal` for patients).

### 4.2 Roadmap Phase Readiness Matrix (Zero Code Rewrite as Channels Activate)

| Roadmap Step | Notification Capabilities Active for Questionnaires | Required Change in `app/actions/questionnaires.ts` |
| :--- | :--- | :--- |
| **Phase 1 — Internal-First Core (LIVE NOW)** | Instant Realtime header `NotificationBellClient`, `/dashboard/notifications` center (`Trace` Action Queue for escalated complaints, `Item` Confirmation cards, `Message`/`Bubble` feed, `Marker` Checkpoints), and `/dashboard/settings` preferences + quiet hours. | **Call `dispatchDomainEvent()` once** with deterministic `dedupeKey` (`questionnaire:submitted:${id}`, `questionnaire:escalated:${id}`, `questionnaire:resolved:${id}`). |
| **Phase 2 — Email, Web Push & Encrypted Care Threads** | Registering Email (`Resend`/`Postmark`) & Web Push (`VAPID`) adapters in `lib/notifications/adapters/registry.ts` automatically drains `notification_deliveries` outbox rows for `QUESTIONNAIRE_ESCALATED`, `QUESTIONNAIRE_LOW_CSAT`, and `QUESTIONNAIRE_RESOLVED`. Staff can also click **Open Patient Care Thread** from a triage row to launch an encrypted `direct_message_threads` conversation linked to `entity_id`. | **0 lines changed** in notification dispatch (adapter registry + outbox worker handle delivery, quiet hours, and exponential backoff automatically). |
| **Phase 3 — Calendar & Automated Reminders** | Post-appointment CSAT (`SATISFACTION`) can be triggered automatically 2 hours after a `COMPLETED` appointment via cron/worker using `dedupeKey = "questionnaire:csat_invite:${appointmentId}"`, linking directly to `/dashboard#portal-feedback?appointment=${appointmentId}`. | Reuse existing `dispatchDomainEvent()` + `actionUrl` deep link. |
| **Phase 4 — WhatsApp Cloud API & Conversational Intake** | Opted-in patients (`whatsapp_opt_in_at IS NOT NULL`) receive PHI-free `QUESTIONNAIRE_RESOLVED` / CSAT portal link templates via the WhatsApp adapter; inbound WhatsApp replies pass through `public.integration_webhook_events` (`UNIQUE (provider, external_event_id)`). | **0 lines changed** in core questionnaire dispatch; WhatsApp adapter consumes the exact same outbox payload. |

---

## 5. Production Database Schema (`lib/supabase/migrations/YYYYMMDD_universal_questionnaires.sql`)

> **Important Vitalis Fixes Applied vs. Generic Blueprint:**
> 1. Stored in `lib/supabase/migrations/` and executed via `pnpm db:migrate`.
> 2. **Strict Role-Scoped RLS** — fixes the cross-patient data leak (`OR auth.uid() IS NOT NULL` is **removed**). Patients can ONLY read their own authenticated submissions; only active clinical/admin/auditor staff can read clinic responses; only `SYSTEM_ADMIN` / `CLINICAL_DIRECTOR` / `is_department_head` can manage templates.
> 3. **PostgreSQL Enum Safety** — always casts `upper(p.role::text)` because `public.profiles.role` is a `user_role` enum (`upper(user_role)` fails with `42883`).
> 4. **Explicit `GRANT`s + `notify pgrst, 'reload schema';`** so Supabase PostgREST exposes the tables immediately.
> 5. **`SECURITY DEFINER` Public Intake Helper** — optional safe submission RPC for anonymous landing routes (`FAQ_TRIAGE` / public `DOUBT_INQUIRY`) without opening broad `INSERT` permissions on sensitive internal columns (`triage_status`, `internal_notes`, `reviewed_by`).

```sql
-- ============================================================================
-- Migration: Universal Questionnaire, Feedback, Complaints & FAQ Triage Engine
-- Multi-project isolated via project_key ('vitalis', 'isentropix', etc.)
-- Hardened for Vitalis Platform RBAC (user_role enum), Zero-PHI, and RLS.
-- ============================================================================

begin;

create table if not exists public.questionnaire_templates (
  id uuid primary key default gen_random_uuid(),
  project_key text not null default 'vitalis',
  slug text not null,
  purpose text not null check (
    purpose in (
      'SATISFACTION',
      'DOUBT_INQUIRY',
      'SERVICE_REQUEST',
      'RECOMMENDATION',
      'COMPLAINT',
      'FAQ_TRIAGE'
    )
  ),
  locale text not null default 'es' check (locale in ('es', 'en')),
  title text not null,
  subtitle text null,
  definition jsonb not null,
  is_published boolean not null default true,
  allow_anonymous boolean not null default false,
  created_by uuid null references public.profiles(id) on delete set null,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now()),
  deleted_at timestamptz null,
  unique (project_key, slug, locale)
);

create table if not exists public.questionnaire_responses (
  id uuid primary key default gen_random_uuid(),
  template_id uuid null references public.questionnaire_templates(id) on delete set null,
  project_key text not null default 'vitalis',
  template_slug text not null,
  purpose text not null check (
    purpose in (
      'SATISFACTION',
      'DOUBT_INQUIRY',
      'SERVICE_REQUEST',
      'RECOMMENDATION',
      'COMPLAINT',
      'FAQ_TRIAGE'
    )
  ),
  locale text not null default 'es' check (locale in ('es', 'en')),
  respondent_user_id uuid null references public.profiles(id) on delete set null,
  respondent_name text null,
  respondent_email text null,
  respondent_whatsapp text null,
  entity_type text null,               -- 'APPOINTMENT' | 'DENTAL_RECORD' | 'QUOTE' | 'CONSENT' | 'INVOICE' | 'PARTNER' | 'AUDIT'
  entity_id uuid null,
  assigned_practitioner_id uuid null references public.profiles(id) on delete set null,
  answers jsonb not null default '{}'::jsonb,
  sensitive_notes_encrypted text null, -- Optional AES-256-GCM ciphertext (lib/security/encryption.ts)
  skipped_question_ids text[] not null default '{}',
  computed_score numeric null check (computed_score is null or (computed_score >= 0 and computed_score <= 100)),
  country_code text null,
  client_timezone text null,
  route_path text null,
  triage_status text not null default 'NEW' check (
    triage_status in ('NEW', 'REVIEWED', 'ESCALATED', 'RESOLVED', 'ARCHIVED')
  ),
  internal_notes_encrypted text null,  -- AES-256-GCM encrypted staff review notes
  reviewed_by uuid null references public.profiles(id) on delete set null,
  reviewed_at timestamptz null,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists idx_q_templates_project_published
  on public.questionnaire_templates (project_key, purpose, locale)
  where is_published = true and deleted_at is null;

create index if not exists idx_q_responses_project_triage
  on public.questionnaire_responses (project_key, purpose, triage_status, created_at desc);

create index if not exists idx_q_responses_respondent
  on public.questionnaire_responses (respondent_user_id, created_at desc)
  where respondent_user_id is not null;

create index if not exists idx_q_responses_entity
  on public.questionnaire_responses (entity_type, entity_id)
  where entity_id is not null;

-- RBAC Helper Functions (cast p.role::text safely for user_role enum)
create or replace function public.can_manage_questionnaire_templates(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = p_uid
      and p.is_active = true
      and (
        upper(p.role::text) in ('SYSTEM_ADMIN', 'CLINICAL_DIRECTOR')
        or p.is_department_head = true
      )
  );
$$;

create or replace function public.can_read_clinic_questionnaires(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = p_uid
      and p.is_active = true
      and (
        upper(p.role::text) in (
          'SYSTEM_ADMIN',
          'CLINICAL_DIRECTOR',
          'AUDITOR',
          'FINANCE_ADMIN',
          'PSYCHOLOGIST',
          'PHYSICIAN',
          'DENTIST',
          'ORTHODONTIST',
          'ODONTOLOGIST',
          'CLINICAL_ASSISTANT'
        )
        or p.is_department_head = true
      )
  );
$$;

create or replace function public.can_triage_clinic_questionnaires(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = p_uid
      and p.is_active = true
      and (
        upper(p.role::text) in (
          'SYSTEM_ADMIN',
          'CLINICAL_DIRECTOR',
          'FINANCE_ADMIN',
          'PSYCHOLOGIST',
          'PHYSICIAN',
          'DENTIST',
          'ORTHODONTIST',
          'ODONTOLOGIST',
          'CLINICAL_ASSISTANT'
        )
        or p.is_department_head = true
      )
  );
$$;

alter table public.questionnaire_templates enable row level security;
alter table public.questionnaire_responses enable row level security;

-- Templates: public/authenticated read published; only admins/directors/dept heads mutate
drop policy if exists "q_templates_select_published_or_staff" on public.questionnaire_templates;
create policy "q_templates_select_published_or_staff"
  on public.questionnaire_templates
  for select
  to anon, authenticated
  using (
    (is_published = true and deleted_at is null)
    or public.can_read_clinic_questionnaires(auth.uid())
  );

drop policy if exists "q_templates_admin_manage" on public.questionnaire_templates;
create policy "q_templates_admin_manage"
  on public.questionnaire_templates
  for all
  to authenticated
  using (public.can_manage_questionnaire_templates(auth.uid()))
  with check (public.can_manage_questionnaire_templates(auth.uid()));

-- Responses: authenticated respondents insert own; staff/admins read scoped; patients ONLY read own
drop policy if exists "q_responses_insert_authenticated_own" on public.questionnaire_responses;
create policy "q_responses_insert_authenticated_own"
  on public.questionnaire_responses
  for insert
  to authenticated
  with check (
    respondent_user_id = auth.uid()
    and triage_status in ('NEW', 'ESCALATED')
    and reviewed_by is null
    and reviewed_at is null
    and internal_notes_encrypted is null
  );

drop policy if exists "q_responses_select_scoped" on public.questionnaire_responses;
create policy "q_responses_select_scoped"
  on public.questionnaire_responses
  for select
  to authenticated
  using (
    (respondent_user_id is not null and respondent_user_id = auth.uid())
    or public.can_manage_questionnaire_templates(auth.uid())
    or exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.is_active = true
        and upper(p.role::text) in ('AUDITOR', 'FINANCE_ADMIN')
    )
    or (
      assigned_practitioner_id = auth.uid()
      and public.can_read_clinic_questionnaires(auth.uid())
    )
  );

drop policy if exists "q_responses_staff_triage_update" on public.questionnaire_responses;
create policy "q_responses_staff_triage_update"
  on public.questionnaire_responses
  for update
  to authenticated
  using (
    public.can_manage_questionnaire_templates(auth.uid())
    or (
      assigned_practitioner_id = auth.uid()
      and public.can_triage_clinic_questionnaires(auth.uid())
    )
  )
  with check (
    public.can_manage_questionnaire_templates(auth.uid())
    or (
      assigned_practitioner_id = auth.uid()
      and public.can_triage_clinic_questionnaires(auth.uid())
    )
  );

grant select on public.questionnaire_templates to anon, authenticated;
grant insert, update, delete on public.questionnaire_templates to authenticated;
grant select, insert, update on public.questionnaire_responses to authenticated;

notify pgrst, 'reload schema';

commit;
```

*(For public unauthenticated landing pages such as anonymous `FAQ_TRIAGE` or `SERVICE_REQUEST`, expose a dedicated `SECURITY DEFINER` RPC `public.submit_public_questionnaire_rpc(...)` that verifies the target template has `allow_anonymous = true AND is_published = true AND deleted_at IS NULL`, forces `triage_status IN ('NEW', 'ESCALATED')`, and strips staff-only fields.)*

---

## 6. TypeScript Domain Contracts & Zod Schemas (`lib/questionnaire/types.ts`)

```ts
import { z } from "zod"

export const QUESTIONNAIRE_PURPOSES = [
  "SATISFACTION",
  "DOUBT_INQUIRY",
  "SERVICE_REQUEST",
  "RECOMMENDATION",
  "COMPLAINT",
  "FAQ_TRIAGE",
] as const

export type QuestionnairePurpose = (typeof QUESTIONNAIRE_PURPOSES)[number]

export type QuestionnaireTriageStatus =
  | "NEW"
  | "REVIEWED"
  | "ESCALATED"
  | "RESOLVED"
  | "ARCHIVED"

export type QuestionKind = "single" | "multiple" | "freeform" | "hybrid"

export interface QuestionChoiceDef {
  id: string
  value: string
  label: string
  description?: string
  shortcut?: string       // Keyboard shortcut ("A", "B", "1", "2")
  scoreWeight?: number    // Used for CSAT (0-100) or risk/urgency scoring
  faqAnswer?: string      // Instant self-service response for FAQ_TRIAGE
  escalate?: boolean      // Forces triage_status = 'ESCALATED' when selected
}

export interface QuestionConditionDef {
  dependsOnQuestionName: string
  operator: "equals" | "includes" | "not_equals"
  value: string
}

export interface QuestionItemDef {
  id: string
  name: string            // Native FormData field name
  kind: QuestionKind
  title: string
  description?: string
  required?: boolean
  skipLabel?: string
  choices?: QuestionChoiceDef[]
  input?: {
    label: string
    placeholder?: string
    maxLength?: number
    /** When true, freeform value is AES-256-GCM encrypted in sensitive_notes_encrypted */
    isSensitive?: boolean
  }
  condition?: QuestionConditionDef
}

export interface QuestionnaireDefinition {
  id: string
  projectKey: string
  slug: string
  purpose: QuestionnairePurpose
  locale: "es" | "en"
  title: string
  subtitle?: string
  submitLabel: string
  collectContact?: {
    enabled: boolean
    requireEmail?: boolean
    showWhatsapp?: boolean
  }
  privacyNotice?: string
  items: QuestionItemDef[]
}

export const submitQuestionnaireSchema = z.object({
  templateId: z.string().uuid().optional(),
  projectKey: z.string().min(2).max(64).default("vitalis"),
  templateSlug: z.string().min(2).max(120),
  purpose: z.enum(QUESTIONNAIRE_PURPOSES),
  locale: z.enum(["es", "en"]),
  answers: z.record(z.string(), z.union([z.string().max(1500), z.array(z.string().max(200))])),
  sensitiveNotes: z.string().max(2000).optional(),
  skippedQuestionIds: z.array(z.string()).default([]),
  computedScore: z.number().min(0).max(100).optional(),
  shouldEscalate: z.boolean().optional(),
  respondentName: z.string().max(160).optional(),
  respondentEmail: z.string().email().max(200).optional().or(z.literal("")),
  respondentWhatsapp: z.string().max(40).optional(),
  context: z.object({
    countryCode: z.string().max(12).optional(),
    clientTimezone: z.string().max(80).optional(),
    routePath: z.string().max(255).optional(),
    entityType: z.string().max(40).optional(),
    entityId: z.string().uuid().optional(),
    assignedPractitionerId: z.string().uuid().optional(),
  }),
})

export type SubmitQuestionnaireInput = z.infer<typeof submitQuestionnaireSchema>
```

---

## 7. Reusable `shadcn/ui` Base Questionnaire Component (`components/questionnaire/universal-questionnaire.tsx`)

### Key Vitalis UI Rules
1. **Use `next-intl` (`useTranslations("Questionnaires")`)** — do NOT hardcode Spanish defaults inside the component.
2. **Use `<VitalisIcon />`** in headers (`activity`, `portal`, `appointments`, `consents`, `governance`) and **`QuestionnaireChoiceDescription`** exported by `@/components/ui/questionnaire` for clean descriptions.
3. **Conditional Branching & Skip Tracking:** Hidden or skipped questions are excluded from `FormData` serialization.
4. **Instant FAQ Resolution (`FAQ_TRIAGE`):** Renders matched `faqAnswer` blocks immediately inside shadcn `Item` or `Bubble` cards on completion without a round-trip.
5. **Sensitive Freeform Separation:** Any question flagged `input.isSensitive = true` is routed into `payload.sensitiveNotes` so the Server Action encrypts it via `encryptClinicalText()` and never leaks it into logs or notifications.

```tsx
"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { CheckCircle2, MessageSquare, RotateCcw } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Questionnaire,
  QuestionnaireActions,
  QuestionnaireChoice,
  QuestionnaireChoiceDescription,
  QuestionnaireChoices,
  QuestionnaireDescription,
  QuestionnaireError,
  QuestionnaireInput,
  QuestionnaireItem,
  QuestionnaireNext,
  QuestionnairePrevious,
  QuestionnaireProgress,
  QuestionnaireSkip,
  QuestionnaireSubmit,
  QuestionnaireTitle,
} from "@/components/ui/questionnaire"
import { VitalisIcon } from "@/components/ui/vitalis-icon"
import type {
  QuestionItemDef,
  QuestionnaireDefinition,
  SubmitQuestionnaireInput,
} from "@/lib/questionnaire/types"

export function evaluateQuestionCondition(
  item: QuestionItemDef,
  answers: Record<string, string | string[]>
): boolean {
  if (!item.condition) return true
  const raw = answers[item.condition.dependsOnQuestionName]
  if (!raw) return false

  if (item.condition.operator === "equals") {
    return Array.isArray(raw)
      ? raw.includes(item.condition.value)
      : raw === item.condition.value
  }
  if (item.condition.operator === "includes") {
    return Array.isArray(raw)
      ? raw.includes(item.condition.value)
      : raw.includes(item.condition.value)
  }
  return Array.isArray(raw)
    ? !raw.includes(item.condition.value)
    : raw !== item.condition.value
}
```

*(Compose `Questionnaire`, `QuestionnaireProgress`, `QuestionnaireItem`, `QuestionnaireChoices`, `QuestionnaireChoice`, `QuestionnaireChoiceDescription`, `QuestionnaireInput`, `QuestionnaireError`, and `QuestionnaireActions` using translations from `useTranslations("Questionnaires")` — keeping 100% EN/ES parity verified by `messages-parity.test.ts`.)*

---

## 8. Vitalis Server Actions & Live Notification Hooks (`app/actions/questionnaires.ts`)

Uses Vitalis's **real** auth guard (`requireActiveActor()`), immutable audit logger (`logAuditEvent()`), AES-256-GCM encryption (`encryptClinicalText()`), and live notification bus (`dispatchDomainEvent()`):

```ts
"use server"

import { revalidatePath } from "next/cache"
import { getTranslations } from "next-intl/server"
import {
  AUDIT_ACTIONS,
  logAuditEvent,
  requireActiveActor,
} from "@/lib/auth/server-guard"
import { hasExecutiveClinicalAccess } from "@/lib/auth/permissions"
import { dispatchDomainEvent } from "@/lib/notifications/dispatch"
import { encryptClinicalText } from "@/lib/security/encryption"
import {
  submitQuestionnaireSchema,
  type QuestionnaireTriageStatus,
  type SubmitQuestionnaireInput,
} from "@/lib/questionnaire/types"

async function resolveGovernanceRecipients(
  supabase: Awaited<ReturnType<typeof requireActiveActor>>["supabase"]
): Promise<string[]> {
  const { data } = await supabase
    .from("profiles")
    .select("id")
    .eq("is_active", true)
    .or("role.in.(SYSTEM_ADMIN,CLINICAL_DIRECTOR),is_department_head.eq.true")
    .limit(25)
  return (data ?? []).map((row) => row.id)
}

export async function submitQuestionnaireResponseAction(
  rawInput: SubmitQuestionnaireInput
): Promise<{ ok: boolean; error?: string; referenceId?: string }> {
  const t = await getTranslations("Questionnaires")
  const parsed = submitQuestionnaireSchema.safeParse(rawInput)
  if (!parsed.success) {
    return { ok: false, error: t("errors.invalidPayload") }
  }

  const { supabase, actor } = await requireActiveActor()
  const input = parsed.data
  const shouldEscalate =
    Boolean(input.shouldEscalate) ||
    input.purpose === "COMPLAINT" ||
    (input.purpose === "SATISFACTION" &&
      typeof input.computedScore === "number" &&
      input.computedScore < 60)

  const triageStatus: QuestionnaireTriageStatus = shouldEscalate
    ? "ESCALATED"
    : "NEW"

  const encryptedNotes = input.sensitiveNotes?.trim()
    ? encryptClinicalText(input.sensitiveNotes.trim())
    : null

  const { data: inserted, error } = await supabase
    .from("questionnaire_responses")
    .insert({
      template_id: input.templateId ?? null,
      project_key: input.projectKey,
      template_slug: input.templateSlug,
      purpose: input.purpose,
      locale: input.locale,
      respondent_user_id: actor.id,
      respondent_name: input.respondentName ?? actor.full_name,
      respondent_email: input.respondentEmail || actor.email || null,
      respondent_whatsapp: input.respondentWhatsapp ?? null,
      entity_type: input.context.entityType ?? null,
      entity_id: input.context.entityId ?? null,
      assigned_practitioner_id: input.context.assignedPractitionerId ?? null,
      answers: input.answers,
      sensitive_notes_encrypted: encryptedNotes,
      skipped_question_ids: input.skippedQuestionIds,
      computed_score: input.computedScore ?? null,
      country_code: input.context.countryCode ?? null,
      client_timezone: input.context.clientTimezone ?? null,
      route_path: input.context.routePath ?? null,
      triage_status: triageStatus,
    })
    .select("id")
    .single()

  if (error || !inserted) {
    return { ok: false, error: t("errors.persistFailed") }
  }

  await logAuditEvent(
    supabase,
    {
      actionType: AUDIT_ACTIONS.CREATE_CLINICAL_RECORD, // Or dedicated AUDIT_ACTIONS.SUBMIT_QUESTIONNAIRE
      targetTable: "questionnaire_responses",
      targetRecordId: inserted.id,
      ipAddress: actor.ip_address,
      metadata: {
        projectKey: input.projectKey,
        templateSlug: input.templateSlug,
        purpose: input.purpose,
        triageStatus,
        computedScore: input.computedScore ?? null,
      },
    },
    actor.ip_address
  )

  // Non-blocking Zero-PHI Notification Dispatch (Phase 1 Realtime + Phase 2-4 Outbox ready)
  const referenceCode = inserted.id.slice(0, 8).toUpperCase()
  const governanceIds = await resolveGovernanceRecipients(supabase)
  const assignedPractitionerId = input.context.assignedPractitionerId ?? null

  if (input.purpose === "COMPLAINT" || shouldEscalate) {
    const isLowCsat =
      input.purpose === "SATISFACTION" &&
      typeof input.computedScore === "number" &&
      input.computedScore < 60

    await dispatchDomainEvent({
      supabase,
      eventType: isLowCsat ? "QUESTIONNAIRE_LOW_CSAT" : "QUESTIONNAIRE_ESCALATED",
      severity: input.purpose === "COMPLAINT" ? "CRITICAL" : "WARNING",
      recipientUserIds: [...governanceIds, assignedPractitionerId],
      actorUserId: actor.id,
      params: isLowCsat
        ? {
            scoreLabel: `${input.computedScore}/100`,
            templateSlug: input.templateSlug,
            referenceCode,
          }
        : {
            purpose: input.purpose,
            scoreLabel:
              typeof input.computedScore === "number"
                ? `${input.computedScore}/100`
                : "N/A",
            referenceCode,
          },
      actionUrl: `/dashboard/questionnaires?response=${inserted.id}`,
      referenceTable: "questionnaire_responses",
      referenceId: inserted.id,
      dedupeKey: `questionnaire:escalated:${inserted.id}`,
    })
  } else if (input.purpose !== "FAQ_TRIAGE") {
    await dispatchDomainEvent({
      supabase,
      eventType: "QUESTIONNAIRE_SUBMITTED",
      recipientUserIds: assignedPractitionerId
        ? [assignedPractitionerId, ...governanceIds]
        : governanceIds,
      actorUserId: actor.id,
      params: {
        purpose: input.purpose,
        templateSlug: input.templateSlug,
        referenceCode,
      },
      actionUrl: `/dashboard/questionnaires?response=${inserted.id}`,
      referenceTable: "questionnaire_responses",
      referenceId: inserted.id,
      dedupeKey: `questionnaire:submitted:${inserted.id}`,
    })
  }

  revalidatePath("/dashboard/questionnaires")
  revalidatePath("/dashboard")
  return { ok: true, referenceId: inserted.id }
}

export async function updateQuestionnaireTriageAction(input: {
  responseId: string
  triageStatus: QuestionnaireTriageStatus
  internalNotes?: string
}): Promise<{ ok: boolean; error?: string }> {
  const { supabase, actor } = await requireActiveActor()
  const isExecutive = hasExecutiveClinicalAccess(actor)

  const { data: existing, error: fetchError } = await supabase
    .from("questionnaire_responses")
    .select("id, purpose, respondent_user_id, assigned_practitioner_id")
    .eq("id", input.responseId)
    .single()

  if (fetchError || !existing) {
    return { ok: false, error: "Questionnaire response not found." }
  }

  if (!isExecutive && existing.assigned_practitioner_id !== actor.id) {
    return { ok: false, error: "Forbidden." }
  }

  const updatePatch: Record<string, unknown> = {
    triage_status: input.triageStatus,
    reviewed_by: actor.id,
    reviewed_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }
  if (input.internalNotes !== undefined) {
    updatePatch.internal_notes_encrypted = input.internalNotes.trim()
      ? encryptClinicalText(input.internalNotes.trim())
      : null
  }

  const { error } = await supabase
    .from("questionnaire_responses")
    .update(updatePatch)
    .eq("id", existing.id)

  if (error) {
    return { ok: false, error: error.message }
  }

  // Notify authenticated respondent when staff resolves their inquiry/complaint
  if (input.triageStatus === "RESOLVED" && existing.respondent_user_id) {
    await dispatchDomainEvent({
      supabase,
      eventType: "QUESTIONNAIRE_RESOLVED",
      recipientUserIds: [existing.respondent_user_id],
      actorUserId: actor.id,
      params: {
        purpose: existing.purpose,
        referenceCode: existing.id.slice(0, 8).toUpperCase(),
      },
      actionUrl: "/dashboard#portal",
      referenceTable: "questionnaire_responses",
      referenceId: existing.id,
      dedupeKey: `questionnaire:resolved:${existing.id}`,
    })
  }

  revalidatePath("/dashboard/questionnaires")
  return { ok: true }
}
```

---

## 9. Vitalis Platform Presets & Module Entrypoints (`lib/questionnaire/presets/vitalis.ts`)

| Preset Slug (`project_key = 'vitalis'`) | Purpose | Embedded Location in Vitalis | Linked Entity (`entity_type`) |
| :--- | :--- | :--- | :--- |
| `post-appointment-csat` | `SATISFACTION` | Patient Portal (`components/dashboard/patient-portal-view.tsx` — completed appointments) | `APPOINTMENT` (`appointment.id`) |
| `patient-portal-faq` | `FAQ_TRIAGE` | Patient Portal help tab & public `/landing` FAQ section (explains SHA-256 consents, `0.00` cancelled appointment rules, 6-currency billing `USD/USDT/USDC/ARS/VES/COP`) | `PORTAL` |
| `patient-complaints-and-suggestions` | `COMPLAINT` / `RECOMMENDATION` | Patient Portal (`/dashboard`) & `/dashboard/settings` | `PATIENT` (`patient.id`) |
| `clinical-service-request` | `SERVICE_REQUEST` / `DOUBT_INQUIRY` | Replaces legacy placeholder `components/dashboard/clinical-intake-panel.tsx` and embeds on B2B partner/patient intake flows | `PARTNER` or `PATIENT` |

*(Cross-project presets for `isentropix-platform` — `dudas-auditoria-precontrato`, `satisfaccion-post-auditoria`, `solicitud-landing-profesional`, `sugerencias-y-reclamos` — remain isolated in `lib/questionnaire/presets/isentropix.ts` with `project_key = 'isentropix'`.)*

---

## 10. Admin Triage Inbox & Template Builder (`/dashboard/questionnaires`)

Scaffold one unified dashboard route `app/(dashboard)/dashboard/questionnaires/page.tsx` guarded by `getCurrentUserServer()` + active staff RBAC (`!isPatientView`), using Vitalis's unified `<VitalisIcon name="activity" size="lg" />` header and **shadcn/ui AI Elements**:

1. **Tab 1 — Triage & Analytics Inbox (`questionnaire_responses`):**
   - **Escalated Queue (`Trace` / `TraceCollapsible`):** Collapsible queue at the top highlighting `ESCALATED` complaints and low-CSAT (`< 60`) responses requiring immediate review.
   - **KPI Strip:** Average CSAT Score (`computed_score`), Escalated Complaints count, Open Doubts/Requests count, and Response Volume by Purpose.
   - **Filter Bar:** `purpose`, `triage_status`, `locale` (`es`/`en`), and date range.
   - **Response Inspector (`Sheet` + `Message`/`Bubble` + `Marker` Checkpoints):** Displays Q&A turns cleanly, decrypts `sensitive_notes_encrypted` & `internal_notes_encrypted` server-side for authorized staff only, advances `triage_status` (triggering `QUESTIONNAIRE_RESOLVED` on resolution), and provides quick actions (**Open Patient Record**, **Create Appointment**, or **Open Care Thread** in Phase 2).
2. **Tab 2 — Questionnaire Template Manager (`questionnaire_templates` — Admin / Clinical Director / Dept Head only):**
   - Create, edit, clone, or toggle `is_published` / `allow_anonymous` per `purpose` and `locale` (`es` / `en`), with live interactive preview using `<UniversalQuestionnaire />`.

---

## 11. Agent Verification Checklist (Vitalis Platform)

Before marking the Questionnaire module complete in `vitalis-platform/`, verify every item:
- [ ] `pnpm exec shadcn add questionnaire` succeeded and `@/components/ui/questionnaire` compiles cleanly under strict TypeScript.
- [ ] Migration `lib/supabase/migrations/YYYYMMDD_universal_questionnaires.sql` casts `upper(p.role::text)` (never `upper(p.role)`), enforces strict patient-only vs. staff-scoped RLS (zero cross-patient visibility), grants explicit table privileges, and executes `notify pgrst, 'reload schema';`.
- [ ] All 4 notification events (`QUESTIONNAIRE_SUBMITTED`, `QUESTIONNAIRE_ESCALATED`, `QUESTIONNAIRE_LOW_CSAT`, `QUESTIONNAIRE_RESOLVED`) are registered via `/add-notification-event` in `lib/notifications/{types,catalog}.ts` with Zero-PHI `allowedParamKeys` and matching EN/ES strings under `Notifications.events`.
- [ ] Sensitive freeform answers and `internal_notes` are encrypted via `lib/security/encryption.ts` and NEVER passed into `dispatchDomainEvent({ params })`.
- [ ] Conditional questions (`evaluateQuestionCondition`) hide/show dynamically and are excluded from `FormData` serialization when hidden or skipped (`QuestionnaireSkip`).
- [ ] `FAQ_TRIAGE` resolves localized `faqAnswer` cards immediately upon completion without requiring staff intervention.
- [ ] `COMPLAINT` and low-score `SATISFACTION` (`< 60`) automatically set `triage_status = 'ESCALATED'` and emit `QUESTIONNAIRE_ESCALATED` / `QUESTIONNAIRE_LOW_CSAT` via `dispatchDomainEvent()`.
- [ ] Resolving an authenticated respondent's inquiry/complaint (`triage_status = 'RESOLVED'`) emits `QUESTIONNAIRE_RESOLVED` to `respondent_user_id`.
- [ ] Unit tests in `lib/questionnaire/__tests__/` cover conditional branching, CSAT scoring/escalation thresholds, and Zero-PHI notification sanitization.
- [ ] `cd vitalis-platform && pnpm typecheck && pnpm test` passes with **0 TypeScript errors** and 100% EN/ES parity (`messages-parity.test.ts`).
