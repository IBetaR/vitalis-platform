-- Migration: Fix financial_transactions auto-invoice trigger, missing profiles.country_code,
-- and ON CONFLICT (source_transaction_id) unique constraint on public.invoices.
-- Resolves: "there is no unique or exclusion constraint matching the ON CONFLICT specification"

begin;

-- ============================================================================
-- 1. Ensure a full (non-partial) UNIQUE constraint exists for ON CONFLICT (source_transaction_id)
-- ============================================================================
drop index if exists public.uq_invoices_unique_source_tx;

do $$
begin
  if not exists (
    select 1
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'invoices'
      and c.contype in ('u', 'p')
      and c.conname = 'invoices_source_transaction_id_key'
  ) then
    alter table public.invoices
      add constraint invoices_source_transaction_id_key unique (source_transaction_id);
  end if;
end $$;

-- ============================================================================
-- 2. Replace auto_generate_invoice_on_payment() safely (AFTER trigger + no p.country_code)
-- ============================================================================
drop trigger if exists trg_auto_generate_invoice_on_payment on public.financial_transactions;

create or replace function public.auto_generate_invoice_on_payment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invoice_id uuid;
  v_invoice_number text;
  v_is_billable boolean;
  v_country_code text;
  v_subtotal numeric(12, 2);
  v_total numeric(12, 2);
  v_currency text;
  v_concept text;
  v_profile_json jsonb;
begin
  -- Prevent re-entrant trigger loops when updating financial_transactions.invoice_id
  if pg_trigger_depth() > 1 then
    return new;
  end if;

  v_is_billable := (
    upper(coalesce(new.status::text, '')) = 'CONFIRMED'
    and (
      upper(coalesce(new.payment_status::text, '')) = 'PAID'
      or upper(coalesce(new.payment_method, '')) = 'CORPORATE_AGREEMENT'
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
    select to_jsonb(p)
      into v_profile_json
    from public.profiles p
    where p.id = new.practitioner_id;

    v_country_code := upper(
      coalesce(
        nullif(trim(new.metadata->>'country_code'), ''),
        nullif(trim(v_profile_json->>'country_code'), ''),
        nullif(trim(v_profile_json->>'country'), ''),
        case upper(coalesce(nullif(trim(new.currency), ''), 'USD'))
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

    v_subtotal := round(coalesce(new.amount, 0)::numeric, 2);
    v_total := v_subtotal;
    v_currency := coalesce(nullif(trim(new.currency), ''), 'USD');
    v_concept := coalesce(
      nullif(trim(new.metadata->>'concept'), ''),
      nullif(trim(new.metadata->>'reference_label'), ''),
      coalesce(new.service_type::text, 'SERVICE')
    );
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
      partner_id,
      concept,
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
      new.practice_id,
      new.billed_to_partner_id,
      v_concept,
      v_country_code,
      'GENERAL',
      'IVA',
      0.000,
      v_subtotal,
      0.00,
      v_total,
      v_subtotal,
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
$$;

create trigger trg_auto_generate_invoice_on_payment
after insert or update of status, payment_status, invoice_id
on public.financial_transactions
for each row
execute function public.auto_generate_invoice_on_payment();

-- ============================================================================
-- 3. Ensure psychology_reports snapshot column & billing index
-- ============================================================================
alter table public.psychology_reports
  add column if not exists record_snapshot jsonb not null default '{}'::jsonb;

create index if not exists idx_psychology_reports_billing_summary
  on public.psychology_reports using gin ((record_snapshot -> 'billing'))
  where (record_snapshot ? 'billing');

notify pgrst, 'reload schema';

commit;
