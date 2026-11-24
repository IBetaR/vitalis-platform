/**
 * @file psychology.ts
 * @description Longitudinal Psychology Record (1 active record per patient) and
 * English-modeled F.P.V. (Federación de Psicólogos de Venezuela) report entities.
 * Patient identity (name, birth date, age) is resolved from `public.patients`.
 * Practitioner identity & license are resolved from `profiles` + `practitioner_licenses`.
 */

export type PsychologySpecialty =
  "PSYCHOLOGY" | "NEURODEVELOPMENT" | "PSYCHIATRY"

export type PsychologyRecordStatus =
  "ACTIVE" | "ON_HOLD" | "COMPLETED" | "DISCHARGED"

export type PsychologyReportType =
  | "INITIAL_EVALUATION"
  | "SESSION_REPORT"
  | "THERAPY_PROGRESS"
  | "PSYCHODIAGNOSTIC"
  | "DISCHARGE_SUMMARY"

export type PsychologyReportStatus = "DRAFT" | "FINALIZED" | "AMENDED"

export type ReportCountryCode =
  "VE" | "AR" | "CO" | "BR" | "CL" | "PE" | "UY" | "PY" | "US" | string

export type RegulatoryStandardBody =
  "FPV" | "FEVA" | "COLPSIC" | "CFP" | "APA" | string

export interface CognitiveAffectiveAreas {
  [key: string]: string | undefined
  orientation?: string
  attention?: string
  affect_and_anxiety?: string
  memory?: string
  communication_and_thought?: string
  mood?: string
  language?: string
  sensory_perception?: string
  psychomotricity?: string
}

export interface PsychologyInterventionAreas {
  [key: string]: string | undefined
  /** A) Cognitive and academic area */
  cognitive_academic?: string
  /** B) Communicative / social area */
  communicative_social?: string
  /** C) Family, school, or workplace environment guidelines */
  environmental_guidelines?: string
  /** D) Follow-up and evaluation */
  follow_up_and_goals?: string
}

export interface ProfessionalSignature {
  name?: string
  credential?: string
  license_code?: string
  issuing_body?: string
  location?: string
  country_code?: string
  regulatory_body?: string | null
  signed_at?: string | null
}

export interface PsychologyPatientSummary {
  id: string
  full_name: string
  document_type: string
  document_number: string
  date_of_birth: string | null
  computed_age: string | null
}

export interface PsychologyRecord {
  id: string
  record_code: string
  record_identifier: string
  patient_id: string
  practitioner_id: string
  specialty: PsychologySpecialty
  country_code: ReportCountryCode
  regulatory_body?: RegulatoryStandardBody | null
  motive_of_consultation: string | null
  background_summary: string | null
  education_level: string | null
  occupation: string | null
  therapeutic_approach: string | null
  treatment_plan: string | null
  treatment_goals: string[]
  current_diagnosis: string | null
  secondary_diagnoses: string[]
  status: PsychologyRecordStatus
  metadata: Record<string, unknown>
  created_at: string
  updated_at: string
  deleted_at?: string | null
  deleted_by?: string | null
}

export interface PsychologyReport {
  id: string
  report_code: string
  psychology_record_id: string
  appointment_id?: string | null
  patient_id: string
  practitioner_id: string
  practitioner_license_id?: string | null
  country_code: ReportCountryCode
  regulatory_body?: RegulatoryStandardBody | null
  session_number: number
  report_type: PsychologyReportType
  evaluation_date: string
  evaluation_period?: string | null
  report_date: string
  patient_age_at_eval?: string | null
  education_level?: string | null
  motive_of_consultation?: string | null
  exploration_methods: string[]
  physical_appearance?: string | null
  behavior_during_evaluation?: string | null
  cognitive_affective_areas: CognitiveAffectiveAreas
  applied_tests: string[]
  tests_summary?: string | null
  primary_diagnosis?: string | null
  secondary_diagnoses: string[]
  general_conclusion?: string | null
  recommendations: string[]
  intervention_areas: PsychologyInterventionAreas
  professional_signature: ProfessionalSignature
  record_snapshot: Record<string, unknown>
  signed_at?: string | null
  signature_hash?: string | null
  status: PsychologyReportStatus
  created_at: string
  updated_at: string
  patient?: PsychologyPatientSummary
}

export interface PsychologyWorkspaceData {
  patient: PsychologyPatientSummary
  record: PsychologyRecord | null
  reports: PsychologyReport[]
  nextSessionNumber: number
}
