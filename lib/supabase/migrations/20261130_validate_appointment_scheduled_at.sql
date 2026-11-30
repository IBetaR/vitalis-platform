-- Migration: 20261130_validate_appointment_scheduled_at.sql
-- Purpose: Prevent active appointments (SCHEDULED / CONFIRMED) from being
-- booked or rescheduled in the past beyond a 15-minute walk-in
-- grace window, while allowing retroactive COMPLETED / NO_SHOW logs
-- by clinical staff and blocking patient self-bookings in the past.

begin;

create or replace function public.validate_appointment_scheduled_at()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_grace interval := interval '15 minutes';
  v_is_new_or_rescheduled boolean;
  v_is_patient boolean := false;
begin
  -- Skip soft-deleted rows
  if new.deleted_at is not null then
    return new;
  end if;

  v_is_new_or_rescheduled :=
    (tg_op = 'INSERT')
    or (tg_op = 'UPDATE' and new.scheduled_at is distinct from old.scheduled_at);

  if v_is_new_or_rescheduled and new.scheduled_at < (now() - v_grace) then
    -- Check if the authenticated caller is a PATIENT / CLIENT_VIEWER
    if auth.uid() is not null then
      select exists (
        select 1
        from public.profiles p
        where p.id = auth.uid()
          and upper(coalesce(p.role::text, '')) in ('PATIENT', 'CLIENT_VIEWER')
      )
      into v_is_patient;
    end if;

    -- Patients may never create or move an appointment into the past
    if v_is_patient then
      raise exception 'APPOINTMENT_PAST_TIMESTAMP_PATIENT: Patients cannot schedule appointments in the past.'
        using errcode = '22007';
    end if;

    -- Staff may only log past timestamps retroactively as COMPLETED or NO_SHOW
    if upper(coalesce(new.status::text, 'SCHEDULED')) not in ('COMPLETED', 'NO_SHOW') then
      raise exception 'APPOINTMENT_PAST_TIMESTAMP: Active appointments cannot be scheduled in the past.'
        using errcode = '22007';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_validate_appointment_scheduled_at on public.appointments;

create trigger trg_validate_appointment_scheduled_at
before insert or update of scheduled_at, status
on public.appointments
for each row
execute function public.validate_appointment_scheduled_at();

commit;