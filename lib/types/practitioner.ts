/**
 * @file practitioner.ts
 * @description Practitioner license, external verification metadata, and professional credential definitions.
 */

import type { Specialty } from "./patient"

export type LicenseStatus =
  "PENDING_VERIFICATION" | "VERIFIED" | "REJECTED" | "EXPIRED" | "SUSPENDED"

export type ExternalVerificationStatus =
  "MANUAL" | "MATCHED" | "MISMATCH" | "EXPIRED" | "UNREACHABLE"

export type SpecializedServiceType =
  | "ADVISORY"
  | "MENTORSHIP"
  | "THERAPIES"
  | "RECRUITMENT_HR"
  | "APPOINTMENT"
  | "CLINICAL_REPORT"

export interface PractitionerLicense {
  id: string
  practitioner_id: string
  country_code: string
  credential_type: string
  credential_code: string
  issuing_body: string
  jurisdiction: string
  scope: string
  issued_date?: string | null
  expiration_date?: string | null
  status: LicenseStatus
  verification_url?: string | null
  document_url?: string | null
  verified_at?: string | null
  verified_by?: string | null
  external_verification_source?: string | null
  external_verification_ref?: string | null
  external_verification_status: ExternalVerificationStatus
  last_checked_at?: string | null
  verification_metadata?: Record<string, unknown>
  created_at?: string
  updated_at?: string
}

export interface PractitionerSpecialty {
  id: string
  practitioner_id: string
  specialty: Specialty | string
  license_number?: string | null
  created_at: string
}
