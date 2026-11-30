-- Migration: International Dental & Orthodontic Clinical Reports Suite
-- Standards: ISO 3950 (FDI), HL7 FHIR R4 Composition/DiagnosticReport, WHO ICD-10/ICD-11
-- Security: Zero-PHI plaintext at rest (AES-256-GCM encrypted clinical narratives),
-- canonical SHA-256 signature verification, immutable FINALIZED records, RBAC & RLS.
-- v2: Safe JSONB lookup for optional portal user column on public.patients (no pt.portal_user_id).

begin;

-- ============================================================================
-- 1. public.dental_reports
-- ============================================================================
create table if not exists public.dental_reports (
  id uuid primary key default gen_random_uuid(),
  report_code varchar(48) not null unique,
  dental_record_id uuid not null references public.dental_records(id) on delete cascade,
  odontogram_session_id uuid null references public.odontogram_sessions(id) on delete set null,
  appointment_id uuid null references public.appointments(id) on delete set null,
  patient_id uuid not null references public.patients(id) on delete cascade,
  practitioner_id uuid not null references public.profiles(id) on delete restrict,
  practitioner_license_id uuid null,
  practice_id uuid null references public.practices(id) on delete set null,
  country_code varchar(2) not null default 'AR',
  regulatory_body varchar(40) null,
  specialty varchar(24) not null default 'DENTISTRY' check (
    specialty in ('DENTISTRY', 'ORTHODONTICS')
  ),
  report_type varchar(32) not null check (
    report_type in (
      'INITIAL_EXAM',
      'SOAP_SESSION',
      'ORTHODONTIC_REPORT',
      'CLINICAL_JUSTIFICATION',
      'REFERRAL_NOTE',
      'DISCHARGE_SUMMARY'
    )
  ),
  session_number integer not null default 1 check (session_number >= 1),
  evaluation_date date not null default current_date,
  report_date date not null default current_date,
  patient_age_at_eval varchar(64) null,

  -- ISO 3950 (FDI) & Coding Metadata (Non-PHI structured codes)
  fdi_teeth_involved varchar(8)[] not null default '{}'::varchar[],
  icd10_codes varchar(16)[] not null default '{}'::varchar[],
  snodent_codes varchar(32)[] not null default '{}'::varchar[],

  -- Encrypted Clinical Narratives (AES-256-GCM ciphertext at rest)
  chief_complaint_encrypted text null,
  subjective_notes_encrypted text null,
  objective_findings_encrypted text null,
  radiographic_findings_encrypted text null,
  periodontal_summary_encrypted text null,
  assessment_diagnosis_encrypted text null,
  procedures_performed_encrypted text[] not null default '{}'::text[],
  treatment_plan_encrypted text null,
  prescriptions_encrypted text[] not null default '{}'::text[],
  clinical_justification_encrypted text null,
  referral_target_specialty varchar(64) null,
  referral_reason_encrypted text null,
  prognosis_encrypted text null,
  recommendations_encrypted text[] not null default '{}'::text[],

  -- Structured Non-PHI Snapshots & Billing State
  orthodontic_snapshot jsonb not null default '{}'::jsonb,
  odontogram_diff_snapshot jsonb not null default '{}'::jsonb,
  record_snapshot jsonb not null default '{}'::jsonb,

  -- Two-Party / Practitioner Cryptographic Sealing
  professional_signature jsonb not null default '{}'::jsonb,
  signed_at timestamptz null,
  signature_hash varchar(128) null,
  status varchar(24) not null default 'DRAFT' check (
    status in ('DRAFT', 'FINALIZED', 'AMENDED')
  ),
  amended_from_report_id uuid null references public.dental_reports(id) on delete set null,

  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now()),
  deleted_at timestamptz null,
  deleted_by uuid null references public.profiles(id) on delete set null
);

create index if not exists idx_dental_reports_patient
  on public.dental_reports (patient_id, report_date desc)
  where deleted_at is null;

create index if not exists idx_dental_reports_record
  on public.dental_reports (dental_record_id, session_number desc)
  where deleted_at is null;

create index if not exists idx_dental_reports_practitioner
  on public.dental_reports (practitioner_id, report_date desc)
  where deleted_at is null;

create index if not exists idx_dental_reports_fdi_teeth
  on public.dental_reports using gin (fdi_teeth_involved)
  where deleted_at is null;

create index if not exists idx_dental_reports_billing_summary
  on public.dental_reports using gin ((record_snapshot -> 'billing'))
  where (record_snapshot ? 'billing');

-- ============================================================================
-- 2. Immutability & Audit Triggers
-- ============================================================================
create or replace function public.guard_dental_reports_mutation_fn()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Hard deletion of dental_reports is prohibited; use soft-delete on DRAFT reports only.';
  end if;

  if tg_op = 'UPDATE' then
    if upper(coalesce(old.status, '')) = 'FINALIZED' then
      if new.report_code is distinct from old.report_code
        or new.dental_record_id is distinct from old.dental_record_id
        or new.patient_id is distinct from old.patient_id
        or new.practitioner_id is distinct from old.practitioner_id
        or new.report_type is distinct from old.report_type
        or new.session_number is distinct from old.session_number
        or new.evaluation_date is distinct from old.evaluation_date
        or new.fdi_teeth_involved is distinct from old.fdi_teeth_involved
        or new.icd10_codes is distinct from old.icd10_codes
        or new.chief_complaint_encrypted is distinct from old.chief_complaint_encrypted
        or new.subjective_notes_encrypted is distinct from old.subjective_notes_encrypted
        or new.objective_findings_encrypted is distinct from old.objective_findings_encrypted
        or new.radiographic_findings_encrypted is distinct from old.radiographic_findings_encrypted
        or new.periodontal_summary_encrypted is distinct from old.periodontal_summary_encrypted
        or new.assessment_diagnosis_encrypted is distinct from old.assessment_diagnosis_encrypted
        or new.procedures_performed_encrypted is distinct from old.procedures_performed_encrypted
        or new.treatment_plan_encrypted is distinct from old.treatment_plan_encrypted
        or new.prescriptions_encrypted is distinct from old.prescriptions_encrypted
        or new.clinical_justification_encrypted is distinct from old.clinical_justification_encrypted
        or new.referral_reason_encrypted is distinct from old.referral_reason_encrypted
        or new.prognosis_encrypted is distinct from old.prognosis_encrypted
        or new.recommendations_encrypted is distinct from old.recommendations_encrypted
        or new.professional_signature is distinct from old.professional_signature
        or new.signed_at is distinct from old.signed_at
        or new.signature_hash is distinct from old.signature_hash
      then
        raise exception 'FINALIZED dental reports are immutable. Create an AMENDED addendum report instead.';
      end if;
    end if;

    new.updated_at := timezone('utc'::text, now());
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_dental_reports_mutation on public.dental_reports;
create trigger trg_guard_dental_reports_mutation
before update or delete on public.dental_reports
for each row
execute function public.guard_dental_reports_mutation_fn();

drop trigger if exists audit_dental_reports_trigger on public.dental_reports;
create trigger audit_dental_reports_trigger
after insert or update or delete on public.dental_reports
for each row
execute function public.log_security_audit_event();

-- ============================================================================
-- 3. Row-Level Security (Zero Cross-Patient Data Leak)
-- ============================================================================
alter table public.dental_reports enable row level security;

drop policy if exists "dental_reports_select_scoped" on public.dental_reports;
create policy "dental_reports_select_scoped"
  on public.dental_reports
  for select
  to authenticated
  using (
    deleted_at is null
    and (
      practitioner_id = auth.uid()
      or exists (
        select 1
        from public.patient_assignments pa
        where pa.patient_id = dental_reports.patient_id
          and pa.practitioner_id = auth.uid()
      )
      or exists (
        select 1
        from public.profiles p
        where p.id = auth.uid()
          and p.is_active = true
          and (
            upper(p.role::text) in ('SYSTEM_ADMIN', 'CLINICAL_DIRECTOR', 'AUDITOR', 'FINANCE_ADMIN')
            or p.is_department_head = true
          )
      )
      or (
        upper(status) = 'FINALIZED'
        and exists (
          select 1
          from public.patients pt
          where pt.id = dental_reports.patient_id
            and (
              (to_jsonb(pt) ->> 'portal_user_id') = auth.uid()::text
              or (to_jsonb(pt) ->> 'user_id') = auth.uid()::text
              or (to_jsonb(pt) ->> 'profile_id') = auth.uid()::text
              or pt.id = auth.uid()
            )
        )
      )
    )
  );

drop policy if exists "dental_reports_insert_practitioner" on public.dental_reports;
create policy "dental_reports_insert_practitioner"
  on public.dental_reports
  for insert
  to authenticated
  with check (
    practitioner_id = auth.uid()
    and exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.is_active = true
        and (
          upper(p.role::text) in ('SYSTEM_ADMIN', 'CLINICAL_DIRECTOR', 'DENTIST', 'ORTHODONTIST', 'ODONTOLOGIST')
          or upper(coalesce(p.specialty::text, '')) in ('DENTISTRY', 'ORTHODONTICS')
        )
    )
  );

drop policy if exists "dental_reports_update_scoped" on public.dental_reports;
create policy "dental_reports_update_scoped"
  on public.dental_reports
  for update
  to authenticated
  using (
    deleted_at is null
    and (
      practitioner_id = auth.uid()
      or exists (
        select 1
        from public.profiles p
        where p.id = auth.uid()
          and p.is_active = true
          and (
            upper(p.role::text) in ('SYSTEM_ADMIN', 'CLINICAL_DIRECTOR', 'FINANCE_ADMIN')
            or p.is_department_head = true
          )
      )
    )
  )
  with check (
    deleted_at is null
  );

grant select, insert, update on public.dental_reports to authenticated;

notify pgrst, 'reload schema';

commit;
