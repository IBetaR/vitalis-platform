-- Migration: Appointments RLS scoping, patient confirmation/cancellation guard,
-- and cross-practitioner patient/practitioner overlap detection.

begin;

alter table public.appointments enable row level security;

-- 1. Helper: full read visibility (supervisors + auditors)
create or replace function public.can_read_all_appointments(p_uid uuid)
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
        pr.role in ('SYSTEM_ADMIN', 'CLINICAL_DIRECTOR', 'AUDITOR')
        or pr.is_department_head = true
      )
  );
$$;

-- 2. Helper: full write management (excludes read-only AUDITOR)
create or replace function public.can_manage_all_appointments(p_uid uuid)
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
      )
  );
$$;

-- 3. Helper: checks if actor is the patient/client_viewer owning patient_id
create or replace function public.is_appointment_patient_owner(p_patient_id uuid, p_uid uuid)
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

-- 4. SELECT policy
drop policy if exists "appointments_select_scoped" on public.appointments;
create policy "appointments_select_scoped"
on public.appointments
for select
to authenticated
using (
  deleted_at is null
  and (
    practitioner_id = auth.uid()
    or public.is_appointment_patient_owner(patient_id, auth.uid())
    or public.can_read_all_appointments(auth.uid())
  )
);

-- 5. INSERT policy (supervisors for any patient; practitioners only for their own assigned patients)
drop policy if exists "appointments_insert_scoped" on public.appointments;
create policy "appointments_insert_scoped"
on public.appointments
for insert
to authenticated
with check (
  public.can_manage_all_appointments(auth.uid())
  or (
    practitioner_id = auth.uid()
    and (
      exists (
        select 1
        from public.patient_assignments pa
        where pa.patient_id = appointments.patient_id
          and pa.practitioner_id = auth.uid()
      )
      or exists (
        select 1
        from public.patient_specialties ps
        where ps.patient_id = appointments.patient_id
          and ps.practitioner_id = auth.uid()
      )
    )
  )
);

-- 6. UPDATE policy (own practitioner rows, own patient rows, or supervisors)
drop policy if exists "appointments_update_scoped" on public.appointments;
create policy "appointments_update_scoped"
on public.appointments
for update
to authenticated
using (
  deleted_at is null
  and (
    practitioner_id = auth.uid()
    or public.can_manage_all_appointments(auth.uid())
    or public.is_appointment_patient_owner(patient_id, auth.uid())
  )
)
with check (
  practitioner_id = auth.uid()
  or public.can_manage_all_appointments(auth.uid())
  or public.is_appointment_patient_owner(patient_id, auth.uid())
);

-- 7. Trigger: patients / client_viewers may only set status to CONFIRMED or CANCELLED
create or replace function public.enforce_patient_appointment_update_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
begin
  if auth.uid() is null then
    return new;
  end if;

  select upper(role::text) into v_role
  from public.profiles
  where id = auth.uid();

  if v_role in ('PATIENT', 'CLIENT_VIEWER') then
    if upper(coalesce(new.status, '')) not in ('CONFIRMED', 'CANCELLED') then
      raise exception 'PATIENT_INVALID_STATUS_TRANSITION'
        using detail = 'Patients can only confirm or cancel their appointments.';
    end if;

    if new.patient_id is distinct from old.patient_id
       or new.practitioner_id is distinct from old.practitioner_id
       or new.service_type is distinct from old.service_type
       or new.price is distinct from old.price
       or new.currency is distinct from old.currency
       or new.is_paid is distinct from old.is_paid
       or new.scheduled_at is distinct from old.scheduled_at
       or new.deleted_at is not null
    then
      raise exception 'PATIENT_IMMUTABLE_APPOINTMENT_FIELDS'
        using detail = 'Patients cannot modify appointment schedule, pricing, or practitioner.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_patient_appointment_update_guard on public.appointments;
create trigger trg_enforce_patient_appointment_update_guard
before update on public.appointments
for each row
execute function public.enforce_patient_appointment_update_guard();

-- 8. Trigger: prevent overlapping slots for the same patient (across all practitioners)
--    and for the same practitioner (across all patients) within a 60-minute window.
create or replace function public.check_appointment_overlap()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_slot_interval interval := interval '60 minutes';
  v_new_start timestamptz := new.scheduled_at;
  v_new_end   timestamptz := new.scheduled_at + v_slot_interval;
  v_conflict_exists boolean;
begin
  if new.deleted_at is not null
     or upper(coalesce(new.status, '')) in ('CANCELLED', 'NO_SHOW') then
    return new;
  end if;

  select exists (
    select 1
    from public.appointments a
    where a.patient_id = new.patient_id
      and a.id <> coalesce(new.id, '00000000-0000-0000-0000-000000000000'::uuid)
      and a.deleted_at is null
      and upper(coalesce(a.status, '')) not in ('CANCELLED', 'NO_SHOW')
      and a.scheduled_at < v_new_end
      and (a.scheduled_at + v_slot_interval) > v_new_start
  ) into v_conflict_exists;

  if v_conflict_exists then
    raise exception 'PATIENT_APPOINTMENT_OVERLAP'
      using detail = 'Patient already has an appointment scheduled during this time window.';
  end if;

  select exists (
    select 1
    from public.appointments a
    where a.practitioner_id = new.practitioner_id
      and a.id <> coalesce(new.id, '00000000-0000-0000-0000-000000000000'::uuid)
      and a.deleted_at is null
      and upper(coalesce(a.status, '')) not in ('CANCELLED', 'NO_SHOW')
      and a.scheduled_at < v_new_end
      and (a.scheduled_at + v_slot_interval) > v_new_start
  ) into v_conflict_exists;

  if v_conflict_exists then
    raise exception 'PRACTITIONER_APPOINTMENT_OVERLAP'
      using detail = 'Practitioner already has another appointment scheduled during this time window.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_check_appointment_overlap on public.appointments;
create trigger trg_check_appointment_overlap
before insert or update of patient_id, practitioner_id, scheduled_at, status, deleted_at
on public.appointments
for each row
execute function public.check_appointment_overlap();

commit;