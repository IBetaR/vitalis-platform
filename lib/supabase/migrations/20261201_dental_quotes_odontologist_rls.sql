-- ============================================================================
-- Vitalis Platform — Dental Treatment Quotes & Items Odontologist RLS Parity
-- Migration: 20261201_dental_quotes_odontologist_rls.sql
-- Ensures ODONTOLOGIST, DENTIST, ORTHODONTIST, FINANCE_ADMIN, CLINICAL_DIRECTOR,
-- and SYSTEM_ADMIN practitioners can SELECT, INSERT, UPDATE, and DELETE quotes
-- and line items without failing when `patient_assignments` was not pre-seeded.
-- ============================================================================

begin;

alter table public.dental_treatment_quotes enable row level security;
alter table public.dental_treatment_quote_items enable row level security;

drop policy if exists "dental_quotes_practitioner_all" on public.dental_treatment_quotes;
create policy "dental_quotes_practitioner_all"
  on public.dental_treatment_quotes
  for all
  to authenticated
  using (
    practitioner_id = (select auth.uid())
    or exists (
      select 1
      from public.profiles p
      where p.id = (select auth.uid())
        and p.is_active = true
        and (
          upper(p.role::text) in (
            'SYSTEM_ADMIN',
            'CLINICAL_DIRECTOR',
            'FINANCE_ADMIN',
            'AUDITOR',
            'DENTIST',
            'ORTHODONTIST',
            'ODONTOLOGIST'
          )
          or p.is_department_head = true
          or upper(coalesce(p.specialty::text, '')) in ('DENTISTRY', 'ODONTOLOGY', 'ORTHODONTICS')
        )
    )
  )
  with check (
    practitioner_id = (select auth.uid())
    or exists (
      select 1
      from public.profiles p
      where p.id = (select auth.uid())
        and p.is_active = true
        and (
          upper(p.role::text) in (
            'SYSTEM_ADMIN',
            'CLINICAL_DIRECTOR',
            'FINANCE_ADMIN',
            'DENTIST',
            'ORTHODONTIST',
            'ODONTOLOGIST'
          )
          or p.is_department_head = true
          or upper(coalesce(p.specialty::text, '')) in ('DENTISTRY', 'ODONTOLOGY', 'ORTHODONTICS')
        )
    )
  );

drop policy if exists "dental_quote_items_practitioner_all" on public.dental_treatment_quote_items;
create policy "dental_quote_items_practitioner_all"
  on public.dental_treatment_quote_items
  for all
  to authenticated
  using (
    exists (
      select 1
      from public.dental_treatment_quotes q
      where q.id = dental_treatment_quote_items.quote_id
        and (
          q.practitioner_id = (select auth.uid())
          or exists (
            select 1
            from public.profiles p
            where p.id = (select auth.uid())
              and p.is_active = true
              and (
                upper(p.role::text) in (
                  'SYSTEM_ADMIN',
                  'CLINICAL_DIRECTOR',
                  'FINANCE_ADMIN',
                  'AUDITOR',
                  'DENTIST',
                  'ORTHODONTIST',
                  'ODONTOLOGIST'
                )
                or p.is_department_head = true
                or upper(coalesce(p.specialty::text, '')) in ('DENTISTRY', 'ODONTOLOGY', 'ORTHODONTICS')
              )
          )
        )
    )
  )
  with check (
    exists (
      select 1
      from public.dental_treatment_quotes q
      where q.id = dental_treatment_quote_items.quote_id
        and (
          q.practitioner_id = (select auth.uid())
          or exists (
            select 1
            from public.profiles p
            where p.id = (select auth.uid())
              and p.is_active = true
              and (
                upper(p.role::text) in (
                  'SYSTEM_ADMIN',
                  'CLINICAL_DIRECTOR',
                  'FINANCE_ADMIN',
                  'DENTIST',
                  'ORTHODONTIST',
                  'ODONTOLOGIST'
                )
                or p.is_department_head = true
                or upper(coalesce(p.specialty::text, '')) in ('DENTISTRY', 'ODONTOLOGY', 'ORTHODONTICS')
              )
          )
        )
    )
  );

grant select, insert, update, delete on public.dental_treatment_quotes to authenticated;
grant select, insert, update, delete on public.dental_treatment_quote_items to authenticated;

commit;
