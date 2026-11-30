# Vitalis Dental & Orthodontics Suite — Architectural Verdict, Normative Audit & Refactoring Guide

> **Document Purpose:** Authoritative technical, clinical, and regulatory reference for refactoring and consolidating the **Vitalis Platform** (`vitalis-platform` Web App + Android Companion/Client) into a cohesive, production-grade, internationally compliant dental & orthodontic EHR suite.

---

## 1. Executive Verdict

### Overall Assessment

| Platform / Layer | Maturity & Compliance Estimate | Current State Summary |
| :--- | :--- | :--- |
| **Vitalis Web Platform (`vitalis-platform`)** | **~80–85% Complete** *(Core Architecture & Orthodontic Data Model)* | Strong defense-in-depth security (`AES-256-GCM`, canonical `SHA-256`, PostgreSQL RLS + immutability triggers), ISO 3950 (`PERMANENT` / `DECIDUOUS` / `MIXED`) odontogram, 6 normalized 1:1 orthodontic sub-tables, regional tariffs, and two-party e-consents. **Main blockers:** Schema/enum drift in `dental_reports` documentation vs. code, multi-POST hydration latency (~1.4s–2.7s per action), missing PDF certificate export, and incomplete `/dashboard/reports` hub integration. |
| **Vitalis Android App** | **~45–50% Complete** *(General Dentistry Prototype)* | Implements ISO 3950 quadrant/surface geometry, session diffs, basic ADA CDT quote viewing, and `SHA-256` consent hashing, **but** currently operates in-memory (no encrypted persistence/backend sync), lacks all 6 orthodontic diagnostic modules, lacks periodontics, and lacks guardian/lifecycle consent states. |

### Core Strategic Conclusion

**Do not treat Android and Web as isolated silos.** The Web Platform (`vitalis-platform`) already solves the hardest cryptographic, relational, financial-ledger, and regulatory problems in PostgreSQL + Next.js Server Actions. Refactoring the Web Platform first to establish a **single, rock-solid source of truth** (unified schemas, single-round-trip bootstrap loaders, PDF/FHIR exports, and verified RLS/RPCs) gives the Android app a stable backend contract to sync against—rather than duplicating complex cephalometric, tax, and cryptographic logic on mobile.

---

## 2. International Normative & Regulatory Reference Matrix

Every refactor decision in Vitalis must satisfy the clinical, interoperability, and legal standards below:

| Standard / Regulation | Jurisdiction & Domain | Why It Matters (Clinical & Legal Risk) | Current Vitalis Implementation & Required Refactor |
| :--- | :--- | :--- | :--- |
| **ISO 3950:2016** | International — Dentistry (FDI Two-Digit Notation) | Prevents wrong-tooth/wrong-quadrant clinical errors and ensures cross-border EHR compatibility. | **Web:** Permanent (`11–48`), Deciduous (`51–85`), and `MIXED` dentition supported. **Refactor:** Standardize sextant/arch codes (`00`, `01–08`) and supernumerary/bridge/prosthetic symbols across DB, Web, and Android. |
| **ISO 1942:2020** | International — Dental Vocabulary & Surfaces | Eliminates ambiguity between Vestibular (`V`), Buccal (`B`), Facial (`F`), Lingual (`L`), Palatal (`P`), Mesial (`M`), Distal (`D`), Occlusal (`O`), and Incisal (`I`). | **Web:** `getToothSurfaceOrientation()` maps anatomical zones accurately. **Refactor:** Expose `B`/`F` aliases in UI/API serializers for US/ADA interoperability. |
| **WHO ICD-10-DA (`K00–K14`) / ICD-11 & SNODENT** | International — Oral & Maxillofacial Coding | Free-text diagnoses fail insurance pre-authorization, epidemiological reporting, and clinical decision support. | **Web:** `dental_reports` supports `icd10_codes` and `snodent_codes` arrays, but UI relies on free-text input. **Refactor:** Add searchable ICD-10-DA (`K00–K14`) & SNODENT autocomplete pickers. |
| **2017 AAP / EFP Periodontal Classification** | International — Periodontics | Global standard for staging (`Stage I–IV`) and grading (`Grade A–C`) periodontitis using probing depth, BoP, CAL, furcation (`Glickman I–IV`), and mobility (`Miller I–III`). | **Gap (Web & Android):** Only lightweight PSR/CPITN sextant JSONB exists in specs. **Refactor:** Add structured 6-point periodontal charting or PSR-to-AAP/EFP staging summary in Phase 2. |
| **HL7 FHIR R4 & ISO/TS 20514** | International — Healthcare Interoperability | Required for hospital/insurer integration (`DiagnosticReport`, `DocumentReference`, `Procedure`, `Consent`, `Patient`). | **Web:** JSONB snapshots (`procedures_performed`, `orthodontic_snapshot`) mirror FHIR structures. **Refactor:** Add deterministic FHIR R4 JSON bundle exporter for finalized reports and signed consents. |
| **HIPAA / GDPR / ISO 27001 / LATAM PHI Laws** | `US` HIPAA, `EU` GDPR, `AR` Ley 25.326, `CO` Ley 1581, `BR` LGPD, `VE` Ley de Infogobierno | Unencrypted PHI or overly permissive RLS policies expose the clinic to regulatory fines and breach liability. | **Web:** Field-level `AES-256-GCM` encryption + RLS + `security_audit_logs`. **Refactor:** Close RLS subquery performance bottlenecks and ensure Android never stores unencrypted PHI in memory/disk. |
| **Electronic Signature Laws** | `AR` Ley 25.506, `CO` Ley 527, `BR` Lei 14.063, `VE` Decreto-Ley 1.204, `US` ESIGN/UETA, `EU` eIDAS | Unsigned or mutable clinical records and consents can be invalidated in malpractice or billing disputes. | **Web:** Canonical pre-encryption `SHA-256` digests + `trg_enforce_dental_consent_immutability` + `trg_guard_dental_reports_mutation`. **Refactor:** Add printable PDF + SHA-256 verification certificate export. |

---

## 3. Side-by-Side Platform Comparison (Web vs. Android)

### 3.1 What Is Already Solid in Vitalis Web
1. **Master Expedient + Longitudinal Snapshots:** `dental_records` (`DENTISTRY` / `ORTHODONTICS`) paired with immutable `odontogram_sessions` and deterministic `diffOdontogramSessions()` (`ADDED`, `REMOVED`, `STATUS_CHANGED`).
2. **Normalized Orthodontics Engine:** 6 dedicated 1:1 sub-tables (`dental_facial_analyses`, `dental_functional_analyses`, `dental_ricketts_cephalograms`, `dental_mcnamara_analyses`, `dental_facial_types` with stored generated `total_discrepancy`, and `dental_vto_plannings` with 10-item APO balance).
3. **Two-Party Informed Consent State Machine:** `PENDING_PATIENT_SIGNATURE` → `SIGNED` / `DECLINED` / `EXPIRED`, plus non-destructive `REVOKED` withdrawal preserving the original `signature_hash`, `LEGAL_GUARDIAN` minor representation, and IP/User-Agent attribution.
4. **Multi-Currency Ledger & Tax Compliance:** Idempotent settlement into `financial_transactions` and `invoices` with B2B partner coverage vs. patient copay calculation.

### 3.2 Critical Gaps & Architectural Drifts Identified

| Area | Severity | Issue Description | Impact if Unresolved |
| :--- | :--- | :--- | :--- |
| **1. `dental_reports` Schema vs. Documentation Drift** | **HOT / CRITICAL** | Docs specify `SOAP_VISIT`, `ORTHODONTIC_WORKUP`, `affected_teeth`, `primary_diagnosis_code`, and `visit_number`, whereas the `20261129` migration & `app/actions/dental-reports.ts` implement `SOAP_SESSION`, `ORTHODONTIC_REPORT`, `fdi_teeth_involved`, `icd10_codes`, `snodent_codes`, and `session_number`. | Causes runtime SQL/Zod mismatches, broken queries in `/dashboard/reports`, and conflicting API contracts for Android. |
| **2. Hydration Waterfall & Duplicate `POST` Requests** | **HOT / CRITICAL** | Opening `/dashboard/patients/[id]` triggers **8–9 separate `POST` Server Actions** (repeated multiple times on mount), each paying `proxy.ts` (~250–650ms) + remote RTT (~150–300ms) + `auth.getUser()`. | Total workspace load takes **2.5s–6s+**, degrading chairside UX during live patient consultations. |
| **3. Missing Composite Indexes for RLS Policies** | **HIGH** | Correlated `EXISTS` checks on `patient_assignments(patient_id, practitioner_id)`, `profiles(id, is_active, role, specialty)`, and `deleted_at IS NULL` filters run per row. | Linear latency growth as patient, appointment, and session counts scale. |
| **4. Missing PDF Audit Certificate & Print Export** | **HIGH** | Signed consents and finalized dental/orthodontic reports have `SHA-256` hashes in DB, but lack a one-click printable/PDF clinical & cryptographic audit certificate. | Clinicians cannot hand patients or insurers a verifiable physical/PDF copy with QR/hash verification. |
| **5. Free-Text Clinical Coding (ICD-10-DA / SNODENT)** | **MEDIUM** | `icd10_codes` and `snodent_codes` are plain comma-separated text inputs in `DentalReportFormDialog`. | High risk of invalid diagnostic codes and rejected B2B/insurance claims. |
| **6. Android In-Memory Prototype State** | **MEDIUM (Mobile)** | Android app lacks persistent encrypted storage, backend sync, orthodontic workups, and consent lifecycle states. | Android cannot be used safely for real patient care until synced with Vitalis Supabase APIs. |

---

## 4. Hot & Important Issues to Address Immediately

### Hot Issue #1: Reconcile `dental_reports` Single Source of Truth
* **Problem:** Two naming conventions exist across your SQL migration, Zod schemas, Server Actions, and Markdown specs.
* **Decision Rule:** Treat `lib/supabase/migrations/20261129_dental_reports_suite-v2.sql` + `lib/schemas/dental-reports.ts` + `app/actions/dental-reports.ts` as the canonical schema (`fdi_teeth_involved`, `icd10_codes`, `snodent_codes`, `session_number`, `SOAP_SESSION`, `ORTHODONTIC_REPORT`), and update all documentation and UI consumers to match—**never** maintain two parallel column maps.
* **Verify:** Confirm `20261129_dental_reports_suite-v2.sql` and `20261129_record_security_audit_event_rpc-v2.sql` are applied in Supabase and `notify pgrst, 'reload schema'` has executed.

### Hot Issue #2: Consolidate `OdontologyView` Hydration into a Single Bootstrap Action
* **Problem:** 8–9 independent Server Actions fire on mount (`getDentalRecordByPatientAction`, `listOdontogramSessionsAction`, `listDentalQuotesByPatientAction`, `getDentalCatalogsAction`, `getPatientIdentificationAction`, `getDentalBillingPartnersAction`, `getDentalPracticeBillingContextAction`, `listPatientAppointmentsForOdontologyAction`, `getLicensesByPractitionerServer`).
* **Refactor Target:**
  1. Create `getOdontologySuiteBootstrapAction(patientId, practiceId?)` that runs `requireActiveActor()` **once** and executes all DB reads in a single server-side `Promise.all(...)`.
  2. Cache static catalogs (`dental_conditions`, `dental_procedure_tariffs`, active `partners`) with `unstable_cache` / `revalidate: 3600` + cache tags.
  3. Fix `useEffect` dependency loops in `OdontologyView` so hydration runs **once** per `patientId` change.

### Hot Issue #3: Database Index & RLS InitPlan Hardening
* **Problem:** Every RLS policy evaluating `auth.uid()` or `patient_assignments` without composite indexes adds avoidable overhead per query.
* **Refactor Target:** Apply composite indexes on:
  * `patient_assignments (patient_id, practitioner_id)` and `(practitioner_id, patient_id)`
  * `profiles (id, is_active, role, specialty)`
  * `dental_records (patient_id, updated_at desc) where deleted_at is null`
  * `odontogram_sessions (patient_id, recorded_at desc)` and `(dental_record_id, session_number desc)`
  * `dental_reports (patient_id, evaluation_date desc) where deleted_at is null`
  * Wrap `auth.uid()` as `(select auth.uid())` inside RLS policies so Postgres caches the `InitPlan` once per statement.

### Hot Issue #4: Cryptographic Immutability & Amendment Workflow
* **Problem:** Once a dental report or informed consent is `FINALIZED` / `SIGNED`, clinical terms must never be mutated in place.
* **Refactor Target:**
  * Enforce `DRAFT` → `FINALIZED` → `AMENDED` cleanly in both `createDentalReportAction` and PostgreSQL `BEFORE UPDATE/DELETE` triggers.
  * Ensure `AMENDED` reports append a signed addendum entry into `record_snapshot.amendment_history` while preserving the original `signature_hash` and `signed_at`.

---

## 5. Phased Refactoring Roadmap for a Solid Deliverable

### Phase 1 — Stabilization, Schema Lock & Performance (Immediate Priority)
- [ ] **Lock Canonical Schema:** Align `dental_reports` column/enum names across SQL migrations, Zod schemas, Server Actions, and architecture docs.
- [ ] **Apply DB Migration & Index Pack:** Run `20261129_dental_reports_suite-v2.sql`, `20261129_record_security_audit_event_rpc-v2.sql`, and the composite RLS indexes.
- [ ] **Single-Call Hydration:** Replace the 9 parallel client `POST` calls in `OdontologyView` with `getOdontologySuiteBootstrapAction` + tagged catalog caching (`revalidate: 3600`).
- [ ] **Zero-Latency Modal & Tab UX:** Ensure `DentalReportFormDialog` opens in `0ms`, keeps tab switches in memory, and surfaces clear validation/audit errors.
- [ ] **Green CI Gate:** Pass `pnpm typecheck`, `pnpm test` (including `dental-reports-and-consents.test.ts` and `messages-parity.test.ts`), and `pnpm build` in `Vitalis CI`.

### Phase 2 — Clinical Completeness & Verifiable Exports (Deliverable Web Milestone)
- [ ] **Central Reports Hub (`/dashboard/reports`):** Unify `dental_reports` and `psychology_reports` with specialty, status (`DRAFT`/`FINALIZED`/`AMENDED`), FDI tooth, and ICD-10 filters.
- [ ] **Printable PDF + SHA-256 Audit Certificate:** Generate clean print/PDF views for finalized dental/orthodontic reports and signed two-party consents displaying practitioner license, timestamps, verification method, and canonical `SHA-256` digest.
- [ ] **Structured ICD-10-DA (`K00–K14`) & SNODENT Picker:** Replace raw code text inputs with a bilingual (`en`/`es`) searchable code selector.
- [ ] **Tooth Symbol & Prosthetic Extensions:** Add multi-tooth fixed bridge/pontic, implant, root remnant, impacted/unerupted, and orthodontic bracket/retainer visual overlays to `fdi-svg-odontogram.tsx`.

### Phase 3 — Periodontics, Interoperability & Android Sync Contract
- [ ] **2017 AAP/EFP Periodontogram Module:** Add 6-point probing depth, BoP, CAL, furcation (`Glickman I–IV`), mobility (`Miller I–III`), and automated Stage (`I–IV`) / Grade (`A–C`) calculation.
- [ ] **HL7 FHIR R4 Export Endpoint:** Serialize `Patient`, `DiagnosticReport`, `Procedure`, and `Consent` resources for external EHR interoperability.
- [ ] **Android Companion Sync Contract:** Expose typed, RLS-protected Supabase queries/RPCs for Android so mobile acts as a secure chairside & patient-consent client backed by the same PostgreSQL + `AES-256-GCM` + `SHA-256` guarantees.

---

## 6. Definition of Done (Release Checklist)

Before tagging a production release of the Vitalis Dental & Orthodontics Suite, verify all items below:

- [ ] **Zero Schema Drift:** All SQL tables, triggers, RPCs, Zod schemas, TypeScript DTOs, and `.md` docs match 1:1.
- [ ] **Sub-1.2s Workspace Hydration:** `/dashboard/patients/[id]` loads the full Dental/Orthodontics suite in a single bootstrap round-trip with cached catalogs.
- [ ] **100% PHI Encryption & Hash Integrity:** All narrative/PII fields verify `isEncryptedClinicalPayload(...) === true` at rest, and all finalized reports/consents pass `verifyDocumentSignatureHash(...) === true`.
- [ ] **End-to-End RBAC & RLS Verified:** Tested across `DENTIST`, `ORTHODONTIST`, `CLINICAL_ASSISTANT`, `CLINICAL_DIRECTOR`, `AUDITOR`, and `PATIENT` roles.
- [ ] **100% i18n Parity & CI Green:** `en.json` and `es.json` pass parity tests and `Vitalis CI` passes cleanly on `main`.