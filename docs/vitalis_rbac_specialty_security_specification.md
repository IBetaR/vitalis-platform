# Vitalis Multi-Specialty Clinical Platform — RBAC, Specialty Scopes & Security Architecture

**Document Version:** 2.1

**Status:** Production Security Baseline

**Scope:** Application Layer (`lib/auth/permissions.ts`), Next.js Server Actions, Dashboard Workspace Views, and Supabase PostgreSQL Row-Level Security (RLS)

## 1. Executive Summary & Defense-in-Depth Architecture

Vitalis enforces clinical data confidentiality, integrity, and availability through a **three-tier Defense-in-Depth authorization model**. No single layer is trusted in isolation:

1. **Presentation & Workspace Tier (UI Gating & Dashboard Routing):**
   - `DashboardPage` evaluates `hasExecutiveClinicalAccess(user)` (`SYSTEM_ADMIN`, `CLINICAL_DIRECTOR`, or any practitioner with `is_department_head = true`) alongside `AUDITOR` to route executive/department heads to `AdminDashboardView` with specialty-tailored tabs (`Dental & Orthodontics` vs. `Psychology`).
   - Components consume resolved `CrudScope` booleans (`canView`, `canCreate`, `canUpdate`, `canDelete`, `isReadOnlyAudit`) rather than hardcoded role checks.

2. **Application & Server Action Tier (`resolveCrudScope`):**
   - Every Next.js Server Action and API route validates the active Supabase session, verifies `profiles.is_active === true`, resolves domain + specialty cluster + department-head elevation + record ownership capabilities, and applies **AES-256-GCM** encryption to sensitive Protected Health Information (PHI) prior to persistence.

3. **Database & Row-Level Security Tier (PostgreSQL RLS):**
   - PostgreSQL enforces `SECURITY DEFINER` scope functions (`has_executive_clinical_access()`, `is_admin_or_clinical_staff()`, `is_clinical_writer()`, `has_dental_write_scope()`, `specialty_cluster()`, `is_vitalis_privileged_role()`) directly on table operations (`SELECT`, `INSERT`, `UPDATE`, `DELETE`), protecting data even against direct PostgREST queries.

```mermaid
flowchart TD
    Client[Client Browser / Practitioner Workspace] -->|1. UI Capability Flags & Executive Routing| UI[UI Layer: CrudScope Props & Specialty Tabs]
    UI -->|2. Server Action Invocation| SA[Next.js Server Actions + Zod DTO Validation]
    SA -->|3. Session & Profile Lookup| Auth[Supabase Auth + public.profiles]
    Auth -->|4. Resolve Role + Specialty Cluster + Dept Head + Owner| RBAC[resolveCrudScope & hasExecutiveClinicalAccess]
    RBAC -->|Denied| Err403[403 Forbidden + Security Audit Log]
    RBAC -->|Permitted| Crypto[AES-256-GCM PHI Encryption Layer]
    Crypto -->|5. Parameterized Query| RLS[PostgreSQL Row-Level Security Policies]
    RLS -->|Verify auth.uid, Dept Head & Specialty Cluster| DB[(Supabase PostgreSQL Storage)]
```

## 2. Role, Department Head & Clinical Specialty Taxonomy

### 2.1 System Roles (`public.user_role`) & Executive Elevation

| Role / Flag Identifier | Classification | Operational Mandate |
| :--- | :--- | :--- |
| `SYSTEM_ADMIN` | Institutional Governance | Full system configuration, user provisioning, role assignment, license verification, and hard-delete authority. |
| `CLINICAL_DIRECTOR` | Clinical Governance | Cross-specialty clinical oversight, practitioner onboarding, license verification, and audit supervision (no destructive hard deletes). |
| **Specialist + `is_department_head = true`** | Dual Clinical & Executive Leadership | Retains full clinical specialty credentials (e.g., `ODONTOLOGIST` / `DENTISTRY`) while inheriting `CLINICAL_DIRECTOR` institutional & `AdminDashboardView` privileges. |
| `FINANCE_ADMIN` | Revenue & Billing | Full lifecycle management of invoices, partner billing settlements, and multi-currency reconciliation; read-only patient demographic context. |
| `PSYCHOLOGIST` | Clinical Specialist | Behavioral health evaluations, F.P.V. clinical reporting, therapy sessions, and own practitioner license management. |
| `PHYSICIAN` | Clinical Specialist | General medicine consultations, clinical records, and own practitioner license management. |
| `DENTIST` | Dental Specialist | General dentistry, oral surgery, odontogram sessions, dental records, and own practitioner license management. |
| `ORTHODONTIST` | Dental & Ortho Specialist | Orthodontics, maxillofacial orthopedics, full dental + orthodontic suites, and own practitioner license management. |
| `ODONTOLOGIST` | Dental Specialist | Odontology, oral health diagnostics, odontogram sessions, and own practitioner license management. |
| `CLINICAL_ASSISTANT` | Specialty-Bound Clinical Support | Patient intake, scheduling, read-only access to assigned records **strictly within their assigned `SpecialtyCluster`**, and session charge generation. |
| `AUDITOR` | Compliance & Oversight | Read-only institutional audit across users, practitioner licenses, clinical histories, dental suites, and billing ledgers. |
| `CLIENT_VIEWER` | External / Partner Viewer | Read-only scoped visibility into authorized clinical and financial summaries (excludes system user administration). |
| `PATIENT` | Care Recipient | Self-service read-only access to personal clinical summaries and odontogram records (`patients.user_id = auth.uid()`). |

### 2.2 Clinical Specialties & Specialty Clusters (`SpecialtyCluster`)

To prevent cross-specialty data leakage for support staff (`CLINICAL_ASSISTANT`) while enabling seamless interdisciplinary care, all roles and specialties normalize into four canonical clusters:

| `SpecialtyCluster` | Matching Roles | Matching `specialty` Values | Domain Scope |
| :--- | :--- | :--- | :--- |
| `DENTAL` | `DENTIST`, `ORTHODONTIST`, `ODONTOLOGIST` | `DENTISTRY`, `ORTHODONTICS`, `ODONTOLOGY` | General Clinical Records + Dental & Odontogram/Orthodontics Suite |
| `PSYCHOLOGY` | `PSYCHOLOGIST` | `PSYCHOLOGY`, `CLINICAL_REPORT` | General Clinical Records + F.P.V. Psychological Report Hydration |
| `MEDICAL` | `PHYSICIAN` | `MEDICINE`, `GENERAL_MEDICINE` | General Clinical Records + Interdisciplinary Read-Only Context |
| `UNSCOPED` | Unassigned / General Intake | `NULL` / Empty | General intake records only; denied cross-specialty PHI for `CLINICAL_ASSISTANT` |

## 3. Master CRUD & Capability Matrix

**Legend:**
* **C** = Create (`INSERT`)
* **R** = Read (`SELECT`)
* **U** = Update (`UPDATE`)
* **D** = Delete (`DELETE` — hard deletion restricted strictly to `SYSTEM_ADMIN` or self-managed unverified licenses)
* **RO** = Read-Only Audit / Interdisciplinary View (`isReadOnlyAudit: true`)
* **—** = Access Denied (`403` / RLS filtered)

| Role / Specialty / Elevation | `USERS` | `LICENSES` | `PATIENTS` | `CLINICAL_RECORDS` | `DENTAL_SUITE` | `ORTHODONTICS_SUITE` | `BILLING` | `AUDIT_LOGS` |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`SYSTEM_ADMIN`** | **CRUD** | **CRUD** | **CRUD** | **CRUD** | **CRUD** | **CRUD** | **CRUD** | **CRUD** |
| **`CLINICAL_DIRECTOR`** | **CRU** | **CRU** | **CRU** | **CRU** | **CRU** | **CRU** | **CRU** | **CRU** |
| **Any Specialist + `is_department_head = true`** *(e.g., `ODONTOLOGIST`)* | **CRU** | **CRU** | **CRU** | **CRU** | **CRU** | **CRU** | **CRU** | **CRU** |
| **`ORTHODONTIST`** *(Orthodontics)* | — | **CRUD** *(Own)* | **CRU** | **CRU** *(Own)* / **RO** *(Assigned)* | **CRU** *(Own/Assigned)* | **CRU** *(Own/Assigned)* | **CR** *(Own/Assigned)* | — |
| **`DENTIST` / `ODONTOLOGIST`** *(Dentistry)* | — | **CRUD** *(Own)* | **CRU** | **CRU** *(Own)* / **RO** *(Assigned)* | **CRU** *(Own/Assigned)* | **CRU** *(Own/Assigned)* | **CR** *(Own/Assigned)* | — |
| **`PSYCHOLOGIST`** *(Psychology)* | — | **CRUD** *(Own)* | **CRU** | **CRU** *(Own)* / **RO** *(Assigned)* | **RO** *(If Assigned)* | **RO** *(If Assigned)* | **CR** *(Own/Assigned)* | — |
| **`PHYSICIAN`** *(General Medicine)* | — | **CRUD** *(Own)* | **CRU** | **CRU** *(Own)* / **RO** *(Assigned)* | **RO** *(If Assigned)* | **RO** *(If Assigned)* | **CR** *(Own/Assigned)* | — |
| **`CLINICAL_ASSISTANT` (`PSYCHOLOGY`)** | — | **CRUD** *(Own)* | **CRU** *(Psych/General)* | **RO** *(Assigned + Psych/General)* | — | — | **CR** *(Assigned + Psych)* | — |
| **`CLINICAL_ASSISTANT` (`DENTAL`)** | — | **CRUD** *(Own)* | **CRU** *(Dental/General)* | **RO** *(Assigned + Dental/General)* | **RO** *(If Assigned)* | **RO** *(If Assigned)* | **CR** *(Assigned + Dental)* | — |
| **`CLINICAL_ASSISTANT` (`UNSCOPED`)** | — | **CRUD** *(Own)* | **CRU** *(General Only)* | **RO** *(Assigned + General Only)* | — | — | **CR** *(Assigned + General)* | — |
| **`FINANCE_ADMIN`** | — | — | **RO** | — | — | — | **CRU** | — |
| **`AUDITOR`** | **RO** | **RO** | **RO** | **RO** | **RO** | **RO** | **RO** | **RO** |
| **`CLIENT_VIEWER`** | — | **RO** | **RO** | **RO** | **RO** | **RO** | **RO** | **RO** |
| **`PATIENT`** | — | — | **RO** *(Self)* | **RO** *(Self)* | **RO** *(Self)* | **RO** *(Self)* | **RO** *(Self)* | — |
| **Inactive User (`is_active = false`)** | — | — | — | — | — | — | — | — |

## 4. End-to-End Authorization & Data Flows

### 4.1 Dashboard Workspace Routing & Executive Elevation

```mermaid
flowchart TD
    Login[Authenticated User -> /dashboard] --> ActiveCheck{profiles.is_active == true?}
    ActiveCheck -->|No| RedirectLogin[Redirect /login]
    ActiveCheck -->|Yes| PatientCheck{role == PATIENT?}
    PatientCheck -->|Yes| RedirectPortal[Redirect /dashboard/portal]
    PatientCheck -->|No| ExecCheck{hasExecutiveClinicalAccess OR role == AUDITOR?}
    ExecCheck -->|Yes| AdminView[Render AdminDashboardView]
    AdminView --> SpecTab{isDentalPractitioner?}
    SpecTab -->|Yes| DentalTab[Default Tab: Dental & Orthodontics]
    SpecTab -->|No| PsychTab[Default Tab: Psychology]
    ExecCheck -->|No| AssistCheck{role == CLINICAL_ASSISTANT?}
    AssistCheck -->|Yes| FilterCluster[Filter Dashboard Data by matchesAssistantSpecialty]
    FilterCluster --> SpecView[Render SpecialistDashboardView]
    AssistCheck -->|No| SpecView
```

### 4.2 Clinical & Dental Record Mutation Sequence

```mermaid
sequenceDiagram
    autonumber
    actor P as Practitioner (e.g., Odontologist)
    participant UI as Patient Workspace UI
    participant SA as Server Action (upsertClinicalRecordAction)
    participant RBAC as resolveCrudScope()
    participant KMS as AES-256-GCM Cipher
    participant DB as Supabase Postgres (RLS)

    P->>UI: Submit Clinical / Dental Session Form
    UI->>SA: Invoke Action with Form Payload
    SA->>SA: Validate DTO via Zod Schema
    SA->>DB: auth.getUser() + Fetch public.profiles
    alt Profile Missing or is_active = false
        SA-->>UI: Throw 403 Forbidden (Inactive Account)
    end
    SA->>RBAC: resolveCrudScope(profile, domain, { ownerPractitionerId, recordSpecialty })
    alt canCreate / canUpdate is false
        RBAC-->>SA: { canCreate: false, canUpdate: false }
        SA-->>UI: Throw 403 Forbidden (Insufficient Scope)
    end
    SA->>DB: Hydrate Practitioner License (practitioner_licenses)
    SA->>KMS: Encrypt diagnosis_summary & clinical_notes
    KMS-->>SA: Ciphertext + IV + AuthTag
    SA->>DB: INSERT / UPDATE clinical_records (RLS Checked)
    DB->>DB: Evaluate has_executive_clinical_access() OR (is_clinical_writer() AND practitioner_id = auth.uid())
    DB-->>SA: Persisted Record ID
    SA->>SA: revalidatePath(/dashboard/patients/[id])
    SA-->>UI: { success: true, recordId }
```

### 4.3 Clinical Assistant Specialty-Cluster Isolation Flow

```mermaid
sequenceDiagram
    autonumber
    actor CA as Clinical Assistant (specialty = PSYCHOLOGY)
    participant UI as Multidisciplinary Patient View
    participant RBAC as matchesAssistantSpecialty()
    participant DB as Supabase Postgres (RLS)

    CA->>UI: Open Shared Patient (Has Psychology + Dental Records)
    UI->>DB: Query clinical_records & odontogram_sessions
    DB->>DB: Evaluate specialty_cluster(p.role, p.specialty) == specialty_cluster(null, record.specialty)
    DB-->>UI: Return ONLY Psychology / General Records (Dental Rows Filtered by RLS)
    UI->>RBAC: resolveCrudScope(assistant, "DENTAL_SUITE", { isAssignedToPatient: true })
    RBAC-->>UI: { canView: false, canCreate: false, canUpdate: false }
    UI-->>CA: Hide / Lock Dental & Orthodontics Suite Tab
```

## 5. Domain-by-Domain Scope Rules & Invariants

### 5.1 Dual-Role Elevation (`is_department_head = true`) & User Governance (`USERS`)

* **Executive Clinical Elevation (`hasExecutiveClinicalAccess`):** Any active practitioner whose `profiles.is_department_head` flag is `true` (such as an `ODONTOLOGIST` serving as Clinical Director / Department Head) receives full institutional governance (`CRU` across `USERS`, `LICENSES`, `PATIENTS`, `CLINICAL_RECORDS`, `DENTAL_SUITE`, `ORTHODONTICS_SUITE`, `BILLING`, and `AUDIT_LOGS`) and routes directly into `AdminDashboardView` with specialty-aware tabs.
* **Hard Delete Containment:** Destructive `DELETE` operations on users and clinical records remain strictly isolated to `SYSTEM_ADMIN`.
* **Account Deactivation Safeguard:** Setting `is_active = false` immediately revokes all capabilities across `resolveCrudScope()` and PostgreSQL RLS functions while preserving historical clinical attribution (`practitioner_id`).

### 5.2 Clinical Assistant Specialty Isolation (`CLINICAL_ASSISTANT`)

* **Strict Cluster Isolation:** A `CLINICAL_ASSISTANT` is bound to the `SpecialtyCluster` derived from their `profiles.specialty` (`DENTAL`, `PSYCHOLOGY`, `MEDICAL`, or `UNSCOPED`).
* **Cross-Specialty Denial:** Even when assigned to a multidisciplinary patient via `patient_assignments`, a `PSYCHOLOGY` assistant cannot view `DENTAL_SUITE`, `ORTHODONTICS_SUITE`, or `DENTISTRY`/`ORTHODONTICS` clinical records—enforced simultaneously in `resolveCrudScope()` and PostgreSQL RLS (`specialty_cluster()`).
* **Unscoped Default Deny:** A `CLINICAL_ASSISTANT` with `specialty = NULL` (`UNSCOPED`) is denied access to all specialty-tagged clinical records until an administrator assigns their department specialty.

### 5.3 Practitioner Credentials & Licenses (`LICENSES`)

* **Ownership:** Practitioners can view, create, update, and remove their own license entries (`practitioner_id = auth.uid()`).
* **Verification Reset Rule:** Any modification to `credential_code`, `issuing_body`, `issued_date`, or `expiration_date` by a non-executive practitioner automatically resets `status` to `PENDING_VERIFICATION` until reviewed by a `SYSTEM_ADMIN`, `CLINICAL_DIRECTOR`, or Department Head.

### 5.4 Dental & Orthodontics Suites (`DENTAL_SUITE`, `ORTHODONTICS_SUITE`)

* **Write Eligibility (`has_dental_write_scope`):** Granted to active executive roles (`SYSTEM_ADMIN`, `CLINICAL_DIRECTOR`, `is_department_head = true`) or practitioners in the `DENTAL` cluster (`DENTIST`, `ORTHODONTIST`, `ODONTOLOGIST`, or `specialty` in `DENTISTRY`/`ORTHODONTICS`/`ODONTOLOGY`) on owned or assigned patients.
* **Interdisciplinary Read Access:** Non-dental clinicians (`PSYCHOLOGIST`, `PHYSICIAN`) assigned to a patient via `patient_assignments` receive read-only visibility (`canView: true, isReadOnlyAudit: true`) to support holistic care without permitting odontogram mutations.

### 5.5 Clinical Records & PHI Encryption (`CLINICAL_RECORDS`)

* **Field-Level Encryption:** `diagnosis_summary` and `clinical_notes` are encrypted at rest using **AES-256-GCM** before leaving the server action layer.
* **Ownership Preservation:** When an executive user (`SYSTEM_ADMIN`, `CLINICAL_DIRECTOR`, or Department Head) updates an existing clinical record for compliance or billing corrections, the original `practitioner_id` attribution is preserved unless explicitly reassigned.
* **Financial Decoupling:** Payment settlement flags (`is_paid`) are protected against accidental overwrite during clinical note edits and are managed exclusively through financial reconciliation actions.

## 6. PostgreSQL RLS Reference Implementation

To enforce the exact matrix above inside Supabase PostgreSQL, apply the following canonical helper functions and table policies:

```sql
-- 1. Executive Clinical Access (SYSTEM_ADMIN, CLINICAL_DIRECTOR, or is_department_head = true)
CREATE OR REPLACE FUNCTION public.has_executive_clinical_access()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.is_active = true
      AND (
        p.role::text IN ('SYSTEM_ADMIN', 'CLINICAL_DIRECTOR')
        OR coalesce(p.is_department_head, false) = true
      )
  );
$$;

-- 2. Canonical Specialty Cluster Normalization
CREATE OR REPLACE FUNCTION public.specialty_cluster(raw_role text, raw_specialty text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN upper(coalesce(raw_role, '')) IN ('DENTIST', 'ORTHODONTIST', 'ODONTOLOGIST')
      OR upper(coalesce(raw_specialty, '')) IN ('DENTISTRY', 'ORTHODONTICS', 'ODONTOLOGY')
      THEN 'DENTAL'
    WHEN upper(coalesce(raw_role, '')) = 'PSYCHOLOGIST'
      OR upper(coalesce(raw_specialty, '')) IN ('PSYCHOLOGY', 'CLINICAL_REPORT')
      THEN 'PSYCHOLOGY'
    WHEN upper(coalesce(raw_role, '')) = 'PHYSICIAN'
      OR upper(coalesce(raw_specialty, '')) IN ('MEDICINE', 'GENERAL_MEDICINE')
      THEN 'MEDICAL'
    ELSE 'UNSCOPED'
  END;
$$;

-- 3. Clinical Write-Capable Practitioner Check
CREATE OR REPLACE FUNCTION public.is_clinical_writer()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.is_active = true
      AND (
        p.role::text IN (
          'SYSTEM_ADMIN',
          'CLINICAL_DIRECTOR',
          'PSYCHOLOGIST',
          'PHYSICIAN',
          'DENTIST',
          'ORTHODONTIST',
          'ODONTOLOGIST'
        )
        OR coalesce(p.is_department_head, false) = true
      )
  );
$$;

-- 4. Dental & Orthodontic Specialty Write Scope Check
CREATE OR REPLACE FUNCTION public.has_dental_write_scope(target_practitioner_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.is_active = true
      AND (
        p.role::text IN ('SYSTEM_ADMIN', 'CLINICAL_DIRECTOR')
        OR coalesce(p.is_department_head, false) = true
        OR (
          public.specialty_cluster(p.role::text, p.specialty) = 'DENTAL'
          AND (
            target_practitioner_id IS NULL
            OR target_practitioner_id = auth.uid()
          )
        )
      )
  );
$$;
```

## 7. Security, Privacy & Compliance Best Practices

1. **Zero-Trust Role & Specialty Resolution:** Never trust role, department-head flags, or specialty values passed in client request payloads for authorization. Always fetch the actor's authoritative `role`, `specialty`, `is_department_head`, and `is_active` status from `public.profiles` using the verified `auth.uid()`.
2. **Minimum Necessary PHI Exposure (`CLINICAL_ASSISTANT`):** Always filter dashboard lists, search endpoints, and RLS `SELECT` policies by `specialty_cluster` for clinical assistants so support staff only view records within their assigned clinical department.
3. **Service-Role Key Containment:** `SUPABASE_SERVICE_ROLE_KEY` bypasses PostgreSQL RLS and must only be invoked in audited administrative server actions (such as `auth.admin.createUser`) after verifying `hasExecutiveClinicalAccess(actor)`.
4. **Permissive Policy Hygiene:** PostgreSQL combines multiple `PERMISSIVE` policies on the same table and command using logical `OR`. Never leave generic `USING (true)` policies active on PHI tables (`clinical_records`, `odontogram_sessions`, `patients`) alongside scoped policies.
5. **Safe RLS Simulation Testing:** Validate policy changes using rolled-back SQL transactions (`BEGIN; SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '<uuid>', true); ... ROLLBACK;`) across executive, specialist, department-head, and specialty-assistant test accounts prior to production rollout.
6. **Automated Matrix Regression Suite:** Maintain unit tests in `lib/auth/__tests__/permissions.test.ts` covering every role, specialty cluster, department-head elevation, ownership permutation, and inactive account state on every commit.