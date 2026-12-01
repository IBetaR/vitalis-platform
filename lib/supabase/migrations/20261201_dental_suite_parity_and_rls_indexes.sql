-- Migration: Vitalis Dental & Orthodontics Suite — Full ISO 3950, 2017 AAP/EFP Periodontogram,
-- WHO ICD-10-DA Coding, Orthodontics Angle/Occlusion & RLS Performance Index Pack
-- Aligned with: docs/DENTAL_SUITE_REFERENCE.md & vitalis-platform-android

begin;

-- ============================================================================
-- 1. Widen odontogram_entries.tooth_fdi to full ISO 3950 (00-08, 11-85, 99)
-- ============================================================================
alter table public.odontogram_entries
  drop constraint if exists odontogram_entries_tooth_fdi_check;

alter table public.odontogram_entries
  add constraint odontogram_entries_tooth_fdi_check check (
    tooth_fdi between 0 and 8
    or tooth_fdi between 11 and 18
    or tooth_fdi between 21 and 28
    or tooth_fdi between 31 and 38
    or tooth_fdi between 41 and 48
    or tooth_fdi between 51 and 55
    or tooth_fdi between 61 and 65
    or tooth_fdi between 71 and 75
    or tooth_fdi between 81 and 85
    or tooth_fdi = 99
  );

-- ============================================================================
-- 2. WHO ICD-10-DA & 15-Symbol Clinical Palette Extensions
-- ============================================================================
alter table public.dental_conditions
  add column if not exists default_icd10_code varchar(12),
  add column if not exists palette_key varchar(32);

alter table public.odontogram_entries
  add column if not exists icd10_code varchar(12);

-- Clean up any redundant alias codes if unreferenced by odontogram_entries
delete from public.dental_conditions dc
where upper(dc.code) in ('RES_REQ', 'CRN_REQ', 'ORTHO_BRK')
  and exists (select 1 from public.dental_conditions existing where upper(existing.code) in ('RESIN_REQ', 'CROWN_REQ', 'ORTHO_BRACKET'))
  and not exists (select 1 from public.odontogram_entries oe where oe.condition_id = dc.id);

-- Seed/backfill missing ISO 3950 / Android parity clinical symbols idempotently
insert into public.dental_conditions (
  code, name_en, name_es, category, color_hex, applies_to_surface, default_icd10_code, palette_key, is_active
)
select v.code, v.name_en, v.name_es, v.category, v.color_hex, v.applies_to_surface, v.default_icd10_code, v.palette_key, true
from (
  values
    ('BRIDGE',    'Fixed Bridge / Pontic', 'Puente Fijo / Póntico',  'PROSTHESIS',   '#0284c7', false, 'K08.1', 'bridge'),
    ('IMPACTED',  'Impacted / Unerupted',  'Retenido / Impactado',   'SURGERY',      '#9333ea', false, 'K01.1', 'impacted'),
    ('ROOT_REM',  'Retained Root / Fx',    'Resto Radicular / Fx',   'SURGERY',      '#be123c', false, 'K08.3', 'rootRemnant'),
    ('DIASTEMA',  'Diastema / Spacing',    'Diastema / Espaciado',   'ORTHODONTICS', '#0d9488', false, 'K07.3', 'diastema'),
    ('SEALANT',   'Pit & Fissure Sealant', 'Sellante de Fosas',      'RESTORATION',  '#0ea5e9', true,  null,    'sealant')
) as v(code, name_en, name_es, category, color_hex, applies_to_surface, default_icd10_code, palette_key)
where not exists (
  select 1 from public.dental_conditions dc where upper(dc.code) = v.code
);

-- Backfill default_icd10_code & palette_key on existing core conditions
update public.dental_conditions set default_icd10_code = 'K02.1', palette_key = 'caries'        where upper(code) in ('CAR', 'CARIES')                  and palette_key is null;
update public.dental_conditions set default_icd10_code = null,    palette_key = 'resin'         where upper(code) in ('RES', 'RESIN_DONE')              and palette_key is null;
update public.dental_conditions set default_icd10_code = 'K02.1', palette_key = 'resinRequired' where upper(code) = 'RESIN_REQ'                         and palette_key is null;
update public.dental_conditions set default_icd10_code = null,    palette_key = 'amalgam'       where upper(code) in ('AMAL', 'AMALGAM')                and palette_key is null;
update public.dental_conditions set default_icd10_code = null,    palette_key = 'crown'         where upper(code) in ('CRN', 'CROWN_DONE')              and palette_key is null;
update public.dental_conditions set default_icd10_code = 'S02.5', palette_key = 'crownRequired' where upper(code) = 'CROWN_REQ'                         and palette_key is null;
update public.dental_conditions set default_icd10_code = 'K04.0', palette_key = 'endodontics'   where upper(code) in ('ENDO', 'ENDO_DONE', 'ENDO_REQ')  and palette_key is null;
update public.dental_conditions set default_icd10_code = null,    palette_key = 'implant'       where upper(code) in ('IMP', 'IMPLANT')                 and palette_key is null;
update public.dental_conditions set default_icd10_code = 'K08.1', palette_key = 'missing'       where upper(code) in ('EXT', 'MISSING')                 and palette_key is null;
update public.dental_conditions set default_icd10_code = 'K08.1', palette_key = 'extraction'    where upper(code) = 'EXTRACTION_REQ'                    and palette_key is null;
update public.dental_conditions set default_icd10_code = 'K07.3', palette_key = 'orthoBracket'  where upper(code) = 'ORTHO_BRACKET'                     and palette_key is null;
update public.dental_conditions set default_icd10_code = null,    palette_key = 'sealant'       where upper(code) in ('SEL', 'SEALANT')                 and palette_key is null;

-- ============================================================================
-- 3. Orthodontics Angle Classification & Occlusion Fields (1:1 dental_facial_types)
-- ============================================================================
alter table public.dental_facial_types
  add column if not exists molar_class_right varchar(24) default 'CLASS_I',
  add column if not exists molar_class_left varchar(24) default 'CLASS_I',
  add column if not exists canine_class_right varchar(24) default 'CLASS_I',
  add column if not exists canine_class_left varchar(24) default 'CLASS_I',
  add column if not exists overjet_mm numeric(5, 2) default 2.5,
  add column if not exists overbite_mm numeric(5, 2) default 2.0,
  add column if not exists midline_deviation varchar(120) default 'Centered (0 mm)',
  add column if not exists crossbite_present boolean not null default false;

-- ============================================================================
-- 4. 6-Point Periodontogram Tables (2017 AAP / EFP Classification)
-- ============================================================================
create table if not exists public.periodontal_charts (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete restrict,
  dental_record_id uuid null references public.dental_records(id) on delete set null,
  practitioner_id uuid not null references public.profiles(id) on delete restrict,
  recorded_at timestamptz not null default timezone('utc'::text, now()),
  stage_label text not null,
  grade_label text not null,
  max_pd_mm smallint not null default 0,
  max_cal_mm smallint not null default 0,
  bop_percentage smallint not null default 0,
  plaque_percentage smallint not null default 0,
  sites_gte_4mm smallint not null default 0,
  notes text null, -- AES-256-GCM encrypted at rest
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now()),
  deleted_at timestamptz null
);

create table if not exists public.periodontal_tooth_records (
  id uuid primary key default gen_random_uuid(),
  chart_id uuid not null references public.periodontal_charts(id) on delete cascade,
  tooth_fdi smallint not null check (
    tooth_fdi between 11 and 18
    or tooth_fdi between 21 and 28
    or tooth_fdi between 31 and 38
    or tooth_fdi between 41 and 48
  ),
  pd_mb smallint not null check (pd_mb between 1 and 12),
  pd_b  smallint not null check (pd_b  between 1 and 12),
  pd_db smallint not null check (pd_db between 1 and 12),
  pd_ml smallint not null check (pd_ml between 1 and 12),
  pd_l  smallint not null check (pd_l  between 1 and 12),
  pd_dl smallint not null check (pd_dl between 1 and 12),
  recession_mm smallint not null default 0 check (recession_mm between 0 and 10),
  bleeding_on_probing boolean not null default false,
  plaque_present boolean not null default false,
  mobility_grade smallint not null default 0 check (mobility_grade between 0 and 3),
  furcation_grade smallint not null default 0 check (furcation_grade between 0 and 4),
  max_pd_mm smallint generated always as (greatest(pd_mb, pd_b, pd_db, pd_ml, pd_l, pd_dl)) stored,
  max_cal_mm smallint generated always as (greatest(pd_mb, pd_b, pd_db, pd_ml, pd_l, pd_dl) + recession_mm) stored,
  updated_at timestamptz not null default timezone('utc'::text, now()),
  unique (chart_id, tooth_fdi)
);

-- Audit trigger on periodontal_charts
drop trigger if exists audit_periodontal_charts_trigger on public.periodontal_charts;
create trigger audit_periodontal_charts_trigger
after insert or update or delete on public.periodontal_charts
for each row
execute function public.log_security_audit_event();

-- RLS on periodontal_charts & periodontal_tooth_records (with InitPlan (select auth.uid()))
alter table public.periodontal_charts enable row level security;
alter table public.periodontal_tooth_records enable row level security;

drop policy if exists "periodontal_charts_select_scoped" on public.periodontal_charts;
create policy "periodontal_charts_select_scoped"
  on public.periodontal_charts
  for select
  to authenticated
  using (
    deleted_at is null
    and (
      practitioner_id = (select auth.uid())
      or exists (
        select 1 from public.patient_assignments pa
        where pa.patient_id = periodontal_charts.patient_id
          and pa.practitioner_id = (select auth.uid())
      )
      or exists (
        select 1 from public.profiles p
        where p.id = (select auth.uid())
          and p.is_active = true
          and (
            upper(p.role::text) in ('SYSTEM_ADMIN', 'CLINICAL_DIRECTOR', 'AUDITOR')
            or p.is_department_head = true
          )
      )
      or exists (
        select 1 from public.patients pt
        where pt.id = periodontal_charts.patient_id
          and (
            (to_jsonb(pt) ->> 'portal_user_id') = (select auth.uid())::text
            or (to_jsonb(pt) ->> 'user_id') = (select auth.uid())::text
            or pt.id = (select auth.uid())
          )
      )
    )
  );

drop policy if exists "periodontal_charts_write_practitioner" on public.periodontal_charts;
create policy "periodontal_charts_write_practitioner"
  on public.periodontal_charts
  for all
  to authenticated
  using (
    practitioner_id = (select auth.uid())
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.is_active = true
        and upper(p.role::text) in ('SYSTEM_ADMIN', 'CLINICAL_DIRECTOR', 'DENTIST', 'ORTHODONTIST', 'ODONTOLOGIST')
    )
  )
  with check (
    practitioner_id = (select auth.uid())
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.is_active = true
        and upper(p.role::text) in ('SYSTEM_ADMIN', 'CLINICAL_DIRECTOR', 'DENTIST', 'ORTHODONTIST', 'ODONTOLOGIST')
    )
  );

drop policy if exists "periodontal_tooth_records_scoped" on public.periodontal_tooth_records;
create policy "periodontal_tooth_records_scoped"
  on public.periodontal_tooth_records
  for all
  to authenticated
  using (
    exists (
      select 1 from public.periodontal_charts pc
      where pc.id = periodontal_tooth_records.chart_id
        and pc.deleted_at is null
    )
  )
  with check (
    exists (
      select 1 from public.periodontal_charts pc
      where pc.id = periodontal_tooth_records.chart_id
        and pc.deleted_at is null
    )
  );

grant select, insert, update on public.periodontal_charts to authenticated;
grant select, insert, update, delete on public.periodontal_tooth_records to authenticated;

-- ============================================================================
-- 5. Composite RLS & Query Performance Indexes
-- ============================================================================
create index if not exists idx_patient_assignments_patient_practitioner
  on public.patient_assignments (patient_id, practitioner_id);

create index if not exists idx_patient_assignments_practitioner_patient
  on public.patient_assignments (practitioner_id, patient_id);

create index if not exists idx_profiles_active_role_specialty
  on public.profiles (id, is_active, role, specialty);

create index if not exists idx_dental_records_patient_updated
  on public.dental_records (patient_id, updated_at desc)
  where deleted_at is null;

create index if not exists idx_odontogram_sessions_patient_recorded
  on public.odontogram_sessions (patient_id, recorded_at desc);

create index if not exists idx_odontogram_sessions_record_session
  on public.odontogram_sessions (dental_record_id, session_number desc);

create index if not exists idx_dental_reports_patient_eval_date
  on public.dental_reports (patient_id, evaluation_date desc)
  where deleted_at is null;

create index if not exists idx_periodontal_charts_patient_recorded
  on public.periodontal_charts (patient_id, recorded_at desc)
  where deleted_at is null;

create index if not exists idx_periodontal_tooth_records_chart
  on public.periodontal_tooth_records (chart_id, tooth_fdi);

notify pgrst, 'reload schema';

commit;
