/**
 * @file dashboard.ts
 * @description Global TypeScript definitions and Enums for Vitalis Platform, integrating enterprise B2B partner billing and specialized service types.
 */

import { ServiceType } from "./clinical"
import { PatientItem, Specialty } from "./patient"

export interface FinancialSummary {
  total_balance: number
  monthly_income: number
  monthly_expenses: number
  currency: string
}

export interface KpiItem {
  label: string
  value: string
  change: string
}

/**
 * Psychological Report Metadata (Strict adherence to institutional template U.C.V.-F.P.V.)
 */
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
  specialty: Specialty | string
  service_type?: ServiceType | string
  session: number
  status: string
  date: string
  diagnosis?: string
  clinical_notes?: string
  price?: number
  is_paid?: boolean
  partner_id?: string | null
  metadata?:
    | PsychologyReportMetadata
    | GeneralOrOdontologyMetadata
    | Record<string, unknown>
}

export interface DashboardData {
  financial_summary: FinancialSummary
  kpis: KpiItem[]
  recent_records: ClinicalRecordItem[]
  patients: PatientItem[]
}
