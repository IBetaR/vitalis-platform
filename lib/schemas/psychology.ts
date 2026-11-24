/**
 * @file psychology.ts
 * @description Zod schemas for upserting a patient's single longitudinal psychology record
 * and generating F.P.V.-structured session/evaluation reports.
 */

import { z } from "zod"

export const PSYCHOLOGY_SPECIALTIES = [
  "PSYCHOLOGY",
  "NEURODEVELOPMENT",
  "PSYCHIATRY",
] as const

export const PSYCHOLOGY_RECORD_STATUSES = [
  "ACTIVE",
  "ON_HOLD",
  "COMPLETED",
  "DISCHARGED",
] as const

export const PSYCHOLOGY_REPORT_TYPES = [
  "INITIAL_EVALUATION",
  "SESSION_REPORT",
  "THERAPY_PROGRESS",
  "PSYCHODIAGNOSTIC",
  "DISCHARGE_SUMMARY",
] as const

export const PSYCHOLOGY_REPORT_STATUSES = [
  "DRAFT",
  "FINALIZED",
  "AMENDED",
] as const

export const REPORT_COUNTRY_CODES = [
  "VE",
  "AR",
  "CO",
  "BR",
  "CL",
  "PE",
  "UY",
  "PY",
  "US",
] as const

export const cognitiveAffectiveAreasSchema = z.object({
  orientation: z.string().trim().optional(),
  attention: z.string().trim().optional(),
  affect_and_anxiety: z.string().trim().optional(),
  memory: z.string().trim().optional(),
  communication_and_thought: z.string().trim().optional(),
  mood: z.string().trim().optional(),
  language: z.string().trim().optional(),
  sensory_perception: z.string().trim().optional(),
  psychomotricity: z.string().trim().optional(),
})

export const psychologyInterventionAreasSchema = z.object({
  cognitive_academic: z.string().trim().optional(),
  communicative_social: z.string().trim().optional(),
  environmental_guidelines: z.string().trim().optional(),
  follow_up_and_goals: z.string().trim().optional(),
})

const countryCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .length(2, "Country code must be a 2-letter ISO code")
  .default("VE")

const regulatoryBodySchema = z.string().trim().max(64).nullable().optional()

export const upsertPsychologyRecordSchema = z.object({
  id: z.uuid().optional(),
  patient_id: z.uuid("Valid patient ID is required"),
  specialty: z.enum(PSYCHOLOGY_SPECIALTIES).default("PSYCHOLOGY"),
  country_code: countryCodeSchema,
  regulatory_body: regulatoryBodySchema,
  motive_of_consultation: z.string().trim().nullable().optional(),
  background_summary: z.string().trim().nullable().optional(),
  education_level: z.string().trim().max(120).nullable().optional(),
  occupation: z.string().trim().max(120).nullable().optional(),
  therapeutic_approach: z.string().trim().max(120).nullable().optional(),
  treatment_plan: z.string().trim().nullable().optional(),
  treatment_goals: z.array(z.string().trim().min(1)).default([]),
  current_diagnosis: z.string().trim().nullable().optional(),
  secondary_diagnoses: z.array(z.string().trim().min(1)).default([]),
  status: z.enum(PSYCHOLOGY_RECORD_STATUSES).default("ACTIVE"),
  metadata: z.record(z.string(), z.unknown()).default({}),
})

export const createPsychologyReportSchema = z.object({
  id: z.uuid().optional(),
  psychology_record_id: z.uuid("Valid psychology record ID is required"),
  appointment_id: z.uuid().nullable().optional(),
  patient_id: z.uuid("Valid patient ID is required"),
  country_code: countryCodeSchema,
  regulatory_body: regulatoryBodySchema,
  session_number: z.coerce.number().int().min(1).default(1),
  report_type: z.enum(PSYCHOLOGY_REPORT_TYPES).default("SESSION_REPORT"),
  evaluation_date: z.string().min(1, "Evaluation date is required"),
  evaluation_period: z.string().trim().max(120).nullable().optional(),
  report_date: z.string().min(1, "Report date is required"),
  education_level: z.string().trim().max(120).nullable().optional(),
  motive_of_consultation: z.string().trim().nullable().optional(),
  exploration_methods: z.array(z.string().trim().min(1)).default([]),
  physical_appearance: z.string().trim().nullable().optional(),
  behavior_during_evaluation: z.string().trim().nullable().optional(),
  cognitive_affective_areas: cognitiveAffectiveAreasSchema.default({}),
  applied_tests: z.array(z.string().trim().min(1)).default([]),
  tests_summary: z.string().trim().nullable().optional(),
  primary_diagnosis: z.string().trim().nullable().optional(),
  secondary_diagnoses: z.array(z.string().trim().min(1)).default([]),
  general_conclusion: z.string().trim().nullable().optional(),
  recommendations: z.array(z.string().trim().min(1)).default([]),
  intervention_areas: psychologyInterventionAreasSchema.default({}),
  practice_location: z.string().trim().max(180).optional(),
  status: z.enum(PSYCHOLOGY_REPORT_STATUSES).default("FINALIZED"),
})

export type UpsertPsychologyRecordInput = z.input<
  typeof upsertPsychologyRecordSchema
>
export type CreatePsychologyReportInput = z.input<
  typeof createPsychologyReportSchema
>
