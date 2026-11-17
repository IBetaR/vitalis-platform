/**
 * @file practitioner.ts
 * @description Practitioner license and professional credential definitions.
 */

import { Specialty } from "./patient"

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
  credential_type: string
  credential_code: string
  issuing_body: string
  jurisdiction: string
  scope: string
  issued_date?: string | null
  expiration_date?: string | null
  status: "PENDING_VERIFICATION" | "VERIFIED" | "REJECTED" | "EXPIRED"
  verification_url?: string | null
  document_url?: string | null
  verified_at?: string | null
  verified_by?: string | null
}

export interface PractitionerSpecialty {
  id: string
  practitioner_id: string
  specialty: Specialty | string
  license_number?: string
  created_at: string
}
