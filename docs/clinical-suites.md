# Clinical Suites

## 1. Dental & Orthodontics Suite

Built around a master expedient (`dental_records`) with specialty `DENTISTRY` or `ORTHODONTICS`, accessible on `/dashboard/patients/[id]` (`components/clinical/odontology-view.tsx` + `components/dental/*`).

- **ISO 3950 (FDI) Odontogram (`fdi-svg-odontogram.tsx`, `lib/dental/odontogram-palette.ts`):**
  - Supports `PERMANENT` (11–48), `DECIDUOUS` (51–85), and `MIXED` dentitions with anatomical surface orientation (`V`, `L`, `P`, `M`, `D`, `O`, `I`, `WHOLE`) via `getToothSurfaceOrientation()`.
  - Each saved visit (`saveDentalSessionAction`) writes an immutable `odontogram_sessions` snapshot linked 1:1 to `clinical_records` and optionally to an `appointment_id` and `financial_transactions` entry.
  - **Session Comparator (`session-comparator.tsx`):** Deterministic diff via `diffOdontogramSessions()` computing `ADDED`, `REMOVED`, and `STATUS_CHANGED` findings across sessions.
- **Orthodontic Diagnostic Workup (`orthodontic-workup-form.tsx`, `app/actions/dental-records.ts`):**
  - Persists 6 normalized 1:1 sub-tables: `dental_facial_analyses`, `dental_functional_analyses`, `dental_ricketts_cephalograms`, `dental_mcnamara_analyses`, `dental_facial_types` (with Postgres stored generated `total_discrepancy`), and `dental_vto_plannings` (10-item APO space balance).
- **Treatment Quotes & Regional Tariffs (`consent-and-quotes-panel.tsx`, `app/actions/dental-quotes.ts`):**
  - Uses `dental_procedure_tariffs` (`AR`, `BR`, `CO`, `VE`, `US`) to build multi-item budgets (`dental_treatment_quotes` + `dental_treatment_quote_items`) with server-calculated B2B partner coverage vs. patient copay splits and per-item settlement into `financial_transactions`.

---

## 2. Native Two-Party Dental Informed Consent

Designed for legal validity across US (ESIGN/UETA), EU (eIDAS), and LATAM (`AR` Ley 25.506, `CO` Ley 527, `BR` Lei 14.063, `VE` Decreto-Ley 1.204) while keeping 100% of PHI inside Vitalis's AES-256-GCM + RLS perimeter.

```mermaid
stateDiagram-v2
  [*] --> PENDING_PATIENT_SIGNATURE: Practitioner issues (issueDentalConsentAction)
  [*] --> SIGNED: Chairside Tablet co-sign (signDentalInformedConsentAction)
  PENDING_PATIENT_SIGNATURE --> SIGNED: Patient/Guardian approves in Portal
  PENDING_PATIENT_SIGNATURE --> DECLINED: Patient declines in Portal
  PENDING_PATIENT_SIGNATURE --> EXPIRED: Past expires_at
  SIGNED --> REVOKED: Patient withdraws consent (preserves original hash)
```

- **Practitioner Side (`components/dental/consent-and-quotes-panel.tsx`):**
  - **Primary — Send to Patient Portal (`issueDentalConsentAction`):** Freezes clinical terms, encrypts PHI, computes `practitioner_signature_hash`, sets `status = 'PENDING_PATIENT_SIGNATURE'`, and audits `ISSUE_CONSENT`.
  - **Secondary — Chairside Patient Sign (`signDentalInformedConsentAction`):** Opens a focused in-clinic modal with an unchecked-by-default attestation checkbox, `PATIENT` vs `LEGAL_GUARDIAN` selector (for minors), typed name confirmation, and immediate two-party SHA-256 sealing (`verification_method: CHAIRSIDE_KIOSK | LEGAL_GUARDIAN`).
- **Patient Side (`components/dashboard/patient-consents-panel.tsx` inside `PatientPortalView`):**
  - Displays pending consent alert banners, full decrypted clinical disclosures, Patient/Guardian capacity fields, document-number confirmation check, **Approve & Sign** (`PATIENT_SIGN_CONSENT`), **Decline** (`DECLINE_CONSENT`), copyable SHA-256 digest, and **Revoke Consent** (`REVOKE_CONSENT`).
- **Database Guarantees (`lib/supabase/migrations/20261125_two_party_dental_informed_consents.sql`):**
  - `identification_number` widened to `text` for AES-256-GCM ciphertext.
  - RLS grants patients `SELECT` and constrained `UPDATE` on their own consents; `BEFORE UPDATE/DELETE` trigger blocks deletion, blocks any edit to issued clinical terms, and preserves original `signed_at` / `signature_hash` on revocation.
- **Planned Enhancements (Phase 2/3):**
  - OTP-gated remote magic link (`/consent/[token]`) for patients without portal accounts.
  - Rendered PDF + Audit Certificate archived in private Supabase Storage.
  - Optional external Qualified Electronic Signature provider via `signature_provider` (`DOCUMENSO` / `DOCUSIGN` / `ZAPSIGN`).

---

## 3. Psychology & Neurodevelopment Suite

Dedicated longitudinal workspace at `/dashboard/patients/[id]/psychology` (`components/psychology/psychology-workspace-client.tsx`, `app/actions/psychology.ts`, `lib/api/psychology.ts`).

- **Longitudinal Record (`psychology_records`):** One active file per patient covering `PSYCHOLOGY`, `NEURODEVELOPMENT`, or `PSYCHIATRY` with AES-256-GCM encryption on clinical narrative fields, goal lists, and diagnoses.
- **Structured Evaluation & Session Reports (`psychology_reports`):**
  - Supports multi-country standards (`VE` F.P.V., `AR` FEVA, `CO` COLPSIC, `BR` CFP, `US` APA, plus `CL`/`PE`/`UY`/`PY`) and 5 report types (`INITIAL_EVALUATION`, `SESSION_REPORT`, `THERAPY_PROGRESS`, `PSYCHODIAGNOSTIC`, `DISCHARGE_SUMMARY`).
  - Automatically resolves patient age at evaluation (`computeAgeLabel`) and practitioner verified license credentials (`resolvePractitionerSigner`).
  - **Finalization Signing:** When `status === 'FINALIZED'`, `createPsychologyReportAction` computes a canonical SHA-256 `signature_hash` via `generateDocumentSignatureHash()` over normalized plaintext prior to encryption and logs `SIGN_PSYCHOLOGY_REPORT`. `DRAFT` reports remain unsigned (`signed_at = null`, `signature_hash = null`).

---

## 4. Appointments & Overlap Protection

Managed at `/dashboard/appointments` (`app/actions/appointments.ts`, `lib/api/appointments-server.ts`, `lib/supabase/migrations/20261124_appointments_rls_and_overlap_guard.sql`).

- **Role Scoping:** Executives/auditors view all active appointments; practitioners manage their own appointments for assigned patients; patients view their own appointments and may only transition `status` to `CONFIRMED` or `CANCELLED` (enforced by `trg_enforce_patient_appointment_update_guard`).
- **Cross-Practitioner Conflict Prevention:** `trg_check_appointment_overlap` blocks any active booking within a 60-minute window for either the same patient (across all specialists) or the same practitioner, surfacing `PATIENT_APPOINTMENT_OVERLAP` / `PRACTITIONER_APPOINTMENT_OVERLAP`.
- **Clinical Linkage:** Appointments link optionally to `dental_record_id` (+ `focus_teeth[]`), `psychology_record_id`, and `partner_id` for corporate billing.
