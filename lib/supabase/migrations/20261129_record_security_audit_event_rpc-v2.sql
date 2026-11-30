-- Migration: Add missing public.record_security_audit_event RPC & reload PostgREST schema
-- Resolves: Could not find the function public.record_security_audit_event(
--   p_action_type, p_ip_address, p_metadata, p_target_record_id, p_target_table
-- ) in the schema cache.

begin;

create or replace function public.record_security_audit_event(
  p_action_type text,
  p_ip_address text default null,
  p_metadata jsonb default '{}'::jsonb,
  p_target_record_id text default null,
  p_target_table text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event_id uuid := gen_random_uuid();
  v_actor_id uuid := auth.uid();
  v_has_security_audit_logs boolean;
  v_has_audit_logs boolean;
begin
  select exists (
    select 1
    from information_schema.tables
    where table_schema = 'public' and table_name = 'security_audit_logs'
  ) into v_has_security_audit_logs;

  if v_has_security_audit_logs then
    begin
      insert into public.security_audit_logs (
        id,
        actor_id,
        action_type,
        target_table,
        target_record_id,
        ip_address,
        metadata,
        created_at
      )
      values (
        v_event_id,
        v_actor_id,
        p_action_type,
        p_target_table,
        p_target_record_id,
        p_ip_address,
        coalesce(p_metadata, '{}'::jsonb),
        timezone('utc'::text, now())
      );
      return v_event_id;
    exception when others then
      -- Fallback to audit_logs if column layout differs
      null;
    end;
  end if;

  select exists (
    select 1
    from information_schema.tables
    where table_schema = 'public' and table_name = 'audit_logs'
  ) into v_has_audit_logs;

  if v_has_audit_logs then
    begin
      insert into public.audit_logs (
        id,
        user_id,
        action,
        table_name,
        record_id,
        ip_address,
        metadata,
        created_at
      )
      values (
        v_event_id,
        v_actor_id,
        p_action_type,
        p_target_table,
        p_target_record_id,
        p_ip_address,
        coalesce(p_metadata, '{}'::jsonb),
        timezone('utc'::text, now())
      );
      return v_event_id;
    exception when others then
      null;
    end;
  end if;

  return v_event_id;
end;
$$;

revoke all on function public.record_security_audit_event(text, text, jsonb, text, text) from public;
grant execute on function public.record_security_audit_event(text, text, jsonb, text, text) to authenticated, service_role;

notify pgrst, 'reload schema';

commit;
