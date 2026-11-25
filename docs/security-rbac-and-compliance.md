# Security, RBAC & Compliance

Vitalis Platform enforces **defense-in-depth** across three independent layers so that UI hiding is never the sole security boundary:

1. **Edge / Proxy Gate (`proxy.ts` → `lib/supabase/middleware.ts`):** Refreshes Supabase SSR sessions and redirects unauthenticated requests on protected routes to `/login`.
2. **Server Guard & RBAC (`lib/auth/server-guard.ts` + `lib/auth/permissions.ts`):** Every Server Action and protected Server Component validates an active profile (`requireActiveActor()`), resolves `CrudScope`, captures client IP (`lib/api/request-ip.ts`) and User-Agent, and logs security events.
3. **Database Enforcement (Supabase PostgreSQL RLS & Triggers):** Row-Level Security policies and `BEFORE INSERT/UPDATE/DELETE` triggers enforce tenant/patient ownership, immutability, and role constraints at the storage layer.

---

## 1. Roles, Elevation & Specialty Clusters

- **12 Roles (`public.user_role`):** `SYSTEM_ADMIN`, `CLINICAL_DIRECTOR`, `FINANCE_ADMIN`, `PSYCHOLOGIST`, `PHYSICIAN`, `DENTIST`, `ORTHODONTIST`, `ODONTOLOGIST`, `CLINICAL_ASSISTANT`, `AUDITOR`, `CLIENT_VIEWER`, `PATIENT`. *(Note: `permissions.ts` also recognizes `PSYCHIATRIST` in `PSYCH_ROLES`.)*
- **Executive Elevation (`hasExecutiveClinicalAccess`):** Active `SYSTEM_ADMIN`, `CLINICAL_DIRECTOR`, or any active user with `is_department_head = true` receives executive clinical/operational CRUD across domains. **Hard `canDelete` is strictly restricted to active `SYSTEM_ADMIN`** (except practitioners soft-deleting their own appointments).
- **4 Specialty Clusters (`resolveSpecialtyCluster`):**
  - `DENTAL`: roles `DENTIST`, `ORTHODONTIST`, `ODONTOLOGIST` or specialties `DENTISTRY`, `ORTHODONTICS`, `ODONTOLOGY`.
  - `PSYCHOLOGY`: roles `PSYCHOLOGIST`, `PSYCHIATRIST` or specialties `PSYCHOLOGY`, `NEURODEVELOPMENT`, `PSYCHIATRY`, `CLINICAL_REPORT`.
  - `MEDICAL`: role `PHYSICIAN` or specialties `MEDICINE`, `GENERAL_MEDICINE`.
  - `UNSCOPED`: default fallback (isolates unscoped `CLINICAL_ASSISTANT` accounts from clinical records).

### Master Domain CRUD Matrix (`lib/auth/permissions.ts`)

| Domain | `SYSTEM_ADMIN` | `CLINICAL_DIRECTOR` / Dept Head | Clinical Practitioner | `CLINICAL_ASSISTANT` | `FINANCE_ADMIN` | `AUDITOR` | `PATIENT` / `CLIENT_VIEWER` |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `USERS` | CRUD | CRU | — | — | — | R (Audit) | — |
| `LICENSES` | CRUD | CRU | CRUD (Own) | CRUD (Own) | — | R | — |
| `PATIENTS` | CRUD | CRU | CRU | CRU (Cluster) | R (Audit) | R | Own portal only |
| `APPOINTMENTS` | CRUD | CRU | CRUD (Own/Assigned) | CRU (Own+Cluster) | — | R | R + Confirm/Cancel Own |
| `CLINICAL_RECORDS` | CRUD | CRU | CR + U (Own) | R (Assigned+Cluster) | — | R | — |
| `PSYCHOLOGY_SUITE` | CRUD | CRU | CRU (Psych+Assigned) | R (Psych+Assigned) | — | R | — |
| `DENTAL_SUITE` / `ORTHODONTICS_SUITE` | CRUD | CRU | CRU (Dental+Assigned) | R (Dental+Assigned) | — | R | Own Consents via Portal |
| `BILLING` | CRUD | CRU | CR (Own/Assigned) | CR (Assigned+Cluster) | CRU | R | Own Invoices (Read) |
| `AUDIT_LOGS` | CRUD | CRU | — | — | — | R | — |

---

## 2. Application-Layer Cryptography (`lib/security/`)

### 2.1 AES-256-GCM PHI Encryption (`lib/security/encryption.ts`)
- **Format:** `ivHex(24):authTagHex(32):cipherHex(even-length hex)` using a random 96-bit IV per encryption and a 256-bit key from `CLINICAL_ENCRYPTION_KEY` (64 hex chars).
- **Safeguards:**
  - Idempotent: `encryptClinicalData()` detects sealed payloads via `isEncryptedClinicalPayload()` and never double-encrypts.
  - Legacy compatibility: `decryptClinicalData()` returns non-encrypted strings untouched.
  - Integrity failure: tampered IV, auth tag, ciphertext, or wrong key degrades safely to `"[Restricted Data / Decryption Error]"` and logs an error without crashing SSR.
  - Nullable helpers: `encryptNullableClinicalData()` trims and normalizes blank strings to `null`; `decryptNullableClinicalData()` preserves `null`/`undefined`.
- **Hydrators:**
  - `lib/security/clinical-hydrator.ts` (`hydrateClinicalRecordRow`) — non-mutating decryption for `clinical_records` top-level and nested `metadata`/`custom_metadata` fields.
  - `lib/security/dental-consent-crypto.ts` (`hydrateDentalConsentRow`) — decrypts all 10 encrypted PHI/guardian/revocation columns on `dental_informed_consents`.

### 2.2 Canonical SHA-256 Document Signatures (`lib/security/document-signature.ts`)
- Used for legally auditable `PSYCHOLOGY_REPORT` (on `FINALIZED`) and `DENTAL_INFORMED_CONSENT` (practitioner issuance hash + final two-party seal).
- **Canonicalization:** Recursively sorts object keys alphabetically, serializes `Date` via `.toISOString()`, omits `undefined` object keys, and maps `undefined` array slots to `null` so pre-insert payloads match post-PostgreSQL `jsonb` reads.
- **Verification:** `verifyDocumentSignatureHash()` validates 64-char hex syntax and compares digests with constant-time `crypto.timingSafeEqual`.

---

## 3. Immutable Audit Trail (`security_audit_logs`)

`requireActiveActor()` injects the resolved client IP into PostgreSQL via `set_audit_client_ip(p_ip)` and attaches `actor.ip_address` + `actor.user_agent` (truncated to 512 chars). Sensitive operations invoke `logAuditEvent()` → `record_security_audit_event(...)` using `AUDIT_ACTIONS`:

- Clinical & Consent: `ISSUE_CONSENT`, `SIGN_CONSENT`, `PATIENT_SIGN_CONSENT`, `DECLINE_CONSENT`, `REVOKE_CONSENT`, `UPSERT_PSYCHOLOGY_RECORD`, `SIGN_PSYCHOLOGY_REPORT`, `EXPORT_CLINICAL_RECORD`, `VIEW_SENSITIVE_RECORD`, `ASSIGN_PATIENT_PRACTITIONER`
- Financial & Governance: `SETTLE_PAYMENT`, `VOID_INVOICE`, `VERIFY_LICENSE`, `DELETE_LICENSE`, `SOFT_DELETE`, `HARD_DELETE`, `FORBIDDEN_ACCESS`, `APPOINTMENT_CONFLICT`

---

## 4. Practitioner Licensing & Regulatory Registries

- Stored in `practitioner_licenses` (soft-deletable via `soft_delete_record` RPC; hard delete restricted to `SYSTEM_ADMIN`).
- Non-executive practitioners creating or updating a credential are forced to `PENDING_VERIFICATION` until verified by an executive (`SYSTEM_ADMIN` / `CLINICAL_DIRECTOR` / Department Head).
- `lib/constants/regulatory-registries.ts` provides country- and specialty-scoped registries and verification URLs (e.g., `FPV_LICENSE`, `SACS_MPPS`, `DENTAL_COLLEGE_LICENSE`, `ORTHODONTICS_SPECIALTY`, `GENERAL_MEDICINE_LICENSE`, `PEDIATRICS_BOARD`, `SURGERY_SPECIALTY_BOARD`).
- Verified license numbers are automatically hydrated into signed psychology reports (`professional_signature`) and dental informed consents (`medical_staff_license_code`).
