# Multi-Country Dental & Orthodontic Clinical Platform — Technical Architecture & Domain Specification

**Stack:** Next.js (App Router) · TypeScript · Supabase (PostgreSQL, Auth, RLS, Storage) · Tailwind CSS  
**Target Jurisdictions:** Argentina (`AR`), Brazil (`BR`), Colombia (`CO`), Venezuela (`VE`)  
**Standards:** ISO 3950 (FDI Dental Notation), ISO 4217 (Currency Minor Units), CDT / TUSS / CUPS Tariff Cross-Mapping, Role-Based Access Control (RBAC), Append-Only Clinical & Financial Audit Logs.

---

## 1. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Client["Next.js App Router (TypeScript + React)"]
        UI_ODO["Interactive SVG Odontogram\n& Session Comparator"]
        UI_ORTHO["Dental Record & Cephalometrics\n(Ricketts, McNamara, VTO/APO)"]
        UI_BILL["Quote, Tariff & Payer\nCoverage Builder"]
        UI_CONSENT["Informed Consent &\nDigital Sign-off"]
    end

    subgraph Server["Next.js Server Actions & Security Boundary"]
        SA_CLINICAL["Clinical Actions\n(Snapshot Clone & Diff Engine)"]
        SA_BILLING["Billing & Claims Engine\n(Integer Cents Arithmetic)"]
        SA_AUDIT["Audit & Compliance Logger"]
    end

    subgraph Supabase["Supabase Backend (PostgreSQL + Auth)"]
        AUTH["Supabase Auth (JWT + MFA)"]
        RLS["Row Level Security (Multi-Tenant Org Isolation)"]
        DB_CLINICAL[("Clinical Tables\ndental_records, odontogram_sessions,\ncephalometrics, consents")]
        DB_FINANCE[("Financial Tables\npayers, procedure_catalog, quotes,\ninvoices, claims, payments")]
        DB_AUDIT[("Immutable Audit Trail\naudit_logs")]
    end

    UI_ODO & UI_ORTHO & UI_CONSENT --> SA_CLINICAL
    UI_BILL --> SA_BILLING
    SA_CLINICAL & SA_BILLING --> SA_AUDIT
    SA_CLINICAL & SA_BILLING & SA_AUDIT --> AUTH
    AUTH --> RLS
    RLS --> DB_CLINICAL & DB_FINANCE & DB_AUDIT
```

---

## 2. Core Domain Entities & Data Dictionary

### 2.1 Multi-Tenant, Organization & Payer Entities

| Entity (`table_name`) | Purpose | Key Attributes |
| :--- | :--- | :--- |
| **`Organization`** (`organizations`) | Root tenant representing a dental clinic, hospital department, or practitioner network. | `id`, `name`, `legal_name`, `tax_id` (CUIT/CNPJ/NIT/RIF), `country_code` (`AR`/`BR`/`CO`/`VE`), `default_currency`, `timezone` |
| **`OrganizationMember`** (`organization_members`) | Maps authenticated users to an organization with clinical/administrative RBAC roles and professional license numbers. | `id`, `organization_id`, `user_id`, `role`, `license_code` (CRO/MP/Matrícula), `full_name`, `is_active` |
| **`Payer`** (`payers`) | Represents private out-of-pocket billing, private insurers, *Obras Sociales* / *Prepagas*, corporate plans, or public entities. | `id`, `organization_id`, `name`, `payer_type`, `tax_id`, `country_code`, `default_coverage_pct`, `requires_preauthorization`, `billing_terms` (JSONB) |
| **`Patient`** (`patients`) | Core patient demographic and clinical alert profile within an organization. | `id`, `organization_id`, `national_id` (DNI/CPF/CC/CI), `national_id_type`, `full_name`, `birth_date`, `primary_payer_id`, `policy_number`, `medical_alerts` (JSONB) |

---

### 2.2 Master Clinical & Orthodontic Entities

| Entity (`table_name`) | Java Origin | Purpose | Key Attributes |
| :--- | :--- | :--- | :--- |
| **`DentalRecord`** (`dental_records`) | `DentalRecord` | Master clinical/orthodontic record linked to a patient. | `id`, `organization_id`, `patient_id`, `record_code`, `record_identifier`, `background_summary`, `treatment_start_date`, `treatment_plan`, `techniques[]`, `equipments[]`, `estimated_treatment_time`, `prognosis` |
| **`FacialAnalysis`** (`facial_analyses`) | `FacialAnalysis` | Extraoral morphological and soft-tissue profile evaluation (1:1 with `DentalRecord`). | `facial_asymmetry`, `facial_height`, `facial_pattern`, `facial_profile`, `facial_width`, `maxillary_profile`, `mandibular_profile`, `lip_profile`, `lip_chin_groove`, `lips_at_rest`, `notes` |
| **`FunctionalAnalysis`** (`functional_analyses`) | `FunctionalAnalysis` | Myofunctional, airway, swallowing, and parafunctional habit assessment (1:1 with `DentalRecord`). | `respiration`, `swallowing`, `commissural_activity`, `lingual_activity`, `upper_lip`, `lower_lip`, `masseter`, `mentonian`, `sucking_habit`, `notes` |
| **`RickettsCephalogram`** (`ricketts_cephalograms`) | `RickettsCephalogram` | Lateral cephalometric measurements and norms across Lower Jaw, Upper Jaw, Teeth, and Soft Profile. | `lj_facial_axis_*`, `lj_facial_profile_*`, `lj_mandibular_plane_*`, `lj_inferior_face_height_*`, `lj_mandibular_arc_*`, `uj_facial_convexity_*`, `uj_maxillary_depth_*`, `incisor_lower_a_apo_*`, `incisor_lower_inclination_*`, `first_molar_upper_ptv_*`, `incisor_lower_a_plo_*`, `angle_interincisal_*`, `lower_lip_protection_*` |
| **`McNamaraCephalogram`** (`mcnamara_cephalograms`) | `McNamaraCephalometricAnalysis` | McNamara skeletal and vertical airway/jaw length analysis. | `vertical_a_*`, `vertical_po_*`, `compose_rules`, `maxillary_length`, `mandibular_length`, `height`, `skeletal_analysis` |
| **`FacialType`** (`facial_types`) | `FacialType` | VERT biotype indicator and arch space discrepancy summation (`total_discrepancy` generated column). | `vert_indicator`, `dental_discrepancy`, `nance_free_space`, `cephalometric_discrepancy`, `total_discrepancy` |
| **`VTOPlanning`** (`vto_plannings`) | `VTOPlanning`, `APO`, `VTO` | Visual Treatment Objective (VTO) targets and Arch Space Objective (APO) hemiarch/net calculations. | `apo_values` (JSONB), `apo_total`, `apo_net`, `apo_hemiarch`, `vto_facial_axis`, `vto_facial_convexity`, `vto_incisor_lower_a_apo`, `vto_lower_lip_e_plane` |
| **`InformedConsent`** (`informed_consents`) | `InformedConsent` | Legally auditable treatment consent form with practitioner license, recommendations, abandonment clauses, and signature hash. | `treatment_place`, `patient_name`, `identification_number`, `medical_staff_name`, `medical_staff_license_code`, `consent_main_content`, `recommendations`, `indications`, `observations`, `still_on_treatment`, `treatment_abandonment`, `consent_final_content`, `consent_given`, `signed_at`, `signature_hash` |

---

### 2.3 Appointments, Odontogram & Session Comparator Entities

| Entity (`table_name`) | Purpose | Key Attributes |
| :--- | :--- | :--- |
| **`Appointment`** (`appointments`) | Clinical encounter / session scheduling and lifecycle status. | `id`, `organization_id`, `patient_id`, `dental_record_id`, `practitioner_id`, `scheduled_start`, `scheduled_end`, `status`, `chief_complaint` |
| **`DentalCondition`** (`dental_conditions`) | Standardized catalog of pathologies, restorations, prostheses, endodontics, and surgeries with color semantics (`#EF4444` required/pathology, `#2563EB` completed/existing). | `id`, `code`, `name_en`, `name_es`, `name_pt`, `category`, `color_hex`, `applies_to_surface`, `default_procedure_code` |
| **`OdontogramSession`** (`odontogram_sessions`) | Immutable point-in-time snapshot of a patient's dental chart recorded during an appointment. | `id`, `organization_id`, `dental_record_id`, `patient_id`, `appointment_id`, `practitioner_id`, `dentition_type`, `session_notes`, `recorded_at` |
| **`OdontogramEntry`** (`odontogram_entries`) | Individual tooth (`FDI 11–85`) and surface (`V, L, P, M, D, O, I, WHOLE`) finding or procedure inside a session snapshot. | `id`, `odontogram_session_id`, `tooth_fdi`, `surface`, `condition_id`, `status`, `notes` |

---

### 2.4 Tariff Catalog, Quotes, Claims & Billing Entities

| Entity (`table_name`) | Purpose | Key Attributes |
| :--- | :--- | :--- |
| **`ProcedureCatalog`** (`procedure_catalog`) | Clinic fee schedule mapped to international (`CDT`) and country-specific (`TUSS`, `CUPS`, local nomenclator) codes, including unit cost for margin analytics. | `id`, `organization_id`, `internal_code`, `cdt_code`, `local_tariff_code`, `name`, `category`, `base_price_cents`, `unit_cost_cents`, `currency`, `applies_per_tooth` |
| **`TreatmentQuote`** (`treatment_quotes`) | Financial estimate splitting gross total into payer coverage and patient out-of-pocket responsibility. | `id`, `organization_id`, `dental_record_id`, `patient_id`, `payer_id`, `currency`, `status`, `gross_total_cents`, `payer_coverage_cents`, `patient_responsibility_cents`, `estimated_margin_cents`, `valid_until` |
| **`TreatmentQuoteItem`** (`treatment_quote_items`) | Line-level treatment item optionally linked to an `OdontogramEntry` (`tooth_fdi` + `surface`). | `id`, `quote_id`, `procedure_id`, `odontogram_entry_id`, `tooth_fdi`, `surface`, `quantity`, `unit_price_cents`, `unit_cost_cents`, `coverage_pct`, `line_total_cents`, `line_payer_cents`, `line_patient_cents`, `status` |
| **`Invoice`** (`invoices`) | Patient or direct billing document issued upon treatment approval/execution. | `id`, `organization_id`, `patient_id`, `quote_id`, `invoice_number`, `currency`, `total_amount_cents`, `paid_amount_cents`, `status`, `issued_at` |
| **`InsuranceClaim`** (`insurance_claims`) | Reimbursement claim submitted to an insurer, corporate plan, or public health entity. | `id`, `organization_id`, `payer_id`, `patient_id`, `invoice_id`, `claim_number`, `currency`, `claimed_amount_cents`, `approved_amount_cents`, `status`, `submitted_at`, `settled_at`, `external_reference` |
| **`Payment`** (`payments`) | Ledger of incoming payments from patients (`invoice_id`) or payer settlements (`claim_id`). | `id`, `organization_id`, `patient_id`, `invoice_id`, `claim_id`, `payer_id`, `amount_cents`, `currency`, `method`, `reference_code`, `paid_at`, `recorded_by` |

---

## 3. Entity-Relationship Diagram (ERD)

```mermaid
erDiagram
    ORGANIZATIONS ||--o{ ORGANIZATION_MEMBERS : employs
    ORGANIZATIONS ||--o{ PAYERS : contracts
    ORGANIZATIONS ||--o{ PATIENTS : registers
    ORGANIZATIONS ||--o{ PROCEDURE_CATALOG : defines

    PAYERS ||--o{ PATIENTS : covers
    PATIENTS ||--o{ DENTAL_RECORDS : owns
    PATIENTS ||--o{ APPOINTMENTS : schedules

    DENTAL_RECORDS ||--|| FACIAL_ANALYSES : includes
    DENTAL_RECORDS ||--|| FUNCTIONAL_ANALYSES : includes
    DENTAL_RECORDS ||--|| RICKETTS_CEPHALOGRAMS : includes
    DENTAL_RECORDS ||--|| MCNAMARA_CEPHALOGRAMS : includes
    DENTAL_RECORDS ||--|| FACIAL_TYPES : includes
    DENTAL_RECORDS ||--|| VTO_PLANNINGS : includes
    DENTAL_RECORDS ||--o{ INFORMED_CONSENTS : requires
    DENTAL_RECORDS ||--o{ ODONTOGRAM_SESSIONS : tracks
    DENTAL_RECORDS ||--o{ TREATMENT_QUOTES : generates

    APPOINTMENTS ||--o{ ODONTOGRAM_SESSIONS : produces
    ODONTOGRAM_SESSIONS ||--o{ ODONTOGRAM_ENTRIES : contains
    DENTAL_CONDITIONS ||--o{ ODONTOGRAM_ENTRIES : classifies

    TREATMENT_QUOTES ||--o{ TREATMENT_QUOTE_ITEMS : details
    PROCEDURE_CATALOG ||--o{ TREATMENT_QUOTE_ITEMS : prices
    ODONTOGRAM_ENTRIES ||--o{ TREATMENT_QUOTE_ITEMS : links_to

    TREATMENT_QUOTES ||--o{ INVOICES : bills
    INVOICES ||--o{ INSURANCE_CLAIMS : splits_to
    INVOICES ||--o{ PAYMENTS : settles
    INSURANCE_CLAIMS ||--o{ PAYMENTS : reimburses
```

---

## 4. Complete Enumerations Reference

### 4.1 Platform, Security & Billing Enums

* **`SupportedCountry`**: `AR` (Argentina), `BR` (Brazil), `CO` (Colombia), `VE` (Venezuela)
* **`SupportedCurrency`**: `ARS`, `BRL`, `COP`, `VES`, `USD`
* **`UserRole`**: `owner`, `dentist`, `hygienist`, `reception_billing`, `auditor`
* **`PayerType`**:
  * `private_out_of_pocket` — Direct self-pay patient
  * `health_insurer` — Private insurance / *Obra Social* / *Prepaga* / *EPS*
  * `corporate_plan` — Employer-sponsored corporate dental agreement
  * `public_entity` — State/municipal/public health network
* **`AppointmentStatus`**: `scheduled`, `checked_in`, `in_progress`, `completed`, `cancelled`, `no_show`
* **`QuoteStatus`**: `draft`, `proposed`, `approved`, `partially_completed`, `completed`, `cancelled`
* **`QuoteItemStatus`**: `planned`, `authorized`, `performed`, `invoiced`, `cancelled`
* **`InvoiceStatus`**: `issued`, `partially_paid`, `paid`, `void`
* **`ClaimStatus`**: `draft`, `submitted`, `under_review`, `partially_approved`, `approved`, `rejected`, `settled`
* **`PaymentMethod`**: `cash`, `card`, `bank_transfer`, `mobile_payment`, `insurance_settlement`, `other`

### 4.2 Odontogram & Clinical Notation Enums

* **`DentitionType`**: `permanent` (32 teeth: `11–18`, `21–28`, `31–38`, `41–48`), `deciduous` (20 teeth: `51–55`, `61–65`, `71–75`, `81–85`), `mixed`
* **`ToothSurface`**:
  * `V` — Vestibular / Buccal
  * `L` — Lingual (lower arch)
  * `P` — Palatal (upper arch)
  * `M` — Mesial
  * `D` — Distal
  * `O` — Occlusal (posterior teeth)
  * `I` — Incisal (anterior teeth)
  * `WHOLE` — Whole tooth unit (crowns, implants, extractions, missing teeth, endodontics)
* **`FindingStatus`**: `diagnosed`, `in_progress`, `completed`

### 4.3 Facial Analysis Enums

| Enum | Values |
| :--- | :--- |
| **`FacialAsymmetry`** | `RIGHT_MANDIBLE`, `LEFT_MANDIBLE`, `OTHER` |
| **`FacialHeight`** | `BALANCED`, `LONG`, `SHORT` |
| **`FacialPattern`** | `MESOFACIAL`, `DOLICHOFACIAL`, `BRACHYFACIAL` |
| **`FacialProfile`** | `STRAIGHT`, `CONCAVE`, `CONVEX` |
| **`FacialWidth`** | `BALANCED`, `NARROW`, `WIDE` |
| **`MaxillaryProfile`** | `ORTHOGNATHIC`, `PROGNATHIC`, `RETROGNATHIC` |
| **`MandibularProfile`** | `ORTHOGNATHIC`, `PROGNATHIC`, `RETROGNATHIC` |
| **`LipProfile`** | `PROTRUSIVE`, `UPPER`, `LOWER`, `RETRUSIVE`, `UPPER_LOWER`, `NORMAL` |
| **`LipChinGroove`** | `NORMAL`, `DEEP`, `ERASED` |
| **`LipsAtRest`** | `COMPETENT`, `INCOMPETENT` |

### 4.4 Functional Analysis Enums

| Enum | Values |
| :--- | :--- |
| **`Respiration`** | `ORAL`, `NASAL`, `MIXED` |
| **`Swallowing`** | `NORMAL`, `ATYPICAL` |
| **`CommissuralActivity`** | `NORMAL`, `CONTRACTION` |
| **`LingualActivity`** | `NORMAL`, `ANTERIOR_INTERPOSITION`, `LATERAL_INTERPOSITION` |
| **`UpperLip` / `LowerLip` / `Masseter` / `Mentonian`** | `NORMAL`, `HYPOACTIVE`, `HYPERACTIVE` |
| **`SuckingHabit`** | `FINGERS`, `TONGUE`, `LIPS`, `NAIL_BITING` |

### 4.5 Cephalometric & VTO/APO Reference Norms

| Domain Group | Item Key | Standard Clinical Guideline |
| :--- | :--- | :--- |
| **Ricketts — Lower Jaw** | `FACIAL_AXIS` | `90° ± 3.0°` |
| | `FACIAL_PROFILE` | `87° ± 3.0°` |
| | `MANDIBULAR_PLANE_ANGLE` | `26° ± 4.0°` |
| | `INFERIOR_FACE_HEIGHT` | `47° ± 4.0°` |
| | `MANDIBULAR_ARC` | `26° ± 4.0°` |
| **Ricketts — Upper Jaw** | `FACIAL_CONVEXITY` | `+2 mm` |
| | `MAXILLARY_DEPTH` | `90° ± 3.0°` |
| **Ricketts — Teeth & Soft Tissue** | `INCISOR_LOWER_A_APO` | `1°` |
| | `INCISOR_LOWER_INCLINATION` | `22° ± 4.0°` |
| | `FIRST_MOLAR_UPPER_PTV` | `Age + 3 mm` |
| | `INCISOR_LOWER_A_PL_O` | `+1.25 mm` |
| | `ANGLE_INTERINCISAL` | `130° ± 10°` |
| | `LOWER_LIP_PROTECTION` | `-2 ± 2 mm` |
| **McNamara Cephalometrics** | `VERT_A` | `0 mm ± 1 mm` |
| | `VERT_PO` | `-8 to -6 mm / -4 to 0 mm` |
| **Facial Biotype (VERT)** | `VERT_MESOFACIAL` (`0`), `VERT_BRAQUIFACIAL` (`+0.5`), `BRAQUIFACIAL_SEVERE` (`+1.0`), `SOFT_DOLIC` (`-0.5`), `DOLIC` (`-1.0`), `DOLIC_SEVERE` (`-2.0`) | `mm` |
| **APO & VTO Items** | `DENTAL_DISCREPANCY`, `NANCE_SPACE`, `D_C_R_C`, `MOLAR_VERTICALIZATION`, `SPEE_CURVE`, `EXPANSION`, `INTER_MAXILLARY_ELASTICS`, `INTER_PROXIMAL_WEAR`, `TOOTH_RELOCATION`, `EXTRACTION` | `mm` / `Degrees (°)` |

---

## 5. End-to-End Clinical & Billing Workflows

### 5.1 Consultation, Odontogram Snapshot & Historical Comparator Sequence

```mermaid
sequenceDiagram
    autonumber
    actor Dentist
    participant UI as Next.js Consultation UI
    participant SA as Server Actions
    participant DB as Supabase PostgreSQL (RLS)

    Dentist->>UI: Open Patient Consultation (appointmentId)
    UI->>SA: getLatestPatientOdontogram(patientId)
    SA->>DB: SELECT latest odontogram_session + entries
    DB-->>SA: Return baseline snapshot (Session N-1)
    SA-->>UI: Hydrate interactive SVG Odontogram

    Dentist->>UI: Mark new findings (red) & complete treatments (blue)
    Dentist->>UI: Click "Save Session Odontogram"
    UI->>SA: saveSessionOdontogram(entries, sessionNotes)
    SA->>DB: INSERT new odontogram_sessions (Session N)
    SA->>DB: INSERT odontogram_entries (immutable snapshot)
    SA->>DB: INSERT audit_logs (CREATE_ODONTOGRAM_SESSION)
    DB-->>SA: Commit transaction
    SA-->>UI: Return saved Session N

    Dentist->>UI: Open "Session Comparator" (Session N-1 vs Session N)
    UI->>UI: diffOdontogramSessions(baseline, current)
    UI-->>Dentist: Render Added / Removed / Status-Changed Delta Table
```

---

### 5.2 Treatment Quote, Payer Split & Claims Settlement Sequence

```mermaid
sequenceDiagram
    autonumber
    actor Staff as Dentist / Billing Staff
    participant UI as Quote & Billing Builder
    participant SA as Billing Server Actions
    participant DB as Supabase PostgreSQL

    Staff->>UI: Select Payer (Private 0% vs Insurer/Corporate X%)
    Staff->>UI: Map Odontogram Findings to ProcedureCatalog items
    UI->>UI: calculateQuoteLine() in integer cents
    Staff->>UI: Submit Treatment Quote
    UI->>SA: createQuoteWithBilling(items, payerId)
    SA->>DB: INSERT treatment_quotes + treatment_quote_items
    SA->>DB: INSERT audit_logs (CREATE_TREATMENT_QUOTE)

    alt Patient Approves & Treatment Performed
        Staff->>SA: issueInvoiceAndClaim(quoteId)
        SA->>DB: INSERT invoices (total_amount_cents)
        opt payer_coverage_cents > 0
            SA->>DB: INSERT insurance_claims (claimed_amount_cents, status='submitted')
        end
        Staff->>SA: recordPayment(invoiceId / claimId, amountCents, method)
        SA->>DB: INSERT payments + UPDATE invoice/claim status
    end
```

---

### 5.3 Insurance Claim & Quote Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> Submitted : Submit to Insurer / Corporate Entity
    Submitted --> UnderReview : Payer Acknowledges Receipt
    UnderReview --> Approved : 100% Claim Authorized
    UnderReview --> PartiallyApproved : Partial Coverage / Glosa
    UnderReview --> Rejected : Coverage Denied
    Approved --> Settled : Payer Wire / Settlement Recorded
    PartiallyApproved --> Settled : Payer Settlement + Patient Balance Reconciled
    Rejected --> [*]
    Settled --> [*]
```

---

## 6. Security, Privacy & Multi-Country Compliance Controls

1. **Tenant Isolation via Row Level Security (RLS):**
   * Every clinical and financial table carries `organization_id` and enforces `is_org_member(organization_id)` using `SECURITY DEFINER` SQL helper functions with pinned `search_path = public`.
   * Cross-tenant queries are blocked at the PostgreSQL engine layer regardless of client-side state.
2. **Role-Based Access Control (`user_role`):**
   * `owner` / `dentist`: Full read/write access to `dental_records`, cephalometrics, `odontogram_sessions`, `informed_consents`, and `treatment_quotes`.
   * `hygienist`: Read clinical records; create/update `odontogram_sessions` and clinical notes.
   * `reception_billing`: Manage `patients`, `appointments`, `treatment_quotes`, `invoices`, `insurance_claims`, and `payments`.
   * `auditor`: Read-only access to `audit_logs`, financial ledgers, and compliance reports.
3. **Regional Healthcare Data & Tariff Compliance:**
   * **Argentina (`AR`):** Supports *Obras Sociales*, *Prepagas*, and private billing in `ARS`/`USD`, `CUIT`/`DNI` validation, and patient clinical record access rights (Law 25.326 / Law 26.529).
   * **Brazil (`BR`):** Supports `CNPJ`/`CPF`, `CRO` practitioner licensing, `TUSS` tariff cross-mapping in `procedure_catalog`, and sensitive health data consent tracking under **LGPD (Law 13.709/2018)**.
   * **Colombia (`CO`):** Supports `NIT`/`CC`, `CUPS` procedure codes, EPS/prepaid medicine claims, and clinical record retention standards (**Resolution 1995/1999** & **Law 1581/2012**).
   * **Venezuela (`VE`):** Supports `RIF`/`Cédula`, dual-currency (`VES`/`USD`) minor-unit accounting, corporate insurance letters of guarantee (*Cartas Avales*), and signed informed consent archiving.
4. **Financial Precision & Auditability:**
   * All monetary values (`base_price_cents`, `unit_cost_cents`, `gross_total_cents`, `payer_coverage_cents`, `patient_responsibility_cents`, `amount_cents`) are persisted as `BIGINT` integer minor units to prevent IEEE-754 floating-point rounding discrepancies.
   * Every mutation to clinical records, odontogram snapshots, quotes, invoices, claims, and payments appends an immutable event to `audit_logs`.