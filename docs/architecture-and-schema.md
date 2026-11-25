# Architecture & Database Schema

## 1. System Architecture

```mermaid
flowchart TD
  Browser["Browser / Client Components"]
  Proxy["proxy.ts -> lib/supabase/middleware.ts"]
  RSC["Next.js App Router (Server Components)"]
  Actions["Server Actions (app/actions/*)"]
  Loaders["Server Data Loaders (lib/api/*)"]
  Guard["RBAC & Audit Guard (lib/auth/*)"]
  Security["AES-256-GCM & SHA-256 (lib/security/*)"]
  SB["Supabase SSR / Admin Clients (lib/supabase/*)"]
  DB["Supabase PostgreSQL 17 (Tables + RPCs + RLS + Triggers)"]

  Browser -->|"Page requests"| Proxy
  Proxy -->|"Session refresh & auth redirect"| RSC
  Browser -->|"Mutations"| Actions
  RSC --> Loaders
  RSC --> Actions
  Loaders --> Guard
  Loaders --> Security
  Loaders --> SB
  Actions --> Guard
  Actions --> Security
  Actions --> SB
  SB --> DB
```

---

## 2. Project Structure

```text
vitalis-platform/
├── proxy.ts                      # Next.js 16 request proxy (session refresh & public route allowlist)
├── app/
│   ├── (auth)/                   # /login, /forgot-password
│   ├── (dashboard)/              # Authenticated shell (AppSidebar + AppHeader)
│   │   └── dashboard/
│   │       ├── page.tsx          # Role/specialty router: PatientPortal | Psychology | Specialist | Admin
│   │       ├── appointments/     # Multi-role schedule workspace
│   │       ├── clients/          # B2B partner organizations & batch billing
│   │       ├── invoices/         # Invoices & transactions ledger
│   │       ├── patients/         # Patient directory, [id] workspace, [id]/psychology suite
│   │       ├── records/[id]/     # Clinical record detail & report viewer
│   │       └── users/            # User management & [id] practitioner credentials
│   ├── profile-selector/         # Role capability preview
│   └── actions/                  # 15 Server Action modules (mutations & scoped queries)
├── components/
│   ├── appointments/             # Schedule table, filters, unified appointment dialog
│   ├── auth/                     # Login & recovery forms + side panels
│   ├── clinical/                 # Clinical record dialog, payment dialog, specialty metadata views
│   ├── dashboard/                # Role dashboards, KPI stats grid, PatientPortal + PatientConsentsPanel
│   ├── dental/                   # FDI SVG odontogram, orthodontic workup, session comparator, consents/quotes
│   ├── landing/                  # Public marketing landing sections
│   ├── layout/                   # Sidebar, header, mobile nav, user menu, language switcher
│   ├── partners/                 # B2B partner table & dialog
│   ├── patients/                 # Patient directory, create/edit dialog, workspace tabs
│   ├── practitioners/            # Practitioner license manager
│   ├── psychology/               # Psychology longitudinal workspace & F.P.V. report editor
│   ├── ui/                       # shadcn/ui + Radix primitives
│   └── users/                    # User directory, table & multi-specialty form dialog
├── lib/
│   ├── api/                      # Server-only data loaders (*-server.ts, psychology.ts, users.ts, request-ip.ts)
│   ├── auth/                     # permissions.ts, server-guard.ts, __tests__/
│   ├── constants/                # navigation.ts, user-roles.ts, regulatory-registries.ts
│   ├── dental/                   # odontogram-palette.ts
│   ├── financial/                # analytics.ts, tax-compliance.ts
│   ├── i18n/                     # Cookie-based next-intl config (en / es)
│   ├── schemas/                  # Zod v4 schemas (appointments, auth, clinical, dental, license, patient, psychology, user)
│   ├── security/                 # encryption.ts, clinical-hydrator.ts, document-signature.ts, dental-consent-crypto.ts, __tests__/
│   ├── supabase/                 # server.ts, client.ts, admin.ts, middleware.ts, migrations/
│   └── types/                    # Domain TypeScript DTOs & unions
├── messages/                     # en.json & es.json (cookie locale, 100% key parity)
├── scripts/                      # generate-version.js, run-migration.js
└── supabase/                     # Supabase CLI config (config.toml)
```

---

## 3. Server Actions & Data Loaders

| Domain                         | Server Actions (`app/actions/`)                                                             | Server Loaders (`lib/api/`)                                                 |
| :----------------------------- | :-------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------- |
| **Auth & Users**         | `users.ts` (`createUserAction`, `updateUserAction`, `toggleUserStatusAction`)         | `auth-server.ts`, `auth.ts`, `users.ts`                                 |
| **Licenses**             | `practitioner-licenses.ts` (CRUD, verify, soft/hard delete)                                 | `practitioner-licenses.ts`                                                  |
| **Patients & Portal**    | `patients.ts`, `patient-profile.ts`                                                       | `patients-server.ts`, `patient-portal-server.ts`, `dashboard-server.ts` |
| **Appointments**         | `appointments.ts` (CRUD, soft delete, dental session link)                                  | `appointments-server.ts`                                                    |
| **Clinical Records**     | `clinical-records.ts` (`upsertClinicalRecordAction`)                                      | `clinical-records-server.ts`                                                |
| **Psychology Suite**     | `psychology.ts` (`upsertPsychologyRecordAction`, `createPsychologyReportAction`)        | `psychology.ts`                                                             |
| **Dental & Consents**    | `dental-records.ts`, `dental-odontogram.ts`, `dental-consents.ts`, `dental-quotes.ts` | *(loaded via dental actions)*                                               |
| **Financial & Partners** | `financial.ts`, `financial-profile.ts`, `invoices-ledger.ts`, `partners.ts`           | `partners-server.ts`                                                        |

---

## 4. Database Schema (PostgreSQL 17 / Supabase)

### 4.1 Core, Governance & Scheduling Tables

| Table                        | Key Columns & Relationships                                                                                                                                                                                                                                                   | Soft Delete    |
| :--------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------- |
| `profiles`                 | `id` (FK `auth.users`), `full_name`, `email` (UNIQUE), `phone`, `role` (`user_role`), `specialty`, `is_department_head`, `is_active`                                                                                                                      | `is_active`  |
| `practitioner_specialties` | `practitioner_id` (FK `profiles`), `specialty`, `license_number`                                                                                                                                                                                                      | No             |
| `practitioner_licenses`    | `practitioner_id`, `credential_type`, `credential_code`, `issuing_body`, `jurisdiction`, `scope`, `status`, `verification_url`, `document_url`, `verified_at`, `verified_by`                                                                            | `deleted_at` |
| `partner_organizations`    | `name`, `entity_type`, `tax_id`, `contact_email`, `contact_phone`, `billing_address`, `is_active`                                                                                                                                                               | `is_active`  |
| `patients`                 | `full_name`, `document_type`, `document_number` (UNIQUE), `tax_id`, `email`, `phone`, `date_of_birth`, `emergency_contact_*`, `specialty`, `status`, `user_id` (FK `auth.users`), `partner_id` (FK `partner_organizations`), `affiliation_code` | `deleted_at` |
| `patient_assignments`      | `patient_id` (FK `patients`), `practitioner_id` (FK `profiles`), `specialty`, `assigned_at`                                                                                                                                                                       | No             |
| `appointments`             | `patient_id`, `practitioner_id`, `service_type`, `status`, `scheduled_at`, `price`, `currency`, `is_paid`, `paid_at`, `partner_id`, `dental_record_id`, `psychology_record_id`, `focus_teeth integer[]`                                             | `deleted_at` |
| `clinical_records`         | `patient_id`, `practitioner_id`, `specialty`, `service_type`, `session_number`, encrypted `diagnosis`/`diagnosis_summary`/`clinical_notes`, `metadata`/`custom_metadata`, `price`, `currency`, `is_paid`, `partner_id`, `appointment_id`        | `deleted_at` |
| `security_audit_logs`      | `actor_id`, `action_type text`, `target_table`, `target_record_id`, `ip_address`, `metadata jsonb`, `created_at`                                                                                                                                                | Immutable      |

### 4.2 Psychology Suite Tables

| Table                  | Key Columns & Relationships                                                                                                                                                                                                                                                                                                                                                                                                   |
| :--------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `psychology_records` | Longitudinal patient file: `record_code`, `patient_id`, `practitioner_id`, `specialty` (`PSYCHOLOGY`/`NEURODEVELOPMENT`/`PSYCHIATRY`), `country_code`, `regulatory_body`, encrypted `motive_of_consultation`/`background_summary`/`treatment_plan`/`treatment_goals`/`current_diagnosis`/`secondary_diagnoses`, `status`, `deleted_at`.                                                     |
| `psychology_reports` | Per-session/evaluation reports: `report_code`, `psychology_record_id`, `appointment_id`, `patient_id`, `practitioner_id`, `practitioner_license_id`, `report_type`, `evaluation_date`, `report_date`, `patient_age_at_eval`, encrypted clinical sections & maps, `professional_signature jsonb`, `signed_at`, canonical SHA-256 `signature_hash`, `status` (`DRAFT`/`FINALIZED`/`AMENDED`). |

### 4.3 Dental & Orthodontics Suite Tables

| Table                            | Relationship & Purpose                                                                                                                                                                                                                                              |
| :------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `dental_records`               | Master expedient (`record_code` varchar(40), `record_identifier` varchar(80), `specialty` `DENTISTRY`/`ORTHODONTICS`, encrypted `background_summary`/`treatment_plan`/`prognosis`, `techniques[]`, `equipments[]`, `status`, `deleted_at`). |
| `dental_facial_analyses`       | 1:1 facial evaluation (10 `CHECK`-constrained enums + `notes`).                                                                                                                                                                                                 |
| `dental_functional_analyses`   | 1:1 myofunctional evaluation (9 `CHECK`-constrained enums + `notes`).                                                                                                                                                                                           |
| `dental_ricketts_cephalograms` | 1:1 Ricketts 13-measurement norm/actual cephalometrics.                                                                                                                                                                                                             |
| `dental_mcnamara_analyses`     | 1:1 McNamara skeletal measurements & `compose_rules`.                                                                                                                                                                                                             |
| `dental_facial_types`          | 1:1 biotype (`VERT*`/`DOLIC*`) + stored generated `total_discrepancy`.                                                                                                                                                                                        |
| `dental_vto_plannings`         | 1:1 VTO & 10-item APO space planning (`apo_items jsonb`, `apo_total`/`apo_net`/`apo_hemiarch`).                                                                                                                                                             |
| `dental_informed_consents`     | 1:N two-party digital consents (`status`, `signature_provider`, `verification_method`, `signer_role`, encrypted PHI/guardian/revocation fields, `practitioner_signature_hash`, `signature_hash`, `patient_ip_address`, `patient_user_agent`).       |
| `dental_conditions`            | Bilingual finding catalog (`code`, `name_en`, `name_es`, `category`, `color_hex`, `applies_to_surface`).                                                                                                                                                |
| `dental_procedure_tariffs`     | Regional CDT/local tariff catalog (`country_code` `AR`/`BR`/`CO`/`VE`/`US`, `unit_price`, `unit_cost`, `currency`).                                                                                                                               |
| `odontogram_sessions`          | Immutable session snapshots (1:1 `clinical_record_id`, linked to `dental_record_id` & `appointment_id`, `dentition_type`).                                                                                                                                  |
| `odontogram_entries`           | Per-tooth findings (`tooth_fdi` 11–85, `surface`, `condition_id`, `status`, unique per session/tooth/surface/condition).                                                                                                                                   |
| `dental_treatment_quotes`      | Multi-item treatment budgets (`gross_amount`, `partner_coverage_amount`, `patient_copay_amount`, `estimated_cost_amount`).                                                                                                                                  |
| `dental_treatment_quote_items` | Quote lines (`procedure_code`, `tooth_fdi`, `surface`, `quantity`, `unit_price`, `coverage_pct`, `line_*`, `settled_transaction_id`).                                                                                                               |

### 4.4 Financial Tables

| Table                      | Purpose                                                                                                                                                                                                                                                                                 |
| :------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `financial_ledgers`      | Per-practitioner multi-currency balance (`owner_id`, `balance_amount`, `currency`).                                                                                                                                                                                               |
| `financial_transactions` | Idempotent settlement ledger (`reference_id` UNIQUE, partial UNIQUE `external_gateway_id`, `service_type`, `amount`, `currency`, `status`, `payment_status`, `payment_method`, `invoice_id`, `is_corporate_billing`, `billed_to_partner_id`, `metadata jsonb`). |
| `invoices`               | Fiscal invoices (`invoice_number` UNIQUE, `scope`, `status`, partial UNIQUE `source_transaction_id`, `line_items jsonb`, `country_code`, `tax_name`, `tax_rate`, `subtotal_amount`, `tax_amount`, `total_amount`, `compliance_snapshot jsonb`).                 |

### 4.5 PostgreSQL RPCs & Key Triggers

- **RPCs:** `set_audit_client_ip(p_ip)`, `record_security_audit_event(...)`, `soft_delete_record(...)`, `generate_partner_invoice_atomic(p_partner_id, p_due_date)`.
- **Triggers:**
  - `trg_check_appointment_overlap` & `trg_enforce_patient_appointment_update_guard` on `appointments`
  - `trg_enforce_dental_consent_immutability` on `dental_informed_consents`
  - `validate_dental_record_specialty_trigger` & `audit_dental_records_trigger` on `dental_records`
  - `audit_odontogram_sessions_trigger` on `odontogram_sessions`
  - `trg_sync_financial_ledger_on_payment` & `trg_auto_generate_invoice_on_payment` on `financial_transactions`

---

## 5. Migrations, Internationalization & Testing

### 5.1 SQL Migrations

- Stored in `lib/supabase/migrations/` (and optionally `supabase/migrations/` for Supabase CLI `db:push`).
- Apply via `pnpm db:migrate <file.sql>` (`scripts/run-migration.js`, using `DATABASE_URL` from `.env.local` or `--local` for Docker Supabase).

### 5.2 Internationalization (`next-intl`)

- **Resolution:** Cookie-based locale (`locale` cookie, default `"en"`, supported `LOCALES = ["en", "es"]`) configured in `lib/i18n/config.ts` and `lib/i18n/request.ts`, wired via `next.config.ts`.
- **Bundle Isolation:** `app/layout.tsx` loads and serializes **only the active locale's JSON** (`messages/en.json` or `messages/es.json`) into `<NextIntlClientProvider>`. `components/layout/language-switcher.tsx` updates the `locale` cookie and calls `router.refresh()` without altering URL paths.
- **Usage:**
  - Client Components use `useTranslations("<Namespace>")` and `useLocale()` (for locale-aware `Intl.DateTimeFormat` / numbers).
  - Server Components, Server Actions, and `generateMetadata()` use `getTranslations("<Namespace>")`.
  - Keep database/API tokens language-agnostic (`SIGNED`, `PENDING_PATIENT_SIGNATURE`, `DENTISTRY`, `USD`) and translate them only via `messages/*.json`.
- **Adding a New Language (e.g., `pt` for Brazil):** Add `"pt"` to `LOCALES` in `lib/i18n/config.ts`, add `messages/pt.json` matching `en.json` keys, and add the label under `LanguageSwitcher` — `pnpm test` automatically validates full key and ICU placeholder parity.

### 5.3 Automated Tests (Vitest 5)

- `lib/auth/__tests__/permissions.test.ts` — RBAC, specialty clusters, department-head elevation, assistant isolation.
- `lib/auth/__tests__/platform-critical-flows.test.ts` — Admin boundaries, licenses, audit resilience, billing/invoices, appointments overlap & patient ownership.
- `lib/security/__tests__/encryption.test.ts` — AES-256-GCM key validation, idempotency, tamper detection, nullable helpers.
- `lib/security/__tests__/clinical-hydrator.test.ts` — Row & nested metadata decryption and immutability.
- `lib/security/__tests__/document-signature.test.ts` — Canonical SHA-256 hashing, JSONB round-trip parity, constant-time `timingSafeEqual` verification.
- `lib/security/__tests__/signed-actions.test.ts` — End-to-end two-party dental E-Consent (issue, impersonation block, sign, revoke, chairside guardian) and finalized psychology report signing.
- `lib/i18n/__tests__/messages-parity.test.ts` — Enforces 100% key parity, non-blank values, and matching ICU `{variable}` placeholders across all locales in `messages/*.json`.
