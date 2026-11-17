# Enterprise Partner, Specialized Services & Financial Ledger Architecture

## 1. System Overview & Objectives

This document outlines the enterprise architecture for expanding the clinical and institutional platform (Next.js, Supabase, TypeScript) to support:

- **Specialized Services:** `ADVISORY`, `MENTORSHIP`, `THERAPIES`, `RECRUITMENT_HR`, `APPOINTMENT`, and `CLINICAL_REPORT`.
- **Enterprise Partner Network (B2B):** Affiliation of schools, hospitals, clinics, companies, government entities, and consultancies.
- **Financial Ledgers & Idempotency:** Secure, immutable transaction logging with unique reference constraints (`reference_id`).
- **ACID Batch Invoicing:** Atomic PostgreSQL Remote Procedure Calls (RPC) with row-level locking (`FOR UPDATE`) to prevent race conditions during monthly corporate invoice generation.
- **Real-Time Synchronization:** Supabase Realtime channels to instantly update UI components across practitioner and administrative dashboards.

---

## 2. Complete Database Migration Script (Supabase SQL)

```sql
-- =========================================================================
-- 1. ENUMS & STANDARDIZED TYPES
-- =========================================================================
create type public.user_role as enum (
  'SYSTEM_ADMIN',
  'CLINICAL_DIRECTOR',
  'PSYCHOLOGIST',
  'CLINICAL_ASSISTANT',
  'AUDITOR',
  'CLIENT_VIEWER'
);

create type public.specialty_enum as enum (
  'PSYCHOLOGY',
  'PSYCHIATRY',
  'PEDIATRICS',
  'GENERAL_MEDICINE',
  'PHYSIOTHERAPY',
  'CONSULTANCY'
);

create type public.license_status as enum (
  'PENDING_VERIFICATION',
  'VERIFIED',
  'REJECTED',
  'EXPIRED'
);

drop type if exists public.service_type cascade;
create type public.service_type as enum (
  'ADVISORY',
  'MENTORSHIP',
  'THERAPIES',
  'RECRUITMENT_HR',
  'APPOINTMENT',
  'CLINICAL_REPORT'
);

create type public.partner_entity_type as enum (
  'INDIVIDUAL', 
  'CLINIC', 
  'HOSPITAL', 
  'SCHOOL', 
  'COMPANY', 
  'GOVERNMENT', 
  'CONSULTANCY'
);

create type public.transaction_status as enum ('PENDING', 'CONFIRMED', 'PAID', 'PARTIAL', 'REFUNDED', 'CANCELLED');
create type public.payment_status as enum ('PENDING', 'PAID', 'PARTIAL', 'REFUNDED');
create type public.payment_method_type as enum ('CASH', 'BANK_TRANSFER', 'BINANCE', 'INSURANCE', 'CORPORATE_AGREEMENT');
create type public.invoice_status as enum ('DRAFT', 'ISSUED', 'PAID', 'OVERDUE', 'CANCELLED');

-- =========================================================================
-- 2. CORE PROFILES & PRACTITIONER TABLES
-- =========================================================================
create table if not exists public.profiles (
  id uuid not null,
  full_name text not null,
  email text not null,
  phone text null,
  role public.user_role not null default 'PSYCHOLOGIST'::user_role,
  is_active boolean not null default true,
  created_at timestamp with time zone not null default timezone ('utc'::text, now()),
  specialty text null,
  is_department_head boolean null default false,
  constraint profiles_pkey primary key (id),
  constraint profiles_email_key unique (email),
  constraint profiles_id_fkey foreign key (id) references auth.users (id) on delete cascade
);

create table if not exists public.practitioner_specialties (
  id uuid not null default gen_random_uuid (),
  practitioner_id uuid not null,
  specialty public.specialty_enum not null,
  license_number text null,
  created_at timestamp with time zone not null default now(),
  constraint practitioner_specialties_pkey primary key (id),
  constraint practitioner_specialties_practitioner_id_specialty_key unique (practitioner_id, specialty),
  constraint practitioner_specialties_practitioner_id_fkey foreign key (practitioner_id) references profiles (id) on delete cascade
);

create table if not exists public.practitioner_licenses (
  id uuid not null default gen_random_uuid (),
  practitioner_id uuid not null,
  credential_type text not null,
  credential_code text not null,
  issuing_body text not null,
  jurisdiction text not null,
  scope text not null,
  issued_date date null,
  expiration_date date null,
  status public.license_status not null default 'PENDING_VERIFICATION'::license_status,
  verification_url text null,
  document_url text null,
  verified_at timestamp with time zone null,
  verified_by uuid null,
  created_at timestamp with time zone not null default timezone ('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone ('utc'::text, now()),
  constraint practitioner_licenses_pkey primary key (id),
  constraint practitioner_licenses_practitioner_id_fkey foreign key (practitioner_id) references profiles (id) on delete cascade,
  constraint practitioner_licenses_verified_by_fkey foreign key (verified_by) references profiles (id)
);

-- =========================================================================
-- 3. PARTNER ORGANIZATIONS (B2B) & PATIENTS
-- =========================================================================
create table if not exists public.partner_organizations (
  id uuid not null default gen_random_uuid(),
  name text not null,
  entity_type public.partner_entity_type not null default 'COMPANY',
  tax_id text null,
  contact_email text null,
  contact_phone text null,
  billing_address text null,
  is_active boolean not null default true,
  created_at timestamp with time zone not null default timezone('utc'::text, now()),
  constraint partner_organizations_pkey primary key (id)
);

create table if not exists public.patients (
  id uuid not null default gen_random_uuid (),
  full_name text not null,
  document_type text not null default 'DNI'::text,
  document_number text not null,
  tax_id text null,
  email text null,
  phone text null,
  address text null,
  emergency_contact_name text null,
  emergency_contact_phone text null,
  emergency_contact_relation text null,
  date_of_birth date null,
  status text not null default 'ACTIVE'::text,
  created_at timestamp with time zone not null default timezone ('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone ('utc'::text, now()),
  specialty text null,
  user_id uuid null,
  partner_id uuid null references public.partner_organizations(id) on delete set null,
  affiliation_code text null,
  constraint patients_pkey primary key (id),
  constraint patients_document_number_key unique (document_number),
  constraint patients_user_id_fkey foreign key (user_id) references auth.users (id) on delete set null
);

-- =========================================================================
-- 4. CLINICAL RECORDS & APPOINTMENTS
-- =========================================================================
create table if not exists public.clinical_records (
  id uuid not null default gen_random_uuid (),
  patient_id uuid not null,
  practitioner_id uuid null,
  specialty public.specialty_enum not null default 'PSYCHOLOGY'::specialty_enum,
  session_number integer null default 1,
  diagnosis_summary text not null,
  clinical_notes text not null,
  custom_metadata jsonb null default '{}'::jsonb,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  metadata jsonb null default '{}'::jsonb,
  status text not null default 'COMPLETED'::text,
  diagnosis text null,
  date date not null default current_date,
  price numeric(10, 2) not null default 0.00,
  is_paid boolean not null default false,
  partner_id uuid null references public.partner_organizations(id) on delete set null,
  constraint clinical_records_pkey primary key (id),
  constraint clinical_records_patient_id_fkey foreign key (patient_id) references patients (id) on delete cascade,
  constraint clinical_records_practitioner_id_fkey foreign key (practitioner_id) references profiles (id) on delete cascade
);

create table if not exists public.appointments (
  id uuid not null default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  practitioner_id uuid not null references public.profiles(id) on delete cascade,
  service_type public.service_type not null default 'APPOINTMENT',
  status text not null default 'SCHEDULED',
  price numeric(10, 2) not null default 0.00,
  is_paid boolean not null default false,
  partner_id uuid null references public.partner_organizations(id) on delete set null,
  scheduled_at timestamp with time zone not null,
  created_at timestamp with time zone not null default timezone('utc'::text, now()),
  constraint appointments_pkey primary key (id)
);

-- =========================================================================
-- 5. FINANCIAL LEDGERS & B2B INVOICING
-- =========================================================================
create table if not exists public.financial_ledgers (
  id uuid not null default gen_random_uuid (),
  owner_id uuid not null,
  balance_amount numeric(15, 2) not null default 0.00,
  currency character varying(3) not null default 'USD'::character varying,
  encrypted_metadata text null,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint financial_ledgers_pkey primary key (id),
  constraint financial_ledgers_owner_id_fkey foreign key (owner_id) references profiles (id) on delete cascade
);

create table if not exists public.partner_invoices (
  id uuid not null default gen_random_uuid(),
  partner_id uuid not null references public.partner_organizations(id) on delete cascade,
  invoice_number text not null unique,
  total_amount numeric(10, 2) not null default 0.00,
  currency text not null default 'USD',
  status public.invoice_status not null default 'ISSUED',
  due_date date not null,
  issued_at timestamp with time zone not null default timezone('utc'::text, now()),
  paid_at timestamp with time zone null,
  constraint partner_invoices_pkey primary key (id)
);

create table if not exists public.financial_transactions (
  id uuid not null default gen_random_uuid(),
  practitioner_id uuid not null references public.profiles(id) on delete cascade,
  service_type public.service_type not null,
  reference_id uuid not null unique,
  amount numeric(10, 2) not null default 0.00,
  currency text not null default 'USD',
  status public.transaction_status not null default 'CONFIRMED',
  payment_status public.payment_status not null default 'PENDING',
  payment_method public.payment_method_type null,
  invoice_id uuid null references public.partner_invoices(id) on delete set null,
  is_corporate_billing boolean not null default false,
  billed_to_partner_id uuid null references public.partner_organizations(id) on delete set null,
  paid_at timestamp with time zone null,
  created_at timestamp with time zone not null default timezone('utc'::text, now()),
  constraint financial_transactions_pkey primary key (id)
);

-- =========================================================================
-- 6. ACID ATOMIC RPC FOR BATCH CORPORATE INVOICING
-- =========================================================================
create or replace function public.generate_partner_invoice_atomic(
  p_partner_id uuid, 
  p_due_date date
)
returns text
language plpgsql
security definer
as $$
declare
  v_invoice_id uuid;
  v_invoice_number text;
  v_total numeric(10,2);
begin
  select sum(amount) into v_total 
  from public.financial_transactions 
  where billed_to_partner_id = p_partner_id 
    and invoice_id is null 
    and payment_status = 'PENDING'
  for update;

  if v_total is null or v_total <= 0 then
    raise exception 'No unbilled transactions found for partner organization ID: %', p_partner_id;
  end if;

  v_invoice_number := 'INV-CORP-' || floor(random() * 899999 + 100000)::text;

  insert into public.partner_invoices (partner_id, invoice_number, total_amount, due_date, status)
  values (p_partner_id, v_invoice_number, v_total, p_due_date, 'ISSUED')
  returning id into v_invoice_id;

  update public.financial_transactions
  set invoice_id = v_invoice_id
  where billed_to_partner_id = p_partner_id 
    and invoice_id is null 
    and payment_status = 'PENDING';

  return v_invoice_number;
end;
$$;
```

---

## 3. End-to-End Workflows & Mermaid Sequence Diagrams

### A. Idempotent Service Fulfillment & Ledger Upsert

```mermaid
sequenceDiagram
    autonumber
    actor Practitioner as Specialist
    participant App as Next.js Server Action
    participant DB as Supabase Ledger (ACID)

    Practitioner->>App: Complete Service (Advisory, Mentorship, Therapy, HR)
    App->>DB: Upsert financial_transactions (reference_id unique key)
    alt Duplicate Request / Network Retry
        DB-->>App: Existing record updated safely (Idempotent)
    else New Service Fulfillment
        DB-->>App: New financial ledger entry recorded
        App-->>Practitioner: Success (Earnings updated, payment status PENDING/PAID)
    end
```

### B. Atomic Corporate Invoice Generation

```mermaid
sequenceDiagram
    autonumber
    actor Admin as System Admin / Director
    participant App as Next.js Server Action
    participant DB as Supabase RPC (FOR UPDATE Lock)

    Admin->>App: Trigger Monthly Corporate Invoice Generation
    App->>DB: rpc('generate_partner_invoice_atomic')
    Note over DB: Locks pending unbilled transactions for partner organization
    DB->>DB: Calculate total sum & generate unique invoice number
    DB->>DB: Insert partner_invoices & link transaction IDs
    DB-->>App: Return Invoice Number
    App-->>Admin: Invoice Generated Successfully
```
