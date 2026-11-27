-- Migration: Phase 1 Internal-First Notifications Core, Preferences, Transactional Outbox & Webhook Inbox
-- Enables in-platform real-time notifications for all Vitalis Platform roles while preparing
-- idempotent outbox delivery and inbound webhook tables for Email, Web Push, Payment Gateways,
-- Google Calendar, and WhatsApp Cloud API.

begin;

-- ============================================================================
-- 1. public.notifications (In-Platform Bell & Inbox)
-- ============================================================================
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null default gen_random_uuid(),
  recipient_user_id uuid not null references public.profiles(id) on delete cascade,
  actor_user_id uuid null references public.profiles(id) on delete set null,
  event_type text not null,
  category text not null check (
    category in (
      'APPOINTMENT',
      'CONSENT',
      'QUOTE',
      'PAYMENT',
      'INVENTORY',
      'VALIDATION',
      'ISSUE',
      'MESSAGE'
    )
  ),
  severity text not null default 'INFO' check (
    severity in ('INFO', 'ACTION_REQUIRED', 'WARNING', 'CRITICAL')
  ),
  title_key text not null,
  body_key text not null,
  params jsonb not null default '{}'::jsonb,
  action_url text null,
  reference_table text null,
  reference_id uuid null,
  dedupe_key text null,
  group_key text null,
  read_at timestamptz null,
  archived_at timestamptz null,
  expires_at timestamptz null,
  created_at timestamptz not null default timezone('utc'::text, now())
);

-- Fast O(1) unread count for AppHeader bell
create index if not exists idx_notifications_recipient_unread
  on public.notifications (recipient_user_id, created_at desc)
  where read_at is null and archived_at is null;

-- Fast paginated inbox queries
create index if not exists idx_notifications_recipient_inbox
  on public.notifications (recipient_user_id, created_at desc)
  where archived_at is null;

-- Deduplication guard (prevents duplicate alerts on retries/crons)
create unique index if not exists uq_notifications_recipient_dedupe
  on public.notifications (recipient_user_id, dedupe_key)
  where dedupe_key is not null;

-- Immutability guard: authenticated clients may only update read_at / archived_at
create or replace function public.guard_notifications_client_update_fn()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() = 'authenticated' then
    if new.recipient_user_id is distinct from old.recipient_user_id
       or new.actor_user_id is distinct from old.actor_user_id
       or new.event_id is distinct from old.event_id
       or new.event_type is distinct from old.event_type
       or new.category is distinct from old.category
       or new.severity is distinct from old.severity
       or new.title_key is distinct from old.title_key
       or new.body_key is distinct from old.body_key
       or new.params is distinct from old.params
       or new.action_url is distinct from old.action_url
       or new.reference_table is distinct from old.reference_table
       or new.reference_id is distinct from old.reference_id
       or new.dedupe_key is distinct from old.dedupe_key
       or new.group_key is distinct from old.group_key
       or new.created_at is distinct from old.created_at then
      raise exception 'Forbidden: Only read_at and archived_at may be updated on notifications.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_notifications_guard_client_update on public.notifications;
create trigger trg_notifications_guard_client_update
  before update on public.notifications
  for each row
  execute function public.guard_notifications_client_update_fn();

alter table public.notifications enable row level security;

drop policy if exists "notifications_select_own" on public.notifications;
create policy "notifications_select_own"
  on public.notifications
  for select
  to authenticated
  using (recipient_user_id = auth.uid());

drop policy if exists "notifications_update_own" on public.notifications;
create policy "notifications_update_own"
  on public.notifications
  for update
  to authenticated
  using (recipient_user_id = auth.uid())
  with check (recipient_user_id = auth.uid());

-- ============================================================================
-- 2. public.notification_preferences (Per-User Channel & Quiet Hours)
-- ============================================================================
create table if not exists public.notification_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  preferred_locale text not null default 'es' check (preferred_locale in ('en', 'es')),
  in_app_enabled boolean not null default true,
  web_push_enabled boolean not null default false,
  email_enabled boolean not null default true,
  email_digest_frequency text not null default 'IMMEDIATE' check (
    email_digest_frequency in ('IMMEDIATE', 'DAILY', 'OFF')
  ),
  whatsapp_enabled boolean not null default false,
  whatsapp_phone_e164 text null,
  whatsapp_opt_in_at timestamptz null,
  quiet_hours jsonb null,
  muted_categories text[] not null default '{}',
  updated_at timestamptz not null default timezone('utc'::text, now())
);

alter table public.notification_preferences enable row level security;

drop policy if exists "notification_preferences_select_own" on public.notification_preferences;
create policy "notification_preferences_select_own"
  on public.notification_preferences
  for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "notification_preferences_insert_own" on public.notification_preferences;
create policy "notification_preferences_insert_own"
  on public.notification_preferences
  for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "notification_preferences_update_own" on public.notification_preferences;
create policy "notification_preferences_update_own"
  on public.notification_preferences
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- ============================================================================
-- 3. public.notification_deliveries (Transactional Outbox + DLQ)
-- ============================================================================
create table if not exists public.notification_deliveries (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null,
  notification_id uuid not null references public.notifications(id) on delete cascade,
  recipient_user_id uuid not null references public.profiles(id) on delete cascade,
  channel text not null check (
    channel in ('WEB_PUSH', 'EMAIL', 'WHATSAPP', 'GOOGLE_CALENDAR')
  ),
  provider_key text not null,
  idempotency_key text not null unique,
  payload_sanitized jsonb not null default '{}'::jsonb,
  status text not null default 'QUEUED' check (
    status in ('QUEUED', 'PROCESSING', 'SENT', 'FAILED', 'DEAD_LETTER', 'SKIPPED')
  ),
  provider_message_id text null,
  attempts int not null default 0,
  max_attempts int not null default 5,
  locked_at timestamptz null,
  locked_by text null,
  next_retry_at timestamptz not null default timezone('utc'::text, now()),
  last_error_code text null,
  last_error text null,
  sent_at timestamptz null,
  created_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists idx_notification_deliveries_poll
  on public.notification_deliveries (next_retry_at)
  where status in ('QUEUED', 'FAILED');

alter table public.notification_deliveries enable row level security;

drop policy if exists "notification_deliveries_admin_read" on public.notification_deliveries;
create policy "notification_deliveries_admin_read"
  on public.notification_deliveries
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.is_active = true
        and upper(p.role::text) in ('SYSTEM_ADMIN', 'AUDITOR')
    )
  );

-- ============================================================================
-- 4. public.integration_webhook_events (Inbound Idempotent Webhook Inbox)
-- ============================================================================
create table if not exists public.integration_webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  external_event_id text not null,
  event_type text not null,
  signature_verified boolean not null default false,
  payload_hash_sha256 text not null,
  payload_sanitized jsonb not null default '{}'::jsonb,
  processing_status text not null default 'RECEIVED' check (
    processing_status in ('RECEIVED', 'PROCESSED', 'IGNORED', 'FAILED')
  ),
  linked_table text null,
  linked_record_id uuid null,
  error_message text null,
  received_at timestamptz not null default timezone('utc'::text, now()),
  processed_at timestamptz null,
  unique (provider, external_event_id)
);

alter table public.integration_webhook_events enable row level security;

drop policy if exists "integration_webhook_events_admin_read" on public.integration_webhook_events;
create policy "integration_webhook_events_admin_read"
  on public.integration_webhook_events
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.is_active = true
        and upper(p.role::text) in ('SYSTEM_ADMIN', 'AUDITOR', 'FINANCE_ADMIN')
    )
  );

-- ============================================================================
-- 5. SECURITY DEFINER RPC: dispatch_notification_rpc
--    Atomically writes an in-app notification + optional outbox deliveries
--    while respecting preferences, dedupe keys, and active recipient checks.
-- ============================================================================
create or replace function public.dispatch_notification_rpc(
  p_event_id uuid,
  p_recipient_user_id uuid,
  p_actor_user_id uuid,
  p_event_type text,
  p_category text,
  p_severity text,
  p_title_key text,
  p_body_key text,
  p_params jsonb default '{}'::jsonb,
  p_action_url text default null,
  p_reference_table text default null,
  p_reference_id uuid default null,
  p_dedupe_key text default null,
  p_group_key text default null,
  p_external_deliveries jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_recipient_active boolean;
  v_prefs public.notification_preferences%rowtype;
  v_has_prefs boolean := false;
  v_notification_id uuid;
  v_delivery jsonb;
  v_channel text;
  v_provider text;
  v_idempotency_key text;
  v_next_retry timestamptz;
begin
  -- Require authenticated caller (server action or service role)
  if auth.uid() is null and auth.role() <> 'service_role' then
    raise exception 'Unauthorized notification dispatch';
  end if;

  select p.is_active
    into v_recipient_active
  from public.profiles p
  where p.id = p_recipient_user_id;

  if v_recipient_active is not true then
    return null;
  end if;

  select *
    into v_prefs
  from public.notification_preferences np
  where np.user_id = p_recipient_user_id;
  v_has_prefs := found;

  -- Respect muted categories / in-app opt-out unless CRITICAL or mandatory ACTION_REQUIRED
  if v_has_prefs and p_severity <> 'CRITICAL' then
    if v_prefs.in_app_enabled = false
       and not (p_severity = 'ACTION_REQUIRED' and p_category in ('CONSENT', 'QUOTE')) then
      return null;
    end if;

    if p_category = any(coalesce(v_prefs.muted_categories, '{}'))
       and not (p_severity = 'ACTION_REQUIRED' and p_category in ('CONSENT', 'QUOTE')) then
      return null;
    end if;
  end if;

  insert into public.notifications (
    event_id,
    recipient_user_id,
    actor_user_id,
    event_type,
    category,
    severity,
    title_key,
    body_key,
    params,
    action_url,
    reference_table,
    reference_id,
    dedupe_key,
    group_key
  )
  values (
    coalesce(p_event_id, gen_random_uuid()),
    p_recipient_user_id,
    p_actor_user_id,
    p_event_type,
    p_category,
    p_severity,
    p_title_key,
    p_body_key,
    coalesce(p_params, '{}'::jsonb),
    p_action_url,
    p_reference_table,
    p_reference_id,
    p_dedupe_key,
    p_group_key
  )
  on conflict (recipient_user_id, dedupe_key) where dedupe_key is not null
  do nothing
  returning id into v_notification_id;

  if v_notification_id is null then
    return null;
  end if;

  -- Enqueue any requested external deliveries into the transactional outbox
  if p_external_deliveries is not null and jsonb_typeof(p_external_deliveries) = 'array' then
    for v_delivery in select * from jsonb_array_elements(p_external_deliveries)
    loop
      v_channel := v_delivery->>'channel';
      v_provider := coalesce(v_delivery->>'provider_key', lower(v_channel));
      v_idempotency_key := coalesce(
        v_delivery->>'idempotency_key',
        p_event_id::text || ':' || p_recipient_user_id::text || ':' || v_channel
      );
      v_next_retry := coalesce(
        (v_delivery->>'next_retry_at')::timestamptz,
        timezone('utc'::text, now())
      );

      if v_channel in ('WEB_PUSH', 'EMAIL', 'WHATSAPP', 'GOOGLE_CALENDAR') then
        insert into public.notification_deliveries (
          event_id,
          notification_id,
          recipient_user_id,
          channel,
          provider_key,
          idempotency_key,
          payload_sanitized,
          status,
          next_retry_at
        )
        values (
          coalesce(p_event_id, gen_random_uuid()),
          v_notification_id,
          p_recipient_user_id,
          v_channel,
          v_provider,
          v_idempotency_key,
          jsonb_build_object(
            'event_type', p_event_type,
            'category', p_category,
            'severity', p_severity,
            'title_key', p_title_key,
            'body_key', p_body_key,
            'params', coalesce(p_params, '{}'::jsonb),
            'action_url', p_action_url,
            'locale', case when v_has_prefs then coalesce(v_prefs.preferred_locale, 'es') else 'es' end
          ),
          'QUEUED',
          v_next_retry
        )
        on conflict (idempotency_key) do nothing;
      end if;
    end loop;
  end if;

  return v_notification_id;
end;
$$;

grant select, update on public.notifications to authenticated;
grant select, insert, update on public.notification_preferences to authenticated;
grant select on public.notification_deliveries to authenticated;
grant select on public.integration_webhook_events to authenticated;

grant execute on function public.dispatch_notification_rpc(
  uuid, uuid, uuid, text, text, text, text, text, jsonb, text, text, uuid, text, text, jsonb
) to authenticated;

-- Enable Supabase Realtime for live bell updates (idempotent)
do $$
begin
  alter publication supabase_realtime add table public.notifications;
exception
  when duplicate_object then null;
  when undefined_object then null;
end;
$$;

-- Reload PostgREST schema cache so the new tables & RPC are immediately visible
notify pgrst, 'reload schema';

commit;
