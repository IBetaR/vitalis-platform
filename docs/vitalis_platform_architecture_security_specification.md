# Vitalis Platform: Universal Architecture, Multi-Specialty & Security Specification

> **Document Type:** Enterprise Technical & Security Architecture Blueprint
>
> **Target Audience:** System Architects, Lead Engineers, Clinical Directors, and Compliance Auditors
>
> **System Scope:** Multi-Specialty Clinical Practice Management, Tier 1 PHI/Financial Governance, and Immutable Auditing.

## 1. System Overview & Core Objectives

**Vitalis Platform** is a certified, multi-specialty clinical consulting and health management platform designed under a Zero-Trust architecture. It supports diverse medical disciplines (Psychology, Psychiatry, Dentistry, General Medicine, Neurodevelopment) while guaranteeing strict adherence to international security standards (**HIPAA**, **GDPR**, **ISO 27001**, and **NIST SP 800-53**).

## 2. High-Level Architecture & Data Flow

The following graph illustrates the logical segregation between client access, Next.js App Router server actions, Supabase Edge security boundaries, and PostgreSQL database storage enforcing Row-Level Security (RLS).

```mermaid
graph TD
    subgraph ClientLayer [Next.js Client App / Browser]
        UI[User Interface / Pages]
        AuthForm[Auth & Forms]
        ClientBadge[Client Region Badge]
    end

    subgraph ServerLayer [Next.js App Router Server Actions]
        Middleware[Next-Intl & Edge Middleware]
        ServerActions[Server Actions / API Handlers]
        ZodVal[Zod Schema Validation]
    end

    subgraph SecurityBoundary [Supabase / PostgreSQL]
        Auth[Supabase Auth JWT]
        Profiles[(user_profiles PII Table)]
        Clinical[(clinical_records Tier 1 PHI)]
        Financial[(financial_ledgers Tier 1 Financial)]
        AuditLog[(security_audit_logs Immutable)]
    end

    UI --> Middleware
    Middleware --> ServerActions
    AuthForm --> ZodVal
    ZodVal --> ServerActions
    ServerActions --> Auth
    Auth --> Profiles
    Profiles -->|RLS Enforced| Clinical
    Profiles -->|RLS Enforced| Financial
    Clinical -->|Trigger: log_security_audit_event| AuditLog
    Financial -->|Trigger: log_security_audit_event| AuditLog
```

## 3. Database Entity Relationship Diagram (ERD)

The database schema separates PII identification (`user_profiles`) from sensitive clinical evaluations (`clinical_records`) and financial balances (`financial_ledgers`), linking them securely via foreign keys with cascade constraints.

```mermaid
erDiagram
    user_profiles ||--o{ clinical_records : "patient_id / practitioner_id"
    user_profiles ||--o{ practitioner_specialties : "practitioner_id"
    user_profiles ||--o{ financial_ledgers : "owner_id"
    user_profiles ||--o{ security_audit_logs : "actor_id"

    user_profiles {
        uuid id PK
        text full_name
        text email
        user_role_enum role
        boolean is_active
        timestamptz created_at
    }

    practitioner_specialties {
        uuid id PK
        uuid practitioner_id FK
        specialty_enum specialty
        text license_number
    }

    clinical_records {
        uuid id PK
        uuid patient_id FK
        uuid practitioner_id FK
        specialty_enum specialty
        int session_number
        text diagnosis_summary
        text clinical_notes
        jsonb custom_metadata
        timestamptz created_at
    }

    financial_ledgers {
        uuid id PK
        uuid owner_id FK
        numeric balance_amount
        varchar currency
        text encrypted_metadata
    }

    security_audit_logs {
        uuid id PK
        uuid actor_id FK
        audit_action_enum action_type
        text target_table
        uuid target_record_id
        timestamptz timestamp
        jsonb metadata
    }
```

## 4. Authentication & Clinical Record Creation Sequence

This sequence diagram details the secure flow when a practitioner creates a new multi-specialty clinical record, illustrating Zod validation, Supabase RLS verification, and automated audit logging.

```mermaid
sequenceDiagram
    autonumber
    actor User as Clinical Practitioner
    participant Client as Next.js Client Form
    participant Server as Server Action
    participant Zod as Zod Schema Validator
    participant DB as Supabase PostgreSQL (RLS)
    participant Audit as security_audit_logs

    User->>Client: Enters clinical notes & diagnosis
    Client->>Server: Submits record payload
    Server->>Zod: Validate payload (medicalRecordInputSchema)
  
    alt Validation Failed
        Zod-->>Server: Throws ValidationError
        Server-->>Client: Returns error message
        Client-->>User: Displays validation alert
    else Validation Successful
        Zod-->>Server: Sanitized data object
        Server->>DB: Execute INSERT into clinical_records
      
        Note over DB: Supabase checks RLS Policy<br/>Practitioners insert clinical records
      
        DB->>DB: Commit record insertion
        DB->>Audit: Trigger log_security_audit_event()
        Audit-->>DB: Append immutable audit log entry
      
        DB-->>Server: Success response
        Server-->>Client: Return success status
        Client-->>User: Show confirmation toast
    end
```

## 5. Security Tiers & Compliance Matrix

| Tier             | Classification                         | Data Content                                                               | Protection & Storage Standard                                                                                        |
| :--------------- | :------------------------------------- | :------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------- |
| **Tier 1** | **Restricted / PHI & Financial** | Psychological notes, diagnoses, dental charts, bank balances, crypto keys. | Column/Field-level AES-256 encryption, isolated tables, Row-Level Security (RLS) enforced, automated audit triggers. |
| **Tier 2** | **Confidential PII**             | User legal names, emails, billing addresses, professional license numbers. | Transparent Data Encryption (TDE), TLS 1.3 in transit, masked in UI logs, access restricted to admins/directors.     |
| **Tier 3** | **Internal Operational**         | Practice schedules, appointment slots, internal operational metadata.      | Standard database encryption, role-restricted administrative access.                                                 |
| **Tier 4** | **Public / Non-Sensitive**       | Landing page copy, public directories, marketing materials.                | Edge-cached static hosting, public CDN distribution.                                                                 |

## 6. Row-Level Security (RLS) & Access Control Logic

```mermaid
flowchart TD
    Start([Incoming Database Query]) --> CheckAuth{Is User Authenticated?}
    CheckAuth -->|No| Deny[Access Denied / Empty Result]
    CheckAuth -->|Yes| FetchRole[Query user_profiles for role and is_active]
  
    FetchRole --> EvaluateRole{User Role?}
  
    EvaluateRole -->|SYSTEM_ADMIN / CLINICAL_DIRECTOR| AllowAll[Grant Global Access]
    EvaluateRole -->|PSYCHOLOGIST / PRACTITIONER| CheckAssignment{Author or Assigned Patient?}
    EvaluateRole -->|PATIENT_USER| CheckOwner{Target record matches auth.uid?}
    EvaluateRole -->|AUDITOR| AllowAudit[Grant Read-Only Access to Audit Logs]
  
    CheckAssignment -->|Yes| Allow[Grant Access]
    CheckAssignment -->|No| Deny
  
    CheckOwner -->|Yes| Allow
    CheckOwner -->|No| Deny
```

## 7. Implementation Checklist for Developers

1. **Environment Segregation:** Never expose service role keys on the client side. Keep `SUPABASE_SERVICE_ROLE_KEY` strictly on the server.
2. **Strict Zod Validation:** Pass all incoming API requests and server action payloads through dedicated Zod schemas before database interaction.
3. **Audit Trail Verification:** Periodically inspect the `security_audit_logs` table to verify that database mutations are correctly captured by automated triggers.
4. **Localization & Timezone Sync:** Utilize `next-intl` for translations and client-side helpers (`ClientRegionBadge`) for node telemetry without hydration mismatches.
