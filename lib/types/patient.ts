/**
 * @file patient.ts
 * @description Patient and Specialty definitions.
 */

export enum Specialty {
  PSYCHOLOGY = "PSYCHOLOGY",
  GENERAL_PRACTICE = "GENERAL_PRACTICE",
  ODONTOLOGY = "ODONTOLOGY",
  PEDIATRICS = "PEDIATRICS",
  PSYCHIATRY = "PSYCHIATRY",
}

export interface PatientItem {
  id: string
  full_name: string
  document_type?: string
  document_number?: string
  tax_id?: string
  email?: string
  phone?: string
  address?: string
  date_of_birth?: string | null
  emergency_contact_name?: string
  emergency_contact_phone?: string
  emergency_contact_relation?: string
  specialty: Specialty | string
  status: string
  user_id?: string | null
  created_at: string
  practitioner_ids?: string[]
}