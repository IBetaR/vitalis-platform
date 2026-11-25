-- Migration: Dental Session <-> Appointment <-> Quote/Budget Billing Sync
-- 1. Links `odontogram_sessions` to `dental_treatment_quotes` and `partner_organizations`
--    with an itemized `billing_summary` JSONB breakdown.
-- 2. Upgrades `sync_financial_ledger_on_payment()` so settled transactions (`CONFIRMED` or `PAID`
--    with `payment_status = 'PAID'`) properly adjust `financial_ledgers` when amount or currency changes.
-- 3. Upgrades `auto_generate_invoice_on_payment()` to preserve itemized `metadata->'line_items'`
--    and resolve `APPOINTMENT` transactions into `invoices`.
-- 4. Adds Patient Portal RLS policies on `dental_treatment_quotes` and `dental_treatment_quote_items`
--    so owning patients can view their proposed budgets and approve `PROPOSED -> APPROVED`.

begin;

-- 1. Extend odontogram_sessions for base budget & itemized session billing
alter table public.odontogram_sessions
  add column if not exists quote_id uuid null references public.dental_treatment_quotes (id) on delete set null,
  add column if not exists partner_id uuid null references public.partner_organizations (id) on delete set null,
  add column if not exists billing_summary jsonb not null default '{}'::jsonb;

create index if not exists idx_odontogram_sessions_quote_id
  on public.odontogram_sessions using btree (quote_id)
  where quote_id is not null;

create index if not exists idx_odontogram_sessions_partner_id
  on public.odontogram_sessions using btree (partner_id)
  where partner_id is not null;

-- 2. Upgrade financial ledger sync trigger to handle amount/currency updates on settled rows
create or replace function public.sync_financial_ledger_on_payment()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  was_settled boolean := false;
  is_settled boolean := false;
begin
  if tg_op = 'UPDATE' then
    was_settled := (
      old.status::text in ('CONFIRMED', 'PAID')
      and old.payment_status = 'PAID'::public.payment_status
    );
  end if;

  is_settled := (
    new.status::text in ('CONFIRMED', 'PAID')
    and new.payment_status = 'PAID'::public.payment_status
  );

  if new.practitioner_id is null then
    return new;
  end if;

  -- Newly settled transaction (INSERT or transition into PAID)
  if is_settled and not was_settled then
    insert into public.financial_ledgers (owner_id, balance_amount, currency, updated_at)
    values (new.practitioner_id, new.amount, new.currency, now())
    on conflict (owner_id, currency)
    do update set
      balance_amount = public.financial_ledgers.balance_amount + excluded.balance_amount,
      updated_at = now();
    return new;
  end if;

  -- Reverted / cancelled / unmarked as paid
  if was_settled and not is_settled and old.practitioner_id is not null then
    update public.financial_ledgers
    set
      balance_amount = balance_amount - old.amount,
      updated_at = now()
    where owner_id = old.practitioner_id
      and currency = old.currency;
    return new;
  end if;

  -- Remained settled, but amount, currency, or practitioner changed (e.g. session billing edited)
  if was_settled and is_settled and (
    old.amount is distinct from new.amount
    or old.currency is distinct from new.currency
    or old.practitioner_id is distinct from new.practitioner_id
  ) then
    if old.practitioner_id is not null then
      update public.financial_ledgers
      set
        balance_amount = balance_amount - old.amount,
        updated_at = now()
      where owner_id = old.practitioner_id
        and currency = old.currency;
    end if;

    insert into public.financial_ledgers (owner_id, balance_amount, currency, updated_at)
    values (new.practitioner_id, new.amount, new.currency, now())
    on conflict (owner_id, currency)
    do update set
      balance_amount = public.financial_ledgers.balance_amount + excluded.balance_amount,
      updated_at = now();
    return new;
  end if;

  return new;
end;
$function$;

-- 3. Upgrade auto_generate_invoice_on_payment to carry itemized metadata->'line_items'
create or replace function public.auto_generate_invoice_on_payment()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_invoice_id uuid;
  v_patient_id uuid;
  v_concept text;
  v_country_code text := 'AR';
  v_scope text := 'SINGLE_TRANSACTION';
  v_invoice_number text;
  v_rand_suffix text;
  v_line_items jsonb;
begin
  if new.payment_status <> 'PAID'::public.payment_status or new.invoice_id is not null then
    return new;
  end if;

  if new.status::text in ('VOID', 'CANCELLED', 'REFUNDED') then
    return new;
  end if;

  select id into v_invoice_id
  from public.invoices
  where source_transaction_id = new.id
  limit 1;

  if v_invoice_id is not null then
    new.invoice_id := v_invoice_id;
    return new;
  end if;

  if new.billed_to_partner_id is not null or coalesce(new.is_corporate_billing, false) then
    v_scope := 'PARTNER_BATCH';
  end if;

  if new.metadata ? 'patient_id' and nullif(new.metadata->>'patient_id', '') is not null then
    v_patient_id := (new.metadata->>'patient_id')::uuid;
  end if;
  v_concept := nullif(new.metadata->>'concept', '');
  if new.metadata ? 'country_code' and length(trim(coalesce(new.metadata->>'country_code', ''))) = 2 then
    v_country_code := upper(trim(new.metadata->>'country_code'));
  end if;

  -- Fallback lookups by service_type and reference_id
  if new.service_type::text = 'APPOINTMENT' then
    if v_patient_id is null or v_concept is null then
      select
        coalesce(v_patient_id, a.patient_id),
        coalesce(v_concept, format('Appointment (%s)', a.service_type::text))
      into v_patient_id, v_concept
      from public.appointments a
      where a.id = new.reference_id
      limit 1;
    end if;
  elsif new.service_type::text in ('DENTAL_PROCEDURE', 'ORTHODONTIC_TREATMENT') then
    if v_patient_id is null or v_concept is null then
      select
        coalesce(v_patient_id, q.patient_id),
        coalesce(v_concept, qi.description)
      into v_patient_id, v_concept
      from public.dental_treatment_quote_items qi
      join public.dental_treatment_quotes q on q.id = qi.quote_id
      where qi.id = new.reference_id
      limit 1;
    end if;

    if v_patient_id is null or v_concept is null then
      select
        coalesce(v_patient_id, os.patient_id),
        coalesce(
          v_concept,
          nullif(trim(os.session_notes), ''),
          format('Odontogram Session #%s', os.session_number)
        )
      into v_patient_id, v_concept
      from public.odontogram_sessions os
      where os.id = new.reference_id
      limit 1;
    end if;

    v_concept := coalesce(v_concept, 'Dental Procedure');
  else
    if v_patient_id is null or v_concept is null then
      select
        coalesce(v_patient_id, cr.patient_id),
        coalesce(v_concept, cr.diagnosis_summary, cr.specialty::text)
      into v_patient_id, v_concept
      from public.clinical_records cr
      where cr.id = new.reference_id
      limit 1;
    end if;
  end if;

  v_concept := coalesce(v_concept, new.service_type::text);

  if new.metadata ? 'line_items' and jsonb_typeof(new.metadata->'line_items') = 'array'
     and jsonb_array_length(new.metadata->'line_items') > 0 then
    v_line_items := new.metadata->'line_items';
  else
    v_line_items := jsonb_build_array(
      jsonb_build_object(
        'description', v_concept,
        'quantity', 1,
        'unit_subtotal', new.amount,
        'tax_rate', 0,
        'tax_amount', 0,
        'line_total', new.amount
      )
    );
  end if;

  v_rand_suffix := upper(substring(replace(gen_random_uuid()::text, '-', ''), 1, 6));
  v_invoice_number := format(
    'INV-%s-%s-%s',
    v_country_code,
    to_char(coalesce(new.paid_at, timezone('utc', now())), 'YYYYMM'),
    v_rand_suffix
  );

  insert into public.invoices (
    invoice_number,
    scope,
    status,
    source_transaction_id,
    practitioner_id,
    patient_id,
    partner_id,
    concept,
    line_items,
    country_code,
    tax_regime,
    tax_name,
    tax_rate,
    subtotal_amount,
    tax_amount,
    total_amount,
    currency,
    issued_at
  )
  values (
    v_invoice_number,
    v_scope,
    'PAID',
    new.id,
    new.practitioner_id,
    v_patient_id,
    new.billed_to_partner_id,
    v_concept,
    v_line_items,
    v_country_code,
    'GENERAL',
    'IVA',
    0.000,
    new.amount,
    0.00,
    new.amount,
    new.currency,
    coalesce(new.paid_at, timezone('utc', now()))
  )
  on conflict (source_transaction_id) where source_transaction_id is not null
  do nothing
  returning id into v_invoice_id;

  if v_invoice_id is null then
    select id into v_invoice_id
    from public.invoices
    where source_transaction_id = new.id
    limit 1;
  end if;

  if v_invoice_id is not null then
    new.invoice_id := v_invoice_id;
  end if;

  return new;
end;
$function$;

-- 4. Patient Portal read + budget approval policies on dental_treatment_quotes & items
alter table public.dental_treatment_quotes enable row level security;
alter table public.dental_treatment_quote_items enable row level security;

create or replace function public.is_dental_quote_patient_owner(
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

drop policy if exists "dental_quotes_patient_select" on public.dental_treatment_quotes;
create policy "dental_quotes_patient_select"
on public.dental_treatment_quotes
for select
to authenticated
using (
  public.is_dental_quote_patient_owner(patient_id, auth.uid())
);

drop policy if exists "dental_quotes_patient_approve" on public.dental_treatment_quotes;
create policy "dental_quotes_patient_approve"
on public.dental_treatment_quotes
for update
to authenticated
using (
  public.is_dental_quote_patient_owner(patient_id, auth.uid())
  and status = 'PROPOSED'
)
with check (
  public.is_dental_quote_patient_owner(patient_id, auth.uid())
  and status in ('APPROVED', 'CANCELLED')
);

drop policy if exists "dental_quote_items_patient_select" on public.dental_treatment_quote_items;
create policy "dental_quote_items_patient_select"
on public.dental_treatment_quote_items
for select
to authenticated
using (
  exists (
    select 1
    from public.dental_treatment_quotes q
    where q.id = dental_treatment_quote_items.quote_id
      and public.is_dental_quote_patient_owner(q.patient_id, auth.uid())
  )
);

-- Allow patients to read their own odontogram_sessions billing_summary in Patient Portal
drop policy if exists "odontogram_sessions_patient_select" on public.odontogram_sessions;
create policy "odontogram_sessions_patient_select"
on public.odontogram_sessions
for select
to authenticated
using (
  public.is_dental_quote_patient_owner(patient_id, auth.uid())
);

commit;
