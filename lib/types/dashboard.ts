/**
 * @file dashboard.ts
 * @description Schema-aligned TypeScript DTOs and detailed clinical models for Vitalis Platform,
 * covering patients, appointments, clinical_records, dental_records, and multi-currency financials.
 */

import type { CurrencyCode, ServiceType } from "./clinical"
import type { PaymentMethodType, PaymentStatus } from "./financial"
import type { PatientItem, Specialty } from "./patient"

export interface DashboardPatientSummary {
  id: string
  full_name: string
  document_type?: string | null
  document_number?: string | null
  specialty?: Specialty | string | null
  status?: string | null
  partner_id?: string | null
  affiliation_code?: string | null
  has_dental_record?: boolean
  created_at?: string | null
  updated_at?: string | null
  last_session?: string | null
}

export interface DashboardClinicalRecordSummary {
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
  price?: number
  currency?: CurrencyCode | string
  is_paid?: boolean
  payment_method?: PaymentMethodType | null
  partner_id?: string | null
  appointment_id?: string | null
}

export interface DashboardDentalRecordSummary {
  id: string
  record_code: string
  patient_id: string
  patient: string
  specialty: "DENTISTRY" | "ORTHODONTICS" | string
  status: "ACTIVE" | "ON_HOLD" | "COMPLETED" | "ABANDONED" | string
  updated_at: string
}

export interface DashboardAppointmentSummary {
  id: string
  patient_id: string
  patient: string
  service_type: ServiceType | string
  status: string
  scheduled_at: string
  price: number
  currency: CurrencyCode | string
  is_paid: boolean
  partner_id?: string | null
  dental_record_id?: string | null
  focus_teeth?: number[]
}

export interface CurrencyBalanceSummary {
  currency: CurrencyCode | string
  balance_amount: number
  monthly_paid_income: number
  monthly_pending_amount: number
}

export interface FinancialSummary {
  total_balance: number
  monthly_income: number
  monthly_expenses: number
  pending_receivables?: number
  currency: CurrencyCode | string
  balances_by_currency?: CurrencyBalanceSummary[]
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

export interface ClinicalRecordItem extends DashboardClinicalRecordSummary {
  clinical_notes?: string
  payment_status?: PaymentStatus
  payment_reference?: string | null
  external_gateway_id?: string | null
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
  recent_records: DashboardClinicalRecordSummary[]
  dental_records?: DashboardDentalRecordSummary[]
  upcoming_appointments?: DashboardAppointmentSummary[]
  patients: DashboardPatientSummary[]
  full_patients?: PatientItem[]
}
