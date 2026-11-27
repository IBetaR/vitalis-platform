-- Migration: Zero appointment fee & linked financial transaction on cancellation or soft-delete
-- Ensures cancelled appointments never pollute pending balances, receivables, or partner invoices
-- regardless of whether cancelled by a patient, specialist, or clinic administrator.

begin;

-- 1. Update patient guard trigger to also enforce zero price/unpaid on CANCELLED or soft-deleted rows
create or replace function public.enforce_patient_appointment_update_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
begin
  if auth.uid() is not null then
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
  end if;

  -- Always zero fee and settlement flags when an appointment is cancelled or soft-deleted
  if upper(coalesce(new.status, '')) = 'CANCELLED' or new.deleted_at is not null then
    new.price := 0;
    new.is_paid := false;
    new.paid_at := null;
  end if;

  return new;
end;
$$;

-- 2. Sync linked financial_transactions to 0.00 whenever an appointment is cancelled or soft-deleted
create or replace function public.sync_cancelled_appointment_financial_tx_fn()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if upper(coalesce(new.status, '')) = 'CANCELLED' or new.deleted_at is not null then
    update public.financial_transactions
       set amount = 0,
           status = 'CANCELLED',
           payment_status = 'PENDING',
           paid_at = null
     where reference_id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_sync_cancelled_appointment_financial_tx on public.appointments;
create trigger trg_sync_cancelled_appointment_financial_tx
  after update of status, deleted_at on public.appointments
  for each row
  when (upper(coalesce(new.status, '')) = 'CANCELLED' or new.deleted_at is not null)
  execute function public.sync_cancelled_appointment_financial_tx_fn();

-- 3. Backfill any previously cancelled or soft-deleted appointments & linked transactions
update public.appointments
   set price = 0,
       is_paid = false,
       paid_at = null
 where (upper(coalesce(status, '')) = 'CANCELLED' or deleted_at is not null)
   and (coalesce(price, 0) <> 0 or coalesce(is_paid, false) = true or paid_at is not null);

update public.financial_transactions ft
   set amount = 0,
       status = 'CANCELLED',
       payment_status = 'PENDING',
       paid_at = null
  from public.appointments a
 where ft.reference_id = a.id
   and (upper(coalesce(a.status, '')) = 'CANCELLED' or a.deleted_at is not null)
   and (
     coalesce(ft.amount, 0) <> 0
     or upper(coalesce(ft.status::text, '')) <> 'CANCELLED'
     or ft.paid_at is not null
   );

notify pgrst, 'reload schema';

commit;
