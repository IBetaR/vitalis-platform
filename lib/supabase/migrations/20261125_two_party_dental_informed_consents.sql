-- Migration: Two-Party Dental Informed Consents (Native Vitalis E-Consent)
-- 1. Widens identification_number to TEXT for AES-256-GCM encryption at rest.
-- 2. Adds full consent lifecycle, patient/guardian attribution, IP/UA evidence,
--    and pluggable signature_provider support.
-- 3. Adds scoped RLS policies allowing patients to view & respond to their own consents.
-- 4. Adds immutability & state-transition trigger blocking tampering or deletion.

begin;

-- 1. Fix varchar(60) overflow for AES-256-GCM encrypted identification_number
alter table public.dental_informed_consents
  alter column identification_number type text;

-- 2. Add two-party lifecycle & legal evidence columns
alter table public.dental_informed_consents
  add column if not exists status text not null default 'PENDING_PATIENT_SIGNATURE',
  add column if not exists signature_provider text not null default 'NATIVE_VITALIS',
  add column if not exists verification_method text null,
  add column if not exists signer_role text not null default 'PATIENT',
  add column if not exists guardian_name text null,
  add column if not exists guardian_identification_number text null,
  add column if not exists guardian_relationship text null,
  add column if not exists practitioner_signed_at timestamp with time zone null,
  add column if not exists practitioner_signature_hash text null,
  add column if not exists patient_signer_user_id uuid null references auth.users (id) on delete set null,
  add column if not exists patient_typed_name text null,
  add column if not exists patient_ip_address text null,
  add column if not exists patient_user_agent text null,
  add column if not exists patient_decision_note text null,
  add column if not exists revoked_at timestamp with time zone null,
  add column if not exists revocation_reason text null,
  add column if not exists expires_at timestamp with time zone null,
  add column if not exists updated_at timestamp with time zone not null default now();

-- 3. Backfill pre-existing consent rows cleanly
update public.dental_informed_consents
set
  status = case
    when give_consent = true and signature_hash is not null then 'SIGNED'
    when give_consent = false and signed_at is null and signature_hash is null then 'PENDING_PATIENT_SIGNATURE'
    else 'DECLINED'
  end,
  practitioner_signed_at = coalesce(practitioner_signed_at, signed_at, created_at),
  verification_method = case
    when give_consent = true and verification_method is null then 'CHAIRSIDE_KIOSK'
    else verification_method
  end
where practitioner_signed_at is null;

-- 4. Add CHECK constraints (idempotent)
alter table public.dental_informed_consents
  drop constraint if exists dental_informed_consents_status_check,
  add constraint dental_informed_consents_status_check check (
    status = any (
      array[
        'DRAFT'::text,
        'PENDING_PATIENT_SIGNATURE'::text,
        'SIGNED'::text,
        'DECLINED'::text,
        'REVOKED'::text,
        'EXPIRED'::text
      ]
    )
  );

alter table public.dental_informed_consents
  drop constraint if exists dental_informed_consents_signature_provider_check,
  add constraint dental_informed_consents_signature_provider_check check (
    signature_provider = any (
      array[
        'NATIVE_VITALIS'::text,
        'DOCUMENSO'::text,
        'DOCUSIGN'::text,
        'ZAPSIGN'::text
      ]
    )
  );

alter table public.dental_informed_consents
  drop constraint if exists dental_informed_consents_verification_method_check,
  add constraint dental_informed_consents_verification_method_check check (
    verification_method is null
    or verification_method = any (
      array[
        'PORTAL_SESSION'::text,
        'CHAIRSIDE_KIOSK'::text,
        'MAGIC_LINK_OTP'::text,
        'LEGAL_GUARDIAN'::text
      ]
    )
  );

alter table public.dental_informed_consents
  drop constraint if exists dental_informed_consents_signer_role_check,
  add constraint dental_informed_consents_signer_role_check check (
    signer_role = any (array['PATIENT'::text, 'LEGAL_GUARDIAN'::text])
  );

-- 5. Indexes for patient portal & status queries
create index if not exists idx_dental_consents_patient_status
  on public.dental_informed_consents using btree (patient_id, status, created_at desc);

create index if not exists idx_dental_consents_patient_signer
  on public.dental_informed_consents using btree (patient_signer_user_id)
  where patient_signer_user_id is not null;

-- 6. RLS Helpers & Policies
alter table public.dental_informed_consents enable row level security;

create or replace function public.is_dental_consent_patient_owner(
  p_patient_id uuid,
  p_uid uuid
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.patients p
    where p.id = p_patient_id
      and p.user_id = p_uid
      and p.deleted_at is null
  );
$$;

create or replace function public.can_read_dental_consent(
  p_patient_id uuid,
  p_practitioner_id uuid,
  p_uid uuid
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    p_practitioner_id = p_uid
    or public.is_dental_consent_patient_owner(p_patient_id, p_uid)
    or exists (
      select 1
      from public.profiles pr
      where pr.id = p_uid
        and pr.is_active = true
        and (
          pr.role in ('SYSTEM_ADMIN', 'CLINICAL_DIRECTOR', 'AUDITOR')
          or pr.is_department_head = true
        )
    )
    or exists (
      select 1
      from public.patient_assignments pa
      join public.profiles pr on pr.id = pa.practitioner_id
      where pa.patient_id = p_patient_id
        and pa.practitioner_id = p_uid
        and pr.is_active = true
    );
$$;

create or replace function public.can_issue_dental_consent(
  p_patient_id uuid,
  p_practitioner_id uuid,
  p_uid uuid
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles pr
    where pr.id = p_uid
      and pr.is_active = true
      and (
        pr.role in ('SYSTEM_ADMIN', 'CLINICAL_DIRECTOR')
        or pr.is_department_head = true
        or (
          p_practitioner_id = p_uid
          and (
            pr.role in ('DENTIST', 'ORTHODONTIST', 'ODONTOLOGIST')
            or upper(coalesce(pr.specialty, '')) in ('DENTISTRY', 'ORTHODONTICS', 'ODONTOLOGY')
            or exists (
              select 1
              from public.practitioner_specialties ps
              where ps.practitioner_id = p_uid
                and upper(ps.specialty::text) in ('DENTISTRY', 'ORTHODONTICS', 'ODONTOLOGY')
            )
          )
          and exists (
            select 1
            from public.patient_assignments pa
            where pa.patient_id = p_patient_id
              and pa.practitioner_id = p_uid
          )
        )
      )
  );
$$;

drop policy if exists "dental_consents_select_scoped" on public.dental_informed_consents;
create policy "dental_consents_select_scoped"
on public.dental_informed_consents
for select
to authenticated
using (
  public.can_read_dental_consent(patient_id, practitioner_id, auth.uid())
);

drop policy if exists "dental_consents_insert_scoped" on public.dental_informed_consents;
create policy "dental_consents_insert_scoped"
on public.dental_informed_consents
for insert
to authenticated
with check (
  public.can_issue_dental_consent(patient_id, practitioner_id, auth.uid())
);

drop policy if exists "dental_consents_update_scoped" on public.dental_informed_consents;
create policy "dental_consents_update_scoped"
on public.dental_informed_consents
for update
to authenticated
using (
  public.is_dental_consent_patient_owner(patient_id, auth.uid())
  or public.can_issue_dental_consent(patient_id, practitioner_id, auth.uid())
)
with check (
  public.is_dental_consent_patient_owner(patient_id, auth.uid())
  or public.can_issue_dental_consent(patient_id, practitioner_id, auth.uid())
);

-- 7. Immutability & state-transition guard trigger
create or replace function public.enforce_dental_consent_immutability()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
begin
  if tg_op = 'DELETE' then
    if auth.uid() is not null then
      raise exception 'CONSENT_DELETE_FORBIDDEN'
        using detail = 'Informed consent records are immutable legal documents and cannot be deleted.';
    end if;
    return old;
  end if;

  if auth.uid() is null then
    return new;
  end if;

  -- Clinical & issuer fields are strictly immutable after creation
  if new.dental_record_id is distinct from old.dental_record_id
     or new.patient_id is distinct from old.patient_id
     or new.practitioner_id is distinct from old.practitioner_id
     or new.treatment_place is distinct from old.treatment_place
     or new.patient_name is distinct from old.patient_name
     or new.identification_number is distinct from old.identification_number
     or new.medical_staff_name is distinct from old.medical_staff_name
     or new.medical_staff_license_code is distinct from old.medical_staff_license_code
     or new.consent_main_content is distinct from old.consent_main_content
     or new.recommendations is distinct from old.recommendations
     or new.indications is distinct from old.indications
     or new.observations is distinct from old.observations
     or new.still_on_treatment is distinct from old.still_on_treatment
     or new.treatment_abandonment is distinct from old.treatment_abandonment
     or new.consent_final_content is distinct from old.consent_final_content
     or new.practitioner_signed_at is distinct from old.practitioner_signed_at
     or new.practitioner_signature_hash is distinct from old.practitioner_signature_hash
  then
    raise exception 'CONSENT_CONTENT_IMMUTABLE'
      using detail = 'Issued consent clinical terms and practitioner attestation cannot be altered.';
  end if;

  -- Enforce valid lifecycle transitions
  if old.status in ('DECLINED', 'REVOKED', 'EXPIRED') then
    raise exception 'CONSENT_TERMINAL_STATE'
      using detail = 'Consent in terminal state cannot be modified.';
  end if;

  if old.status = 'SIGNED' then
    if new.status <> 'REVOKED' then
      raise exception 'CONSENT_SIGNED_IMMUTABLE'
        using detail = 'A signed consent can only transition to REVOKED.';
    end if;
    if new.signed_at is distinct from old.signed_at
       or new.signature_hash is distinct from old.signature_hash
       or new.give_consent is distinct from old.give_consent
       or new.patient_signer_user_id is distinct from old.patient_signer_user_id
    then
      raise exception 'CONSENT_SIGNATURE_IMMUTABLE'
        using detail = 'Original signature evidence cannot be overwritten during revocation.';
    end if;
  end if;

  if old.status = 'PENDING_PATIENT_SIGNATURE'
     and new.status not in ('SIGNED', 'DECLINED', 'EXPIRED')
  then
    raise exception 'CONSENT_INVALID_TRANSITION'
      using detail = 'Pending consent can only transition to SIGNED, DECLINED, or EXPIRED.';
  end if;

  -- Patients/client viewers may only respond to their own consents
  select upper(role::text) into v_role
  from public.profiles
  where id = auth.uid();

  if v_role in ('PATIENT', 'CLIENT_VIEWER') then
    if not public.is_dental_consent_patient_owner(old.patient_id, auth.uid()) then
      raise exception 'CONSENT_PATIENT_OWNERSHIP_REQUIRED';
    end if;
    if new.status = 'EXPIRED' then
      raise exception 'CONSENT_INVALID_PATIENT_TRANSITION';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_enforce_dental_consent_immutability on public.dental_informed_consents;
create trigger trg_enforce_dental_consent_immutability
before update or delete on public.dental_informed_consents
for each row
execute function public.enforce_dental_consent_immutability();

commit;
