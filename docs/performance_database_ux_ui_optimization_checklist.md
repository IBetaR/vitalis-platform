# Vitalis Platform — Database, Indexing, Caching & UX/UI Optimization Checklist

> **Objective:** Eliminate 1.4s–2.7s round-trip bottlenecks across `/dashboard`, `/dashboard/patients/[id]`, and the Dental/Orthodontics & Psychology clinical suites by optimizing PostgreSQL indexes, RLS evaluation, Server Action batching, caching layers, and perceived UI latency.

---

## 1. Database Health & Schema Verification Checks

Run these checks in the **Supabase SQL Editor** to confirm all recent migrations, triggers, and RPCs are live and healthy.

- [ ] **Verify `public.record_security_audit_event` RPC signature & permissions**
  - Confirm `20261129_record_security_audit_event_rpc-v2.sql` is applied and PostgREST schema cache is reloaded (`notify pgrst, 'reload schema'`).
  - Test query:
    ```sql
    select proname, pg_get_function_arguments(oid)
    from pg_proc
    where proname = 'record_security_audit_event';
    ```
- [ ] **Verify `public.dental_reports` & `public.dental_informed_consents` tables, triggers & RLS**
  - Confirm `trg_guard_dental_reports_mutation`, `audit_dental_reports_trigger`, and `trg_enforce_dental_consent_immutability` are enabled (`tgenabled = 'O'`).
  - Confirm zero `pt.portal_user_id` column errors remain in RLS policies.
- [ ] **Check `public.service_type` enum alignment**
  - Verify that `'ODONTOLOGY'` and `'ORTHODONTICS'` exist in `public.service_type` (or match the values passed to `processServiceCompletionAction`).
    ```sql
    select unnest(enum_range(null::public.service_type));
    ```
- [ ] **Inspect `pg_stat_statements` for slow queries (> 100ms mean execution)**
  ```sql
  select
    calls,
    round(mean_exec_time::numeric, 2) as mean_ms,
    round(total_exec_time::numeric, 2) as total_ms,
    rows,
    left(query, 140) as query_snippet
  from pg_stat_statements
  where query not ilike '%pg_stat_statements%'
  order by mean_exec_time desc
  limit 25;
  ```
- [ ] **Check table bloat & sequential scans on high-traffic clinical tables**
  ```sql
  select
    relname as table_name,
    seq_scan,
    idx_scan,
    n_live_tup as live_rows,
    n_dead_tup as dead_rows
  from pg_stat_user_tables
  where schemaname = 'public'
  order by seq_scan desc;
  ```

---

## 2. PostgreSQL Indexing & RLS Optimization

Every RLS policy runs per queried row. Correlated `EXISTS` subqueries without composite indexes multiply latency on every `SELECT` and `INSERT`.

### High-Priority Composite & Partial Indexes to Add/Verify

- [ ] **Care-Team & Patient Assignment Lookups (`patient_assignments`)**
  - Used inside nearly every clinical RLS policy (`dental_reports`, `dental_informed_consents`, `psychology_reports`, `patients`).

  ```sql
  create index if not exists idx_patient_assignments_patient_practitioner
    on public.patient_assignments (patient_id, practitioner_id);

  create index if not exists idx_patient_assignments_practitioner_patient
    on public.patient_assignments (practitioner_id, patient_id);
  ```
- [ ] **Active Profile & Role Lookups (`profiles`)**
  - Used in `requireActiveActor()`, `proxy.ts`, and RLS role checks.

  ```sql
  create index if not exists idx_profiles_id_active_role
    on public.profiles (id, is_active, role, specialty);
  ```
- [ ] **Patient Portal User & Soft-Delete Lookups (`patients`)**
  ```sql
  create index if not exists idx_patients_active_id
    on public.patients (id)
    where deleted_at is null;

  create index if not exists idx_patients_user_id_active
    on public.patients (user_id)
    where deleted_at is null and user_id is not null;
  ```
- [ ] **Dental Expedients & Odontogram Sessions (`dental_records`, `odontogram_sessions`, `odontogram_entries`)**
  ```sql
  create index if not exists idx_dental_records_patient_active
    on public.dental_records (patient_id, updated_at desc)
    where deleted_at is null;

  create index if not exists idx_odontogram_sessions_patient_recorded
    on public.odontogram_sessions (patient_id, recorded_at desc);

  create index if not exists idx_odontogram_sessions_record_session
    on public.odontogram_sessions (dental_record_id, session_number desc);

  create index if not exists idx_odontogram_entries_session
    on public.odontogram_entries (session_id, tooth_fdi);
  ```
- [ ] **Dental Quotes, Consents & Catalogs**
  ```sql
  create index if not exists idx_dental_quotes_patient_created
    on public.dental_treatment_quotes (patient_id, created_at desc);

  create index if not exists idx_dental_conditions_active
    on public.dental_conditions (is_active, category, code)
    where is_active = true;

  create index if not exists idx_dental_tariffs_country_active
    on public.dental_procedure_tariffs (country_code, is_active, category)
    where is_active = true;
  ```
- [ ] **Appointments & Practitioner Licenses**
  ```sql
  create index if not exists idx_appointments_patient_scheduled
    on public.appointments (patient_id, scheduled_at desc)
    where deleted_at is null;

  create index if not exists idx_practitioner_licenses_practitioner_status
    on public.practitioner_licenses (practitioner_id, status);
  ```

### RLS Policy Optimization Checks

- [ ] **Wrap `auth.uid()` in `(select auth.uid())` inside RLS policies**
  - PostgreSQL evaluates `(select auth.uid())` once per statement (`InitPlan`) instead of re-invoking the function per row.
- [ ] **Create a `SECURITY DEFINER` helper function for executive/clinical access**
  - Replace repeated `EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND ...)` subqueries across RLS policies with a `STABLE` helper function `public.is_executive_or_clinical_director()` so Postgres caches the boolean result within the transaction.

---

## 3. Backend / Server Action & Network Round-Trip Optimization

Currently, opening `/dashboard/patients/[id]` triggers **8–9 separate `POST` Server Actions** (and repeats them on re-renders), each paying ~250–650ms in `proxy.ts` + remote network RTT (~150–300ms from Argentina to Supabase) + `auth.getUser()`.

- [ ] **Consolidate `OdontologyView` initial load into 1 composite Server Action**
  - Create `getOdontologySuiteBootstrapAction(patientId, practiceId?)` that validates `requireActiveActor()` **once** and runs `Promise.all([...])` on the server for:
    - `dental_records` + `dental_informed_consents`
    - `odontogram_sessions` + `odontogram_entries`
    - `dental_treatment_quotes`
    - `dental_conditions` + `dental_procedure_tariffs`
    - `patient` identification & billing partners
    - `practice` context & `appointments`
    - `practitioner_licenses`
  - **Expected impact:** Cuts 9 `POST` round-trips (~14s cumulative) down to **1 `POST` (~1.2s–1.6s)**.
- [ ] **Eliminate duplicate `useEffect` / `hydrateSuite` fetches**
  - Audit `OdontologyView` `useEffect` dependencies (`patientId`, `appointmentId`, `practitionerLicenseCode`, `applySuitePayload`, `loadPatientAppointments`) to ensure initial hydration fires **once** on mount instead of 2–3 times.
  - Only call `getLicensesByPractitionerServer` when `practitionerLicenseCode` is empty **and** a `dental_record` exists.
- [ ] **Optimize `proxy.ts` & `requireActiveActor()` auth overhead**
  - Verify whether `proxy.ts` calls `supabase.auth.getUser()` on every Server Action `POST` when the session JWT was already validated milliseconds earlier.
  - Ensure Supabase connection pooling (Supavisor Transaction/Session Pooler) is used for server-side database connections where applicable.
- [ ] **Select explicit columns instead of `select("*")` on wide tables**
  - Avoid fetching large JSONB snapshots (`orthodontic_snapshot`, `odontogram_diff_snapshot`, `record_snapshot`) in list views (`listPatientDentalReportsAction`, `/dashboard/reports`) until a specific report is opened.

---

## 4. Caching Strategy (Server, Catalogs & Client)

- [ ] **Cache static/semi-static clinical catalogs (`unstable_cache` / `use cache`)**
  - `dental_conditions`, `dental_procedure_tariffs`, and active `partners` rarely change during a clinical shift.
  - Cache them with `revalidate: 3600` (1 hour) and tag them (`dental-catalogs`, `billing-partners`) so admin updates invalidate them immediately via `revalidateTag()`.
- [ ] **Cache practitioner credentials (`practitioner-licenses:{practitionerId}`)**
  - Cache `getLicensesByPractitionerServer(practitionerId)` with a per-practitioner cache tag (`practitioner-licenses:${id}`, `revalidate: 1800`) and revalidate on license update.
- [ ] **Implement optimistic UI & local SWR/cache for tab switching**
  - Keep loaded `sessions`, `quotes`, and `consents` in state/cache so switching between the 5 tabs in `OdontologyView` is **0ms (instant)** without re-fetching.
- [ ] **Targeted revalidation (`revalidatePath` / `revalidateTag`)**
  - Ensure mutations (`createDentalReportAction`, `saveDentalSessionAction`, `signDentalInformedConsentAction`) only revalidate the specific patient path and `/dashboard/reports`, avoiding full layout tree reloads where unnecessary.

---

## 5. UX / UI Responsiveness & Perceived Performance Improvements

- [ ] **Instant Modal Opening (Zero Blocking Network Calls Before Opening)**
  - In `OdontologyView`, open `DentalReportFormDialog` **immediately** on click (`0ms` delay) without awaiting `handleEnsureRecord()` first; resolve or auto-create the `dental_record` inside the submit transition if `record?.id` is not yet created.
- [ ] **Optimistic Updates on Charting, Findings & Session Actions**
  - Apply odontogram tooth/surface findings (`handleApplyFinding`) and line-item edits locally in `0ms` with subtle visual confirmation (`savePulse`), only hitting the server on explicit **Save Session**.
- [ ] **Non-Blocking Streaming & Suspense Boundaries**
  - Stream the patient header & clinical context strip immediately in `/dashboard/patients/[id]` while `OdontologyView` / `PsychologyView` data hydrates inside a dedicated `<Suspense>` boundary with layout-matched skeletons.
- [ ] **Button Loading States & Double-Submit Guards**
  - Ensure every async trigger (`Nuevo informe`, `Guardar borrador`, `Firmar y finalizar`, `Save Session`, `Sign Consent`) shows an immediate spinner/disabled state during `isPending` so slow mobile/clinic connections never cause duplicate submissions.
- [ ] **Prefetching Key Routes**
  - Keep `<Link prefetch>` enabled on `/dashboard/reports` and patient list rows so navigating from the Reports Hub into a patient's dental or psychology workspace preloads the route bundle before click.
- [ ] **Latency Telemetry & Slow-Query Alerting**
  - Add lightweight server-side timing logs (`console.warn` when any Server Action exceeds `800ms`) broken down by `authMs` vs. `dbMs` vs. `cryptoMs` so regressions are caught immediately during development.

---

## 6. Quick Verification Rollout Order

1. [ ] **Step 1 (Database):** Run `20261129_record_security_audit_event_rpc-v2.sql` and apply the missing composite indexes in Section 2.
2. [ ] **Step 2 (UX Latency):** Make `Nuevo informe` open `DentalReportFormDialog` immediately without awaiting `handleEnsureRecord()`.
3. [ ] **Step 3 (Network Consolidation):** Merge the 9 `OdontologyView` mount calls into `getOdontologySuiteBootstrapAction`.
4. [ ] **Step 4 (Caching):** Wrap `getDentalCatalogsAction` and `getLicensesByPractitionerServer` in tagged server caches (`revalidate: 3600`).
5. [ ] **Step 5 (Benchmark):** Re-run `/dashboard/patients/[id]` and verify total `POST` count drops from ~9+ down to **1** and page load drops under **800ms–1.2s**.
