# Dental & Orthodontic Clinical Reporting Architecture

## 1. Executive Summary & Architectural Alignment

This specification defines an international-compliant, cryptographically verifiable clinical reporting subsystem (`dental_reports`) for the **Vitalis Clinical Suite** (`DENTISTRY` and `ORTHODONTICS`). It mirrors the proven architecture of `psychology_reports` while integrating dental-specific anatomical notation, diagnostic workups, odontogram snapshots, and financial ledger settlement.

### Core Design Pillars
1. **Longitudinal Expedient (`dental_records`) + Point-in-Time Reports (`dental_reports`):** One active master record per patient/specialty, paired with immutable, versioned clinical reports linked optionally to `odontogram_sessions` and `appointments`.
2. **International Clinical & Regulatory Interoperability:** Aligned with ISO dental standards, WHO ICD-10/ICD-11 oral health classifications, HL7 FHIR R4 diagnostic report structures, and regional regulatory frameworks across LATAM, North America, and the EU.
3. **Zero-PHI Exposure & Two-Party/Practitioner Cryptographic Integrity:** Sensitive clinical narratives are encrypted at rest (`AES-256-GCM`), while finalized documents are sealed with a canonical `SHA-256` signature hash over normalized plaintext prior to encryption.
4. **Unified Financial Settlement:** Every billable report/session maps idempotently to `financial_transactions` (`reference_id = dental_report.id`) with country-aware tax and invoice generation.

---

## 2. International Standards & Regulatory Compliance

| Standard / Framework | Scope | Implementation in Vitalis `dental_reports` |
| :--- | :--- | :--- |
| **ISO 3950:2016** | Designation system for teeth and areas of the oral cavity (FDI Two-Digit Notation) | Enforces FDI tooth codes (`11–48` permanent, `51–85` deciduous, plus `00` full mouth and sextant/quadrant codes `01–08`). |
| **ISO 1942:2020** | Dentistry — Vocabulary | Standardizes anatomical surface codes (`V`/`B` Vestibular/Buccal, `L` Lingual, `P` Palatal, `M` Mesial, `D` Distal, `O` Occlusal, `I` Incisal, `WHOLE`), periodontal indices, and clinical findings. |
| **ISO/TS 20514 & HL7 FHIR R4** | EHR architecture & `DiagnosticReport` / `DocumentReference` interoperability | Maps report metadata, practitioner license (`practitioner_license_id`), observations, and conclusions to structured JSONB blocks (`clinical_findings`, `radiographic_findings`, `orthodontic_summary`) for export/interoperability. |
| **WHO ICD-10 (`K00–K14`) / ICD-11 & SNODENT** | Standardized oral & maxillofacial diagnostic coding | Stores structured `primary_diagnosis_code` (e.g., `K02.1` Dentin caries, `K05.3` Chronic periodontitis, `K07.2` Malocclusion) alongside human-readable clinical descriptions. |
| **ISO/IEC 27001 & HIPAA / GDPR / LATAM Data Laws** | Information security & PHI protection (`AR` Ley 25.326, `CO` Ley 1581, `BR` LGPD, `VE` Ley de Infogobierno) | Field-level `AES-256-GCM` encryption on clinical narratives, strict PostgreSQL RLS, immutable audit triggers (`log_security_audit_event`), and soft-delete retention. |
| **Electronic Signature Frameworks** | `AR` Ley 25.506, `CO` Ley 527, `BR` Lei 14.063, `VE` Decreto-Ley 1.204, US ESIGN/UETA, EU eIDAS | Canonical `SHA-256` digest (`signature_hash`) bound to `practitioner_license_id`, regulatory council (`FO` / `CORA` / `CFO` / `COV` / `ADA`), `signed_at`, and signer audit metadata. |

---

## 3. Clinical Report Models (`report_type`)

To support general dentistry, endodontics, periodontics, oral surgery, prosthodontics, and orthodontics without proliferating fragmented tables, `dental_reports` supports **6 standardized clinical report models**:

1. **`INITIAL_EXAM` (Comprehensive Oral & Maxillofacial Evaluation)**
   - Baseline anamnesis, medical alerts/allergies, extraoral & intraoral soft/hard tissue exam, baseline FDI odontogram snapshot, periodontal screening (PSR/CPITN), radiographic overview, and comprehensive diagnosis.
2. **`SOAP_VISIT` (Chairside Clinical & Procedure Note)**
   - Structured **S.O.A.P.** note (`subjective_complaint`, `objective_findings`, `assessment_diagnosis`, `plan_and_procedures`) tied to treated FDI teeth/surfaces, local anesthesia/medications administered, materials/consumables used, and post-op instructions.
3. **`ORTHODONTIC_WORKUP` (Orthodontic Diagnostic & Progress Report)**
   - Synthesizes normalized 1:1 orthodontic sub-tables (`dental_facial_analyses`, `dental_functional_analyses`, `dental_ricketts_cephalograms`, `dental_mcnamara_analyses`, `dental_facial_types`, `dental_vto_plannings`) into a signed clinical narrative with appliance staging and progress metrics.
4. **`CLINICAL_JUSTIFICATION` (Insurance / B2B Partner Coverage Narrative)**
   - Links specific FDI teeth/surfaces, ICD-10 codes, radiographic/CBCT findings, and medical/functional necessity criteria to support pre-authorizations or corporate/insurance reimbursements (`partner_organizations`).
5. **`REFERRAL_CONSULTATION` (Interdisciplinary Specialist Referral)**
   - Formal clinical summary sent to an internal or external specialist (e.g., endodontist, periodontist, maxillofacial surgeon, or psychologist for TMD/bruxism co-management), detailing prior interventions, imaging, and specific clinical questions.
6. **`DISCHARGE_SUMMARY` (Treatment Completion & Recall Summary)**
   - Documents completed treatment phases, comparative baseline-vs-final odontogram diff (`diffOdontogramSessions`), final prognosis, prosthetic/appliance maintenance, and periodontal/preventive recall schedule.

---

## 4. End-to-End Operational & Data Flows

### 4.1 Clinical Report Lifecycle & Signing State Machine

```mermaid
stateDiagram-v2
  [*] --> DRAFT: Practitioner creates report (createDentalReportAction)
  DRAFT --> DRAFT: Auto-save / Edit encrypted fields (signature_hash = null)
  DRAFT --> FINALIZED: Practitioner signs & seals (SHA-256 over canonical plaintext)
  FINALIZED --> AMENDED: Post-finalization addendum (creates linked amendment, preserves original hash)
  DRAFT --> [*]: Soft delete (deleted_at) — blocked once FINALIZED
```

### 4.2 End-to-End Clinical, Snapshot & Billing Sequence

```mermaid
sequenceDiagram
  actor Dentist as Dentist / Orthodontist
  participant UI as OdontologyView / DentalReportDialog
  participant Action as app/actions/dental-reports.ts
  participant Crypto as Security & Signer (AES-256-GCM + SHA-256)
  participant DB as PostgreSQL (RLS + Audit Triggers)
  participant Ledger as financial_transactions & invoices

  Dentist->>UI: Fill report (SOAP / Ortho / Justification) & select teeth
  UI->>Action: createDentalReportAction(payload)
  Action->>DB: Verify RBAC scope, patient assignment & specialty
  Action->>DB: Fetch dental_record, patient DOB, license & odontogram_session
  Action->>Crypto: Resolve signer credentials & compute canonical SHA-256 (if FINALIZED)
  Action->>Crypto: Encrypt sensitive narratives & tooth notes (AES-256-GCM)
  Action->>DB: Upsert public.dental_reports + immutable record_snapshot
  DB-->>DB: Trigger audit_dental_reports_trigger -> security_audit_logs
  Action-->>UI: Return { reportId, reportCode, signatureHash }

  opt Settle Session / Report Fee
    Dentist->>UI: Open DentalReportPaymentDialog & confirm settlement
    UI->>Action: recordDentalReportPaymentAction(reportId, amount, currency, method)
    Action->>Ledger: processServiceCompletionAction(reference_id = reportId)
    Ledger-->>Ledger: AFTER trigger trg_auto_generate_invoice_on_payment
    Action->>DB: Persist lightweight billing summary in record_snapshot.billing
  end
```

---

## 5. Relational Database Schema Specification (`public.dental_reports`)

### 5.1 Table Definition & Constraints

```sql
create table if not exists public.dental_reports (
  id uuid not null default gen_random_uuid(),
  report_code character varying(40) not null,
  dental_record_id uuid not null,
  odontogram_session_id uuid null,
  appointment_id uuid null,
  patient_id uuid not null,
  practitioner_id uuid not null,
  practitioner_license_id uuid null,
  practice_id uuid null,

  visit_number integer not null default 1,
  report_type character varying(32) not null default 'SOAP_VISIT',
  evaluation_date date not null default current_date,
  report_date date not null default current_date,
  patient_age_at_eval character varying(40) null,

  -- ISO 3950 (FDI) & ICD-10 Structured Clinical Metadata
  affected_teeth text[] not null default '{}'::text[],
  primary_diagnosis_code character varying(20) null,
  primary_diagnosis text null, -- AES-256-GCM encrypted
  secondary_diagnoses text[] not null default '{}'::text[], -- AES-256-GCM encrypted items

  -- S.O.A.P. & Clinical Narrative Fields (AES-256-GCM encrypted at rest)
  chief_complaint text null,
  subjective_notes text null,
  objective_findings text null,
  radiographic_findings text null,
  periodontal_summary jsonb not null default '{}'::jsonb,
  procedures_performed jsonb not null default '[]'::jsonb,
  medications_prescribed text null,
  general_conclusion text null,
  recommendations text[] not null default '{}'::text[],
  follow_up_plan text null,

  -- Regulatory, Snapshots & Cryptographic Signature
  country_code character(2) not null default 'AR',
  regulatory_body character varying(64) null,
  professional_signature jsonb not null default '{}'::jsonb,
  record_snapshot jsonb not null default '{}'::jsonb,
  status character varying(24) not null default 'DRAFT',
  signed_at timestamp with time zone null,
  signature_hash text null,
  signer_ip inet null,
  signer_user_agent text null,

  created_at timestamp with time zone not null default timezone('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone('utc'::text, now()),
  deleted_at timestamp with time zone null,
  deleted_by uuid null,

  constraint dental_reports_pkey primary key (id),
  constraint dental_reports_report_code_key unique (report_code),
  constraint dental_reports_record_fkey foreign key (dental_record_id)
    references public.dental_records (id) on delete cascade,
  constraint dental_reports_odontogram_fkey foreign key (odontogram_session_id)
    references public.odontogram_sessions (id) on delete set null,
  constraint dental_reports_appointment_fkey foreign key (appointment_id)
    references public.appointments (id) on delete set null,
  constraint dental_reports_patient_fkey foreign key (patient_id)
    references public.patients (id) on delete cascade,
  constraint dental_reports_practitioner_fkey foreign key (practitioner_id)
    references public.profiles (id) on delete restrict,
  constraint dental_reports_license_fkey foreign key (practitioner_license_id)
    references public.practitioner_licenses (id) on delete set null,
  constraint dental_reports_practice_fkey foreign key (practice_id)
    references public.practices (id) on delete set null,
  constraint dental_reports_deleted_by_fkey foreign key (deleted_by)
    references public.profiles (id) on delete set null,
  constraint dental_reports_status_check check (
    (status)::text = any (array['DRAFT'::text, 'FINALIZED'::text, 'AMENDED'::text])
  ),
  constraint dental_reports_type_check check (
    (report_type)::text = any (
      array[
        'INITIAL_EXAM'::text,
        'SOAP_VISIT'::text,
        'ORTHODONTIC_WORKUP'::text,
        'CLINICAL_JUSTIFICATION'::text,
        'REFERRAL_CONSULTATION'::text,
        'DISCHARGE_SUMMARY'::text
      ]
    )
  )
);
```

### 5.2 Regional Regulatory Body Defaults

| Country Code | Default `regulatory_body` | Standard Identifier Format |
| :--- | :--- | :--- |
| `AR` | `CORA / Ministerio de Salud` | Matrícula Nacional / Provincial (`MN` / `MP`) |
| `BR` | `CFO / CRO` | Conselho Regional de Odontologia (`CRO-UF`) |
| `CO` | `RETHUS / Colegio Colombiano de Odontólogos` | Tarjeta Profesional (`TP`) |
| `VE` | `COV` | Colegio de Odontólogos de Venezuela (`COV`) |
| `US` | `ADA / State Dental Board` | `NPI` + State License Number |
| `ES` / `EU` | `Consejo General de Dentistas` | Número de Colegiado |

---

## 6. JSONB Payload Contracts (HL7 FHIR / ISO 3950 Compatible)

### 6.1 `procedures_performed` Item Schema
```json
[
  {
    "tariff_code": "02.01",
    "snomed_or_cdt_code": "D2392",
    "description": "Posterior composite restoration (2 surfaces)",
    "fdi_tooth": "36",
    "surfaces": ["O", "D"],
    "anesthesia": "Articaine 4% 1:100,000",
    "materials_used": ["Bulk-fill composite A2", "Universal adhesive"],
    "outcome": "COMPLETED"
  }
]
```

### 6.2 `periodontal_summary` Schema (PSR / CPITN)
```json
{
  "screening_system": "PSR_ISO",
  "sextants": {
    "S1_18_14": 1,
    "S2_13_23": 0,
    "S3_24_28": 2,
    "S4_38_34": 2,
    "S5_33_43": 1,
    "S6_44_48": 1
  },
  "bleeding_on_probing_pct": 14,
  "plaque_index_pct": 18,
  "mobility_teeth": ["36"]
}
```

### 6.3 `record_snapshot` Structure
Captures immutable point-in-time clinical & billing context so historical reports remain self-contained even if the master expedient or odontogram evolves later:
- `odontogram_diff`: Summary from `diffOdontogramSessions()` (`added`, `removed`, `statusChanged`).
- `orthodontic_workup_ids`: Links to `dental_facial_analyses`, `dental_ricketts_cephalograms`, `dental_mcnamara_analyses`, `dental_vto_plannings` when `report_type === 'ORTHODONTIC_WORKUP'`.
- `billing`: Lightweight settlement mirror (`price`, `currency`, `is_paid`, `payment_method`, `payment_reference`, `partner_id`, `paid_at`) backed authoritatively by `financial_transactions` (`reference_id = dental_report.id`).

---

## 7. Security, Immutability & Verification Rules

1. **Pre-Encryption Canonical Hashing:**
   - When `status === 'FINALIZED'`, `generateDocumentSignatureHash()` hashes all normalized clinical fields, FDI tooth arrays, procedure lists, practitioner license metadata, and `signed_at` timestamp **before** `encryptClinicalData()` runs.
   - Any database-level tampering with ciphertext or metadata invalidates `signature_hash` upon decryption and verification.
2. **Immutability Guard Trigger (`trg_guard_finalized_dental_report`):**
   - Prevents `DELETE` on finalized reports (`FINALIZED` or `AMENDED`).
   - Prevents modifying clinical fields, `signature_hash`, or `signed_at` once finalized—requiring an `AMENDED` addendum workflow (`status: 'FINALIZED' -> 'AMENDED'`) while preserving the original signature digest in `record_snapshot.amendment_history`.
3. **Row-Level Security (RLS):**
   - **Practitioners (`DENTIST`, `ORTHODONTIST`, `ODONTOLOGIST`):** Full CRUD on reports for their assigned patients or owned `dental_records` (drafts only for updates/soft-deletes).
   - **Clinical Executives & Auditors (`SYSTEM_ADMIN`, `CLINICAL_DIRECTOR`, `AUDITOR`):** Read access across active reports; no mutation of signed clinical content.
   - **Patients (Portal):** Read-only access to `FINALIZED` / `AMENDED` reports belonging to their `patient_id` (excluding internal draft notes).

---

## 8. Integration Map Across Vitalis Modules

- **Database Migration (`lib/supabase/migrations/20261130_dental_reports_iso_architecture.sql`):** Creates `public.dental_reports`, indexes (`dental_record_id`, `patient_id`, `odontogram_session_id`, `affected_teeth` GIN, `record_snapshot` GIN), RLS policies, immutability trigger, and `audit_dental_reports_trigger`.
- **Server Actions (`app/actions/dental-reports.ts`):** `createDentalReportAction`, `amendDentalReportAction`, `listDentalReportsForPatientAction`, and `recordDentalReportPaymentAction` (delegating to `processServiceCompletionAction`).
- **Odontology Workspace (`components/clinical/odontology-view.tsx` + `components/dental/dental-reports-panel.tsx`):** Tab/panel for creating SOAP/Initial/Orthodontic/Justification/Referral/Discharge reports, inspecting SHA-256 verification badges, printing/exporting PDFs, and settling session payments.
- **Central Reports Hub (`/dashboard/reports` — `components/reports/reports-hub-client.tsx`):** Aggregates both `psychology_reports` and `dental_reports` into a unified, filterable directory with direct links to each patient's clinical workspace.