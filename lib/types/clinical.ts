/**
 * @file clinical.ts
 * @description Clinical records, specialized service metadata, pricing, and report definitions.
 */

import { Specialty } from "./patient"

export type ServiceType =
  | "ADVISORY"
  | "MENTORSHIP"
  | "THERAPIES"
  | "RECRUITMENT_HR"
  | "APPOINTMENT"
  | "CLINICAL_REPORT"

export interface PsychologyReportMetadata {
  report_code: string
  patient_birth_date: string
  patient_age: string
  education_level: string
  evaluation_date: string
  exploration_methods: string[]
  motive_of_consultation: string
  physical_appearance: string
  behavior_during_evaluation: string
  cognitive_affective_areas: {
    orientation: string
    mood: string
    memory: string
    language: string
    sensory_perception: string
    psychomotricity: string
  }
  tests_summary: string
  primary_diagnosis: string
  secondary_diagnoses?: string[]
  general_conclusion: string
  recommendations: string[]
  intervention_areas: {
    cognitive_academic: string
    communicative_social: string
    environmental_guidelines: string
    follow_up_and_goals: string
  }
  professional_signature: {
    name: string
    credential: string
    location: string
  }
}

export interface GeneralOrOdontologyMetadata {
  chief_complaint?: string
  vital_signs_or_procedures?: string
  treatment_plan?: string
  tooth_number?: string | number
  procedure_type?: string
}

export interface ClinicalRecordItem {
  id: string
  patient_id?: string
  patient: string
  specialty: Specialty | string // e.g. PSYCHOLOGY
  service_type: ServiceType | string // e.g. THERAPIES or CLINICAL_REPORT
  session: number
  status: string
  date: string
  diagnosis?: string
  clinical_notes?: string
  price?: number
  is_paid?: boolean
  partner_id?: string | null
  metadata?: Record<string, unknown>
}

export interface ClinicalRecord {
  id: string
  patient_id: string
  practitioner_id?: string
  specialty: Specialty | ServiceType | string
  session_number: number
  diagnosis_summary: string
  clinical_notes: string
  custom_metadata: Record<string, unknown>
  price: number
  is_paid: boolean
  partner_id?: string | null
  created_at: string
  updated_at: string
}
