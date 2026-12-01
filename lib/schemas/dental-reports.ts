/**
 * @file dental-reports.ts
 * @description Domain types and Zod schemas for ISO 3950 / HL7 FHIR-aligned
 * dental and orthodontic clinical reports.
 */

import { z } from "zod"

export const DENTAL_REPORT_SPECIALTIES = ["DENTISTRY", "ORTHODONTICS"] as const

export const DENTAL_REPORT_TYPES = [
  "INITIAL_EXAM",
  "SOAP_SESSION",
  "ORTHODONTIC_REPORT",
  "CLINICAL_JUSTIFICATION",
  "REFERRAL_NOTE",
  "DISCHARGE_SUMMARY",
] as const

export const DENTAL_REPORT_STATUSES = ["DRAFT", "FINALIZED", "AMENDED"] as const

export type DentalReportSpecialty = (typeof DENTAL_REPORT_SPECIALTIES)[number]
export type DentalReportType = (typeof DENTAL_REPORT_TYPES)[number]
export type DentalReportStatus = (typeof DENTAL_REPORT_STATUSES)[number]

const FDI_TOOTH_REGEX = /^(0[0-8]|[1-8][1-8]|99)$/

export const createDentalReportSchema = z.object({
  id: z.string().uuid().optional(),
  dental_record_id: z.string().uuid(),
  odontogram_session_id: z.string().uuid().nullable().optional(),
  appointment_id: z.string().uuid().nullable().optional(),
  patient_id: z.string().uuid(),
  practice_id: z.string().uuid().nullable().optional(),
  country_code: z.string().trim().min(2).max(2).default("AR"),
  regulatory_body: z.string().trim().max(40).nullable().optional(),
  specialty: z.enum(DENTAL_REPORT_SPECIALTIES).default("DENTISTRY"),
  report_type: z.enum(DENTAL_REPORT_TYPES).default("SOAP_SESSION"),
  session_number: z.coerce.number().int().min(1).default(1),
  evaluation_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  report_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),

  // ISO 3950 (FDI) & Diagnostic Codes
  fdi_teeth_involved: z
    .array(
      z
        .string()
        .trim()
        .regex(FDI_TOOTH_REGEX, "Invalid ISO 3950 FDI tooth code")
    )
    .default([]),
  icd10_codes: z.array(z.string().trim().max(16)).default([]),
  snodent_codes: z.array(z.string().trim().max(32)).default([]),

  // Plaintext Clinical Narratives (encrypted with AES-256-GCM before DB persistence)
  chief_complaint: z.string().max(4000).nullable().optional(),
  subjective_notes: z.string().max(8000).nullable().optional(),
  objective_findings: z.string().max(8000).nullable().optional(),
  radiographic_findings: z.string().max(6000).nullable().optional(),
  periodontal_summary: z.string().max(6000).nullable().optional(),
  assessment_diagnosis: z.string().max(6000).nullable().optional(),
  procedures_performed: z.array(z.string().trim().max(500)).default([]),
  treatment_plan: z.string().max(8000).nullable().optional(),
  prescriptions: z.array(z.string().trim().max(500)).default([]),
  clinical_justification: z.string().max(8000).nullable().optional(),
  referral_target_specialty: z.string().trim().max(64).nullable().optional(),
  referral_reason: z.string().max(6000).nullable().optional(),
  prognosis: z.string().max(4000).nullable().optional(),
  recommendations: z.array(z.string().trim().max(500)).default([]),

  // Optional structured clinical snapshots
  orthodontic_snapshot: z.record(z.string(), z.unknown()).optional(),
  odontogram_diff_snapshot: z.record(z.string(), z.unknown()).optional(),
  practice_location: z.string().trim().max(160).nullable().optional(),
  amended_from_report_id: z.string().uuid().nullable().optional(),
  status: z.enum(DENTAL_REPORT_STATUSES).default("DRAFT"),
})

export type CreateDentalReportInput = z.infer<typeof createDentalReportSchema>

export interface DecryptedDentalReport {
  id: string
  report_code: string
  dental_record_id: string
  odontogram_session_id: string | null
  appointment_id: string | null
  patient_id: string
  practitioner_id: string
  practice_id: string | null
  country_code: string
  regulatory_body: string | null
  specialty: DentalReportSpecialty
  report_type: DentalReportType
  session_number: number
  evaluation_date: string
  report_date: string
  patient_age_at_eval: string | null
  fdi_teeth_involved: string[]
  icd10_codes: string[]
  snodent_codes: string[]
  chief_complaint: string | null
  subjective_notes: string | null
  objective_findings: string | null
  radiographic_findings: string | null
  periodontal_summary: string | null
  assessment_diagnosis: string | null
  procedures_performed: string[]
  treatment_plan: string | null
  prescriptions: string[]
  clinical_justification: string | null
  referral_target_specialty: string | null
  referral_reason: string | null
  prognosis: string | null
  recommendations: string[]
  orthodontic_snapshot: Record<string, unknown>
  odontogram_diff_snapshot: Record<string, unknown>
  record_snapshot: Record<string, unknown>
  professional_signature: Record<string, unknown>
  signed_at: string | null
  signature_hash: string | null
  status: DentalReportStatus
  amended_from_report_id: string | null
  created_at: string
  updated_at: string
}
