import { z } from "zod"

export const userRoleEnum = z.enum([
  "SYSTEM_ADMIN",
  "CLINICAL_DIRECTOR",
  "PSYCHOLOGIST",
  "CLINICAL_ASSISTANT",
  "AUDITOR",
  "CLIENT_VIEWER",
])

export const specialtyEnum = z.enum([
  "PSYCHOLOGY",
  "PSYCHIATRY",
  "DENTISTRY",
  "GENERAL_MEDICINE",
  "NEURODEVELOPMENT",
  "PEDIATRICS",
])

// Esquema específico para Informe Psicológico Formal (Venezuela / FPV)
export const psychologyMetadataSchema = z.object({
  correlative_code: z
    .string()
    .min(1, "Código correlativo requerido (ej. INF-2026-0001)"),
  general_data: z.object({
    birth_date: z.string(),
    age: z.string(),
    schooling: z.string(),
    evaluation_date: z.string(),
    exploration_methods: z.array(z.string()),
    consultation_reason: z.string(),
    report_date: z.string(),
  }),
  psychological_exploration: z.object({
    physical_appearance: z.string(),
    behavior_during_evaluation: z.string(),
    cognitive_and_affective_areas: z.string(),
  }),
  tests_and_results: z.object({
    test_summary: z.string(),
  }),
  diagnosis: z.object({
    primary: z.string(),
    secondary: z.array(z.string()).optional(),
  }),
  conclusions_and_suggestions: z.object({
    general_conclusion: z.string(),
    recommendations: z.array(z.string()),
  }),
  intervention_areas: z.object({
    cognitive_academic: z.string(),
    communicative_social: z.string(),
    environment_recommendations: z.string(),
    follow_up: z.string(),
  }),
  practitioner_credentials: z.object({
    name: z.string().default("María E. Betancourt"),
    title: z.string().default("Psicóloga U.C.V."),
    fpv_number: z.string().default("7.040"),
    location: z
      .string()
      .default("Consultorio Psicológico Club de Leones, Barinas"),
  }),
})

// Esquema base para registro clínico
const baseClinicalRecordSchema = z.object({
  patient_id: z.uuid("ID de paciente inválido"),
  practitioner_id: z.uuid("ID de especialista inválido").optional(),
  session_number: z.number().int().positive().default(1),
  diagnosis_summary: z
    .string()
    .min(5, "El resumen de diagnóstico es obligatorio"),
  clinical_notes: z
    .string()
    .min(10, "Las notas clínicas detalladas son obligatorias"),
})

// Esquema discriminado por especialidad
export const createClinicalRecordSchema = z.discriminatedUnion("specialty", [
  baseClinicalRecordSchema.extend({
    specialty: z.literal("PSYCHOLOGY"),
    custom_metadata: psychologyMetadataSchema,
  }),
  baseClinicalRecordSchema.extend({
    specialty: z.literal("DENTISTRY"),
    custom_metadata: z.object({
      tooth_number: z.string(),
      procedure_performed: z.string(),
      anesthesia_used: z.string().optional(),
    }),
  }),
  baseClinicalRecordSchema.extend({
    specialty: z.literal("GENERAL_MEDICINE"),
    custom_metadata: z.record(z.string(), z.any()),
  }),
])

export type ClinicalRecordInput = z.infer<typeof createClinicalRecordSchema>
export type PsychologyMetadataInput = z.infer<typeof psychologyMetadataSchema>
