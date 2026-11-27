-- ============================================================================
-- Migration: 20261127_appointment_reminders_tracking.sql
-- Purpose:
--   1. Add optional reminder tracking columns (`reminder_24h_sent_at`,
--      `last_reminder_sent_at`, `reminder_count`) on `public.appointments`
--   2. Add partial index on upcoming active appointments for fast hourly 24h
--      cron sweeps
--   3. Ensure `service_role` has explicit execute grant on
--      `public.dispatch_notification_rpc` for background cron execution
-- ============================================================================

begin;

alter table public.appointments
  add column if not exists reminder_24h_sent_at timestamptz null,
  add column if not exists last_reminder_sent_at timestamptz null,
  add column if not exists reminder_count integer not null default 0;

create index if not exists idx_appointments_due_reminders
  on public.appointments (scheduled_at asc)
  where deleted_at is null
    and status in ('SCHEDULED', 'CONFIRMED');

-- Reset 24h reminder stamp automatically when an appointment is rescheduled
-- so the new slot receives a fresh automatic 1-day-before reminder.
create or replace function public.reset_appointment_reminder_on_reschedule()
returns trigger
language plpgsql
as $$
begin
  if new.scheduled_at is distinct from old.scheduled_at then
    new.reminder_24h_sent_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_reset_appointment_reminder_on_reschedule on public.appointments;
create trigger trg_reset_appointment_reminder_on_reschedule
  before update of scheduled_at on public.appointments
  for each row
  execute function public.reset_appointment_reminder_on_reschedule();

-- Explicitly allow service_role background cron jobs to invoke dispatch_notification_rpc
do $$
begin
  execute $grant$
    grant execute on function public.dispatch_notification_rpc(
      uuid, uuid, uuid, text, text, text, text, text, jsonb, text, text, uuid, text, text, jsonb
    ) to service_role
  $grant$;
exception
  when undefined_function then null;
end;
$$;

notify pgrst, 'reload schema';

commit;
