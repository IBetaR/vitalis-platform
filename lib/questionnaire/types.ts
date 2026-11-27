/**
 * @file types.ts
 * @description Domain contracts and Zod validation schemas for Vitalis Platform's
 * schema-driven Universal Questionnaire, Feedback, Complaints & FAQ Triage Engine.
 */

import { z } from "zod"

export const QUESTIONNAIRE_PURPOSES = [
  "SATISFACTION",
  "DOUBT_INQUIRY",
  "SERVICE_REQUEST",
  "RECOMMENDATION",
  "COMPLAINT",
  "FAQ_TRIAGE",
] as const

export type QuestionnairePurpose = (typeof QUESTIONNAIRE_PURPOSES)[number]

export const QUESTIONNAIRE_TRIAGE_STATUSES = [
  "NEW",
  "REVIEWED",
  "ESCALATED",
  "RESOLVED",
  "ARCHIVED",
] as const

export type QuestionnaireTriageStatus =
  (typeof QUESTIONNAIRE_TRIAGE_STATUSES)[number]

export type QuestionKind = "single" | "multiple" | "freeform" | "hybrid"

export interface QuestionChoiceDef {
  id: string
  value: string
  label: string
  description?: string
  shortcut?: string
  /** Optional 0–100 weight used for CSAT/satisfaction scoring */
  scoreWeight?: number
  /** Instant self-service answer rendered on completion for FAQ_TRIAGE */
  faqAnswer?: string
  /** Forces triage_status = 'ESCALATED' when selected */
  escalate?: boolean
}

export interface QuestionConditionDef {
  dependsOnQuestionName: string
  operator: "equals" | "includes" | "not_equals"
  value: string
}

export interface QuestionItemDef {
  id: string
  name: string
  kind: QuestionKind
  title: string
  description?: string
  required?: boolean
  skipLabel?: string
  choices?: QuestionChoiceDef[]
  input?: {
    label: string
    placeholder?: string
    maxLength?: number
    /** When true, value is encrypted with AES-256-GCM in sensitive_notes_encrypted */
    isSensitive?: boolean
  }
  condition?: QuestionConditionDef
}

export interface QuestionnaireDefinition {
  id: string
  projectKey: string
  slug: string
  purpose: QuestionnairePurpose
  locale: "es" | "en"
  title: string
  subtitle?: string
  submitLabel: string
  collectContact?: {
    enabled: boolean
    requireEmail?: boolean
    showWhatsapp?: boolean
  }
  privacyNotice?: string
  items: QuestionItemDef[]
}

export interface QuestionnaireTemplateRecord {
  id: string
  project_key: string
  slug: string
  purpose: QuestionnairePurpose
  locale: "es" | "en"
  title: string
  subtitle: string | null
  definition: QuestionnaireDefinition
  is_published: boolean
  allow_anonymous: boolean
  created_by: string | null
  created_at: string
  updated_at: string
  /** Marks built-in code presets not yet customized in DB */
  isPresetOnly?: boolean
}

export interface QuestionnaireResponseRecord {
  id: string
  template_id: string | null
  project_key: string
  template_slug: string
  purpose: QuestionnairePurpose
  locale: "es" | "en"
  respondent_user_id: string | null
  respondent_name: string | null
  respondent_email: string | null
  respondent_whatsapp: string | null
  entity_type: string | null
  entity_id: string | null
  assigned_practitioner_id: string | null
  answers: Record<string, string | string[]>
  /** Decrypted server-side only for authorized staff */
  sensitive_notes: string | null
  skipped_question_ids: string[]
  computed_score: number | null
  country_code: string | null
  client_timezone: string | null
  route_path: string | null
  triage_status: QuestionnaireTriageStatus
  /** Decrypted server-side only for authorized staff */
  internal_notes: string | null
  reviewed_by: string | null
  reviewed_at: string | null
  created_at: string
  updated_at: string
}

export const submitQuestionnaireSchema = z.object({
  templateId: z.string().uuid().optional(),
  projectKey: z.string().min(2).max(64).default("vitalis"),
  templateSlug: z.string().min(2).max(120),
  purpose: z.enum(QUESTIONNAIRE_PURPOSES),
  locale: z.enum(["es", "en"]),
  answers: z.record(
    z.string(),
    z.union([z.string().max(1500), z.array(z.string().max(200))])
  ),
  sensitiveNotes: z.string().max(2000).optional(),
  skippedQuestionIds: z.array(z.string().max(120)).default([]),
  computedScore: z.number().min(0).max(100).optional(),
  shouldEscalate: z.boolean().optional(),
  respondentName: z.string().max(160).optional(),
  respondentEmail: z.string().email().max(200).optional().or(z.literal("")),
  respondentWhatsapp: z.string().max(40).optional(),
  context: z
    .object({
      countryCode: z.string().max(12).optional(),
      clientTimezone: z.string().max(80).optional(),
      routePath: z.string().max(255).optional(),
      entityType: z.string().max(40).optional(),
      entityId: z.string().uuid().optional(),
      assignedPractitionerId: z.string().uuid().optional(),
    })
    .default({}),
})

export type SubmitQuestionnaireInput = z.infer<typeof submitQuestionnaireSchema>

export const updateQuestionnaireTriageSchema = z.object({
  responseId: z.string().uuid(),
  triageStatus: z.enum(QUESTIONNAIRE_TRIAGE_STATUSES),
  internalNotes: z.string().max(2000).optional(),
})

export const upsertQuestionnaireTemplateSchema = z.object({
  id: z.string().uuid().optional(),
  projectKey: z.string().min(2).max(64).default("vitalis"),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .regex(/^[a-z0-9-]+$/),
  purpose: z.enum(QUESTIONNAIRE_PURPOSES),
  locale: z.enum(["es", "en"]),
  title: z.string().trim().min(3).max(180),
  subtitle: z.string().trim().max(400).nullable().optional(),
  isPublished: z.boolean().default(true),
  allowAnonymous: z.boolean().default(false),
  definitionJson: z.string().min(2),
})
