-- Migration: Universal Questionnaire, Feedback, Complaints & FAQ Triage Engine
-- Multi-project isolated via project_key ('vitalis', 'isentropix', etc.)
-- Hardened for Vitalis Platform RBAC (user_role enum cast), Zero-PHI, AES-256-GCM notes, and RLS.

begin;

-- ============================================================================
-- 1. public.questionnaire_templates
-- ============================================================================
create table if not exists public.questionnaire_templates (
  id uuid primary key default gen_random_uuid(),
  project_key text not null default 'vitalis',
  slug text not null,
  purpose text not null check (
    purpose in (
      'SATISFACTION',
      'DOUBT_INQUIRY',
      'SERVICE_REQUEST',
      'RECOMMENDATION',
      'COMPLAINT',
      'FAQ_TRIAGE'
    )
  ),
  locale text not null default 'es' check (locale in ('es', 'en')),
  title text not null,
  subtitle text null,
  definition jsonb not null,
  is_published boolean not null default true,
  allow_anonymous boolean not null default false,
  created_by uuid null references public.profiles(id) on delete set null,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now()),
  deleted_at timestamptz null,
  unique (project_key, slug, locale)
);

-- ============================================================================
-- 2. public.questionnaire_responses
-- ============================================================================
create table if not exists public.questionnaire_responses (
  id uuid primary key default gen_random_uuid(),
  template_id uuid null references public.questionnaire_templates(id) on delete set null,
  project_key text not null default 'vitalis',
  template_slug text not null,
  purpose text not null check (
    purpose in (
      'SATISFACTION',
      'DOUBT_INQUIRY',
      'SERVICE_REQUEST',
      'RECOMMENDATION',
      'COMPLAINT',
      'FAQ_TRIAGE'
    )
  ),
  locale text not null default 'es' check (locale in ('es', 'en')),
  respondent_user_id uuid null references public.profiles(id) on delete set null,
  respondent_name text null,
  respondent_email text null,
  respondent_whatsapp text null,
  entity_type text null,
  entity_id uuid null,
  assigned_practitioner_id uuid null references public.profiles(id) on delete set null,
  answers jsonb not null default '{}'::jsonb,
  sensitive_notes_encrypted text null,
  skipped_question_ids text[] not null default '{}',
  computed_score numeric null check (
    computed_score is null or (computed_score >= 0 and computed_score <= 100)
  ),
  country_code text null,
  client_timezone text null,
  route_path text null,
  triage_status text not null default 'NEW' check (
    triage_status in ('NEW', 'REVIEWED', 'ESCALATED', 'RESOLVED', 'ARCHIVED')
  ),
  internal_notes_encrypted text null,
  reviewed_by uuid null references public.profiles(id) on delete set null,
  reviewed_at timestamptz null,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists idx_q_templates_project_published
  on public.questionnaire_templates (project_key, purpose, locale)
  where is_published = true and deleted_at is null;

create index if not exists idx_q_responses_project_triage
  on public.questionnaire_responses (project_key, purpose, triage_status, created_at desc);

create index if not exists idx_q_responses_respondent
  on public.questionnaire_responses (respondent_user_id, created_at desc)
  where respondent_user_id is not null;

create index if not exists idx_q_responses_entity
  on public.questionnaire_responses (entity_type, entity_id)
  where entity_id is not null;

-- ============================================================================
-- 3. RBAC Helper Functions (cast p.role::text safely for user_role enum)
-- ============================================================================
create or replace function public.can_manage_questionnaire_templates(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = p_uid
      and p.is_active = true
      and (
        upper(p.role::text) in ('SYSTEM_ADMIN', 'CLINICAL_DIRECTOR')
        or p.is_department_head = true
      )
  );
$$;

create or replace function public.can_read_clinic_questionnaires(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = p_uid
      and p.is_active = true
      and (
        upper(p.role::text) in (
          'SYSTEM_ADMIN',
          'CLINICAL_DIRECTOR',
          'AUDITOR',
          'FINANCE_ADMIN',
          'PSYCHOLOGIST',
          'PHYSICIAN',
          'DENTIST',
          'ORTHODONTIST',
          'ODONTOLOGIST',
          'CLINICAL_ASSISTANT'
        )
        or p.is_department_head = true
      )
  );
$$;

create or replace function public.can_triage_clinic_questionnaires(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = p_uid
      and p.is_active = true
      and (
        upper(p.role::text) in (
          'SYSTEM_ADMIN',
          'CLINICAL_DIRECTOR',
          'FINANCE_ADMIN',
          'PSYCHOLOGIST',
          'PHYSICIAN',
          'DENTIST',
          'ORTHODONTIST',
          'ODONTOLOGIST',
          'CLINICAL_ASSISTANT'
        )
        or p.is_department_head = true
      )
  );
$$;

-- ============================================================================
-- 4. Row-Level Security Policies (Zero Cross-Patient Data Leak)
-- ============================================================================
alter table public.questionnaire_templates enable row level security;
alter table public.questionnaire_responses enable row level security;

drop policy if exists "q_templates_select_published_or_staff" on public.questionnaire_templates;
create policy "q_templates_select_published_or_staff"
  on public.questionnaire_templates
  for select
  to anon, authenticated
  using (
    (is_published = true and deleted_at is null)
    or public.can_read_clinic_questionnaires(auth.uid())
  );

drop policy if exists "q_templates_admin_manage" on public.questionnaire_templates;
create policy "q_templates_admin_manage"
  on public.questionnaire_templates
  for all
  to authenticated
  using (public.can_manage_questionnaire_templates(auth.uid()))
  with check (public.can_manage_questionnaire_templates(auth.uid()));

drop policy if exists "q_responses_insert_authenticated_own" on public.questionnaire_responses;
create policy "q_responses_insert_authenticated_own"
  on public.questionnaire_responses
  for insert
  to authenticated
  with check (
    respondent_user_id = auth.uid()
    and triage_status in ('NEW', 'ESCALATED')
    and reviewed_by is null
    and reviewed_at is null
    and internal_notes_encrypted is null
  );

drop policy if exists "q_responses_select_scoped" on public.questionnaire_responses;
create policy "q_responses_select_scoped"
  on public.questionnaire_responses
  for select
  to authenticated
  using (
    (respondent_user_id is not null and respondent_user_id = auth.uid())
    or public.can_manage_questionnaire_templates(auth.uid())
    or exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.is_active = true
        and upper(p.role::text) in ('AUDITOR', 'FINANCE_ADMIN')
    )
    or (
      assigned_practitioner_id = auth.uid()
      and public.can_read_clinic_questionnaires(auth.uid())
    )
  );

drop policy if exists "q_responses_staff_triage_update" on public.questionnaire_responses;
create policy "q_responses_staff_triage_update"
  on public.questionnaire_responses
  for update
  to authenticated
  using (
    public.can_manage_questionnaire_templates(auth.uid())
    or (
      assigned_practitioner_id = auth.uid()
      and public.can_triage_clinic_questionnaires(auth.uid())
    )
  )
  with check (
    public.can_manage_questionnaire_templates(auth.uid())
    or (
      assigned_practitioner_id = auth.uid()
      and public.can_triage_clinic_questionnaires(auth.uid())
    )
  );

grant select on public.questionnaire_templates to anon, authenticated;
grant insert, update, delete on public.questionnaire_templates to authenticated;
grant select, insert, update on public.questionnaire_responses to authenticated;

notify pgrst, 'reload schema';

commit;
