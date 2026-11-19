/**
 * @file clinical-validation.ts
 * @description Zod validation schemas for clinical records, 
 * specialties, and the formal Venezuelan F.P.V. Psychology Report structure.
 */

import { z } from "zod"

export const userRoleEnum = z.enum([
  "SYSTEM_ADMIN",
  "CLINICAL_DIRECTOR",
  "PSYCHOLOGIST",
  "CLINICAL_ASSISTANT",
  "AUDITOR",
  "CLIENT_VIEWER",
  "ADMIN",
  "HEAD",
  "DIRECTOR",
  "PRACTITIONER",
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
    .min(1, "Código correlativo requerido (ej. INF-2026-0001)")
    .default("INF-2026-0001"),
  general_data: z
    .object({
      birth_date: z.string().optional().default(""),
      age: z.string().optional().default(""),
      schooling: z.string().optional().default(""),
      evaluation_date: z.string().optional().default(""),
      exploration_methods: z.array(z.string()).default([]),
      consultation_reason: z.string().optional().default(""),
      report_date: z.string().optional().default(""),
    })
    .default({
      birth_date: "",
      age: "",
      schooling: "",
      evaluation_date: "",
      exploration_methods: [],
      consultation_reason: "",
      report_date: "",
    }),
  psychological_exploration: z
    .object({
      physical_appearance: z.string().optional().default(""),
      behavior_during_evaluation: z.string().optional().default(""),
      cognitive_and_affective_areas: z.string().optional().default(""),
    })
    .default({
      physical_appearance: "",
      behavior_during_evaluation: "",
      cognitive_and_affective_areas: "",
    }),
  tests_and_results: z
    .object({
      test_summary: z.string().optional().default(""),
    })
    .default({
      test_summary: "",
    }),
  diagnosis: z
    .object({
      primary: z.string().optional().default(""),
      secondary: z.array(z.string()).optional().default([]),
    })
    .default({
      primary: "",
      secondary: [],
    }),
  conclusions_and_suggestions: z
    .object({
      general_conclusion: z.string().optional().default(""),
      recommendations: z.array(z.string()).default([]),
    })
    .default({
      general_conclusion: "",
      recommendations: [],
    }),
  intervention_areas: z
    .object({
      cognitive_academic: z.string().optional().default(""),
      communicative_social: z.string().optional().default(""),
      environment_recommendations: z.string().optional().default(""),
      follow_up: z.string().optional().default(""),
    })
    .default({
      cognitive_academic: "",
      communicative_social: "",
      environment_recommendations: "",
      follow_up: "",
    }),
  practitioner_credentials: z
    .object({
      name: z.string().default("María E. Betancourt"),
      title: z.string().default("Psicóloga U.C.V."),
      fpv_number: z.string().default("7.040"),
      location: z
        .string()
        .default("Consultorio Psicológico Club de Leones, Barinas"),
    })
    .default({
      name: "María E. Betancourt",
      title: "Psicóloga U.C.V.",
      fpv_number: "7.040",
      location: "Consultorio Psicológico Club de Leones, Barinas",
    }),
})

// Esquema base para registro clínico
const baseClinicalRecordSchema = z.object({
  patient_id: z.string().uuid("ID de paciente inválido"),
  practitioner_id: z.string().uuid("ID de especialista inválido").optional(),
  session_number: z.coerce.number().int().positive().default(1),
  service_type: z.string().optional().default("THERAPIES"),
  price: z.coerce.number().min(0).default(0),
  is_paid: z.boolean().default(false),
  partner_id: z.string().uuid().nullable().optional(),
  diagnosis_summary: z
    .string()
    .min(2, "El resumen de diagnóstico es obligatorio"),
  clinical_notes: z
    .string()
    .min(2, "Las notas clínicas detalladas son obligatorias"),
})

// Esquema discriminado por especialidad
export const createClinicalRecordSchema = z.discriminatedUnion("specialty", [
  baseClinicalRecordSchema.extend({
    specialty: z.literal("PSYCHOLOGY"),
    custom_metadata: psychologyMetadataSchema.optional().default(() => ({
      correlative_code: "INF-2026-0001",
      general_data: {
        birth_date: "",
        age: "",
        schooling: "",
        evaluation_date: "",
        exploration_methods: [],
        consultation_reason: "",
        report_date: "",
      },
      psychological_exploration: {
        physical_appearance: "",
        behavior_during_evaluation: "",
        cognitive_and_affective_areas: "",
      },
      tests_and_results: { test_summary: "" },
      diagnosis: { primary: "", secondary: [] },
      conclusions_and_suggestions: {
        general_conclusion: "",
        recommendations: [],
      },
      intervention_areas: {
        cognitive_academic: "",
        communicative_social: "",
        environment_recommendations: "",
        follow_up: "",
      },
      practitioner_credentials: {
        name: "María E. Betancourt",
        title: "Psicóloga U.C.V.",
        fpv_number: "7.040",
        location: "Consultorio Psicológico Club de Leones, Barinas",
      },
    })),
  }),
  baseClinicalRecordSchema.extend({
    specialty: z.literal("DENTISTRY"),
    custom_metadata: z
      .object({
        tooth_number: z.string().optional(),
        procedure_performed: z.string().optional(),
        anesthesia_used: z.string().optional(),
      })
      .optional()
      .default({}),
  }),
  baseClinicalRecordSchema.extend({
    specialty: z.literal("GENERAL_MEDICINE"),
    custom_metadata: z.record(z.string(), z.any()).optional().default({}),
  }),
  baseClinicalRecordSchema.extend({
    specialty: z.literal("PEDIATRICS"),
    custom_metadata: z.record(z.string(), z.any()).optional().default({}),
  }),
  baseClinicalRecordSchema.extend({
    specialty: z.literal("PSYCHIATRY"),
    custom_metadata: z.record(z.string(), z.any()).optional().default({}),
  }),
  baseClinicalRecordSchema.extend({
    specialty: z.literal("NEURODEVELOPMENT"),
    custom_metadata: z.record(z.string(), z.any()).optional().default({}),
  }),
])

export type ClinicalRecordInput = z.infer<typeof createClinicalRecordSchema>
export type PsychologyMetadataInput = z.infer<typeof psychologyMetadataSchema>
