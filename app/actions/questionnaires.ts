"use server"

/**
 * @file questionnaires.ts
 * @description Authenticated Server Actions for submitting questionnaires,
 * triaging responses, and managing CMS templates in Vitalis Platform.
 * Enforces Zod validation, RBAC scoping, AES-256-GCM encryption for sensitive
 * notes, immutable audit logs, and Zero-PHI notification dispatch.
 */

import { revalidatePath } from "next/cache"
import { getTranslations } from "next-intl/server"
import {
  AUDIT_ACTIONS,
  logAuditEvent,
  requireActiveActor,
} from "@/lib/auth/server-guard"
import { hasExecutiveClinicalAccess } from "@/lib/auth/permissions"
import { dispatchDomainEvent } from "@/lib/notifications/dispatch"
import { awardPatientEngagementPoints } from "@/app/actions/loyalty"
import {
  buildQuestionnaireRewardDedupeKey,
  resolveQuestionnaireEngagementPoints,
} from "@/lib/loyalty/engine"
import type { PatientLoyaltyTier } from "@/lib/loyalty/types"
import {
  decryptNullableClinicalData,
  encryptNullableClinicalData,
} from "@/lib/security/encryption"
import {
  LOW_CSAT_ESCALATION_THRESHOLD,
} from "@/lib/questionnaire/scoring"
import {
  DEFAULT_PROJECT_KEY,
  mergeTemplatesWithPresets,
} from "@/lib/questionnaire/registry"
import {
  submitQuestionnaireSchema,
  updateQuestionnaireTriageSchema,
  upsertQuestionnaireTemplateSchema,
  type QuestionnaireDefinition,
  type QuestionnairePurpose,
  type QuestionnaireResponseRecord,
  type QuestionnaireTemplateRecord,
  type QuestionnaireTriageStatus,
  type SubmitQuestionnaireInput,
} from "@/lib/questionnaire/types"

export interface QuestionnaireActionResult<T = unknown> {
  success: boolean
  data?: T
  error?: string
  migrationPending?: boolean
}

function isMissingQuestionnaireTable(errorMessage?: string | null): boolean {
  if (!errorMessage) return false
  return /relation.*questionnaire_|does not exist|schema cache/i.test(
    errorMessage
  )
}

async function resolveGovernanceRecipients(
  supabase: Awaited<ReturnType<typeof requireActiveActor>>["supabase"]
): Promise<string[]> {
  try {
    const { data } = await supabase
      .from("profiles")
      .select("id")
      .eq("is_active", true)
      .or("role.in.(SYSTEM_ADMIN,CLINICAL_DIRECTOR),is_department_head.eq.true")
      .limit(25)
    return (data ?? []).map((row) => row.id)
  } catch {
    return []
  }
}

export async function submitQuestionnaireResponseAction(
  rawInput: SubmitQuestionnaireInput
): Promise<{
  ok: boolean
  error?: string
  referenceId?: string
  migrationPending?: boolean
  rewardEarned?: {
    pointsAdded: number
    totalPoints: number
    newTier: PatientLoyaltyTier
    voucherCode: string | null
    discountValue: number | null
  }
}> {
  const t = await getTranslations("Questionnaires")
  const parsed = submitQuestionnaireSchema.safeParse(rawInput)
  if (!parsed.success) {
    return { ok: false, error: t("errors.invalidPayload") }
  }

  const { supabase, actor } = await requireActiveActor()
  const input = parsed.data

  const isLowCsat =
    input.purpose === "SATISFACTION" &&
    typeof input.computedScore === "number" &&
    input.computedScore < LOW_CSAT_ESCALATION_THRESHOLD

  const shouldEscalate =
    Boolean(input.shouldEscalate) || input.purpose === "COMPLAINT" || isLowCsat

  const triageStatus: QuestionnaireTriageStatus = shouldEscalate
    ? "ESCALATED"
    : "NEW"

  let encryptedNotes: string | null = null
  try {
    encryptedNotes = encryptNullableClinicalData(input.sensitiveNotes)
  } catch (err) {
    console.warn("[questionnaires] Encryption unavailable; skipping sensitive notes:", err)
  }

  const { data: inserted, error } = await supabase
    .from("questionnaire_responses")
    .insert({
      template_id: input.templateId ?? null,
      project_key: input.projectKey || DEFAULT_PROJECT_KEY,
      template_slug: input.templateSlug,
      purpose: input.purpose,
      locale: input.locale,
      respondent_user_id: actor.id,
      respondent_name: input.respondentName?.trim() || actor.full_name,
      respondent_email: input.respondentEmail?.trim() || actor.email || null,
      respondent_whatsapp: input.respondentWhatsapp?.trim() || null,
      entity_type: input.context.entityType ?? null,
      entity_id: input.context.entityId ?? null,
      assigned_practitioner_id: input.context.assignedPractitionerId ?? null,
      answers: input.answers,
      sensitive_notes_encrypted: encryptedNotes,
      skipped_question_ids: input.skippedQuestionIds,
      computed_score: input.computedScore ?? null,
      country_code: input.context.countryCode ?? null,
      client_timezone: input.context.clientTimezone ?? null,
      route_path: input.context.routePath ?? null,
      triage_status: triageStatus,
    })
    .select("id")
    .single()

  if (error || !inserted) {
    if (isMissingQuestionnaireTable(error?.message)) {
      return {
        ok: true,
        migrationPending: true,
        referenceId: "pending-migration",
      }
    }
    return { ok: false, error: t("errors.persistFailed") }
  }

  await logAuditEvent(
    supabase,
    {
      actionType: AUDIT_ACTIONS.SUBMIT_QUESTIONNAIRE,
      targetTable: "questionnaire_responses",
      targetRecordId: inserted.id,
      ipAddress: actor.ip_address,
      metadata: {
        event: "SUBMIT_QUESTIONNAIRE",
        projectKey: input.projectKey,
        templateSlug: input.templateSlug,
        purpose: input.purpose,
        triageStatus,
        computedScore: input.computedScore ?? null,
      },
    },
    actor.ip_address
  )

  // Non-blocking Zero-PHI notification dispatch (Phase 1 Realtime + Phase 2-4 Outbox ready)
  const referenceCode = inserted.id.slice(0, 8).toUpperCase()
  const governanceIds = await resolveGovernanceRecipients(supabase)
  const assignedPractitionerId = input.context.assignedPractitionerId ?? null

  if (shouldEscalate) {
    await dispatchDomainEvent({
      supabase,
      eventType: isLowCsat ? "QUESTIONNAIRE_LOW_CSAT" : "QUESTIONNAIRE_ESCALATED",
      severity: input.purpose === "COMPLAINT" ? "CRITICAL" : "WARNING",
      recipientUserIds: [...governanceIds, assignedPractitionerId],
      actorUserId: actor.id,
      params: isLowCsat
        ? {
            scoreLabel: `${input.computedScore}/100`,
            templateSlug: input.templateSlug,
            referenceCode,
          }
        : {
            purpose: input.purpose,
            scoreLabel:
              typeof input.computedScore === "number"
                ? `${input.computedScore}/100`
                : "N/A",
            referenceCode,
          },
      actionUrl: `/dashboard/questionnaires?response=${inserted.id}`,
      referenceTable: "questionnaire_responses",
      referenceId: inserted.id,
      dedupeKey: `questionnaire:escalated:${inserted.id}`,
    })
  } else if (input.purpose !== "FAQ_TRIAGE") {
    await dispatchDomainEvent({
      supabase,
      eventType: "QUESTIONNAIRE_SUBMITTED",
      recipientUserIds: assignedPractitionerId
        ? [assignedPractitionerId, ...governanceIds]
        : governanceIds,
      actorUserId: actor.id,
      params: {
        purpose: input.purpose,
        templateSlug: input.templateSlug,
        referenceCode,
      },
      actionUrl: `/dashboard/questionnaires?response=${inserted.id}`,
      referenceTable: "questionnaire_responses",
      referenceId: inserted.id,
      dedupeKey: `questionnaire:submitted:${inserted.id}`,
    })
  }

  // Award participation points & check automatic voucher / tier unlock (ethics-safe: independent of CSAT score)
  let rewardEarned:
    | {
        pointsAdded: number
        totalPoints: number
        newTier: PatientLoyaltyTier
        voucherCode: string | null
        discountValue: number | null
      }
    | undefined

  const engagementPoints = resolveQuestionnaireEngagementPoints({
    purpose: input.purpose,
    hasLinkedAppointment:
      input.context.entityType === "APPOINTMENT" &&
      Boolean(input.context.entityId),
  })

  if (engagementPoints > 0) {
    let rewardPatientId: string | null =
      input.context.entityType === "PATIENT" && input.context.entityId
        ? input.context.entityId
        : null

    if (!rewardPatientId) {
      const { data: ownPatient } = await supabase
        .from("patients")
        .select("id")
        .eq("user_id", actor.id)
        .is("deleted_at", null)
        .maybeSingle()
      rewardPatientId = ownPatient?.id ?? null
    }

    if (rewardPatientId) {
      const awardRes = await awardPatientEngagementPoints({
        supabase,
        patientId: rewardPatientId,
        patientUserId: actor.id,
        actorUserId: actor.id,
        eventType: "QUESTIONNAIRE_COMPLETED",
        points: engagementPoints,
        referenceTable: "questionnaire_responses",
        referenceId: inserted.id,
        dedupeKey: buildQuestionnaireRewardDedupeKey({
          patientId: rewardPatientId,
          templateSlug: input.templateSlug,
          entityType: input.context.entityType,
          entityId: input.context.entityId,
        }),
      })
      if (awardRes.awarded) {
        rewardEarned = {
          pointsAdded: awardRes.pointsAdded,
          totalPoints: awardRes.totalPoints,
          newTier: awardRes.newTier,
          voucherCode: awardRes.voucherCode,
          discountValue: awardRes.discountValue,
        }
      }
    }
  }

  revalidatePath("/dashboard/questionnaires")
  revalidatePath("/dashboard")
  return { ok: true, referenceId: inserted.id, rewardEarned }
}

export async function listQuestionnaireResponsesAction(options?: {
  purpose?: QuestionnairePurpose | "ALL"
  triageStatus?: QuestionnaireTriageStatus | "ALL"
  limit?: number
}): Promise<QuestionnaireActionResult<QuestionnaireResponseRecord[]>> {
  const { supabase, actor } = await requireActiveActor()
  const role = String(actor.role ?? "")
    .trim()
    .toUpperCase()
  const isPatient = role === "PATIENT" || role === "CLIENT_VIEWER"

  if (isPatient) {
    return { success: false, error: "Forbidden." }
  }

  const limit = Math.min(200, Math.max(1, options?.limit ?? 100))
  let query = supabase
    .from("questionnaire_responses")
    .select("*")
    .eq("project_key", DEFAULT_PROJECT_KEY)
    .order("created_at", { ascending: false })
    .limit(limit)

  if (options?.purpose && options.purpose !== "ALL") {
    query = query.eq("purpose", options.purpose)
  }
  if (options?.triageStatus && options.triageStatus !== "ALL") {
    query = query.eq("triage_status", options.triageStatus)
  }

  const { data, error } = await query
  if (error) {
    if (isMissingQuestionnaireTable(error.message)) {
      return { success: true, migrationPending: true, data: [] }
    }
    return { success: false, error: error.message }
  }

  const hydrated: QuestionnaireResponseRecord[] = (data ?? []).map((row) => ({
    id: row.id,
    template_id: row.template_id ?? null,
    project_key: row.project_key,
    template_slug: row.template_slug,
    purpose: row.purpose as QuestionnairePurpose,
    locale: (row.locale === "en" ? "en" : "es") as "en" | "es",
    respondent_user_id: row.respondent_user_id ?? null,
    respondent_name: row.respondent_name ?? null,
    respondent_email: row.respondent_email ?? null,
    respondent_whatsapp: row.respondent_whatsapp ?? null,
    entity_type: row.entity_type ?? null,
    entity_id: row.entity_id ?? null,
    assigned_practitioner_id: row.assigned_practitioner_id ?? null,
    answers: (row.answers ?? {}) as Record<string, string | string[]>,
    sensitive_notes:
      decryptNullableClinicalData(row.sensitive_notes_encrypted) ?? null,
    skipped_question_ids: Array.isArray(row.skipped_question_ids)
      ? row.skipped_question_ids
      : [],
    computed_score:
      row.computed_score !== null && row.computed_score !== undefined
        ? Number(row.computed_score)
        : null,
    country_code: row.country_code ?? null,
    client_timezone: row.client_timezone ?? null,
    route_path: row.route_path ?? null,
    triage_status: row.triage_status as QuestionnaireTriageStatus,
    internal_notes:
      decryptNullableClinicalData(row.internal_notes_encrypted) ?? null,
    reviewed_by: row.reviewed_by ?? null,
    reviewed_at: row.reviewed_at ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }))

  return { success: true, data: hydrated }
}

export async function updateQuestionnaireTriageAction(rawInput: {
  responseId: string
  triageStatus: QuestionnaireTriageStatus
  internalNotes?: string
}): Promise<QuestionnaireActionResult> {
  const parsed = updateQuestionnaireTriageSchema.safeParse(rawInput)
  if (!parsed.success) {
    return { success: false, error: "Invalid triage update payload." }
  }

  const { supabase, actor } = await requireActiveActor()
  const role = String(actor.role ?? "")
    .trim()
    .toUpperCase()
  const isExecutive = hasExecutiveClinicalAccess(actor)

  if (role === "PATIENT" || role === "CLIENT_VIEWER" || role === "AUDITOR") {
    return { success: false, error: "Forbidden." }
  }

  const { data: existing, error: fetchError } = await supabase
    .from("questionnaire_responses")
    .select("id, purpose, respondent_user_id, assigned_practitioner_id")
    .eq("id", parsed.data.responseId)
    .single()

  if (fetchError || !existing) {
    return { success: false, error: "Response not found." }
  }

  if (
    !isExecutive &&
    role !== "FINANCE_ADMIN" &&
    existing.assigned_practitioner_id !== actor.id
  ) {
    return { success: false, error: "Forbidden." }
  }

  const patch: Record<string, unknown> = {
    triage_status: parsed.data.triageStatus,
    reviewed_by: actor.id,
    reviewed_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }

  if (parsed.data.internalNotes !== undefined) {
    try {
      patch.internal_notes_encrypted = encryptNullableClinicalData(
        parsed.data.internalNotes
      )
    } catch {
      patch.internal_notes_encrypted = null
    }
  }

  const { error } = await supabase
    .from("questionnaire_responses")
    .update(patch)
    .eq("id", existing.id)

  if (error) {
    return { success: false, error: error.message }
  }

  if (
    parsed.data.triageStatus === "RESOLVED" &&
    existing.respondent_user_id
  ) {
    await dispatchDomainEvent({
      supabase,
      eventType: "QUESTIONNAIRE_RESOLVED",
      recipientUserIds: [existing.respondent_user_id],
      actorUserId: actor.id,
      params: {
        purpose: existing.purpose,
        referenceCode: existing.id.slice(0, 8).toUpperCase(),
      },
      actionUrl: "/dashboard#portal",
      referenceTable: "questionnaire_responses",
      referenceId: existing.id,
      dedupeKey: `questionnaire:resolved:${existing.id}`,
    })
  }

  revalidatePath("/dashboard/questionnaires")
  return { success: true }
}

export async function listQuestionnaireTemplatesAction(
  locale: "es" | "en"
): Promise<QuestionnaireActionResult<QuestionnaireTemplateRecord[]>> {
  const { supabase } = await requireActiveActor()

  const { data, error } = await supabase
    .from("questionnaire_templates")
    .select("*")
    .eq("project_key", DEFAULT_PROJECT_KEY)
    .is("deleted_at", null)
    .order("updated_at", { ascending: false })

  if (error) {
    if (isMissingQuestionnaireTable(error.message)) {
      return {
        success: true,
        migrationPending: true,
        data: mergeTemplatesWithPresets([], locale),
      }
    }
    return { success: false, error: error.message }
  }

  const rows = (data ?? []) as QuestionnaireTemplateRecord[]
  return {
    success: true,
    data: mergeTemplatesWithPresets(rows, locale),
  }
}

export async function upsertQuestionnaireTemplateAction(rawInput: {
  id?: string
  slug: string
  purpose: QuestionnairePurpose
  locale: "es" | "en"
  title: string
  subtitle?: string | null
  isPublished: boolean
  allowAnonymous: boolean
  definitionJson: string
}): Promise<QuestionnaireActionResult<QuestionnaireTemplateRecord>> {
  const parsed = upsertQuestionnaireTemplateSchema.safeParse(rawInput)
  if (!parsed.success) {
    return { success: false, error: "Invalid template data." }
  }

  const { supabase, actor } = await requireActiveActor()
  if (!hasExecutiveClinicalAccess(actor)) {
    return {
      success: false,
      error: "Forbidden: clinical governance privileges required.",
    }
  }

  let parsedDefinition: QuestionnaireDefinition
  try {
    parsedDefinition = JSON.parse(
      parsed.data.definitionJson
    ) as QuestionnaireDefinition
    if (!Array.isArray(parsedDefinition.items)) {
      return { success: false, error: "Definition JSON must include an items array." }
    }
  } catch {
    return { success: false, error: "Invalid JSON syntax in template definition." }
  }

  const normalizedDefinition: QuestionnaireDefinition = {
    ...parsedDefinition,
    projectKey: parsed.data.projectKey,
    slug: parsed.data.slug,
    purpose: parsed.data.purpose,
    locale: parsed.data.locale,
    title: parsed.data.title,
    subtitle: parsed.data.subtitle ?? undefined,
  }

  const { data, error } = await supabase
    .from("questionnaire_templates")
    .upsert(
      {
        project_key: parsed.data.projectKey,
        slug: parsed.data.slug,
        purpose: parsed.data.purpose,
        locale: parsed.data.locale,
        title: parsed.data.title,
        subtitle: parsed.data.subtitle ?? null,
        definition: normalizedDefinition,
        is_published: parsed.data.isPublished,
        allow_anonymous: parsed.data.allowAnonymous,
        created_by: actor.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "project_key,slug,locale" }
    )
    .select("*")
    .single()

  if (error || !data) {
    if (isMissingQuestionnaireTable(error?.message)) {
      return {
        success: false,
        migrationPending: true,
        error: "Apply the questionnaire SQL migration first.",
      }
    }
    return { success: false, error: error?.message ?? "Save failed." }
  }

  revalidatePath("/dashboard/questionnaires")
  return { success: true, data: data as QuestionnaireTemplateRecord }
}

export async function toggleQuestionnaireTemplatePublishedAction(input: {
  id: string
  isPublished: boolean
}): Promise<QuestionnaireActionResult> {
  const { supabase, actor } = await requireActiveActor()
  if (!hasExecutiveClinicalAccess(actor)) {
    return { success: false, error: "Forbidden." }
  }

  const { error } = await supabase
    .from("questionnaire_templates")
    .update({
      is_published: input.isPublished,
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.id)

  if (error) {
    return { success: false, error: error.message }
  }

  revalidatePath("/dashboard/questionnaires")
  return { success: true }
}
