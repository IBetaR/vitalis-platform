-- Migration: Financial Tax, Currency, Patient Resolution & Ledger Reconciliation (P0 / WS-1)
-- Builds directly upon `20261129_fix_financial_tx_invoice_trigger-v4.sql`:
-- 1. Upgrades `sync_financial_ledger_on_payment()` to handle INSERT, UPDATE, AND DELETE
--    plus VOID / CANCELLED / REFUNDED status reversals without enum-cast fragility.
-- 2. Upgrades `auto_generate_invoice_on_payment()` (AFTER trigger, `pg_trigger_depth() > 1` safe,
--    `on conflict (source_transaction_id) do nothing`) to also resolve `patient_id` and `country_code`
--    across ALL clinical tables (`appointments`, `odontogram_sessions`, `dental_reports`,
--    `psychology_reports`, `dental_treatment_quote_items`, `clinical_records`), preserve
--    `new.currency`, and apply country/regime-consistent tax breakdown.
-- 3. Creates `public.reconcile_financial_ledgers(p_owner_id uuid default null)` using `text`
--    for `currency` (matching `financial_ledgers.currency` / `financial_transactions.currency`).

begin;

-- ============================================================================
-- 1. Upgrade financial_ledgers trigger function (INSERT + UPDATE + DELETE)
-- ============================================================================
create or replace function public.sync_financial_ledger_on_payment()
returns trigger
language plpgsql
security definer
set search_path = public
as $function$
declare
  was_settled boolean := false;
  is_settled boolean := false;
  v_old_currency text;
  v_new_currency text;
begin
  if tg_op = 'DELETE' then
    was_settled := (
      upper(coalesce(old.status::text, '')) in ('CONFIRMED', 'PAID')
      and upper(coalesce(old.payment_status::text, '')) = 'PAID'
    );
    v_old_currency := coalesce(nullif(trim(old.currency::text), ''), 'USD');

    if was_settled and old.practitioner_id is not null then
      update public.financial_ledgers
      set
        balance_amount = balance_amount - coalesce(old.amount, 0),
        updated_at = now()
      where owner_id = old.practitioner_id
        and currency = v_old_currency;
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' then
    was_settled := (
      upper(coalesce(old.status::text, '')) in ('CONFIRMED', 'PAID')
      and upper(coalesce(old.payment_status::text, '')) = 'PAID'
    );
    v_old_currency := coalesce(nullif(trim(old.currency::text), ''), 'USD');
  end if;

  is_settled := (
    upper(coalesce(new.status::text, '')) in ('CONFIRMED', 'PAID')
    and upper(coalesce(new.payment_status::text, '')) = 'PAID'
  );
  v_new_currency := coalesce(nullif(trim(new.currency::text), ''), 'USD');

  if new.practitioner_id is null then
    return new;
  end if;

  -- Newly settled transaction (INSERT or transition into PAID)
  if is_settled and not was_settled then
    insert into public.financial_ledgers (owner_id, balance_amount, currency, updated_at)
    values (new.practitioner_id, coalesce(new.amount, 0), v_new_currency, now())
    on conflict (owner_id, currency)
    do update set
      balance_amount = public.financial_ledgers.balance_amount + excluded.balance_amount,
      updated_at = now();
    return new;
  end if;

  -- Reverted / cancelled / voided / refunded / unmarked as paid
  if was_settled and not is_settled and old.practitioner_id is not null then
    update public.financial_ledgers
    set
      balance_amount = balance_amount - coalesce(old.amount, 0),
      updated_at = now()
    where owner_id = old.practitioner_id
      and currency = v_old_currency;
    return new;
  end if;

  -- Remained settled, but amount, currency, or practitioner changed
  if was_settled and is_settled and (
    old.amount is distinct from new.amount
    or v_old_currency is distinct from v_new_currency
    or old.practitioner_id is distinct from new.practitioner_id
  ) then
    if old.practitioner_id is not null then
      update public.financial_ledgers
      set
        balance_amount = balance_amount - coalesce(old.amount, 0),
        updated_at = now()
      where owner_id = old.practitioner_id
        and currency = v_old_currency;
    end if;

    insert into public.financial_ledgers (owner_id, balance_amount, currency, updated_at)
    values (new.practitioner_id, coalesce(new.amount, 0), v_new_currency, now())
    on conflict (owner_id, currency)
    do update set
      balance_amount = public.financial_ledgers.balance_amount + excluded.balance_amount,
      updated_at = now();
    return new;
  end if;

  return new;
end;
$function$;

drop trigger if exists trg_sync_financial_ledger_on_payment on public.financial_transactions;
create trigger trg_sync_financial_ledger_on_payment
  after insert or update or delete on public.financial_transactions
  for each row
  execute function public.sync_financial_ledger_on_payment();


-- ============================================================================
-- 2. Upgrade AFTER trigger auto_generate_invoice_on_payment() (v5 — builds on v4)
-- ============================================================================
drop trigger if exists trg_auto_generate_invoice_on_payment on public.financial_transactions;

create or replace function public.auto_generate_invoice_on_payment()
returns trigger
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_invoice_id uuid;
  v_invoice_number text;
  v_is_billable boolean;
  v_patient_id uuid := null;
  v_origin_country text := null;
  v_country_code text;
  v_raw_regime text := null;
  v_tax_regime text := 'EXEMPT_HEALTHCARE';
  v_tax_name text := 'IVA Exento';
  v_tax_rate numeric(6, 3) := 0.000;
  v_subtotal numeric(12, 2);
  v_tax_amount numeric(12, 2) := 0.00;
  v_total numeric(12, 2);
  v_currency text;
  v_concept text := null;
  v_line_items jsonb;
  v_profile_json jsonb;
  v_new_json jsonb;
  v_practice_id uuid := null;
begin
  -- Prevent re-entrant trigger loops when updating financial_transactions.invoice_id
  if pg_trigger_depth() > 1 then
    return new;
  end if;

  v_is_billable := (
    upper(coalesce(new.status::text, '')) = 'CONFIRMED'
    and (
      upper(coalesce(new.payment_status::text, '')) = 'PAID'
      or upper(coalesce(new.payment_method::text, '')) = 'CORPORATE_AGREEMENT'
      or coalesce(new.is_corporate_billing, false) = true
    )
  );

  if not v_is_billable then
    return new;
  end if;

  if new.invoice_id is not null then
    select id into v_invoice_id
    from public.invoices
    where id = new.invoice_id
    limit 1;
  end if;

  if v_invoice_id is null then
    select id into v_invoice_id
    from public.invoices
    where source_transaction_id = new.id
    limit 1;
  end if;

  if v_invoice_id is null then
    v_new_json := to_jsonb(new);
    if v_new_json ? 'practice_id' and nullif(v_new_json->>'practice_id', '') is not null then
      begin
        v_practice_id := (v_new_json->>'practice_id')::uuid;
      exception when others then
        v_practice_id := null;
      end;
    end if;

    if new.metadata is not null and new.metadata ? 'patient_id' and nullif(trim(new.metadata->>'patient_id'), '') is not null then
      begin
        v_patient_id := (trim(new.metadata->>'patient_id'))::uuid;
      exception when others then
        v_patient_id := null;
      end;
    end if;

    v_concept := coalesce(
      nullif(trim(new.metadata->>'concept'), ''),
      nullif(trim(new.metadata->>'reference_label'), '')
    );

    if new.metadata is not null and new.metadata ? 'country_code' and length(trim(coalesce(new.metadata->>'country_code', ''))) = 2 then
      v_origin_country := upper(trim(new.metadata->>'country_code'));
    end if;

    -- Multi-table origin resolution for patient_id, country_code, and concept
    if new.reference_id is not null then
      if upper(coalesce(new.service_type::text, '')) = 'APPOINTMENT' then
        if v_patient_id is null or v_concept is null then
          select
            coalesce(v_patient_id, a.patient_id),
            coalesce(v_concept, format('Appointment (%s)', a.service_type::text))
          into v_patient_id, v_concept
          from public.appointments a
          where a.id = new.reference_id
          limit 1;
        end if;
      elsif upper(coalesce(new.service_type::text, '')) in ('DENTAL_PROCEDURE', 'ORTHODONTIC_TREATMENT') then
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

        if v_patient_id is null or v_origin_country is null or v_concept is null then
          select
            coalesce(v_patient_id, dr.patient_id),
            coalesce(v_origin_country, nullif(upper(trim(dr.country_code)), '')),
            coalesce(v_concept, format('%s · Session #%s', dr.report_code, dr.session_number))
          into v_patient_id, v_origin_country, v_concept
          from public.dental_reports dr
          where dr.id = new.reference_id
          limit 1;
        end if;
      else
        if v_patient_id is null or v_concept is null then
          select
            coalesce(v_patient_id, cr.patient_id),
            coalesce(v_concept, cr.specialty::text)
          into v_patient_id, v_concept
          from public.clinical_records cr
          where cr.id = new.reference_id
          limit 1;
        end if;

        if v_patient_id is null or v_origin_country is null or v_concept is null then
          select
            coalesce(v_patient_id, pr.patient_id),
            coalesce(v_origin_country, nullif(upper(trim(pr.country_code)), '')),
            coalesce(v_concept, format('%s · Session #%s', pr.report_code, pr.session_number))
          into v_patient_id, v_origin_country, v_concept
          from public.psychology_reports pr
          where pr.id = new.reference_id
          limit 1;
        end if;
      end if;
    end if;

    select to_jsonb(p)
      into v_profile_json
    from public.profiles p
    where p.id = new.practitioner_id;

    v_currency := upper(coalesce(nullif(trim(new.currency::text), ''), 'USD'));

    v_country_code := upper(
      coalesce(
        v_origin_country,
        nullif(trim(v_profile_json->>'country_code'), ''),
        nullif(trim(v_profile_json->>'country'), ''),
        case v_currency
          when 'ARS' then 'AR'
          when 'VES' then 'VE'
          when 'COP' then 'CO'
          else 'AR'
        end
      )
    );

    if length(v_country_code) <> 2 then
      v_country_code := 'AR';
    end if;

    v_raw_regime := upper(
      coalesce(
        nullif(trim(v_profile_json->>'tax_regime'), ''),
        nullif(trim(v_profile_json->>'tax_condition'), ''),
        ''
      )
    );

    if v_raw_regime in ('RESPONSABLE_INSCRIPTO', 'GENERAL', 'GENERAL_VAT', 'TAXABLE') then
      v_tax_regime := 'GENERAL';
      v_tax_name := case v_country_code
        when 'PE' then 'IGV'
        when 'US' then 'Sales Tax / VAT'
        else 'IVA'
      end;
      v_tax_rate := case v_country_code
        when 'AR' then 21.000
        when 'CO' then 19.000
        when 'MX' then 16.000
        when 'CL' then 19.000
        when 'UY' then 22.000
        when 'VE' then 16.000
        when 'PE' then 18.000
        when 'ES' then 21.000
        else 0.000
      end;
    elsif v_raw_regime like '%MONOTRIBUT%' then
      v_tax_regime := 'MONOTRIBUTO';
      v_tax_name := 'IVA (Monotributo 0%)';
      v_tax_rate := 0.000;
    else
      v_tax_regime := 'EXEMPT_HEALTHCARE';
      v_tax_name := 'IVA Exento';
      v_tax_rate := 0.000;
    end if;

    v_total := round(coalesce(new.amount, 0)::numeric, 2);
    if v_tax_rate > 0 then
      v_subtotal := round(v_total / (1 + (v_tax_rate / 100.0)), 2);
      v_tax_amount := round(v_total - v_subtotal, 2);
    else
      v_subtotal := v_total;
      v_tax_amount := 0.00;
    end if;

    v_concept := coalesce(v_concept, coalesce(new.service_type::text, 'SERVICE'));

    if new.metadata is not null and new.metadata ? 'line_items'
       and jsonb_typeof(new.metadata->'line_items') = 'array'
       and jsonb_array_length(new.metadata->'line_items') > 0 then
      v_line_items := new.metadata->'line_items';
    else
      v_line_items := jsonb_build_array(
        jsonb_build_object(
          'description', v_concept,
          'quantity', 1,
          'unit_subtotal', v_subtotal,
          'tax_rate', v_tax_rate,
          'tax_amount', v_tax_amount,
          'line_total', v_total
        )
      );
    end if;

    v_invoice_number := 'INV-' || v_country_code || '-' ||
      to_char(timezone('utc'::text, now()), 'YYYYMMDD') || '-' ||
      upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));

    insert into public.invoices (
      invoice_number,
      scope,
      status,
      source_transaction_id,
      practitioner_id,
      practice_id,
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
      gross_amount,
      patient_payable_amount,
      currency,
      issued_at
    )
    values (
      v_invoice_number,
      case when coalesce(new.is_corporate_billing, false) then 'PARTNER_BATCH' else 'SINGLE_TRANSACTION' end,
      case when upper(coalesce(new.payment_status::text, '')) = 'PAID' then 'PAID' else 'ISSUED' end,
      new.id,
      new.practitioner_id,
      v_practice_id,
      v_patient_id,
      new.billed_to_partner_id,
      v_concept,
      v_line_items,
      v_country_code,
      v_tax_regime,
      v_tax_name,
      v_tax_rate,
      v_subtotal,
      v_tax_amount,
      v_total,
      v_total,
      case when coalesce(new.is_corporate_billing, false) then 0.00 else v_total end,
      v_currency,
      timezone('utc'::text, now())
    )
    on conflict (source_transaction_id) do nothing
    returning id into v_invoice_id;

    if v_invoice_id is null then
      select id into v_invoice_id
      from public.invoices
      where source_transaction_id = new.id
      limit 1;
    end if;
  end if;

  if v_invoice_id is not null and new.invoice_id is distinct from v_invoice_id then
    update public.financial_transactions
    set invoice_id = v_invoice_id
    where id = new.id;
  end if;

  return new;
end;
$function$;

create trigger trg_auto_generate_invoice_on_payment
  after insert or update of status, payment_status, invoice_id
  on public.financial_transactions
  for each row
  execute function public.auto_generate_invoice_on_payment();


-- ============================================================================
-- 3. Authoritative Ledger Reconciliation Function (currency as text)
-- ============================================================================
drop function if exists public.reconcile_financial_ledgers(uuid);

create or replace function public.reconcile_financial_ledgers(
  p_owner_id uuid default null
)
returns table (
  owner_id uuid,
  currency text,
  previous_balance numeric,
  expected_balance numeric,
  drift_delta numeric
)
language plpgsql
security definer
set search_path = public
as $function$
begin
  return query
  with tx_sums as (
    select
      ft.practitioner_id as t_owner_id,
      upper(coalesce(nullif(trim(ft.currency::text), ''), 'USD')) as t_currency,
      round(coalesce(sum(ft.amount), 0)::numeric, 2) as calc_balance
    from public.financial_transactions ft
    where ft.practitioner_id is not null
      and (p_owner_id is null or ft.practitioner_id = p_owner_id)
      and upper(coalesce(ft.status::text, '')) in ('CONFIRMED', 'PAID')
      and upper(coalesce(ft.payment_status::text, '')) = 'PAID'
    group by ft.practitioner_id, upper(coalesce(nullif(trim(ft.currency::text), ''), 'USD'))
  ),
  combined as (
    select
      coalesce(fl.owner_id, ts.t_owner_id) as c_owner_id,
      coalesce(fl.currency::text, ts.t_currency) as c_currency,
      round(coalesce(fl.balance_amount, 0)::numeric, 2) as prev_bal,
      round(coalesce(ts.calc_balance, 0)::numeric, 2) as exp_bal
    from public.financial_ledgers fl
    full outer join tx_sums ts
      on fl.owner_id = ts.t_owner_id and fl.currency::text = ts.t_currency
    where p_owner_id is null or coalesce(fl.owner_id, ts.t_owner_id) = p_owner_id
  ),
  upserted as (
    insert into public.financial_ledgers (owner_id, currency, balance_amount, updated_at)
    select c_owner_id, c_currency, exp_bal, now()
    from combined
    where c_owner_id is not null and prev_bal is distinct from exp_bal
    on conflict (owner_id, currency)
    do update set
      balance_amount = excluded.balance_amount,
      updated_at = now()
    returning financial_ledgers.owner_id, financial_ledgers.currency
  )
  select
    c.c_owner_id,
    c.c_currency,
    c.prev_bal,
    c.exp_bal,
    round(c.prev_bal - c.exp_bal, 2) as drift
  from combined c
  where c.c_owner_id is not null;
end;
$function$;

notify pgrst, 'reload schema';

commit;
