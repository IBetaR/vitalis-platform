/**
 * @file dashboard.ts
 * @description Global TypeScript definitions and Enums for Vitalis Platform,
 * integrating enterprise B2B partner billing, dual-column metadata support,
 * currency codes, payment methods, and specialized service types.
 */

import { CurrencyCode, ServiceType } from "./clinical"
import type { PaymentMethodType } from "./financial"
import { PatientItem, Specialty } from "./patient"

export interface FinancialSummary {
  total_balance: number
  monthly_income: number
  monthly_expenses: number
  currency: CurrencyCode | string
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
  report_code?: string
  correlative_code?: string
  patient_birth_date?: string
  patient_age?: string
  education_level?: string
  evaluation_date?: string
  exploration_methods?: string[] | string
  motive_of_consultation?: string
  physical_appearance?: string
  behavior_during_evaluation?: string
  cognitive_affective_areas?:
    | {
        orientation?: string
        mood?: string
        memory?: string
        language?: string
        sensory_perception?: string
        psychomotricity?: string
      }
    | string
  tests_summary?: string
  primary_diagnosis?: string
  secondary_diagnoses?: string[]
  general_conclusion?: string
  recommendations?: string[]
  general_data?: {
    age?: string
    schooling?: string
    birth_date?: string
    report_date?: string
    evaluation_date?: string
    consultation_reason?: string
    exploration_methods?: string[] | string
  }
  psychological_exploration?: {
    physical_appearance?: string
    behavior_during_evaluation?: string
    cognitive_and_affective_areas?: string
  }
  tests_and_results?: {
    test_summary?: string
  }
  diagnosis?: {
    primary?: string
    secondary?: string[]
  }
  conclusions_and_suggestions?: {
    recommendations?: string[]
    general_conclusion?: string
  }
  intervention_areas?: {
    cognitive_academic?: string
    communicative_social?: string
    environmental_guidelines?: string
    environment_recommendations?: string
    follow_up_and_goals?: string
    follow_up?: string
  }
  practitioner_credentials?: {
    name?: string
    title?: string
    fpv_number?: string
    location?: string
  }
  professional_signature?: {
    name?: string
    credential?: string
    location?: string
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
  session_number?: number
  status: string
  date: string
  diagnosis?: string
  diagnosis_summary?: string
  clinical_notes?: string
  price?: number
  currency?: CurrencyCode | string
  is_paid?: boolean
  payment_method?: PaymentMethodType | null
  payment_reference?: string | null
  external_gateway_id?: string | null
  partner_id?: string | null
  metadata?:
    | PsychologyReportMetadata
    | GeneralOrOdontologyMetadata
    | Record<string, unknown>
  custom_metadata?:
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
