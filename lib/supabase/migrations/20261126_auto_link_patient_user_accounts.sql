-- Migration: Automatically link public.patients.user_id to matching PATIENT / CLIENT_VIEWER profiles by email
-- Fixes cases where a patient clinical record is created before the patient's portal account (or vice versa),
-- which previously left patients.user_id = NULL and caused RLS & portal loaders to hide appointments,
-- consents, treatment quotes, and invoices from the logged-in patient.

begin;

-- 1. Supporting index for fast case-insensitive email lookups on active patients
create index if not exists idx_patients_lower_email
  on public.patients (lower(trim(email)))
  where deleted_at is null and email is not null;

-- 2. Trigger function on public.patients (BEFORE INSERT OR UPDATE OF email, user_id):
--    If a patient row has user_id IS NULL and a non-empty email, automatically resolve
--    a matching active PATIENT or CLIENT_VIEWER profile with the same email.
create or replace function public.auto_link_patient_user_from_patient_fn()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_matched_user_id uuid;
begin
  if new.deleted_at is not null
     or new.user_id is not null
     or new.email is null
     or length(trim(new.email)) = 0 then
    return new;
  end if;

  select pr.id
    into v_matched_user_id
  from public.profiles pr
  where lower(trim(pr.email)) = lower(trim(new.email))
    and pr.role in ('PATIENT', 'CLIENT_VIEWER')
    and pr.is_active = true
    and not exists (
      select 1
      from public.patients existing_p
      where existing_p.user_id = pr.id
        and existing_p.deleted_at is null
        and existing_p.id <> new.id
    )
  order by pr.created_at asc
  limit 1;

  if v_matched_user_id is not null then
    new.user_id := v_matched_user_id;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_auto_link_patient_user_from_patient on public.patients;
create trigger trg_auto_link_patient_user_from_patient
  before insert or update of email, user_id
  on public.patients
  for each row
  execute function public.auto_link_patient_user_from_patient_fn();

-- 3. Trigger function on public.profiles (AFTER INSERT OR UPDATE OF email, role, is_active):
--    Whenever a PATIENT or CLIENT_VIEWER profile is created or activated, link any existing
--    active unlinked patient record with a matching email.
create or replace function public.auto_link_patient_user_from_profile_fn()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_target_patient_id uuid;
begin
  if new.is_active is not true
     or new.role not in ('PATIENT', 'CLIENT_VIEWER')
     or new.email is null
     or length(trim(new.email)) = 0 then
    return new;
  end if;

  -- Skip if this user is already linked to an active patient record
  if exists (
    select 1
    from public.patients p
    where p.user_id = new.id
      and p.deleted_at is null
  ) then
    return new;
  end if;

  select p.id
    into v_target_patient_id
  from public.patients p
  where p.user_id is null
    and p.deleted_at is null
    and p.email is not null
    and lower(trim(p.email)) = lower(trim(new.email))
  order by p.created_at asc
  limit 1;

  if v_target_patient_id is not null then
    update public.patients
       set user_id = new.id,
           updated_at = timezone('utc'::text, now())
     where id = v_target_patient_id
       and user_id is null;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_auto_link_patient_user_from_profile on public.profiles;
create trigger trg_auto_link_patient_user_from_profile
  after insert or update of email, role, is_active
  on public.profiles
  for each row
  execute function public.auto_link_patient_user_from_profile_fn();

-- 4. One-time idempotent backfill for existing unlinked patients whose email matches
--    an active PATIENT or CLIENT_VIEWER profile (links Ilich and any other existing accounts).
with candidates as (
  select distinct on (pr.id)
    p.id as patient_id,
    pr.id as profile_id
  from public.patients p
  join public.profiles pr
    on lower(trim(p.email)) = lower(trim(pr.email))
  where p.user_id is null
    and p.deleted_at is null
    and p.email is not null
    and length(trim(p.email)) > 0
    and pr.role in ('PATIENT', 'CLIENT_VIEWER')
    and pr.is_active = true
    and not exists (
      select 1
      from public.patients already_linked
      where already_linked.user_id = pr.id
        and already_linked.deleted_at is null
    )
  order by pr.id, p.created_at asc
)
update public.patients p
   set user_id = c.profile_id,
       updated_at = timezone('utc'::text, now())
  from candidates c
 where p.id = c.patient_id
   and p.user_id is null;

commit;
