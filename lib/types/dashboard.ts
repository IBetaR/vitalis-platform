/**
 * @file dashboard.ts
 * @description Global TypeScript definitions and Enums for Vitalis Platform.
 */

export enum Specialty {
  PSYCHOLOGY = "PSYCHOLOGY",
  GENERAL_PRACTICE = "GENERAL_PRACTICE",
  ODONTOLOGY = "ODONTOLOGY",
  PEDIATRICS = "PEDIATRICS",
  PSYCHIATRY = "PSYCHIATRY",
}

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
  session: number
  status: string
  date: string
  diagnosis?: string
  clinical_notes?: string
  metadata?:
    | PsychologyReportMetadata
    | GeneralOrOdontologyMetadata
    | Record<string, unknown>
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
  emergency_contact_name?: string
  emergency_contact_phone?: string
  emergency_contact_relation?: string
  specialty: Specialty | string
  status: string
  user_id?: string | null
  created_at: string
  practitioner_ids?: string[] // Opcional para la asignación múltiple desde formularios de Admin
}

export interface DashboardData {
  financial_summary: FinancialSummary
  kpis: KpiItem[]
  recent_records: ClinicalRecordItem[]
  patients: PatientItem[]
}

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
