# Vitalis Platform — Complete Technical Specification (Core + Dental & Orthodontics Suite)

## 1. Project Overview & Platform Features

**Vitalis Platform** is a multi-specialty clinical operations, dental & orthodontic suite, financial ledger, partner billing, credentialing, security auditing, and fiscal compliance application built with **Next.js (App Router)**, **React**, **TypeScript**, **Tailwind CSS**, **next-intl** (`en` and `es`), and **Supabase (PostgreSQL + Auth)**.

### Core & Integrated Platform Features

1. **Multi-Specialty Clinical Operations & Patient Assignments**:
   * Manages patients (`patients`), appointments (`appointments`), clinical records (`clinical_records`), and specialty assignments (`patient_assignments`).
   * Supports psychology, neurodevelopment, general medicine, dentistry (`DENTISTRY`), and orthodontics (`ORTHODONTICS`) workflows, chief complaints, diagnoses, session numbering, structured reports, and metadata (`JSONB` / `GIN` indexed).
   * Enforces specialty-practitioner validation via `validate_practitioner_specialty_fn ()` on both `clinical_records` (`validate_clinical_record_specialty_trigger`) and `dental_records` (`validate_dental_record_specialty_trigger`).

2. **Dental & Orthodontic Clinical Suite (Zero-Silo Bridge)**:
   * **Master Dental Expedient (`dental_records`)**: Houses patient orthodontic/dental history, techniques, equipment, prognosis, and treatment lifecycle (`ACTIVE`, `ON_HOLD`, `COMPLETED`, `ABANDONED`).
   * **Craniofacial & Cephalometric Evaluations**: Normalized 1:1 sub-entities for facial analysis (`dental_facial_analyses`), functional/myofunctional analysis (`dental_functional_analyses`), Ricketts cephalograms (`dental_ricketts_cephalograms`), McNamara analyses (`dental_mcnamara_analyses`), facial biotypes with generated `total_discrepancy` (`dental_facial_types`), and VTO/APO planning (`dental_vto_plannings`).
   * **ISO 3950 (FDI) Interactive Odontogram & Session Snapshots**: Pairs each clinical visit 1:1 with a Vitalis `clinical_records` entry and an immutable `odontogram_sessions` + `odontogram_entries` snapshot, enabling before/after session comparisons (`diffOdontogramSessions`).
   * **Digital Informed Consent (`dental_informed_consents`)**: Captures legally binding patient/practitioner consents with `SHA-256` integrity hashes and immutable `security_audit_logs` events.
   * **Cross-Country Tariffs & Treatment Quotes (`dental_conditions`, `dental_procedure_tariffs`, `dental_treatment_quotes`, `dental_treatment_quote_items`)**: Maps CDT, CUPS (CO), TUSS (BR), and Nomenclador (AR/VE) codes with partner/insurance coverage splits (`line_partner_share` vs. `line_patient_share`) directly into Vitalis transactions and fiscal invoices.

3. **Practitioner Profiles, Specialties & Credential Verification**:
   * Manages practitioner and staff profiles (`profiles` and `user_profiles`) linked to `auth.users`, including `is_department_head` and `specialty`.
   * Tracks practitioner specialties & license numbers (`practitioner_specialties`) and verifiable credentials (`practitioner_licenses`) with verification status (`license_status`), issuing body, jurisdiction, expiration dates, verification URLs, document URLs, and `verified_by` reviewer tracking.

4. **Role-Based Access Control (RBAC) & Data Scoping**:
   * **Global / Privileged Roles** (`SYSTEM_ADMIN`, `CLINICAL_DIRECTOR`, `FINANCE_ADMIN`, `AUDITOR`): Access institutional-wide ledgers, transactions, clinical/dental records, and invoices, with optional per-practitioner filtering.
   * **Specialist / Practitioner Roles** (`PSYCHOLOGIST`, `DENTIST`, `ORTHODONTIST`, `CLINICAL_ASSISTANT`, `CLIENT_VIEWER`): Scoped strictly via RLS and server actions to their own assigned patients (`patient_assignments`), clinical/dental records, ledger balances, transactions, and invoices.

5. **Idempotent Financial Ledger & Multi-Currency Settlement**:
   * Enforces supported currency codes (`USD`, `USDT`, `VES`, `ARS`, `COP`, `USDC`) across `appointments`, `clinical_records`, `financial_ledgers`, `financial_transactions`, `dental_procedure_tariffs`, and `dental_treatment_quotes`.
   * Synchronizes `financial_ledgers` (`owner_id`, `currency`) automatically via `sync_financial_ledger_on_payment ()` (`trg_sync_financial_ledger_on_payment`) when `status`, `payment_status`, `amount`, or `currency` changes on `financial_transactions`.
   * Records idempotent ledger entries in `financial_transactions` (`unique (reference_id)` and unique non-null `external_gateway_id`) across `CASH`, `BANK_TRANSFER`, `BINANCE`, `INSURANCE`, and `CORPORATE_AGREEMENT` payment methods.

6. **Partner Organizations & Corporate / Batch Billing**:
   * Manages B2B and institutional partners (`partner_organizations`) with `entity_type` (`partner_entity_type`), `tax_id`, `contact_email`, `contact_phone`, `billing_address`, and `is_active`.
   * Supports corporate billing (`is_corporate_billing`, `billed_to_partner_id` / `partner_id`) on appointments, clinical records, dental quotes, transactions, fiscal invoices (`scope = 'PARTNER_BATCH'`), and consolidated partner invoices (`partner_invoices`).

7. **Unique Fiscal & Tax Invoice Issuance**:
   * Enforces **one unique fiscal invoice per transaction** via the partial unique index `uq_invoices_unique_source_tx` on `invoices.source_transaction_id` (`where source_transaction_id is not null`).
   * Reuses existing invoices when already issued or on concurrent insert conflicts (`23505`), ensuring `financial_transactions.invoice_id` is linked.
   * Captures `invoice_number`, `scope`, `status`, `concept`, `line_items`, `country_code`, `tax_regime`, `tax_name`, `tax_rate`, `subtotal_amount`, `tax_amount`, `total_amount`, `currency`, `issuer_tax_id`, `recipient_tax_id`, `fiscal_point_of_sale`, `regulatory_authority`, `authorization_code`, `authorization_expires_at`, `compliance_snapshot`, `issued_at`, and `due_date`.

8. **Security Audit Logs, Analytics, CSV Export & Bilingual Localization (`next-intl`)**:
   * Captures immutable security and data change trails in `security_audit_logs` via triggers on `clinical_records`, `financial_ledgers`, `dental_records`, `odontogram_sessions`, and explicit consent signing events.
   * Period analytics (`day`, `week`, `month`, `custom`), role-aware `/dashboard/invoices` ledger table, CSV export, print/PDF views, and full `en` / `es` catalogs.

---

## 2. Database Enums & Application Types

### PostgreSQL Custom Enums

* `public.specialty_enum`: `'PSYCHOLOGY'`, `'NEURODEVELOPMENT'`, `'GENERAL_MEDICINE'`, `'DENTISTRY'`, `'ORTHODONTICS'`
* `public.user_role`: `'SYSTEM_ADMIN'`, `'CLINICAL_DIRECTOR'`, `'FINANCE_ADMIN'`, `'AUDITOR'`, `'PSYCHOLOGIST'`, `'DENTIST'`, `'ORTHODONTIST'`, `'CLINICAL_ASSISTANT'`, `'CLIENT_VIEWER'`
* `public.user_role_enum`: `'SYSTEM_ADMIN'`, `'CLINICAL_DIRECTOR'`, `'PSYCHOLOGIST'`, `'DENTIST'`, `'ORTHODONTIST'`, `'CLINICAL_ASSISTANT'`, `'AUDITOR'`, `'CLIENT_VIEWER'`
* `public.service_type`: `'APPOINTMENT'`, `'CLINICAL_REPORT'`, `'THERAPIES'`, `'DENTAL_PROCEDURE'`, `'ORTHODONTIC_TREATMENT'`
* `public.transaction_status`: `'CONFIRMED'`, `'PENDING'`, `'CANCELLED'`
* `public.payment_status`: `'PAID'`, `'PENDING'`, `'REFUNDED'`
* `public.invoice_status`: `'DRAFT'`, `'ISSUED'`, `'PAID'`, `'VOID'`, `'CREDITED'`
* `public.partner_entity_type`: `'COMPANY'`, `'CLINIC'`, `'INSURER'`, `'NGO'`
* `public.license_status`: `'PENDING_VERIFICATION'`, `'VERIFIED'`, `'EXPIRED'`, `'REVOKED'`
* `public.tooth_surface`: `'V'`, `'L'`, `'P'`, `'M'`, `'D'`, `'O'`, `'I'`, `'WHOLE'`
* `public.dental_finding_status`: `'DIAGNOSED'`, `'IN_PROGRESS'`, `'COMPLETED'`
* `public.dentition_type`: `'PERMANENT'`, `'DECIDUOUS'`, `'MIXED'`

### Check-Constrained Value Sets in DDL

* **Currencies (`*_currency_check`)**: `'USD'`, `'USDT'`, `'VES'`, `'ARS'`, `'COP'`, `'USDC'`
* **Payment Methods (`financial_transactions_payment_method_check`)**: `null`, `'CASH'`, `'BANK_TRANSFER'`, `'BINANCE'`, `'INSURANCE'`, `'CORPORATE_AGREEMENT'`
* **Invoice Status (`invoices_status_check`)**: `'DRAFT'`, `'ISSUED'`, `'PAID'`, `'VOID'`, `'CREDITED'`
* **Invoice Scope (`invoices_scope_check`)**: `'SINGLE_TRANSACTION'`, `'PARTNER_BATCH'`
* **Dental Record Status**: `'ACTIVE'`, `'ON_HOLD'`, `'COMPLETED'`, `'ABANDONED'`
* **Dental Quote Status**: `'DRAFT'`, `'PROPOSED'`, `'APPROVED'`, `'PARTIALLY_SETTLED'`, `'COMPLETED'`, `'CANCELLED'`
* **Dental Quote Item Status**: `'PLANNED'`, `'AUTHORIZED'`, `'PERFORMED'`, `'INVOICED'`, `'CANCELLED'`

---

## 3. Complete Entities & Database Schema Reference (26 Tables)

### 3.1 Core Clinical, Governance & Financial Tables (14 Tables)

1. **`profiles`**: User/practitioner profile (`id` FK -> `auth.users.id`, `full_name`, `email` UNIQUE, `phone`, `role` `user_role`, `is_active`, `created_at`, `specialty`, `is_department_head`).
2. **`user_profiles`**: Extended profile table (`id` FK -> `auth.users.id`, `full_name`, `email` UNIQUE, `role` `user_role_enum`, `is_active`, `created_at`, `updated_at`).
3. **`partner_organizations`**: Partner/B2B organizations (`id`, `name`, `entity_type` `partner_entity_type`, `tax_id`, `contact_email`, `contact_phone`, `billing_address`, `is_active`, `created_at`).
4. **`patients`**: Patient directory (`id`, `full_name`, `document_type`, `document_number` UNIQUE, `tax_id`, `email`, `phone`, `address`, `emergency_contact_name`, `emergency_contact_phone`, `emergency_contact_relation`, `date_of_birth`, `status`, `created_at`, `updated_at`, `specialty`, `user_id` FK -> `auth.users.id`, `partner_id` FK -> `partner_organizations.id`, `affiliation_code`).
5. **`patient_assignments`**: Practitioner-patient assignments per specialty (`id`, `patient_id` FK -> `patients.id` CASCADE, `practitioner_id` FK -> `auth.users.id` CASCADE, `specialty`, `assigned_at`). Unique on `(patient_id, practitioner_id, specialty)`.
6. **`practitioner_specialties`**: Practitioner specialty memberships & license numbers (`id`, `practitioner_id` FK -> `profiles.id` CASCADE, `specialty` `specialty_enum`, `license_number`, `created_at`). Unique on `(practitioner_id, specialty)`.
7. **`practitioner_licenses`**: Credentialing and verification records (`id`, `practitioner_id` FK -> `profiles.id` CASCADE, `credential_type`, `credential_code`, `issuing_body`, `jurisdiction`, `scope`, `issued_date`, `expiration_date`, `status` `license_status`, `verification_url`, `document_url`, `verified_at`, `verified_by` FK -> `profiles.id`, `created_at`, `updated_at`).
8. **`appointments`**: Scheduled clinical appointments (`id`, `patient_id` FK -> `patients.id` CASCADE, `practitioner_id` FK -> `profiles.id` CASCADE, `service_type` `service_type` default `'APPOINTMENT'`, `status` default `'SCHEDULED'`, `price` `numeric(10,2)`, `is_paid`, `partner_id` FK -> `partner_organizations.id` SET NULL, `scheduled_at`, `created_at`, `currency` default `'USD'`, `paid_at`).
9. **`clinical_records`**: Clinical evaluations, notes, and therapy records (`id`, `patient_id` FK -> `patients.id` CASCADE, `practitioner_id` FK -> `profiles.id` CASCADE, `specialty` `specialty_enum`, `session_number`, `diagnosis_summary`, `clinical_notes`, `custom_metadata` JSONB, `created_at`, `updated_at`, `metadata` JSONB, `status`, `diagnosis`, `date`, `service_type`, `price`, `is_paid`, `partner_id`, `currency`).
   * Triggers: `audit_clinical_records_trigger`, `validate_clinical_record_specialty_trigger`.
10. **`financial_ledgers`**: Per-owner, per-currency ledger balances (`id`, `owner_id` FK -> `profiles.id` CASCADE, `balance_amount` `numeric(15,2)`, `currency` default `'ARS'`, `encrypted_metadata`, `created_at`, `updated_at`). Unique on `(owner_id, currency)`.
    * Trigger: `audit_financial_ledgers_trigger`.
11. **`financial_transactions`**: Idempotent ledger transactions (`id`, `practitioner_id` FK -> `profiles.id` CASCADE, `service_type` `service_type`, `reference_id` UUID UNIQUE, `amount` `numeric(10,2)`, `currency`, `status` `transaction_status`, `payment_status` `payment_status`, `invoice_id` FK -> `invoices.id` SET NULL, `is_corporate_billing`, `billed_to_partner_id` FK -> `partner_organizations.id` SET NULL, `paid_at`, `created_at`, `payment_method`, `payment_reference`, `external_gateway_id` UNIQUE partial, `metadata` JSONB).
    * Trigger: `trg_sync_financial_ledger_on_payment`.
12. **`invoices`**: Fiscal and tax invoices (`id`, `invoice_number` UNIQUE, `scope`, `status`, `source_transaction_id` FK -> `financial_transactions.id` SET NULL with unique partial index `uq_invoices_unique_source_tx`, `practitioner_id` FK -> `profiles.id` RESTRICT, `patient_id` FK -> `patients.id` SET NULL, `partner_id` FK -> `partner_organizations.id` SET NULL, `concept`, `line_items` JSONB, `country_code`, `tax_regime`, `tax_name`, `tax_rate`, `subtotal_amount`, `tax_amount`, `total_amount`, `currency`, `issuer_tax_id`, `recipient_tax_id`, `fiscal_point_of_sale`, `regulatory_authority`, `authorization_code`, `authorization_expires_at`, `compliance_snapshot` JSONB, `issued_at`, `due_date`, `created_at`, `updated_at`).
13. **`partner_invoices`**: Consolidated B2B partner invoices (`id`, `partner_id` FK -> `partner_organizations.id` CASCADE, `invoice_number` UNIQUE, `total_amount`, `currency`, `status` `invoice_status`, `due_date`, `issued_at`, `paid_at`).
14. **`security_audit_logs`** & **`schema_migrations_log`**: Immutable audit log (`actor_id`, `action_type`, `target_table`, `target_record_id`, `ip_address`, `metadata`, `created_at`) and migration history (`migration_name`, `executed_by`, `executed_at`, `description`).

### 3.2 Dental & Orthodontics Clinical Suite Tables (12 Tables)

15. **`dental_records`**: Master dental & orthodontic expedient (`id`, `record_code` UNIQUE, `record_identifier` UNIQUE, `patient_id` FK -> `patients.id` CASCADE, `practitioner_id` FK -> `profiles.id` RESTRICT, `specialty` `specialty_enum` in `('DENTISTRY','ORTHODONTICS')`, `background_summary`, `treatment_start_date`, `treatment_plan`, `techniques` `TEXT[]`, `equipments` `TEXT[]`, `estimated_treatment_time`, `prognosis`, `status`, `metadata` JSONB, `created_at`, `updated_at`).
    * Triggers: `audit_dental_records_trigger`, `validate_dental_record_specialty_trigger`.
16. **`dental_facial_analyses`**: 1:1 facial proportion & profile evaluation (`id`, `dental_record_id` UNIQUE FK -> `dental_records.id` CASCADE, `facial_asymmetry`, `facial_height`, `facial_pattern`, `facial_profile`, `facial_width`, `maxillary_profile`, `mandibular_profile`, `lip_profile`, `lip_chin_groove`, `lips_at_rest`, `notes`, `updated_at`).
17. **`dental_functional_analyses`**: 1:1 myofunctional evaluation (`id`, `dental_record_id` UNIQUE FK -> `dental_records.id` CASCADE, `respiration`, `swallowing`, `commissural_activity`, `lingual_activity`, `upper_lip`, `lower_lip`, `masseter`, `mentonian`, `sucking_habit`, `notes`, `updated_at`).
18. **`dental_ricketts_cephalograms`**: 1:1 Ricketts cephalometric measurements (`id`, `dental_record_id` UNIQUE FK -> `dental_records.id` CASCADE, 13 norm/actual pairs covering facial axis, facial profile, mandibular plane, inferior face height, mandibular arc, facial convexity, maxillary depth, lower incisor A-APo, lower incisor inclination, upper first molar PTV, lower incisor A-PLo, interincisal angle, and lower lip protection).
19. **`dental_mcnamara_analyses`**: 1:1 McNamara skeletal measurements (`id`, `dental_record_id` UNIQUE FK -> `dental_records.id` CASCADE, `vertical_a_norm`, `vertical_a_actual`, `vertical_po_norm`, `vertical_po_actual`, `compose_rules`, `maxillary_length`, `mandibular_length`, `height`, `skeletal_analysis`, `updated_at`).
20. **`dental_facial_types`**: 1:1 facial biotype & discrepancy summary (`id`, `dental_record_id` UNIQUE FK -> `dental_records.id` CASCADE, `facial_biotype`, `vert_indicator`, `dental_discrepancy`, `dental_discrepancy_notes`, `nance_free_space`, `nance_free_space_notes`, `cephalometric_discrepancy`, `cephalometric_discrepancy_notes`, `total_discrepancy` GENERATED ALWAYS AS `dental_discrepancy + nance_free_space + cephalometric_discrepancy`, `updated_at`).
21. **`dental_vto_plannings`**: 1:1 APO arch space & VTO objectives (`id`, `dental_record_id` UNIQUE FK -> `dental_records.id` CASCADE, `apo_items` JSONB, `apo_total`, `apo_net`, `apo_hemiarch`, `vto_facial_axis`, `vto_facial_convexity`, `vto_incisor_lower_a_apo`, `vto_lower_lip_e_plane`, `updated_at`).
22. **`dental_informed_consents`**: Legally signed consents (`id`, `dental_record_id` FK -> `dental_records.id` CASCADE, `patient_id` FK -> `patients.id` CASCADE, `practitioner_id` FK -> `profiles.id` RESTRICT, `treatment_place`, `patient_name`, `identification_number`, `medical_staff_name`, `medical_staff_license_code`, `consent_main_content`, `recommendations`, `indications`, `observations`, `still_on_treatment`, `treatment_abandonment`, `consent_final_content`, `give_consent`, `signed_at`, `signature_hash` SHA-256, `created_at`).
23. **`dental_conditions`**: Bilingual dental finding catalog (`id`, `code` UNIQUE, `name_en`, `name_es`, `category`, `color_hex`, `applies_to_surface`, `default_procedure_code`, `is_active`).
24. **`dental_procedure_tariffs`**: Cross-country CDT / CUPS / TUSS / Nomenclador tariff catalog (`id`, `internal_code`, `cdt_code`, `local_tariff_code`, `country_code`, `name_en`, `name_es`, `category`, `unit_price`, `unit_cost`, `currency`, `is_active`). Unique on `(internal_code, country_code, currency)`.
25. **`odontogram_sessions`** & **`odontogram_entries`**: Immutable FDI odontogram session snapshots (`id`, `dental_record_id`, `clinical_record_id` UNIQUE FK -> `clinical_records.id`, `appointment_id`, `patient_id`, `practitioner_id`, `session_number`, `dentition_type`, `session_notes`, `recorded_at`) and tooth-surface entries (`odontogram_session_id`, `tooth_fdi` 11..85, `surface` `tooth_surface`, `condition_id`, `status` `dental_finding_status`, `notes`).
    * Trigger on `odontogram_sessions`: `audit_odontogram_sessions_trigger`.
26. **`dental_treatment_quotes`** & **`dental_treatment_quote_items`**: Treatment budgets & insurance/partner splits (`id`, `quote_number` UNIQUE, `dental_record_id`, `patient_id`, `practitioner_id`, `partner_id`, `is_corporate_billing`, `currency`, `status`, `gross_amount`, `partner_coverage_amount`, `patient_copay_amount`, `estimated_cost_amount`, `valid_until`) and line items (`quote_id`, `tariff_id`, `odontogram_entry_id`, `procedure_code`, `description`, `tooth_fdi`, `surface`, `quantity`, `unit_price`, `unit_cost`, `coverage_pct`, `line_total`, `line_partner_share`, `line_patient_share`, `status`, `settled_transaction_id` FK -> `financial_transactions.id`).

---

## 4. Complete RLS Policies for Dental Child Tables

In addition to `dental_records`, `odontogram_sessions`, and `dental_treatment_quotes`, apply explicit RLS policies on every dental child table so authenticated specialists and privileged roles can read/write authorized records cleanly:

```sql
-- Child tables scoped via parent dental_records
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'dental_facial_analyses',
    'dental_functional_analyses',
    'dental_ricketts_cephalograms',
    'dental_mcnamara_analyses',
    'dental_facial_types',
    'dental_vto_plannings',
    'dental_informed_consents'
  ]
  LOOP
    EXECUTE format('
      CREATE POLICY %I ON public.%I
      FOR ALL USING (
        public.is_vitalis_privileged_role()
        OR EXISTS (
          SELECT 1 FROM public.dental_records dr
          WHERE dr.id = %I.dental_record_id
            AND (
              dr.practitioner_id = auth.uid()
              OR EXISTS (
                SELECT 1 FROM public.patient_assignments pa
                WHERE pa.patient_id = dr.patient_id
                  AND pa.practitioner_id = auth.uid()
              )
            )
        )
      )
      WITH CHECK (
        public.is_vitalis_privileged_role()
        OR EXISTS (
          SELECT 1 FROM public.dental_records dr
          WHERE dr.id = %I.dental_record_id
            AND dr.practitioner_id = auth.uid()
        )
      );
    ', tbl || '_rbac_policy', tbl, tbl, tbl);
  END LOOP;
END $$;

-- Odontogram entries scoped via parent odontogram_sessions
CREATE POLICY odontogram_entries_rbac_policy ON public.odontogram_entries
  FOR ALL USING (
    public.is_vitalis_privileged_role()
    OR EXISTS (
      SELECT 1 FROM public.odontogram_sessions os
      WHERE os.id = odontogram_entries.odontogram_session_id
        AND (
          os.practitioner_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM public.patient_assignments pa
            WHERE pa.patient_id = os.patient_id
              AND pa.practitioner_id = auth.uid()
          )
        )
    )
  )
  WITH CHECK (
    public.is_vitalis_privileged_role()
    OR EXISTS (
      SELECT 1 FROM public.odontogram_sessions os
      WHERE os.id = odontogram_entries.odontogram_session_id
        AND os.practitioner_id = auth.uid()
    )
  );

-- Quote items scoped via parent dental_treatment_quotes
CREATE POLICY dental_quote_items_rbac_policy ON public.dental_treatment_quote_items
  FOR ALL USING (
    public.is_vitalis_privileged_role()
    OR EXISTS (
      SELECT 1 FROM public.dental_treatment_quotes q
      WHERE q.id = dental_treatment_quote_items.quote_id
        AND q.practitioner_id = auth.uid()
    )
  )
  WITH CHECK (
    public.is_vitalis_privileged_role()
    OR EXISTS (
      SELECT 1 FROM public.dental_treatment_quotes q
      WHERE q.id = dental_treatment_quote_items.quote_id
        AND q.practitioner_id = auth.uid()
    )
  );
```

---

## 5. Entity-Relationship Diagram (Mermaid)

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : "1_to_1"
    AUTH_USERS ||--o{ PATIENT_ASSIGNMENTS : "practitioner"
    AUTH_USERS ||--o{ SECURITY_AUDIT_LOGS : "actor"

    PROFILES ||--o{ PRACTITIONER_SPECIALTIES : "specialties"
    PROFILES ||--o{ PRACTITIONER_LICENSES : "licenses"
    PROFILES ||--o{ CLINICAL_RECORDS : "authors"
    PROFILES ||--o{ DENTAL_RECORDS : "authors"
    PROFILES ||--o{ ODONTOGRAM_SESSIONS : "records"
    PROFILES ||--o{ FINANCIAL_LEDGERS : "owns"
    PROFILES ||--o{ FINANCIAL_TRANSACTIONS : "practitioner"
    PROFILES ||--o{ INVOICES : "issues"

    PARTNER_ORGANIZATIONS ||--o{ PATIENTS : "affiliates"
    PARTNER_ORGANIZATIONS ||--o{ CLINICAL_RECORDS : "sponsors"
    PARTNER_ORGANIZATIONS ||--o{ DENTAL_TREATMENT_QUOTES : "covers"
    PARTNER_ORGANIZATIONS ||--o{ FINANCIAL_TRANSACTIONS : "billed_to"
    PARTNER_ORGANIZATIONS ||--o{ INVOICES : "recipient"
    PARTNER_ORGANIZATIONS ||--o{ PARTNER_INVOICES : "batch_billed"

    PATIENTS ||--o{ PATIENT_ASSIGNMENTS : "assigned"
    PATIENTS ||--o{ APPOINTMENTS : "schedules"
    PATIENTS ||--o{ CLINICAL_RECORDS : "has"
    PATIENTS ||--o{ DENTAL_RECORDS : "has_expedient"

    DENTAL_RECORDS ||--o| DENTAL_FACIAL_ANALYSES : "1_to_1"
    DENTAL_RECORDS ||--o| DENTAL_FUNCTIONAL_ANALYSES : "1_to_1"
    DENTAL_RECORDS ||--o| DENTAL_RICKETTS_CEPHALOGRAMS : "1_to_1"
    DENTAL_RECORDS ||--o| DENTAL_MCNAMARA_ANALYSES : "1_to_1"
    DENTAL_RECORDS ||--o| DENTAL_FACIAL_TYPES : "1_to_1"
    DENTAL_RECORDS ||--o| DENTAL_VTO_PLANNINGS : "1_to_1"
    DENTAL_RECORDS ||--o{ DENTAL_INFORMED_CONSENTS : "consents"
    DENTAL_RECORDS ||--o{ ODONTOGRAM_SESSIONS : "snapshots"
    DENTAL_RECORDS ||--o{ DENTAL_TREATMENT_QUOTES : "quotes"

    CLINICAL_RECORDS ||--o| ODONTOGRAM_SESSIONS : "paired_1_to_1"
    ODONTOGRAM_SESSIONS ||--o{ ODONTOGRAM_ENTRIES : "tooth_findings"
    DENTAL_CONDITIONS ||--o{ ODONTOGRAM_ENTRIES : "catalog_ref"

    DENTAL_TREATMENT_QUOTES ||--o{ DENTAL_TREATMENT_QUOTE_ITEMS : "items"
    DENTAL_PROCEDURE_TARIFFS ||--o{ DENTAL_TREATMENT_QUOTE_ITEMS : "tariff_ref"
    FINANCIAL_TRANSACTIONS ||--o{ DENTAL_TREATMENT_QUOTE_ITEMS : "settles"

    FINANCIAL_TRANSACTIONS ||--o| INVOICES : "uq_invoices_unique_source_tx"
    INVOICES ||--o| FINANCIAL_TRANSACTIONS : "linked_invoice_id"

    DENTAL_RECORDS {
        uuid id PK
        varchar record_code UK
        uuid patient_id FK
        uuid practitioner_id FK
        specialty_enum specialty
        varchar status
    }

    ODONTOGRAM_SESSIONS {
        uuid id PK
        uuid dental_record_id FK
        uuid clinical_record_id UK,FK
        int session_number
        dentition_type dentition_type
    }

    ODONTOGRAM_ENTRIES {
        uuid id PK
        uuid odontogram_session_id FK
        smallint tooth_fdi
        tooth_surface surface
        uuid condition_id FK
        dental_finding_status status
    }

    DENTAL_TREATMENT_QUOTES {
        uuid id PK
        varchar quote_number UK
        uuid dental_record_id FK
        uuid partner_id FK
        numeric gross_amount
        numeric partner_coverage_amount
        numeric patient_copay_amount
        varchar currency
    }

    FINANCIAL_TRANSACTIONS {
        uuid id PK
        uuid practitioner_id FK
        service_type service_type
        uuid reference_id UK
        numeric amount
        text currency
        transaction_status status
        payment_status payment_status
        uuid invoice_id FK
    }

    INVOICES {
        uuid id PK
        text invoice_number UK
        uuid source_transaction_id UK,FK
        text concept
        text country_code
        numeric tax_rate
        numeric subtotal_amount
        numeric tax_amount
        numeric total_amount
    }
```

---

## 6. End-to-End Clinical, Dental & Financial Flows

### 6.1 Dental Session Capture, Snapshot & Ledger Sync
1. Dentist or Orthodontist opens a patient's `dental_records` chart (validated by `validate_dental_record_specialty_trigger` against `practitioner_specialties`).
2. `saveDentalSessionAction` inserts a core Vitalis `clinical_records` row (`specialty = 'DENTISTRY' | 'ORTHODONTICS'`, `service_type = 'DENTAL_PROCEDURE' | 'ORTHODONTIC_TREATMENT'`).
3. It creates an immutable `odontogram_sessions` snapshot linked 1:1 via `clinical_record_id` and persists all FDI tooth/surface findings in `odontogram_entries` (`audit_odontogram_sessions_trigger` logs to `security_audit_logs`).
4. When `billing.price > 0`, `saveDentalSessionAction` upserts `financial_transactions` (`onConflict: 'reference_id'`), firing `trg_sync_financial_ledger_on_payment` to update `financial_ledgers` (`owner_id, currency`).

### 6.2 Informed Consent Digital Signing
1. `signInformedConsentAction` computes a `SHA-256` hash over `dentalRecordId | identificationNumber | medicalStaffLicenseCode | signedAt | consentMainContent`.
2. Persists the signed record in `dental_informed_consents` and writes an immutable `SIGN_INFORMED_CONSENT` audit entry to `security_audit_logs`.

### 6.3 Unique Fiscal Invoice Issuance & Role-Scoped Ledger (`/dashboard/invoices`)
1. Once a transaction is `CONFIRMED` and (`PAID` or `CORPORATE_AGREEMENT`), `generateTransactionInvoiceAction` checks `invoice_id` and `source_transaction_id`.
2. If an invoice already exists (or on `23505` concurrent conflict), it reuses the existing invoice; otherwise it creates a single fiscal invoice with jurisdiction tax rules, `concept`, `line_items`, and `compliance_snapshot`, linking `invoice_id` back to `financial_transactions`.
3. On `/dashboard/invoices`, privileged roles (`SYSTEM_ADMIN`, `CLINICAL_DIRECTOR`, `FINANCE_ADMIN`, `AUDITOR`) view and filter all institutional transactions and invoices, while specialists (`PSYCHOLOGIST`, `DENTIST`, `ORTHODONTIST`, `CLINICAL_ASSISTANT`) are strictly scoped to `practitioner_id = auth.uid()`.

---

## 7. Sequence Diagrams (Mermaid)

### 7.1 Dental Session, Odontogram Snapshot, Ledger Sync & Unique Invoice Flow

```mermaid
sequenceDiagram
    autonumber
    actor Dentist as Dentist / Orthodontist
    participant UI as Dental & Odontogram Workspace
    participant SA as saveDentalSessionAction
    participant DB as Supabase PostgreSQL
    participant InvSA as generateTransactionInvoiceAction

    Dentist->>UI: Record FDI findings, session notes & payment
    UI->>SA: saveDentalSessionAction(input)
    SA->>DB: Verify auth.getUser() & active profile
    SA->>DB: Insert clinical_records (fires specialty check & audit trigger)
    DB-->>SA: clinical_record.id
    SA->>DB: Insert odontogram_sessions (clinical_record_id) & odontogram_entries
    DB->>DB: Trigger audit_odontogram_sessions_trigger -> security_audit_logs

    alt Billing Price > 0
        SA->>DB: Upsert financial_transactions (onConflict: reference_id)
        DB->>DB: Trigger trg_sync_financial_ledger_on_payment -> financial_ledgers
        DB-->>SA: financial_transaction.id
    end

    SA-->>UI: { success: true, clinicalRecordId, odontogramSessionId, transactionId }

    opt User Issues Fiscal Invoice
        Dentist->>UI: Confirm Concept & IVA Region
        UI->>InvSA: generateTransactionInvoiceAction(transactionId, concept, taxRateOverride)
        InvSA->>DB: Check existing invoice by invoice_id / source_transaction_id
        alt Already Issued
            DB-->>InvSA: Existing Invoice
            InvSA-->>UI: { success: true, reused: true, invoice }
        else New Invoice
            InvSA->>DB: Insert into invoices (uq_invoices_unique_source_tx)
            InvSA->>DB: Link invoice_id & invoice_number on financial_transactions
            InvSA-->>UI: { success: true, reused: false, invoice }
        end
    end
```

### 7.2 Digital Informed Consent Signing Sequence

```mermaid
sequenceDiagram
    autonumber
    actor Practitioner
    participant UI as InformedConsentTab
    participant SA as signInformedConsentAction
    participant DB as Supabase PostgreSQL

    Practitioner->>UI: Complete patient/license details & check "Give Consent"
    UI->>SA: signInformedConsentAction(payload)
    SA->>DB: auth.getUser()
    SA->>SA: Compute SHA-256 signature_hash
    SA->>DB: Insert into dental_informed_consents
    DB-->>SA: Created consent id & signature_hash
    SA->>DB: Insert SIGN_INFORMED_CONSENT into security_audit_logs
    SA-->>UI: Return verified consent record & SHA-256 hash
    UI-->>Practitioner: Display signed timestamp & integrity badge
```

---

## 8. Lifecycle & RBAC Flow Diagram (Mermaid)

```mermaid
flowchart TD
    A["Authenticated Practitioner / Admin"] --> B{"Privileged Role?<br/>ADMIN / DIRECTOR / FINANCE / AUDITOR"}
    B -- "Yes" --> C["Institutional Scope<br/>All Patients, Records, Quotes & Invoices"]
    B -- "No" --> D["Scoped Access<br/>practitioner_id = auth.uid() OR patient_assignments"]

    C --> E["Clinical / Dental Visit or Quote Item"]
    D --> E

    E --> F["Persist clinical_records + odontogram_sessions"]
    F --> G{"Settlement Recorded?"}
    G -- "No (PENDING)" --> H["Pending Transaction in Ledger"]
    G -- "Yes (PAID / CORPORATE_AGREEMENT)" --> I["CONFIRMED Transaction -> trg_sync_financial_ledger_on_payment"]
    I --> J{"Invoice Exists for source_transaction_id?"}
    J -- "Yes" --> K["Reuse Unique Invoice<br/>Inspect Details / Print PDF / Export CSV"]
    J -- "No" --> L["Issue Unique Invoice & Link invoice_id"]
    L --> K
```

---

## 9. Analytics & Distribution Charts (Mermaid)

### 9.1 Multi-Specialty Revenue & Tax Breakdown by Currency

```mermaid
xychart-beta
    title "Settled Subtotal vs. Tax by Currency (Clinical + Dental)"
    x-axis ["USD", "ARS", "USDT", "COP", "VES"]
    y-axis "Amount" 0 --> 18000
    bar [9400, 14800, 4600, 7200, 5100]
    line [1692, 3108, 0, 1368, 816]
```

### 9.2 Service & Billing Mix Across Specialties

```mermaid
pie title "Settled Transactions by Service Type & Billing Mode"
    "Dental Procedures (Direct)" : 34
    "Orthodontic Treatments" : 26
    "Psychology & Neurodevelopment" : 22
    "Corporate / Insurance Agreements" : 18
```

---

## 10. Complete `next-intl` JSON Translations (`en` & `es`)

### 10.1 English (`messages/en.json`)

```json
{
  "Navigation": {
    "dashboard": "Dashboard",
    "consulting": "Consulting",
    "patients": "Patients",
    "appointments": "Appointments",
    "clinicalReports": "Clinical Reports",
    "dentalChart": "Dental & Orthodontics",
    "invoices": "Invoices & Transactions",
    "clients": "Clients & Partners",
    "myCredentials": "My Credentials",
    "analytics": "Analytics",
    "administration": "Administration",
    "users": "Users",
    "settings": "Settings"
  },
  "Dashboard": {
    "title": "Comprehensive Clinical Dashboard",
    "subtitle": "Centralized management of patients, multi-specialty records, and operational governance.",
    "specialistTitle": "Specialist Clinical Panel",
    "specialistSubtitle": "Welcome back, {name}. Here is your assigned patient practice and active clinical records.",
    "adminTitle": "Executive Administration Dashboard",
    "adminSubtitle": "Global overview of the multi-specialty practice, clinical compliance, and operational audits.",
    "welcomeAdmin": "Welcome back, {name}. Everything is synchronized for your institutional workspace.",
    "welcomeSpecialist": "Welcome back, {name}. Your assigned patients and clinical records are up to date.",
    "myAssignedPatients": "My Assigned Patients",
    "allPatientsTitle": "All Institution Patients",
    "recentRecordsTitle": "Recent Clinical Records",
    "noRecords": "No recent clinical records found.",
    "noPatients": "No patients registered in this view.",
    "recordInspector": {
      "title": "Clinical Record Inspector",
      "subtitle": "Select a record to review structured reports, session notes, and payment status.",
      "empty": "No clinical records found for your active practice.",
      "selectPrompt": "Select a clinical record above to inspect details."
    },
    "tabs": {
      "overview": "Global Overview",
      "psychology": "Psychology & Neurodevelopment",
      "dentistry": "Dentistry & Orthodontics",
      "generalPractice": "General Medicine",
      "financials": "Financial Ledger",
      "audits": "Audit Logs"
    },
    "psychologySection": {
      "patientsTitle": "Psychology & Neurodevelopment Patients",
      "patientsSubtitle": "Patients assigned to psychology and neurodevelopment care under scoped access.",
      "reportsTitle": "Psychological Reports & Clinical Evaluations",
      "emptyRecords": "No psychology or neurodevelopment clinical records found in this view.",
      "selectPrompt": "Select a clinical record above to inspect the structured evaluation and report."
    },
    "auditsSection": {
      "title": "System Audit Logs",
      "description": "Immutable traceability of clinical access, role permissions, and institutional security events."
    },
    "kpis": {
      "activePatients": "Active Patients",
      "clinicalSessions": "Sessions This Month",
      "monthlyRevenue": "Monthly Revenue",
      "pendingReports": "Pending Reports"
    },
    "sections": {
      "financial_liquidity": "Liquidity & Financial Status",
      "clinical_intake": "Clinical Intake & Productivity",
      "critical_attention": "Critical Attention Needed",
      "execution_stream": "Recent Clinical Records Stream",
      "asset_distribution": "Strategic Distribution & Reports"
    },
    "invoicesLedger": {
      "title": "Invoices & Transactions Ledger",
      "subtitleAdmin": "Administrative view across all practitioners, transactions, and issued fiscal invoices.",
      "subtitleSpecialist": "Personal view of your clinical transactions and issued fiscal invoices.",
      "exportCsv": "Export CSV",
      "scopeBadges": {
        "adminAll": "All Records (Admin Scope)",
        "specialistOwn": "My Records Only"
      },
      "kpis": {
        "totalRecords": "Transactions / Records",
        "invoicedCount": "{count} invoiced",
        "paidCount": "{count} paid",
        "volumeLabel": "Period / Ledger Total",
        "subAndTax": "Sub {subtotal} · Tax {tax}"
      },
      "filters": {
        "invoiceStatus": "Invoice status",
        "allInvoices": "All invoice states",
        "invoicedOnly": "Invoiced only",
        "uninvoicedOnly": "Uninvoiced only",
        "paymentStatus": "Payment status",
        "allPayments": "All payment states",
        "paidOnly": "Paid only",
        "pendingOnly": "Pending only",
        "practitioner": "Practitioner",
        "allPractitioners": "All practitioners",
        "searchPlaceholder": "Search invoice #, TX ID, concept, practitioner..."
      },
      "columns": {
        "invoice": "Invoice",
        "conceptAndTx": "Concept & Transaction",
        "practitioner": "Practitioner",
        "payment": "Payment",
        "tax": "Jurisdiction / Tax",
        "total": "Total",
        "actions": "Details"
      },
      "noInvoiceBadge": "No invoice",
      "inspectAction": "Details",
      "emptyState": "No invoices or transactions match the selected filters.",
      "modal": {
        "untitledRecord": "Transaction Record",
        "print": "Print / PDF",
        "close": "Close",
        "concept": "Concept",
        "practitioner": "Practitioner",
        "amounts": "Amounts",
        "subtotal": "Subtotal",
        "tax": "Tax / IVA",
        "total": "Total",
        "paymentAndFiscal": "Payment & Fiscal",
        "ref": "Reference",
        "jurisdiction": "Jurisdiction",
        "lineItems": "Line Items"
      }
    },
    "financialAnalytics": {
      "defaultTitle": "My Financial Ledger, Earnings & Payment Audit",
      "defaultSubtitle": "Track settled balances, period earnings, external payment references, and audit trails.",
      "exportCsv": "Export Audit CSV",
      "currentLedgerBalances": "Current Ledger Balances",
      "emptyLedgers": "No ledger balance rows yet. Confirmed and paid transactions will populate your ledger automatically.",
      "ledgerBadge": "Ledger",
      "updatedAt": "Updated: {date}",
      "periods": {
        "day": "Today",
        "week": "Last 7 Days",
        "month": "This Month",
        "custom": "Custom Period"
      },
      "startDateAria": "Start date",
      "endDateAria": "End date",
      "dateRangeSeparator": "to",
      "statusFilterAria": "Payment status filter",
      "allStatuses": "All Payment Statuses",
      "paidOnly": "Paid Only",
      "pendingOnly": "Pending Only",
      "methodFilterAria": "Payment method filter",
      "allMethods": "All Methods",
      "searchPlaceholder": "Ref ID, Tx ID, Service...",
      "emptyTransactions": "No transactions match the selected period and filters.",
      "periodSummaryTitle": "{currency} Period Summary",
      "paidRatio": "{paid}/{total} paid",
      "earningsLabel": "Earnings",
      "pendingLabel": "Pending",
      "auditTrailTitle": "Transactions & Payment Audit Trail ({count})",
      "clickToInspect": "Click any row to inspect full audit details",
      "expandColumnAria": "Expand",
      "columns": {
        "date": "Date",
        "serviceRef": "Service / Ref",
        "methodRef": "Method & External Ref",
        "status": "Status",
        "amount": "Amount"
      },
      "refShort": "Ref: {ref}... · Tx: {tx}...",
      "corporateSuffix": " (Corporate)",
      "extRef": "Ext: {ref}",
      "details": {
        "transactionId": "Transaction ID",
        "referenceId": "Reference ID (Record / Service)",
        "practitioner": "Practitioner",
        "defaultPractitioner": "Assigned Specialist",
        "idPrefix": "ID: {id}",
        "paymentReference": "Payment Reference",
        "externalGatewayId": "External Gateway ID",
        "corporateBilling": "Corporate Billing & Partner",
        "corporateLabel": "Corporate",
        "directLabel": "Direct Payment",
        "defaultPartner": "Corporate Partner",
        "partnerIdPrefix": "Partner ID: {id}",
        "invoiceId": "Invoice ID",
        "paidAt": "Paid At",
        "notPaidYet": "Not paid yet",
        "createdAt": "Created At"
      },
      "invoice": {
        "panelTitle": "Compliance & Tax Invoice",
        "generateAction": "Generate Invoice",
        "openOrReuse": "Retrieve / Reuse Invoice",
        "generating": "Generating...",
        "printAction": "Print / Save PDF",
        "notEligible": "Confirm and settle payment (or use corporate agreement) before generating an invoice.",
        "conceptLabel": "Invoice Concept / Service Detail",
        "conceptPlaceholder": "e.g., Atención prehospitalaria, Asesoría por...",
        "ivaRegionLabel": "IVA / Tax Region",
        "taxRateOverrideLabel": "IVA / Tax Rate (%)",
        "autoCountryRate": "Auto by country",
        "subtotal": "Subtotal",
        "total": "Total",
        "reusedBadge": "Reused Record",
        "uniqueIssuedBadge": "Unique invoice issued",
        "alreadyIssued": "Invoice Already Issued (Unique per Transaction)",
        "viewDetailsAction": "View invoice details",
        "viewInvoiceDetails": "View Invoice Details",
        "hideDetailsAction": "Hide invoice details",
        "hideInvoiceDetails": "Hide Invoice Details",
        "loadingDetails": "Loading details...",
        "confirmDialog": {
          "title": "Confirm Fiscal Invoice Generation",
          "subtitle": "Tax, legal, compliance, and ledger link action",
          "meaning": "This action issues a reusable, auditable fiscal invoice snapshot (concept, jurisdiction IVA/tax calculation, and party address metadata) and links it to the financial transaction. If an invoice already exists for this transaction, it will be reused without creating a duplicate.",
          "cancel": "Cancel",
          "confirmAction": "Confirm & Issue Invoice"
        },
        "details": {
          "invoiceId": "Invoice ID",
          "scope": "Scope",
          "taxRegime": "Tax regime",
          "issuer": "Issuer",
          "recipient": "Recipient",
          "issuedAt": "Issued at",
          "lineItems": "Line items"
        },
        "detailsModal": {
          "invoiceNumber": "Invoice Number",
          "status": "Status",
          "scope": "Billing Scope",
          "concept": "Concept",
          "jurisdiction": "Jurisdiction & Tax",
          "authority": "Regulatory Authority",
          "subtotal": "Subtotal",
          "tax": "Tax / IVA",
          "total": "Total Amount",
          "issuerTaxId": "Issuer Tax ID",
          "recipientTaxId": "Recipient Tax ID",
          "issuedAt": "Issued At",
          "lineItems": "Line Items"
        },
        "errors": {
          "generateFailed": "Failed to generate fiscal invoice.",
          "detailsNotFound": "Invoice details were not found.",
          "loadDetailsFailed": "Failed to load invoice details."
        }
      }
    }
  },
  "Dental": {
    "title": "Dental & Orthodontic Clinical Record",
    "subtitle": "FDI Odontogram, craniofacial & cephalometric evaluations, informed consent, and session billing.",
    "tabs": {
      "odontogram": "FDI Odontogram & Session",
      "comparator": "Session Comparator",
      "craniofacial": "Facial & Functional",
      "cephalometrics": "Ricketts & McNamara",
      "vtoApo": "VTO & APO Planning",
      "consent": "Informed Consent",
      "quotes": "Quotes & Partner Coverage"
    },
    "odontogram": {
      "permanent": "Permanent (32)",
      "deciduous": "Deciduous (20)",
      "mixed": "Mixed Dentition",
      "eraser": "Eraser",
      "saveSession": "Save Session & Sync Ledger",
      "saving": "Saving session...",
      "status": {
        "DIAGNOSED": "Diagnosed",
        "IN_PROGRESS": "In Progress",
        "COMPLETED": "Completed"
      }
    },
    "comparator": {
      "title": "Before & After Session Comparator",
      "baseline": "Baseline Session",
      "comparison": "Comparison Session",
      "noChanges": "No clinical deltas between the selected sessions."
    },
    "consent": {
      "title": "Digital Informed Consent",
      "signAction": "Sign & Hash Consent",
      "verifiedHash": "SHA-256 Integrity Hash"
    },
    "quotes": {
      "title": "Treatment Quotes & Partner Coverage",
      "grossAmount": "Gross Total",
      "partnerShare": "Partner / Insurance Share",
      "patientCopay": "Patient Copay"
    }
  }
}
```

### 10.2 Spanish (`messages/es.json`)

```json
{
  "Navigation": {
    "dashboard": "Panel Principal",
    "consulting": "Consulta Clínica",
    "patients": "Pacientes",
    "appointments": "Citas",
    "clinicalReports": "Informes Clínicos",
    "dentalChart": "Odontología y Ortodoncia",
    "invoices": "Facturas y Transacciones",
    "clients": "Clientes y Convenios",
    "myCredentials": "Mis Credenciales",
    "analytics": "Analítica",
    "administration": "Administración",
    "users": "Usuarios y Especialistas",
    "settings": "Configuración"
  },
  "Dashboard": {
    "title": "Panel Clínico Integral",
    "subtitle": "Gestión centralizada de pacientes, registros multiespecialidad y gobernanza operativa.",
    "specialistTitle": "Panel Clínico del Especialista",
    "specialistSubtitle": "Bienvenido de nuevo, {name}. Aquí tienes tu práctica asignada y tus registros clínicos activos.",
    "adminTitle": "Panel Ejecutivo de Administración",
    "adminSubtitle": "Vista global de la práctica multiespecialidad, cumplimiento clínico y auditorías operativas.",
    "welcomeAdmin": "Bienvenido de nuevo, {name}. Todo está sincronizado en tu espacio institucional.",
    "welcomeSpecialist": "Bienvenido de nuevo, {name}. Tus pacientes asignados y registros clínicos están al día.",
    "myAssignedPatients": "Mis Pacientes Asignados",
    "allPatientsTitle": "Todos los Pacientes de la Institución",
    "recentRecordsTitle": "Registros Clínicos Recientes",
    "noRecords": "No se encontraron registros clínicos recientes.",
    "noPatients": "No hay pacientes registrados en esta vista.",
    "recordInspector": {
      "title": "Inspector de Registros Clínicos",
      "subtitle": "Selecciona un registro para revisar informes estructurados, notas de sesión y estado de pago.",
      "empty": "No se encontraron registros clínicos para tu práctica activa.",
      "selectPrompt": "Selecciona un registro clínico arriba para inspeccionar los detalles."
    },
    "tabs": {
      "overview": "Vista Global",
      "psychology": "Psicología y Neurodesarrollo",
      "dentistry": "Odontología y Ortodoncia",
      "generalPractice": "Medicina General",
      "financials": "Libro Financiero",
      "audits": "Registros de Auditoría"
    },
    "psychologySection": {
      "patientsTitle": "Pacientes de Psicología y Neurodesarrollo",
      "patientsSubtitle": "Pacientes asignados a atención de psicología y neurodesarrollo bajo acceso controlado.",
      "reportsTitle": "Informes Psicológicos y Evaluaciones Clínicas",
      "emptyRecords": "No se encontraron registros clínicos de psicología o neurodesarrollo en esta vista.",
      "selectPrompt": "Selecciona un registro clínico arriba para inspeccionar la evaluación estructurada y el informe."
    },
    "auditsSection": {
      "title": "Registros de Auditoría del Sistema",
      "description": "Trazabilidad inmutable de accesos clínicos, permisos de roles y eventos de seguridad institucional."
    },
    "kpis": {
      "activePatients": "Pacientes Activos",
      "clinicalSessions": "Sesiones Este Mes",
      "monthlyRevenue": "Ingresos Mensuales",
      "pendingReports": "Informes Pendientes"
    },
    "sections": {
      "financial_liquidity": "Liquidez y Estado Financiero",
      "clinical_intake": "Admisión Clínica y Productividad",
      "critical_attention": "Atención Crítica Requerida",
      "execution_stream": "Flujo de Registros Clínicos Recientes",
      "asset_distribution": "Distribución Estratégica e Informes"
    },
    "invoicesLedger": {
      "title": "Libro de Facturas y Transacciones",
      "subtitleAdmin": "Vista administrativa de todos los especialistas, transacciones y facturas fiscales emitidas.",
      "subtitleSpecialist": "Vista personal de tus transacciones clínicas y facturas fiscales emitidas.",
      "exportCsv": "Exportar CSV",
      "scopeBadges": {
        "adminAll": "Todos los Registros (Admin)",
        "specialistOwn": "Solo Mis Registros"
      },
      "kpis": {
        "totalRecords": "Transacciones / Registros",
        "invoicedCount": "{count} facturadas",
        "paidCount": "{count} pagadas",
        "volumeLabel": "Total del Listado",
        "subAndTax": "Sub {subtotal} · Imp. {tax}"
      },
      "filters": {
        "invoiceStatus": "Estado de factura",
        "allInvoices": "Todos los estados de factura",
        "invoicedOnly": "Solo facturadas",
        "uninvoicedOnly": "Sin factura",
        "paymentStatus": "Estado de pago",
        "allPayments": "Todos los estados de pago",
        "paidOnly": "Solo pagadas",
        "pendingOnly": "Solo pendientes",
        "practitioner": "Especialista",
        "allPractitioners": "Todos los especialistas",
        "searchPlaceholder": "Buscar N° factura, ID TX, concepto, especialista..."
      },
      "columns": {
        "invoice": "Factura",
        "conceptAndTx": "Concepto y Transacción",
        "practitioner": "Especialista",
        "payment": "Pago",
        "tax": "Jurisdicción / Impuesto",
        "total": "Total",
        "actions": "Detalles"
      },
      "noInvoiceBadge": "Sin factura",
      "inspectAction": "Detalles",
      "emptyState": "No hay facturas ni transacciones que coincidan con los filtros.",
      "modal": {
        "untitledRecord": "Registro de Transacción",
        "print": "Imprimir / PDF",
        "close": "Cerrar",
        "concept": "Concepto",
        "practitioner": "Especialista",
        "amounts": "Montos",
        "subtotal": "Subtotal",
        "tax": "IVA / Impuesto",
        "total": "Total",
        "paymentAndFiscal": "Pago y Fiscal",
        "ref": "Referencia",
        "jurisdiction": "Jurisdicción",
        "lineItems": "Ítems Facturados"
      }
    },
    "financialAnalytics": {
      "defaultTitle": "Mi Libro Financiero, Ingresos y Auditoría de Pagos",
      "defaultSubtitle": "Controla saldos liquidados, ingresos por período, referencias externas de pago y trazabilidad.",
      "exportCsv": "Exportar Auditoría CSV",
      "currentLedgerBalances": "Saldos Actuales en Libro",
      "emptyLedgers": "Aún no hay saldos registrados. Las transacciones confirmadas y pagadas actualizarán tu libro automáticamente.",
      "ledgerBadge": "Libro",
      "updatedAt": "Actualizado: {date}",
      "periods": {
        "day": "Hoy",
        "week": "Últimos 7 Días",
        "month": "Este Mes",
        "custom": "Período Personalizado"
      },
      "startDateAria": "Fecha de inicio",
      "endDateAria": "Fecha de fin",
      "dateRangeSeparator": "a",
      "statusFilterAria": "Filtro de estado de pago",
      "allStatuses": "Todos los Estados de Pago",
      "paidOnly": "Solo Pagados",
      "pendingOnly": "Solo Pendientes",
      "methodFilterAria": "Filtro de método de pago",
      "allMethods": "Todos los Métodos",
      "searchPlaceholder": "ID Ref, ID Tx, Servicio...",
      "emptyTransactions": "No hay transacciones que coincidan con el período y los filtros seleccionados.",
      "periodSummaryTitle": "Resumen de Período ({currency})",
      "paidRatio": "{paid}/{total} pagadas",
      "earningsLabel": "Ingresos",
      "pendingLabel": "Pendiente",
      "auditTrailTitle": "Transacciones y Auditoría de Pagos ({count})",
      "clickToInspect": "Haz clic en cualquier fila para inspeccionar los detalles completos de auditoría",
      "expandColumnAria": "Expandir",
      "columns": {
        "date": "Fecha",
        "serviceRef": "Servicio / Ref",
        "methodRef": "Método y Ref. Externa",
        "status": "Estado",
        "amount": "Monto"
      },
      "refShort": "Ref: {ref}... · Tx: {tx}...",
      "corporateSuffix": " (Corporativo)",
      "extRef": "Ext: {ref}",
      "details": {
        "transactionId": "ID de Transacción",
        "referenceId": "ID de Referencia (Registro / Servicio)",
        "practitioner": "Especialista",
        "defaultPractitioner": "Especialista Asignado",
        "idPrefix": "ID: {id}",
        "paymentReference": "Referencia de Pago",
        "externalGatewayId": "ID de Pasarela Externa",
        "corporateBilling": "Facturación Corporativa y Socio",
        "corporateLabel": "Corporativo",
        "directLabel": "Pago Directo",
        "defaultPartner": "Socio Corporativo",
        "partnerIdPrefix": "ID de Socio: {id}",
        "invoiceId": "ID de Factura",
        "paidAt": "Pagado el",
        "notPaidYet": "Aún no pagado",
        "createdAt": "Creado el"
      },
      "invoice": {
        "panelTitle": "Factura Fiscal y de Cumplimiento",
        "generateAction": "Generar Factura",
        "openOrReuse": "Recuperar / Reutilizar Factura",
        "generating": "Generando...",
        "printAction": "Imprimir / Guardar PDF",
        "notEligible": "Confirme y liquide el pago (o use convenio corporativo) antes de generar una factura.",
        "conceptLabel": "Concepto de Factura / Detalle del Servicio",
        "conceptPlaceholder": "Ej.: Atención prehospitalaria, Asesoría por...",
        "ivaRegionLabel": "Región de IVA / Impuesto",
        "taxRateOverrideLabel": "Tasa de IVA / Impuesto (%)",
        "autoCountryRate": "Automática por país",
        "subtotal": "Subtotal",
        "total": "Total",
        "reusedBadge": "Registro Reutilizado",
        "uniqueIssuedBadge": "Factura única emitida",
        "alreadyIssued": "Factura Ya Emitida (Única por Transacción)",
        "viewDetailsAction": "Ver detalles de factura",
        "viewInvoiceDetails": "Ver Detalles de Factura",
        "hideDetailsAction": "Ocultar detalles de factura",
        "hideInvoiceDetails": "Ocultar Detalles de Factura",
        "loadingDetails": "Cargando detalles...",
        "confirmDialog": {
          "title": "Confirmar Generación de Factura Fiscal",
          "subtitle": "Acción fiscal, legal, de cumplimiento y vinculación contable",
          "meaning": "Esta acción emite un comprobante fiscal auditable y reutilizable (concepto, cálculo de IVA/impuesto por jurisdicción y metadatos de dirección de las partes) y lo vincula a la transacción financiera. Si ya existe una factura para esta transacción, se reutilizará sin crear duplicados.",
          "cancel": "Cancelar",
          "confirmAction": "Confirmar y Emitir Factura"
        },
        "details": {
          "invoiceId": "ID de factura",
          "scope": "Alcance",
          "taxRegime": "Régimen fiscal",
          "issuer": "Emisor",
          "recipient": "Receptor",
          "issuedAt": "Fecha de emisión",
          "lineItems": "Ítems facturados"
        },
        "detailsModal": {
          "invoiceNumber": "Número de Factura",
          "status": "Estado",
          "scope": "Alcance de Facturación",
          "concept": "Concepto",
          "jurisdiction": "Jurisdicción e Impuesto",
          "authority": "Entidad Fiscal / Reguladora",
          "subtotal": "Subtotal",
          "tax": "IVA / Impuesto",
          "total": "Monto Total",
          "issuerTaxId": "ID Fiscal Emisor",
          "recipientTaxId": "ID Fiscal Receptor",
          "issuedAt": "Fecha de Emisión",
          "lineItems": "Ítems Facturados"
        },
        "errors": {
          "generateFailed": "No se pudo generar la factura fiscal.",
          "detailsNotFound": "No se encontraron los detalles de la factura.",
          "loadDetailsFailed": "No se pudieron cargar los detalles de la factura."
        }
      }
    }
  },
  "Dental": {
    "title": "Expediente Clínico Odontológico y Ortodóntico",
    "subtitle": "Odontograma FDI, evaluaciones craneofaciales y cefalométricas, consentimiento informado y facturación por sesión.",
    "tabs": {
      "odontogram": "Odontograma FDI y Sesión",
      "comparator": "Comparador de Sesiones",
      "craniofacial": "Análisis Facial y Funcional",
      "cephalometrics": "Ricketts y McNamara",
      "vtoApo": "Planificación VTO y APO",
      "consent": "Consentimiento Informado",
      "quotes": "Presupuestos y Convenios"
    },
    "odontogram": {
      "permanent": "Permanente (32)",
      "deciduous": "Temporal / Decidua (20)",
      "mixed": "Dentición Mixta",
      "eraser": "Borrador",
      "saveSession": "Guardar Sesión y Sincronizar Libro",
      "saving": "Guardando sesión...",
      "status": {
        "DIAGNOSED": "Diagnosticado",
        "IN_PROGRESS": "En Progreso",
        "COMPLETED": "Completado"
      }
    },
    "comparator": {
      "title": "Comparador Antes y Después entre Sesiones",
      "baseline": "Sesión Base",
      "comparison": "Sesión Comparada",
      "noChanges": "Sin cambios clínicos entre las sesiones seleccionadas."
    },
    "consent": {
      "title": "Consentimiento Informado Digital",
      "signAction": "Firmar y Generar Hash",
      "verifiedHash": "Hash de Integridad SHA-256"
    },
    "quotes": {
      "title": "Presupuestos de Tratamiento y Cobertura",
      "grossAmount": "Total Bruto",
      "partnerShare": "Cobertura Convenio / Seguro",
      "patientCopay": "Copago del Paciente"
    }
  }
}
```