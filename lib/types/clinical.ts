/**
 * @file clinical.ts
 * @description Comprehensive clinical records, specialized service metadata,
 *  pricing, currency, and report definitions across all medical and consulting specialties,
 *  incorporating the F.P.V. Psychology Report structure.
 */

import { Specialty } from "./patient"
import type { PaymentMethodType } from "./financial"

export type CurrencyCode = "USD" | "USDT" | "VES" | "ARS" | "COP" | "USDC"

export type ServiceType =
  | "ADVISORY"
  | "MENTORSHIP"
  | "THERAPIES"
  | "RECRUITMENT_HR"
  | "APPOINTMENT"
  | "CLINICAL_REPORT"
  | "DENTAL_PROCEDURE"
  | "ORTHODONTIC_TREATMENT"

export interface PsychologyReportMetadata {
  report_code?: string // e.g. INF-2026-0001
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
  intervention_areas?: {
    cognitive_academic?: string
    communicative_social?: string
    environmental_guidelines?: string
    follow_up_and_goals?: string
  }
  professional_signature?: {
    name?: string
    credential?: string
    location?: string
  }
}

export interface GeneralPracticeMetadata {
  chief_complaint?: string
  vital_signs?: {
    blood_pressure?: string
    heart_rate?: string
    temperature?: string
    weight?: string
    height?: string
    oxygen_saturation?: string
  }
  physical_examination?: string
  diagnosis?: string
  prescriptions?: Array<{
    medication: string
    dosage: string
    frequency: string
    duration: string
  }>
  lab_orders?: string[]
  follow_up_instructions?: string
  professional_signature?: {
    name?: string
    credential?: string
    location?: string
  }
}

export interface OdontologyMetadata {
  chief_complaint?: string
  tooth_number?: string | number // e.g. "18" or "FDI 36"
  surface?: string // e.g. "Mesial, Occlusal"
  procedure_type?: string // e.g. "Endodontics", "Prophylaxis", "Extraction"
  materials_used?: string[]
  clinical_findings?: string
  radiographic_notes?: string
  post_op_instructions?: string
  professional_signature?: {
    name?: string
    credential?: string
    location?: string
  }
}

export interface PediatricsMetadata {
  growth_metrics?: {
    weight_kg?: number
    height_cm?: number
    head_circumference_cm?: number
    percentile?: string
  }
  developmental_milestones?: string
  vaccination_status?: string
  feeding_and_nutrition?: string
  parental_guidance?: string
  primary_diagnosis?: string
  recommendations?: string[]
  professional_signature?: {
    name?: string
    credential?: string
    location?: string
  }
}

export interface PsychiatryMetadata {
  psychiatric_history?: string
  mental_status_examination?: {
    appearance_attitude?: string
    mood_affect?: string
    thought_process?: string
    perceptual_disturbances?: string
    cognition?: string
    insight_judgment?: string
  }
  pharmacotherapy?: Array<{
    drug_name: string
    dosage: string
    route: string
    frequency: string
    start_date: string
  }>
  risk_assessment?: {
    suicidal_ideation: boolean
    homicidal_ideation: boolean
    notes?: string
  }
  diagnosis_dsm5?: string
  treatment_plan?: string
  professional_signature?: {
    name?: string
    credential?: string
    location?: string
  }
}

export interface CorporateOrConsultancyMetadata {
  project_title?: string
  service_scope?: string
  assessment_type?: string // e.g. "Assessment Center", "Job Profiling", "Executive Coaching"
  competency_evaluations?: Array<{
    competency: string
    score: number // e.g. 1-5
    observation: string
  }>
  key_findings?: string
  strategic_recommendations?: string[]
  kpis_or_metrics?: Record<string, string | number>
  professional_signature?: {
    name?: string
    credential?: string
    location?: string
  }
}

export interface ClinicalRecordItem {
  id: string
  patient_id?: string
  patient?: string
  specialty: Specialty | string
  service_type?: ServiceType | string
  session_number?: number
  session?: number
  status: string
  date: string
  diagnosis?: string
  diagnosis_summary?: string
  clinical_notes?: string
  price?: number
  currency?: CurrencyCode | string
  is_paid?: boolean
  payment_method?: PaymentMethodType | null
  partner_id?: string | null
  metadata?:
    | Record<string, unknown>
    | PsychologyReportMetadata
    | GeneralPracticeMetadata
    | OdontologyMetadata
    | PediatricsMetadata
    | CorporateOrConsultancyMetadata
  custom_metadata?:
    | Record<string, unknown>
    | PsychologyReportMetadata
    | GeneralPracticeMetadata
    | OdontologyMetadata
    | PediatricsMetadata
    | CorporateOrConsultancyMetadata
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
  currency: CurrencyCode | string
  is_paid: boolean
  payment_method?: PaymentMethodType | null
  partner_id?: string | null
  created_at: string
  updated_at: string
}
