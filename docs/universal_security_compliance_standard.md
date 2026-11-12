
# Universal Architecture, Security & Privacy Compliance Standard (DAP / Medical / Financial Multi-App Framework)

> **Document Type:** Agnostic Reusable Technical & Compliance Specification
> **Target Audience:** Engineering Leads, System Architects, Compliance Auditors, and Enterprise Clients
> **Applicable Stack:** Next.js (App Router), Supabase / PostgreSQL, TypeScript, Node.js / Serverless

---

## 1. Executive Summary & Purpose

This document establishes the mandatory architectural blueprints, security protocols, cryptographic standards, and regulatory compliance rules governing all software applications developed within this ecosystem.

Whether managing **upstream industrial asset ledgers (DAP)**, **patient medical/psychological histories (PHI)**, or **commercial financial balances (PII)**, this framework guarantees zero-trust isolation, end-to-end auditability, and full alignment with international regulatory standards.

---

## 2. Regulatory Compliance & Normative Frameworks

All projects adhering to this standard must maintain strict structural compliance with the following international legal and technical frameworks:

* **GDPR (EU General Data Protection Regulation):** Enforces data minimization, explicit consent workflows, the right to data portability, and the **Right to be Forgotten** (secure cascade deletion).
* **HIPAA (Health Insurance Portability and Accountability Act):** Governs Protected Health Information (PHI). Mandates strict Role-Based Access Control (RBAC), automatic session timeouts, and immutable audit logging for every read/write operation on clinical records.
* **ISO/IEC 27001 & SOC 2 Type II:** Establishes the Information Security Management System (ISMS) baseline, including secure software development lifecycles (SDLC) and vulnerability management.
* **NIST SP 800-53 / 800-88:** Guidelines for security controls and cryptographic media sanitization.

---

## 3. Data Classification & Security Tiers

Data processed across our multi-app workspace is strictly classified into four security tiers:

| Tier             | Data Classification                    | Examples                                                                                         | Storage & Encryption Standard                                                             |
| :--------------- | :------------------------------------- | :----------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------- |
| **Tier 1** | **Restricted / PHI & Financial** | Medical notes, psychological evaluations, raw bank balances, crypto wallet keys, government IDs. | Column/Field-level AES-256 encryption, isolated schemas, strict Row-Level Security (RLS). |
| **Tier 2** | **Confidential PII**             | User legal names, emails, billing addresses, enterprise user profiles.                           | Encrypted at rest (TDE), transmitted via TLS 1.3 only, masked in UI logs.                 |
| **Tier 3** | **Internal Operational**         | Industrial asset SKUs, equipment telemetry, warehouse locations, inventory schedules.            | Standard database encryption, role-restricted administrative access.                      |
| **Tier 4** | **Public / Non-Sensitive**       | Public asset marketplaces, marketing materials, general system documentation.                    | Standard public hosting, edge cached.                                                     |

---

## 4. Cryptographic Standards & Data Protection Architecture

### A. Encryption at Rest & In Transit

* **In Transit:** All HTTP traffic, API webhooks, and database connections must enforce **TLS 1.3** with modern cipher suites. HTTP Strict Transport Security (HSTS) headers must be enforced at the Next.js edge level.
* **At Rest:** Database volumes must utilize **Transparent Data Encryption (TDE)** provided by the managed infrastructure layer (e.g., AWS KMS / Supabase Vault).
* **Application-Level Encryption (ALE):** For Tier 1 records (psychological notes, sensitive financial ledgers), the specific data payload must be encrypted using **AES-GCM-256** *before* hitting the database. Decryption keys must reside in a dedicated Key Management Service (KMS), strictly segregated from the application database.

### B. Pseudonymization & Data Segregation

* Direct Identifiers (Names, Emails, National IDs) must never be stored in the same relational table as sensitive clinical or financial transaction records.
* Linkages must be maintained via randomized UUIDv4 foreign keys. If a database compromise occurs, clinical or financial datasets remain completely unlinked to human identities without access to the isolated PII lookup vault.

---

## 5. Database Security & Row-Level Security (RLS)

Application-layer access control is insufficient for multi-tenant or sensitive medical/financial apps. Security is enforced directly at the database engine level using PostgreSQL RLS.

### Core RLS Principles:

1. **Default Deny:** All tables default to blocking all access unless an explicit policy grants read/write permissions.
2. **Contextual Policies:** Policies must evaluate `auth.uid()` and cross-reference user roles stored in an isolated `profiles` or `user_roles` table.

#### Example RLS Enforcement SQL:

```sql
-- Enable Row Level Security on sensitive psychological/medical history table
alter table public.patient_records enable row level security;

-- Policy: Patients can only view their own records
create policy "Patients view own records"
  on public.patient_records
  for select
  using (auth.uid() = patient_id);

-- Policy: Authorized licensed psychologists can view assigned patient files
create policy "Psychologists view assigned patient files"
  on public.patient_records
  for select
  using (
    exists (
      select 1 from public.practitioner_assignments
      where practitioner_assignments.practitioner_id = auth.uid()
        and practitioner_assignments.patient_id = patient_records.patient_id
    )
  );
```

---

## 6. Access Control & Authentication Procedures

* **Authentication Engine:** Managed via secure token-based authentication with short-lived JWTs and cryptographically secure HTTP-Only, SameSite=Strict cookies. Never store auth tokens in client-side `localStorage`.
* **Role-Based Access Control (RBAC):** Roles must follow the principle of least privilege (e.g., `SYSTEM_ADMIN`, `CLINICAL_PRACTITIONER`, `INVENTORY_OPERATOR`, `PATIENT_USER`).
* **Break-Glass Protocol:** Emergency access to Tier 1 medical or financial data by system administrators requires multi-factor authentication (MFA) confirmation and automatically triggers an immutable audit alert.

---

## 7. Immutable Audit Logging & Compliance Trails

To comply with HIPAA and financial auditing requirements, every mutation or sensitive read on Tier 1 and Tier 2 data must generate an uneditable audit log entry.

### Audit Log Schema Structure (`security_audit_logs`):

* `id`: UUID (Primary Key)
* `actor_id`: UUID (Foreign Key to auth user)
* `action_type`: ENUM (`SELECT`, `INSERT`, `UPDATE`, `DELETE`, `EXPORT`, `DECRYPT`)
* `target_table`: VARCHAR (e.g., `financial_balances`, `patient_records`)
* `target_record_id`: UUID
* `ip_address`: VARCHAR
* `timestamp`: TIMESTAMPTZ (Default `now()`)
* `metadata`: JSONB (Diff of modified fields without exposing raw PII/PHI)

---

## 8. Client Knowledge & Implementation Guidelines for Projects

When onboarding clients or deploying new modules across our projects, ensure the following checklist is strictly met:

1. **Zod Schema Validation:** All incoming server actions and API payloads must pass through strict Zod validation schemas to prevent injection attacks and malformed data entry.
2. **Environment Segregation:** Never commit secrets, service role keys, or encryption master keys to version control. Utilize `.env.local` locally and secure environment injection pipelines in production.
3. **Data Minimization:** Only collect and store data fields that directly serve the functional requirements of the application.
4. **Automated Dependency Auditing:** Run `pnpm audit` regularly in CI/CD pipelines to patch vulnerabilities in cryptographic, authentication, or database libraries.
