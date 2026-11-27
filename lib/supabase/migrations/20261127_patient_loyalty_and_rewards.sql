-- Migration: Patient Engagement Ledger, Loyalty Tier Ranking & Automatic Voucher Grants
-- Connects completed appointments and completed questionnaires to Vitalis's existing
-- `public.billing_discount_codes` engine (`COURTESY_VOUCHER` / `PROMOTIONAL`) with
-- idempotent anti-farming deduplication and strict role-scoped RLS.

begin;

-- ============================================================================
-- 1. public.patient_engagement_events (Append-Only Points Audit Ledger)
-- ============================================================================
create table if not exists public.patient_engagement_events (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  user_id uuid null references public.profiles(id) on delete set null,
  event_type text not null check (
    event_type in (
      'APPOINTMENT_COMPLETED',
      'QUESTIONNAIRE_COMPLETED',
      'CONSENT_SIGNED_TIMELY',
      'REFERRAL_CONVERTED',
      'MANUAL_BONUS'
    )
  ),
  points integer not null check (points >= 0 and points <= 1000),
  reference_table text null,
  reference_id uuid null,
  dedupe_key text not null unique,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists idx_patient_engagement_events_patient
  on public.patient_engagement_events (patient_id, created_at desc);

-- ============================================================================
-- 2. public.patient_loyalty_profiles (O(1) Tier & Scheduling Priority Summary)
-- ============================================================================
create table if not exists public.patient_loyalty_profiles (
  patient_id uuid primary key references public.patients(id) on delete cascade,
  total_points integer not null default 0 check (total_points >= 0),
  completed_questionnaires_count integer not null default 0 check (completed_questionnaires_count >= 0),
  completed_appointments_count integer not null default 0 check (completed_appointments_count >= 0),
  tier text not null default 'STANDARD' check (
    tier in ('STANDARD', 'SILVER', 'GOLD', 'PRIORITY_CARE')
  ),
  scheduling_priority integer not null default 0 check (scheduling_priority >= 0 and scheduling_priority <= 3),
  last_activity_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

-- ============================================================================
-- 3. public.patient_reward_grants (Auto-Issued Vouchers & Special Offers)
-- ============================================================================
create table if not exists public.patient_reward_grants (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  discount_code_id uuid null references public.billing_discount_codes(id) on delete set null,
  source_event_id uuid null references public.patient_engagement_events(id) on delete set null,
  voucher_code text not null,
  title text not null,
  adjustment_type text not null default 'COURTESY_VOUCHER',
  discount_mode text not null default 'PERCENTAGE' check (
    discount_mode in ('PERCENTAGE', 'FIXED_AMOUNT', 'FULL_WAIVER')
  ),
  discount_value numeric(12, 2) not null default 0.00 check (discount_value >= 0),
  tier_unlocked text not null default 'STANDARD' check (
    tier_unlocked in ('STANDARD', 'SILVER', 'GOLD', 'PRIORITY_CARE')
  ),
  status text not null default 'AVAILABLE' check (
    status in ('AVAILABLE', 'REDEEMED', 'EXPIRED')
  ),
  expires_at timestamptz null,
  redeemed_at timestamptz null,
  created_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists idx_patient_reward_grants_patient
  on public.patient_reward_grants (patient_id, status, created_at desc);

-- ============================================================================
-- 4. Row-Level Security (Strict Own-Patient vs. Active Clinic Staff)
-- ============================================================================
alter table public.patient_engagement_events enable row level security;
alter table public.patient_loyalty_profiles enable row level security;
alter table public.patient_reward_grants enable row level security;

create or replace function public.can_read_patient_loyalty(p_patient_id uuid, p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.patients pt
    where pt.id = p_patient_id
      and pt.user_id = p_uid
      and pt.deleted_at is null
  )
  or exists (
    select 1
    from public.profiles pr
    where pr.id = p_uid
      and pr.is_active = true
      and (
        upper(pr.role::text) in (
          'SYSTEM_ADMIN',
          'CLINICAL_DIRECTOR',
          'FINANCE_ADMIN',
          'AUDITOR',
          'PSYCHOLOGIST',
          'PHYSICIAN',
          'DENTIST',
          'ORTHODONTIST',
          'ODONTOLOGIST',
          'CLINICAL_ASSISTANT'
        )
        or pr.is_department_head = true
      )
  );
$$;

drop policy if exists "patient_engagement_events_select" on public.patient_engagement_events;
create policy "patient_engagement_events_select"
  on public.patient_engagement_events
  for select
  to authenticated
  using (public.can_read_patient_loyalty(patient_id, auth.uid()));

drop policy if exists "patient_loyalty_profiles_select" on public.patient_loyalty_profiles;
create policy "patient_loyalty_profiles_select"
  on public.patient_loyalty_profiles
  for select
  to authenticated
  using (public.can_read_patient_loyalty(patient_id, auth.uid()));

drop policy if exists "patient_reward_grants_select" on public.patient_reward_grants;
create policy "patient_reward_grants_select"
  on public.patient_reward_grants
  for select
  to authenticated
  using (public.can_read_patient_loyalty(patient_id, auth.uid()));

-- ============================================================================
-- 5. SECURITY DEFINER RPC: award_patient_engagement_rpc
--    Atomically records points idempotently, updates loyalty tier & scheduling
--    priority, and optionally mints a single-use COURTESY_VOUCHER in
--    public.billing_discount_codes linked via public.patient_reward_grants.
-- ============================================================================
create or replace function public.award_patient_engagement_rpc(
  p_patient_id uuid,
  p_user_id uuid,
  p_event_type text,
  p_points integer,
  p_reference_table text default null,
  p_reference_id uuid default null,
  p_dedupe_key text default null,
  p_issue_voucher boolean default false,
  p_voucher_discount_pct numeric default 5,
  p_voucher_title text default 'Vitalis Loyalty Courtesy Voucher',
  p_voucher_valid_days integer default 60
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event_id uuid;
  v_prev_points integer := 0;
  v_prev_q_count integer := 0;
  v_prev_apt_count integer := 0;
  v_prev_tier text := 'STANDARD';
  v_new_points integer;
  v_new_q_count integer;
  v_new_apt_count integer;
  v_new_tier text;
  v_new_priority integer;
  v_should_issue_voucher boolean := coalesce(p_issue_voucher, false);
  v_voucher_pct numeric := greatest(0, least(50, coalesce(p_voucher_discount_pct, 5)));
  v_voucher_code text := null;
  v_discount_code_id uuid := null;
  v_grant_id uuid := null;
  v_expires_at timestamptz := null;
begin
  if auth.uid() is null and auth.role() <> 'service_role' then
    raise exception 'Unauthorized loyalty engagement award';
  end if;

  if p_patient_id is null or coalesce(p_points, 0) <= 0 or coalesce(p_dedupe_key, '') = '' then
    return jsonb_build_object('awarded', false);
  end if;

  -- Idempotent event insert
  insert into public.patient_engagement_events (
    patient_id,
    user_id,
    event_type,
    points,
    reference_table,
    reference_id,
    dedupe_key
  )
  values (
    p_patient_id,
    p_user_id,
    p_event_type,
    p_points,
    p_reference_table,
    p_reference_id,
    p_dedupe_key
  )
  on conflict (dedupe_key) do nothing
  returning id into v_event_id;

  if v_event_id is null then
    return jsonb_build_object('awarded', false, 'duplicate', true);
  end if;

  select total_points, completed_questionnaires_count, completed_appointments_count, tier
    into v_prev_points, v_prev_q_count, v_prev_apt_count, v_prev_tier
  from public.patient_loyalty_profiles
  where patient_id = p_patient_id
  for update;

  if not found then
    v_prev_points := 0;
    v_prev_q_count := 0;
    v_prev_apt_count := 0;
    v_prev_tier := 'STANDARD';
  end if;

  v_new_points := v_prev_points + p_points;
  v_new_q_count := v_prev_q_count + case when p_event_type = 'QUESTIONNAIRE_COMPLETED' then 1 else 0 end;
  v_new_apt_count := v_prev_apt_count + case when p_event_type = 'APPOINTMENT_COMPLETED' then 1 else 0 end;

  if v_new_points >= 500 then
    v_new_tier := 'PRIORITY_CARE';
    v_new_priority := 3;
  elsif v_new_points >= 250 then
    v_new_tier := 'GOLD';
    v_new_priority := 2;
  elsif v_new_points >= 100 then
    v_new_tier := 'SILVER';
    v_new_priority := 1;
  else
    v_new_tier := 'STANDARD';
    v_new_priority := 0;
  end if;

  insert into public.patient_loyalty_profiles (
    patient_id,
    total_points,
    completed_questionnaires_count,
    completed_appointments_count,
    tier,
    scheduling_priority,
    last_activity_at,
    updated_at
  )
  values (
    p_patient_id,
    v_new_points,
    v_new_q_count,
    v_new_apt_count,
    v_new_tier,
    v_new_priority,
    timezone('utc'::text, now()),
    timezone('utc'::text, now())
  )
  on conflict (patient_id) do update
    set total_points = excluded.total_points,
        completed_questionnaires_count = excluded.completed_questionnaires_count,
        completed_appointments_count = excluded.completed_appointments_count,
        tier = excluded.tier,
        scheduling_priority = excluded.scheduling_priority,
        last_activity_at = excluded.last_activity_at,
        updated_at = excluded.updated_at;

  -- Auto-issue voucher on first completed questionnaire, tier upgrade, or explicit request
  if not v_should_issue_voucher then
    if p_event_type = 'QUESTIONNAIRE_COMPLETED' and v_prev_q_count = 0 then
      v_should_issue_voucher := true;
      v_voucher_pct := 5;
    elsif v_new_tier <> v_prev_tier then
      v_should_issue_voucher := true;
      v_voucher_pct := case v_new_tier
        when 'PRIORITY_CARE' then 15
        when 'GOLD' then 10
        when 'SILVER' then 5
        else 5
      end;
    elsif (v_new_points / 250) > (v_prev_points / 250) then
      v_should_issue_voucher := true;
      v_voucher_pct := 10;
    end if;
  end if;

  if v_should_issue_voucher and v_voucher_pct > 0 then
    v_voucher_code := 'VIT-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    v_expires_at := timezone('utc'::text, now()) + make_interval(days => greatest(7, coalesce(p_voucher_valid_days, 60)));

    insert into public.billing_discount_codes (
      practice_id,
      code,
      name,
      description,
      adjustment_type,
      discount_mode,
      discount_value,
      currency,
      max_redemptions,
      valid_from,
      valid_until,
      is_active
    )
    values (
      null,
      v_voucher_code,
      coalesce(p_voucher_title, 'Vitalis Loyalty Courtesy Voucher'),
      'Auto-issued loyalty voucher for patient engagement tier ' || v_new_tier,
      'COURTESY_VOUCHER',
      'PERCENTAGE',
      v_voucher_pct,
      'USD',
      1,
      timezone('utc'::text, now()),
      v_expires_at,
      true
    )
    returning id into v_discount_code_id;

    insert into public.patient_reward_grants (
      patient_id,
      discount_code_id,
      source_event_id,
      voucher_code,
      title,
      adjustment_type,
      discount_mode,
      discount_value,
      tier_unlocked,
      status,
      expires_at
    )
    values (
      p_patient_id,
      v_discount_code_id,
      v_event_id,
      v_voucher_code,
      coalesce(p_voucher_title, 'Vitalis Loyalty Courtesy Voucher'),
      'COURTESY_VOUCHER',
      'PERCENTAGE',
      v_voucher_pct,
      v_new_tier,
      'AVAILABLE',
      v_expires_at
    )
    returning id into v_grant_id;
  end if;

  return jsonb_build_object(
    'awarded', true,
    'event_id', v_event_id,
    'points_added', p_points,
    'total_points', v_new_points,
    'previous_tier', v_prev_tier,
    'new_tier', v_new_tier,
    'tier_upgraded', (v_new_tier <> v_prev_tier),
    'scheduling_priority', v_new_priority,
    'voucher_code', v_voucher_code,
    'discount_value', case when v_voucher_code is not null then v_voucher_pct else null end,
    'discount_mode', case when v_voucher_code is not null then 'PERCENTAGE' else null end,
    'grant_id', v_grant_id
  );
end;
$$;

grant select on public.patient_engagement_events to authenticated;
grant select on public.patient_loyalty_profiles to authenticated;
grant select on public.patient_reward_grants to authenticated;
grant execute on function public.award_patient_engagement_rpc(
  uuid, uuid, text, integer, text, uuid, text, boolean, numeric, text, integer
) to authenticated;

notify pgrst, 'reload schema';

commit;
