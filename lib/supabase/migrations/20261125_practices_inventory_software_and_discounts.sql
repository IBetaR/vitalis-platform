-- Migration: Practices/Clinics, Clinical Inventory & Software Fees, and Discounts/Vouchers/Donations
-- Builds cleanly on top of `20261125_dental_session_billing_and_quotes_sync.sql`.
-- 1. Creates `public.practices` & `public.practice_practitioners` and links `practice_id`
--    to `appointments`, `odontogram_sessions`, `dental_treatment_quotes`, `clinical_records`,
--    `financial_transactions`, and `invoices`.
-- 2. Creates `public.practice_inventory_items` (materials, consumables, software/scanner fees),
--    `public.inventory_price_history` (supplier cost updates), and `public.inventory_movements`
--    (session consumption / purchase receipt / audit ledger), plus a research-backed seed catalog.
-- 3. Creates `public.billing_discount_codes` & `public.billing_adjustment_redemptions` for
--    discounts, referrals, family groups, friends, courtesy vouchers, and pro-bono donations.
-- 4. Extends `public.invoices` & `public.dental_treatment_quotes` and upgrades
--    `auto_generate_invoice_on_payment()` to record all adjustments, codes, vouchers, and $0
--    non-monetary donations on final invoices.

begin;

-- ============================================================================
-- 1. PRACTICES / CLINICS & SPECIALIST LINKAGE
-- ============================================================================

create table if not exists public.practices (
  id uuid not null default gen_random_uuid(),
  code text not null,
  name text not null,
  legal_name text null,
  tax_id text null,
  specialty_focus text not null default 'MULTIDISCIPLINARY',
  country_code text not null default 'AR',
  city text null,
  address text null,
  phone text null,
  email text null,
  default_currency text not null default 'USD',
  default_session_overhead_cost numeric(12, 2) not null default 0.00,
  is_active boolean not null default true,
  created_by uuid null references public.profiles (id) on delete set null,
  created_at timestamp with time zone not null default timezone('utc', now()),
  updated_at timestamp with time zone not null default timezone('utc', now()),
  deleted_at timestamp with time zone null,
  constraint practices_pkey primary key (id),
  constraint practices_code_key unique (code),
  constraint practices_currency_check check (
    default_currency = any (array['USD', 'USDT', 'VES', 'ARS', 'COP', 'USDC'])
  )
);

create index if not exists idx_practices_active
  on public.practices using btree (id)
  where deleted_at is null and is_active = true;

create table if not exists public.practice_practitioners (
  id uuid not null default gen_random_uuid(),
  practice_id uuid not null references public.practices (id) on delete cascade,
  practitioner_id uuid not null references public.profiles (id) on delete cascade,
  role_in_practice text not null default 'SPECIALIST',
  is_primary boolean not null default false,
  default_chair_label text null,
  revenue_share_pct numeric(5, 2) not null default 100.00,
  is_active boolean not null default true,
  joined_at timestamp with time zone not null default timezone('utc', now()),
  constraint practice_practitioners_pkey primary key (id),
  constraint practice_practitioners_unique unique (practice_id, practitioner_id),
  constraint practice_practitioners_role_check check (
    role_in_practice = any (array['OWNER', 'DIRECTOR', 'ASSOCIATE', 'SPECIALIST', 'ASSISTANT'])
  ),
  constraint practice_practitioners_share_check check (
    revenue_share_pct >= 0 and revenue_share_pct <= 100
  )
);

create index if not exists idx_practice_practitioners_practitioner
  on public.practice_practitioners using btree (practitioner_id)
  where is_active = true;

create index if not exists idx_practice_practitioners_practice
  on public.practice_practitioners using btree (practice_id)
  where is_active = true;

-- Link `practice_id` across clinical, scheduling, and financial tables
alter table public.appointments
  add column if not exists practice_id uuid null references public.practices (id) on delete set null;

alter table public.odontogram_sessions
  add column if not exists practice_id uuid null references public.practices (id) on delete set null;

alter table public.dental_treatment_quotes
  add column if not exists practice_id uuid null references public.practices (id) on delete set null,
  add column if not exists discount_total numeric(12, 2) not null default 0.00,
  add column if not exists donation_waiver_total numeric(12, 2) not null default 0.00,
  add column if not exists net_amount numeric(12, 2) not null default 0.00,
  add column if not exists adjustments jsonb not null default '[]'::jsonb;

alter table public.clinical_records
  add column if not exists practice_id uuid null references public.practices (id) on delete set null;

alter table public.financial_transactions
  add column if not exists practice_id uuid null references public.practices (id) on delete set null;

alter table public.invoices
  add column if not exists practice_id uuid null references public.practices (id) on delete set null,
  add column if not exists gross_amount numeric(12, 2) not null default 0.00,
  add column if not exists discount_total numeric(12, 2) not null default 0.00,
  add column if not exists donation_waiver_total numeric(12, 2) not null default 0.00,
  add column if not exists partner_coverage_amount numeric(12, 2) not null default 0.00,
  add column if not exists patient_payable_amount numeric(12, 2) not null default 0.00,
  add column if not exists is_non_monetary boolean not null default false,
  add column if not exists adjustments jsonb not null default '[]'::jsonb;

create index if not exists idx_appointments_practice_id
  on public.appointments using btree (practice_id)
  where practice_id is not null;

create index if not exists idx_odontogram_sessions_practice_id
  on public.odontogram_sessions using btree (practice_id)
  where practice_id is not null;

create index if not exists idx_dental_quotes_practice_id
  on public.dental_treatment_quotes using btree (practice_id)
  where practice_id is not null;

create index if not exists idx_invoices_practice_id
  on public.invoices using btree (practice_id)
  where practice_id is not null;

-- ============================================================================
-- 2. PRACTICE INVENTORY, CONSUMABLES, MATERIALS & SOFTWARE / SCANNER EXPENSES
-- ============================================================================

create table if not exists public.practice_inventory_items (
  id uuid not null default gen_random_uuid(),
  practice_id uuid null references public.practices (id) on delete cascade,
  sku text not null,
  name_en text not null,
  name_es text not null,
  category text not null default 'RESTORATIVE',
  item_type text not null default 'CONSUMABLE',
  specialty_scope text not null default 'DENTISTRY',
  unit_of_measure text not null default 'UNIT',
  supplier_name text null,
  supplier_sku text null,
  currency text not null default 'USD',
  unit_cost numeric(12, 2) not null default 0.00,
  markup_pct numeric(6, 2) not null default 35.00,
  suggested_unit_price numeric(12, 2) not null default 0.00,
  stock_quantity numeric(12, 3) not null default 0,
  min_stock_threshold numeric(12, 3) not null default 5,
  reorder_quantity numeric(12, 3) not null default 10,
  track_inventory boolean not null default true,
  low_stock_price_multiplier numeric(5, 2) not null default 1.00,
  monthly_license_cost numeric(12, 2) null,
  estimated_monthly_uses integer null,
  notes text null,
  is_active boolean not null default true,
  last_cost_updated_at timestamp with time zone not null default timezone('utc', now()),
  created_at timestamp with time zone not null default timezone('utc', now()),
  updated_at timestamp with time zone not null default timezone('utc', now()),
  constraint practice_inventory_items_pkey primary key (id),
  constraint practice_inventory_items_category_check check (
    category = any (array[
      'ORTHODONTICS',
      'RESTORATIVE',
      'ENDODONTICS',
      'SURGERY_IMPLANTOLOGY',
      'PROSTHODONTICS',
      'PREVENTIVE_HYGIENE',
      'PPE_STERILIZATION',
      'DIAGNOSTICS_IMAGING',
      'SOFTWARE_DIGITAL',
      'GENERAL_CLINICAL'
    ])
  ),
  constraint practice_inventory_items_type_check check (
    item_type = any (array[
      'CONSUMABLE',
      'MATERIAL',
      'SOFTWARE_FEE',
      'EQUIPMENT_USAGE',
      'SESSION_OVERHEAD'
    ])
  ),
  constraint practice_inventory_items_currency_check check (
    currency = any (array['USD', 'USDT', 'VES', 'ARS', 'COP', 'USDC'])
  )
);

-- Unique SKU per practice (and unique global template SKU where practice_id is null)
create unique index if not exists idx_practice_inventory_sku_practice
  on public.practice_inventory_items (practice_id, upper(sku))
  where practice_id is not null;

create unique index if not exists idx_practice_inventory_sku_template
  on public.practice_inventory_items (upper(sku))
  where practice_id is null;

create index if not exists idx_practice_inventory_category
  on public.practice_inventory_items using btree (practice_id, category)
  where is_active = true;

create table if not exists public.inventory_price_history (
  id uuid not null default gen_random_uuid(),
  inventory_item_id uuid not null references public.practice_inventory_items (id) on delete cascade,
  practice_id uuid null references public.practices (id) on delete cascade,
  previous_unit_cost numeric(12, 2) not null,
  new_unit_cost numeric(12, 2) not null,
  previous_suggested_price numeric(12, 2) not null,
  new_suggested_price numeric(12, 2) not null,
  supplier_name text null,
  reason text null,
  changed_by uuid null references public.profiles (id) on delete set null,
  changed_at timestamp with time zone not null default timezone('utc', now()),
  constraint inventory_price_history_pkey primary key (id)
);

create index if not exists idx_inventory_price_history_item
  on public.inventory_price_history using btree (inventory_item_id, changed_at desc);

create table if not exists public.inventory_movements (
  id uuid not null default gen_random_uuid(),
  practice_id uuid not null references public.practices (id) on delete cascade,
  inventory_item_id uuid not null references public.practice_inventory_items (id) on delete cascade,
  movement_type text not null,
  quantity_delta numeric(12, 3) not null,
  unit_cost_snapshot numeric(12, 2) not null default 0.00,
  reference_type text null,
  reference_id uuid null,
  notes text null,
  performed_by uuid null references public.profiles (id) on delete set null,
  created_at timestamp with time zone not null default timezone('utc', now()),
  constraint inventory_movements_pkey primary key (id),
  constraint inventory_movements_type_check check (
    movement_type = any (array[
      'PURCHASE_RECEIPT',
      'SESSION_CONSUMPTION',
      'SESSION_REVERSAL',
      'ADJUSTMENT',
      'WASTE_EXPIRED',
      'RETURN'
    ])
  )
);

create index if not exists idx_inventory_movements_practice_item
  on public.inventory_movements using btree (practice_id, inventory_item_id, created_at desc);

create index if not exists idx_inventory_movements_reference
  on public.inventory_movements using btree (reference_type, reference_id)
  where reference_id is not null;

-- ============================================================================
-- 3. DISCOUNTS, COURTESY VOUCHERS, DONATIONS (PRO-BONO) & REFERRALS
-- ============================================================================

create table if not exists public.billing_discount_codes (
  id uuid not null default gen_random_uuid(),
  practice_id uuid null references public.practices (id) on delete cascade,
  code text not null,
  name text not null,
  description text null,
  adjustment_type text not null,
  discount_mode text not null default 'PERCENTAGE',
  discount_value numeric(12, 2) not null default 0.00,
  currency text not null default 'USD',
  max_redemptions integer null,
  redemption_count integer not null default 0,
  valid_from timestamp with time zone null,
  valid_until timestamp with time zone null,
  referred_by_patient_id uuid null references public.patients (id) on delete set null,
  family_group_label text null,
  is_active boolean not null default true,
  created_by uuid null references public.profiles (id) on delete set null,
  created_at timestamp with time zone not null default timezone('utc', now()),
  updated_at timestamp with time zone not null default timezone('utc', now()),
  constraint billing_discount_codes_pkey primary key (id),
  constraint billing_discount_codes_type_check check (
    adjustment_type = any (array[
      'REFERRAL',
      'FAMILY_GROUP',
      'FRIENDS',
      'COURTESY_VOUCHER',
      'DONATION_PRO_BONO',
      'PROMOTIONAL',
      'PARTNER_BENEFIT'
    ])
  ),
  constraint billing_discount_codes_mode_check check (
    discount_mode = any (array['PERCENTAGE', 'FIXED_AMOUNT', 'FULL_WAIVER'])
  ),
  constraint billing_discount_codes_value_check check (discount_value >= 0)
);

create unique index if not exists idx_billing_discount_codes_practice_code
  on public.billing_discount_codes (practice_id, upper(code))
  where practice_id is not null;

create unique index if not exists idx_billing_discount_codes_global_code
  on public.billing_discount_codes (upper(code))
  where practice_id is null;

create table if not exists public.billing_adjustment_redemptions (
  id uuid not null default gen_random_uuid(),
  practice_id uuid null references public.practices (id) on delete set null,
  discount_code_id uuid null references public.billing_discount_codes (id) on delete set null,
  invoice_id uuid null references public.invoices (id) on delete set null,
  transaction_id uuid null references public.financial_transactions (id) on delete set null,
  session_id uuid null references public.odontogram_sessions (id) on delete set null,
  quote_id uuid null references public.dental_treatment_quotes (id) on delete set null,
  patient_id uuid null references public.patients (id) on delete set null,
  code_snapshot text null,
  voucher_reference text null,
  adjustment_type text not null,
  discount_mode text not null,
  discount_value numeric(12, 2) not null default 0.00,
  amount_deducted numeric(12, 2) not null default 0.00,
  currency text not null default 'USD',
  reason text null,
  is_non_monetary_donation boolean not null default false,
  applied_by uuid null references public.profiles (id) on delete set null,
  applied_at timestamp with time zone not null default timezone('utc', now()),
  constraint billing_adjustment_redemptions_pkey primary key (id)
);

create index if not exists idx_billing_redemptions_patient
  on public.billing_adjustment_redemptions using btree (patient_id, applied_at desc);

create index if not exists idx_billing_redemptions_session
  on public.billing_adjustment_redemptions using btree (session_id)
  where session_id is not null;

-- ============================================================================
-- 4. UPGRADE AUTO-INVOICE TRIGGER TO CARRY PRACTICE, ADJUSTMENTS & $0 DONATIONS
-- ============================================================================

create or replace function public.auto_generate_invoice_on_payment()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_invoice_id uuid;
  v_patient_id uuid;
  v_practice_id uuid;
  v_concept text;
  v_country_code text := 'AR';
  v_scope text := 'SINGLE_TRANSACTION';
  v_invoice_number text;
  v_rand_suffix text;
  v_line_items jsonb;
  v_adjustments jsonb := '[]'::jsonb;
  v_gross_amount numeric(12, 2);
  v_discount_total numeric(12, 2) := 0.00;
  v_donation_total numeric(12, 2) := 0.00;
  v_partner_coverage numeric(12, 2) := 0.00;
  v_patient_payable numeric(12, 2);
  v_is_non_monetary boolean := false;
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

  v_practice_id := new.practice_id;
  if v_practice_id is null and new.metadata ? 'practice_id' and nullif(new.metadata->>'practice_id', '') is not null then
    v_practice_id := (new.metadata->>'practice_id')::uuid;
  end if;

  if new.metadata ? 'patient_id' and nullif(new.metadata->>'patient_id', '') is not null then
    v_patient_id := (new.metadata->>'patient_id')::uuid;
  end if;
  v_concept := nullif(new.metadata->>'concept', '');
  if new.metadata ? 'country_code' and length(trim(coalesce(new.metadata->>'country_code', ''))) = 2 then
    v_country_code := upper(trim(new.metadata->>'country_code'));
  end if;

  if new.service_type::text = 'APPOINTMENT' then
    if v_patient_id is null or v_concept is null or v_practice_id is null then
      select
        coalesce(v_patient_id, a.patient_id),
        coalesce(v_concept, format('Appointment (%s)', a.service_type::text)),
        coalesce(v_practice_id, a.practice_id)
      into v_patient_id, v_concept, v_practice_id
      from public.appointments a
      where a.id = new.reference_id
      limit 1;
    end if;
  elsif new.service_type::text in ('DENTAL_PROCEDURE', 'ORTHODONTIC_TREATMENT') then
    if v_patient_id is null or v_concept is null then
      select
        coalesce(v_patient_id, q.patient_id),
        coalesce(v_concept, qi.description),
        coalesce(v_practice_id, q.practice_id)
      into v_patient_id, v_concept, v_practice_id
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
        ),
        coalesce(v_practice_id, os.practice_id)
      into v_patient_id, v_concept, v_practice_id
      from public.odontogram_sessions os
      where os.id = new.reference_id
      limit 1;
    end if;

    v_concept := coalesce(v_concept, 'Dental Procedure');
  else
    if v_patient_id is null or v_concept is null then
      select
        coalesce(v_patient_id, cr.patient_id),
        coalesce(v_concept, cr.diagnosis_summary, cr.specialty::text),
        coalesce(v_practice_id, cr.practice_id)
      into v_patient_id, v_concept, v_practice_id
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

  if new.metadata ? 'adjustments' and jsonb_typeof(new.metadata->'adjustments') = 'array' then
    v_adjustments := new.metadata->'adjustments';
  end if;

  v_gross_amount := coalesce(nullif(new.metadata->>'gross_total', '')::numeric, new.amount);
  v_discount_total := coalesce(nullif(new.metadata->>'discount_total', '')::numeric, 0.00);
  v_donation_total := coalesce(nullif(new.metadata->>'donation_waiver_total', '')::numeric, 0.00);
  v_partner_coverage := coalesce(nullif(new.metadata->>'partner_coverage_amount', '')::numeric, 0.00);
  v_patient_payable := coalesce(nullif(new.metadata->>'patient_copay_amount', '')::numeric, new.amount);
  v_is_non_monetary := coalesce((new.metadata->>'is_non_monetary')::boolean, false);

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
    practice_id,
    practitioner_id,
    patient_id,
    partner_id,
    concept,
    line_items,
    adjustments,
    gross_amount,
    discount_total,
    donation_waiver_total,
    partner_coverage_amount,
    patient_payable_amount,
    is_non_monetary,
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
    v_practice_id,
    new.practitioner_id,
    v_patient_id,
    new.billed_to_partner_id,
    v_concept,
    v_line_items,
    v_adjustments,
    v_gross_amount,
    v_discount_total,
    v_donation_total,
    v_partner_coverage,
    v_patient_payable,
    v_is_non_monetary,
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

-- ============================================================================
-- 5. SEED RESEARCH-BACKED CLINICAL MATERIALS, CONSUMABLES & SOFTWARE CATALOG
--    (Global Templates: practice_id IS NULL, cloneable per clinic/practice)
-- ============================================================================

insert into public.practice_inventory_items (
  practice_id, sku, name_en, name_es, category, item_type, specialty_scope,
  unit_of_measure, supplier_name, currency, unit_cost, markup_pct, suggested_unit_price,
  stock_quantity, min_stock_threshold, reorder_quantity, track_inventory,
  low_stock_price_multiplier, monthly_license_cost, estimated_monthly_uses, notes
) values
  -- ORTHODONTICS
  (null, 'ORTHO-BRK-MET', 'Metal Orthodontic Bracket Kit (Full Arch)', 'Kit de Brackets Metálicos (Arcada Completa)', 'ORTHODONTICS', 'MATERIAL', 'ORTHODONTICS', 'KIT', '3M Unitek / Ormco', 'USD', 42.00, 50.00, 63.00, 20, 5, 10, true, 1.05, null, null, 'Standard Roth/MBT 0.022 stainless steel bracket kit'),
  (null, 'ORTHO-BRK-CER', 'Ceramic / Sapphire Aesthetic Bracket Kit', 'Kit de Brackets Estéticos Cerámicos / Zafiro', 'ORTHODONTICS', 'MATERIAL', 'ORTHODONTICS', 'KIT', 'American Orthodontics', 'USD', 115.00, 45.00, 166.75, 10, 3, 5, true, 1.08, null, null, 'Translucent monocrystalline ceramic aesthetic brackets'),
  (null, 'ORTHO-BRK-SLF', 'Self-Ligating Bracket System Kit', 'Kit de Brackets Autoligables', 'ORTHODONTICS', 'MATERIAL', 'ORTHODONTICS', 'KIT', 'Damon / Ormco', 'USD', 145.00, 45.00, 210.25, 8, 2, 4, true, 1.08, null, null, 'Passive self-ligating bracket system'),
  (null, 'ORTHO-WIRE-NITI', 'Superelastic Thermal NiTi Archwire', 'Arco de NiTi Térmico Superelástico', 'ORTHODONTICS', 'CONSUMABLE', 'ORTHODONTICS', 'UNIT', 'Ormco / G&H', 'USD', 4.50, 80.00, 8.10, 80, 15, 40, true, 1.05, null, null, '0.014 / 0.016 / 0.016x0.022 thermal archwire'),
  (null, 'ORTHO-WIRE-SS', 'Stainless Steel Rectangular Archwire', 'Arco Rectangular de Acero Inoxidable', 'ORTHODONTICS', 'CONSUMABLE', 'ORTHODONTICS', 'UNIT', 'G&H Orthodontics', 'USD', 3.20, 80.00, 5.76, 80, 15, 40, true, 1.05, null, null, 'Finishing stainless steel archwire'),
  (null, 'ORTHO-ELAST-MOD', 'Elastomeric Ligatures & Power Chain Dose', 'Ligaduras Elastoméricas y Cadena de Poder (Dosis)', 'ORTHODONTICS', 'CONSUMABLE', 'ORTHODONTICS', 'UNIT', 'Morelli / 3M', 'USD', 2.00, 100.00, 4.00, 120, 25, 60, true, 1.00, null, null, 'Per-session elastomeric ties and chain consumption'),
  (null, 'ORTHO-BAND-TUBE', 'Molar Bands & Bondable Buccal Tubes (Pair)', 'Bandas Molares y Tubos Bucales (Par)', 'ORTHODONTICS', 'MATERIAL', 'ORTHODONTICS', 'PAIR', '3M Unitek', 'USD', 9.50, 60.00, 15.20, 40, 10, 20, true, 1.05, null, null, 'First/second molar bands or bondable tubes'),
  (null, 'ORTHO-ADH-BOND', 'Light-Cure Orthodontic Adhesive & Primer Dose', 'Adhesivo Ortodóncico Fotopolimerizable y Primer (Dosis)', 'ORTHODONTICS', 'CONSUMABLE', 'ORTHODONTICS', 'SESSION', '3M Transbond XT', 'USD', 7.50, 70.00, 12.75, 50, 10, 25, true, 1.05, null, null, 'Per-arch bonding resin + etching gel allocation'),
  (null, 'ORTHO-ALIGN-SHT', 'Clear Aligner Thermoforming Sheet (PET-G / Multi-layer)', 'Placa Termoformable para Alineadores Transparentes', 'ORTHODONTICS', 'MATERIAL', 'ORTHODONTICS', 'SHEET', 'Zendura / Scheu', 'USD', 6.80, 85.00, 12.58, 100, 20, 50, true, 1.08, null, null, 'In-house clear aligner thermoforming sheet per stage'),
  (null, 'ORTHO-RET-ESSIX', 'Thermoformed Retainer Sheet (Essix / Vivera)', 'Placa de Contención Termoformada (Essix)', 'ORTHODONTICS', 'MATERIAL', 'ORTHODONTICS', 'ARCH', 'Dentsply Sirona', 'USD', 8.50, 100.00, 17.00, 40, 10, 20, true, 1.05, null, null, 'Post-treatment retention plate per arch'),
  (null, 'ORTHO-TAD-MINI', 'Orthodontic Mini-Implant / TAD (Titanium)', 'Microimplante Ortodóncico / TAD de Titanio', 'ORTHODONTICS', 'MATERIAL', 'ORTHODONTICS', 'UNIT', 'Jeil / VectorTAS', 'USD', 38.00, 60.00, 60.80, 12, 4, 6, true, 1.10, null, null, 'Temporary anchorage screw for orthodontic biomechanics'),

  -- RESTORATIVE / OPERATIVE DENTISTRY
  (null, 'REST-COMP-NANO', 'Nano-Hybrid Composite Resin (Restorative Dose)', 'Resina Compuesta Nanohíbrida (Dosis Restauradora)', 'RESTORATIVE', 'CONSUMABLE', 'DENTISTRY', 'UNIT', '3M Filtek / Kerr', 'USD', 6.50, 85.00, 12.03, 90, 20, 40, true, 1.05, null, null, 'Per-tooth compule/syringe dose (A1/A2/A3 shades)'),
  (null, 'REST-BOND-ETCH', 'Universal Adhesive System & 37% Phosphoric Etch Dose', 'Adhesivo Universal y Ácido Grabador 37% (Dosis)', 'RESTORATIVE', 'CONSUMABLE', 'DENTISTRY', 'SESSION', '3M Scotchbond / Ivoclar', 'USD', 4.20, 80.00, 7.56, 100, 20, 50, true, 1.00, null, null, 'Microbrushes, etchant syringe tip, and adhesive drop'),
  (null, 'REST-GIC-LINER', 'Glass Ionomer Base / Liner Cement Dose', 'Ionómero Vítreo Base / Protector Pulpar (Dosis)', 'RESTORATIVE', 'CONSUMABLE', 'DENTISTRY', 'UNIT', 'GC Fuji / 3M Vitrebond', 'USD', 4.80, 75.00, 8.40, 60, 12, 30, true, 1.05, null, null, 'Light-cure or capsule glass ionomer liner'),
  (null, 'REST-MATX-KIT', 'Sectional Matrix Band, Ring & Wedge Disposable Kit', 'Matriz Seccional, Cuña y Aislamiento (Kit Descartable)', 'RESTORATIVE', 'CONSUMABLE', 'DENTISTRY', 'KIT', 'Garrison / Palodent', 'USD', 3.50, 75.00, 6.13, 80, 15, 40, true, 1.00, null, null, 'Interproximal contact restoration matrix and wedges'),

  -- ENDODONTICS
  (null, 'ENDO-FILES-NITI', 'Single-Patient Rotary NiTi Endodontic File Set', 'Set de Limas Rotatorias NiTi (Uso Único por Paciente)', 'ENDODONTICS', 'CONSUMABLE', 'DENTISTRY', 'KIT', 'Dentsply ProTaper / FKG', 'USD', 26.00, 55.00, 40.30, 30, 8, 15, true, 1.10, null, null, 'Single-patient shaping and finishing rotary files'),
  (null, 'ENDO-OBT-SEAL', 'Gutta-Percha Cones & Bioceramic Sealer Dose', 'Conos de Gutapercha y Sellador Biocerámico (Dosis)', 'ENDODONTICS', 'CONSUMABLE', 'DENTISTRY', 'UNIT', 'Brasseler / Angelus', 'USD', 11.00, 65.00, 18.15, 45, 10, 20, true, 1.05, null, null, 'Canal obturation cones + bioceramic root sealer'),
  (null, 'ENDO-DAM-ISO', 'Rubber Dam Isolation Sheet, Irrigation & Endo Needles', 'Dique de Goma, Irrigación NaOCl/EDTA y Agujas Endo', 'ENDODONTICS', 'CONSUMABLE', 'DENTISTRY', 'KIT', 'Coltene / Ultradent', 'USD', 5.50, 70.00, 9.35, 70, 15, 35, true, 1.00, null, null, 'Absolute isolation and canal disinfection consumables'),

  -- SURGERY & IMPLANTOLOGY
  (null, 'SURG-IMP-TIT', 'Titanium Dental Implant Fixture + Cover Screw', 'Implante Dental de Titanio + Tornillo de Cierre', 'SURGERY_IMPLANTOLOGY', 'MATERIAL', 'DENTISTRY', 'UNIT', 'Straumann / Neodent', 'USD', 165.00, 50.00, 247.50, 10, 3, 5, true, 1.10, null, null, 'Internal hex / Morse taper titanium implant fixture'),
  (null, 'SURG-GRAFT-MEM', 'Xenograft Bone Particulate (0.5g) & Collagen Membrane', 'Injerto Óseo Particulado (0.5g) y Membrana de Colágeno', 'SURGERY_IMPLANTOLOGY', 'MATERIAL', 'DENTISTRY', 'KIT', 'Geistlich Bio-Oss', 'USD', 110.00, 45.00, 159.50, 8, 2, 4, true, 1.10, null, null, 'Guided bone regeneration kit'),
  (null, 'SURG-ANEST-SUT', 'Local Anesthetic Carpules (Articaine 4%) + Sterile Suture Kit', 'Anestesia Local (Articaína 4%) + Sutura Estéril y Hoja Bisturí', 'SURGERY_IMPLANTOLOGY', 'CONSUMABLE', 'DENTISTRY', 'KIT', 'Septodont / Ethicon', 'USD', 7.20, 75.00, 12.60, 80, 20, 40, true, 1.05, null, null, '2 carpules + sterile needles + 4-0 suture + blade'),

  -- PROSTHODONTICS
  (null, 'PROS-IMP-PVS', 'PVS / Alginate Precision Impression Material Dose', 'Material de Impresión Silicona PVS / Alginato (Dosis)', 'PROSTHODONTICS', 'CONSUMABLE', 'DENTISTRY', 'ARCH', '3M Express / Zhermack', 'USD', 8.00, 70.00, 13.60, 50, 10, 25, true, 1.05, null, null, 'Light/heavy body PVS or chromatic alginate per arch'),
  (null, 'PROS-CEM-DUAL', 'Dual-Cure Resin Luting Cement & Retraction Cord Dose', 'Cemento Resinoso Dual e Hilo Retractor Gingival (Dosis)', 'PROSTHODONTICS', 'CONSUMABLE', 'DENTISTRY', 'UNIT', 'Ivoclar Variolink / 3M RelyX', 'USD', 12.50, 65.00, 20.63, 40, 8, 20, true, 1.05, null, null, 'Crown/veneer adhesive cementation dose'),

  -- PREVENTIVE, HYGIENE & PPE / STERILIZATION
  (null, 'PREV-PROPHY-FL', 'Prophylaxis Paste, Polish Cup & Fluoride Varnish Dose', 'Pasta Profiláctica, Copa de Pulido y Barniz de Flúor', 'PREVENTIVE_HYGIENE', 'CONSUMABLE', 'DENTISTRY', 'SESSION', '3M Vanish / Young', 'USD', 4.00, 90.00, 7.60, 100, 20, 50, true, 1.00, null, null, 'Preventive hygiene and desensitizing varnish'),
  (null, 'PPE-STERIL-PCK', 'Chairside Biosecurity, PPE & Autoclave Sterilization Pack', 'Kit de Bioseguridad, EPP y Esterilización por Sesión', 'PPE_STERILIZATION', 'CONSUMABLE', 'ALL', 'SESSION', 'Clinic Supply / Henry Schein', 'USD', 4.50, 60.00, 7.20, 200, 40, 100, true, 1.00, null, null, 'Nitrile gloves, ASTM mask, patient bib, saliva ejector, autoclave pouches, surface barriers'),
  (null, 'IOS-TIP-BARR', 'Intraoral Scanner Protective Sleeve & Autoclavable Tip Wear', 'Funda Protectora y Desgaste de Punta de Escáner Intraoral', 'DIAGNOSTICS_IMAGING', 'CONSUMABLE', 'DENTISTRY', 'SCAN', '3Shape / Align / Medit', 'USD', 3.50, 70.00, 5.95, 100, 20, 50, true, 1.05, null, null, 'Single-use wand barrier sleeve + tip lifecycle amortization'),

  -- SOFTWARE & DIGITAL EQUIPMENT EXPENSES (Non-inventory amortized per-use / per-session fees)
  (null, 'SW-IOS-SCAN', 'Intraoral 3D Scanner Hardware & Cloud Care Fee (iTero / TRIOS / Medit)', 'Uso de Escáner Intraoral 3D y Plan Cloud (iTero / TRIOS / Medit)', 'SOFTWARE_DIGITAL', 'SOFTWARE_FEE', 'DENTISTRY', 'SCAN', 'Align / 3Shape / Medit', 'USD', 8.50, 45.00, 12.33, 0, 0, 0, false, 1.00, 250.00, 30, 'Amortized scanner care subscription & cloud STL storage per scan'),
  (null, 'SW-ORTHO-SIM', 'Orthodontic 3D Simulation & Cephalometric Software Fee', 'Software de Simulación 3D y Cefalometría (Dolphin / OrthoAnalyzer)', 'SOFTWARE_DIGITAL', 'SOFTWARE_FEE', 'ORTHODONTICS', 'SESSION', 'Dolphin / 3Shape', 'USD', 10.00, 40.00, 14.00, 0, 0, 0, false, 1.00, 200.00, 20, 'Digital cephalometric tracing, VTO, and aligner staging license'),
  (null, 'SW-CBCT-XRAY', 'Digital Radiography Sensor / CBCT & PACS Cloud Fee', 'Sensor Radiográfico Digital / CBCT y Almacenamiento PACS', 'SOFTWARE_DIGITAL', 'EQUIPMENT_USAGE', 'DENTISTRY', 'SCAN', 'Carestream / Vatech', 'USD', 6.00, 50.00, 9.00, 0, 0, 0, false, 1.00, 180.00, 30, 'Per-capture digital imaging and cloud archiving cost'),
  (null, 'SW-3DPRINT-MOD', 'In-House 3D Dental Printer Resin, Wash & Slicer Allocation', 'Impresión 3D de Modelo Dental (Resina, Lavado y Software Slicer)', 'SOFTWARE_DIGITAL', 'EQUIPMENT_USAGE', 'ORTHODONTICS', 'ARCH', 'SprintRay / Formlabs', 'USD', 7.50, 60.00, 12.00, 40, 10, 20, true, 1.05, 120.00, 25, '3D model resin + IPA wash + UV cure per printed arch'),
  (null, 'SW-EHR-OVERHEAD', 'Clinical Software, Digital E-Consent & Chairside Overhead', 'Software Clínico, Consentimiento Digital y Gastos de Consultorio', 'GENERAL_CLINICAL', 'SESSION_OVERHEAD', 'ALL', 'SESSION', 'Vitalis Practice Ops', 'USD', 5.00, 20.00, 6.00, 0, 0, 0, false, 1.00, 250.00, 50, 'Per-session practice management software and digital operations fee'),

  -- OTHER SPECIALTIES (PSYCHOLOGY / GENERAL CLINICAL)
  (null, 'CLIN-PSYCH-TEST', 'Standardized Psychometric Test Protocol & Scoring Sheet', 'Protocolo de Evaluación Psicométrica y Hoja de Puntaje', 'GENERAL_CLINICAL', 'CONSUMABLE', 'PSYCHOLOGY', 'UNIT', 'TEA Ediciones / Pearson', 'USD', 6.00, 50.00, 9.00, 50, 10, 25, true, 1.00, null, null, 'Licensed printed or digital psychometric test administration unit')
on conflict do nothing;

-- ============================================================================
-- 6. ROW LEVEL SECURITY POLICIES
-- ============================================================================

alter table public.practices enable row level security;
alter table public.practice_practitioners enable row level security;
alter table public.practice_inventory_items enable row level security;
alter table public.inventory_price_history enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.billing_discount_codes enable row level security;
alter table public.billing_adjustment_redemptions enable row level security;

create or replace function public.is_practice_member_or_exec(
  p_practice_id uuid,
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
        pr.role::text in ('SYSTEM_ADMIN', 'CLINICAL_DIRECTOR', 'FINANCE_ADMIN')
        or coalesce(pr.is_department_head, false) = true
      )
  )
  or exists (
    select 1
    from public.practice_practitioners pp
    where pp.practice_id = p_practice_id
      and pp.practitioner_id = p_uid
      and pp.is_active = true
  )
  or exists (
    select 1
    from public.practices p
    where p.id = p_practice_id
      and p.created_by = p_uid
      and p.deleted_at is null
  );
$$;

-- Practices policies
drop policy if exists "practices_select_authenticated" on public.practices;
create policy "practices_select_authenticated"
on public.practices for select to authenticated
using (deleted_at is null);

drop policy if exists "practices_insert_clinical" on public.practices;
create policy "practices_insert_clinical"
on public.practices for insert to authenticated
with check (
  exists (
    select 1 from public.profiles pr
    where pr.id = auth.uid()
      and pr.is_active = true
      and pr.role::text <> 'PATIENT'
  )
);

drop policy if exists "practices_update_member" on public.practices;
create policy "practices_update_member"
on public.practices for update to authenticated
using (public.is_practice_member_or_exec(id, auth.uid()))
with check (public.is_practice_member_or_exec(id, auth.uid()));

-- Practice practitioners policies
drop policy if exists "practice_practitioners_select" on public.practice_practitioners;
create policy "practice_practitioners_select"
on public.practice_practitioners for select to authenticated
using (
  practitioner_id = auth.uid()
  or public.is_practice_member_or_exec(practice_id, auth.uid())
);

drop policy if exists "practice_practitioners_manage" on public.practice_practitioners;
create policy "practice_practitioners_manage"
on public.practice_practitioners for all to authenticated
using (public.is_practice_member_or_exec(practice_id, auth.uid()))
with check (public.is_practice_member_or_exec(practice_id, auth.uid()));

-- Inventory items policies (templates readable by all authenticated clinical users; practice items scoped to members/execs)
drop policy if exists "practice_inventory_select" on public.practice_inventory_items;
create policy "practice_inventory_select"
on public.practice_inventory_items for select to authenticated
using (
  practice_id is null
  or public.is_practice_member_or_exec(practice_id, auth.uid())
);

drop policy if exists "practice_inventory_manage" on public.practice_inventory_items;
create policy "practice_inventory_manage"
on public.practice_inventory_items for all to authenticated
using (
  practice_id is not null
  and public.is_practice_member_or_exec(practice_id, auth.uid())
)
with check (
  practice_id is not null
  and public.is_practice_member_or_exec(practice_id, auth.uid())
);

-- Inventory price history & movements policies
drop policy if exists "inventory_price_history_member" on public.inventory_price_history;
create policy "inventory_price_history_member"
on public.inventory_price_history for all to authenticated
using (
  practice_id is null
  or public.is_practice_member_or_exec(practice_id, auth.uid())
)
with check (
  practice_id is null
  or public.is_practice_member_or_exec(practice_id, auth.uid())
);

drop policy if exists "inventory_movements_member" on public.inventory_movements;
create policy "inventory_movements_member"
on public.inventory_movements for all to authenticated
using (public.is_practice_member_or_exec(practice_id, auth.uid()))
with check (public.is_practice_member_or_exec(practice_id, auth.uid()));

-- Billing discount codes & redemptions policies
drop policy if exists "billing_discount_codes_select" on public.billing_discount_codes;
create policy "billing_discount_codes_select"
on public.billing_discount_codes for select to authenticated
using (
  practice_id is null
  or public.is_practice_member_or_exec(practice_id, auth.uid())
);

drop policy if exists "billing_discount_codes_manage" on public.billing_discount_codes;
create policy "billing_discount_codes_manage"
on public.billing_discount_codes for all to authenticated
using (
  practice_id is null
  or public.is_practice_member_or_exec(practice_id, auth.uid())
)
with check (
  practice_id is null
  or public.is_practice_member_or_exec(practice_id, auth.uid())
);

drop policy if exists "billing_redemptions_select" on public.billing_adjustment_redemptions;
create policy "billing_redemptions_select"
on public.billing_adjustment_redemptions for select to authenticated
using (
  public.is_dental_quote_patient_owner(patient_id, auth.uid())
  or (practice_id is not null and public.is_practice_member_or_exec(practice_id, auth.uid()))
  or applied_by = auth.uid()
);

drop policy if exists "billing_redemptions_insert" on public.billing_adjustment_redemptions;
create policy "billing_redemptions_insert"
on public.billing_adjustment_redemptions for insert to authenticated
with check (
  exists (
    select 1 from public.profiles pr
    where pr.id = auth.uid()
      and pr.is_active = true
      and pr.role::text <> 'PATIENT'
  )
);

commit;
