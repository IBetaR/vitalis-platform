/**
 * @file psychology.ts
 * @description Server actions for creating/updating longitudinal psychology records and
 * F.P.V.-structured psychology evaluation/session reports with RBAC, specialty checks,
 * AES-256-GCM encryption, and audit logging.
 */

"use server"

import { revalidatePath } from "next/cache"
import { getTranslations } from "next-intl/server"
import {
  AUDIT_ACTIONS,
  logAuditEvent,
  requireActiveActor,
} from "@/lib/auth/server-guard"
import {
  hasExecutiveClinicalAccess,
  resolveCrudScope,
} from "@/lib/auth/permissions"
import {
  assertPsychologyAccess,
  computeAgeLabel,
  resolvePractitionerSigner,
} from "@/lib/api/psychology"
import {
  createPsychologyReportSchema,
  upsertPsychologyRecordSchema,
  type CreatePsychologyReportInput,
  type UpsertPsychologyRecordInput,
} from "@/lib/schemas/psychology"
import {
  encryptClinicalData,
  encryptNullableClinicalData,
} from "@/lib/security/encryption"

function encryptStringList(items?: string[]): string[] {
  if (!Array.isArray(items)) return []
  return items
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => encryptClinicalData(item))
}

function encryptStringMap(
  raw?: Record<string, string | undefined>
): Record<string, string> {
  if (!raw || typeof raw !== "object") return {}
  const out: Record<string, string> = {}
  for (const [key, val] of Object.entries(raw)) {
    if (typeof val === "string" && val.trim()) {
      out[key] = encryptClinicalData(val.trim())
    }
  }
  return out
}

function resolveDefaultRegulatoryBody(
  countryCode: string,
  explicit?: string | null
): string | null {
  const trimmed = (explicit ?? "").trim()
  if (trimmed) return trimmed
  if (countryCode === "VE") return "FPV"
  if (countryCode === "AR") return "FEVA"
  if (countryCode === "CO") return "COLPSIC"
  if (countryCode === "BR") return "CFP"
  if (countryCode === "US") return "APA"
  return null
}

async function resolvePatientAssignmentFlag(
  supabase: Awaited<ReturnType<typeof requireActiveActor>>["supabase"],
  actor: Awaited<ReturnType<typeof requireActiveActor>>["actor"],
  patientId: string
): Promise<boolean> {
  if (hasExecutiveClinicalAccess(actor)) return true
  const { data: assignment } = await supabase
    .from("patient_assignments")
    .select("id")
    .eq("patient_id", patientId)
    .eq("practitioner_id", actor.id)
    .maybeSingle()
  return Boolean(assignment)
}

export async function upsertPsychologyRecordAction(
  rawInput: UpsertPsychologyRecordInput
) {
  const t = await getTranslations("Psychology")
  const { supabase, actor } = await requireActiveActor()
  const parsed = upsertPsychologyRecordSchema.safeParse(rawInput)

  if (!parsed.success) {
    throw new Error(
      parsed.error.issues[0]?.message || t("errors.invalidRecordPayload")
    )
  }

  const input = parsed.data
  const access = await assertPsychologyAccess(actor.id)
  if (!access.allowed) {
    throw new Error(t("errors.forbiddenSpecialty"))
  }

  const [{ data: existing }, isAssignedToPatient] = await Promise.all([
    supabase
      .from("psychology_records")
      .select("id, practitioner_id, record_code, record_identifier, status")
      .eq("patient_id", input.patient_id)
      .is("deleted_at", null)
      .maybeSingle(),
    resolvePatientAssignmentFlag(supabase, actor, input.patient_id),
  ])

  const scope = resolveCrudScope(actor, "PSYCHOLOGY_SUITE", {
    ownerPractitionerId: existing?.practitioner_id ?? null,
    isAssignedToPatient,
    recordSpecialty: input.specialty,
  })

  const isMutationAllowed = existing ? scope.canUpdate : scope.canCreate
  if (!isMutationAllowed) {
    await logAuditEvent(
      supabase,
      {
        actionType: AUDIT_ACTIONS.FORBIDDEN_ACCESS,
        targetTable: "psychology_records",
        targetRecordId: existing?.id ?? null,
        ipAddress: actor.ip_address,
        metadata: {
          deniedOperation: existing ? "update" : "create",
          domain: "PSYCHOLOGY_SUITE",
          patientId: input.patient_id,
          actorRole: actor.role,
          actorSpecialty: actor.specialty,
        },
      },
      actor.ip_address
    )
    throw new Error(t("errors.forbiddenSaveRecord"))
  }

  const countryCode = input.country_code.trim().toUpperCase() || "VE"
  const regulatoryBody = resolveDefaultRegulatoryBody(
    countryCode,
    input.regulatory_body
  )
  const nowIso = new Date().toISOString()

  const payload = {
    patient_id: input.patient_id,
    practitioner_id: existing?.practitioner_id ?? actor.id,
    specialty: input.specialty,
    country_code: countryCode,
    regulatory_body: regulatoryBody,
    motive_of_consultation: encryptNullableClinicalData(
      input.motive_of_consultation
    ),
    background_summary: encryptNullableClinicalData(input.background_summary),
    education_level: input.education_level?.trim() || null,
    occupation: input.occupation?.trim() || null,
    therapeutic_approach: input.therapeutic_approach?.trim() || null,
    treatment_plan: encryptNullableClinicalData(input.treatment_plan),
    treatment_goals: encryptStringList(input.treatment_goals),
    current_diagnosis: encryptNullableClinicalData(input.current_diagnosis),
    secondary_diagnoses: encryptStringList(input.secondary_diagnoses),
    status: input.status,
    metadata: input.metadata ?? {},
    updated_at: nowIso,
  }

  let recordId = existing?.id

  if (existing?.id) {
    const { error } = await supabase
      .from("psychology_records")
      .update(payload)
      .eq("id", existing.id)

    if (error) {
      throw new Error(
        t("errors.updateRecordFailed", { message: error.message })
      )
    }
  } else {
    const generatedCode = `PSY-${Date.now().toString(36).toUpperCase()}`
    const { data: created, error } = await supabase
      .from("psychology_records")
      .insert({
        ...payload,
        record_code: generatedCode,
        record_identifier: generatedCode,
        created_at: nowIso,
      })
      .select("id")
      .single()

    if (error || !created) {
      throw new Error(
        t("errors.createRecordFailed", {
          message: error?.message ?? t("errors.unknownError"),
        })
      )
    }
    recordId = created.id
  }

  await logAuditEvent(
    supabase,
    {
      actionType: AUDIT_ACTIONS.UPSERT_PSYCHOLOGY_RECORD,
      targetTable: "psychology_records",
      targetRecordId: recordId ?? null,
      ipAddress: actor.ip_address,
      metadata: {
        patientId: input.patient_id,
        mode: existing?.id ? "update" : "create",
        status: input.status,
      },
    },
    actor.ip_address
  )

  revalidatePath(`/dashboard/patients/${input.patient_id}`)
  revalidatePath(`/dashboard/patients/${input.patient_id}/psychology`)
  revalidatePath("/dashboard")

  return { success: true, recordId }
}

export async function createPsychologyReportAction(
  rawInput: CreatePsychologyReportInput
) {
  const t = await getTranslations("Psychology")
  const { supabase, actor } = await requireActiveActor()
  const parsed = createPsychologyReportSchema.safeParse(rawInput)

  if (!parsed.success) {
    throw new Error(
      parsed.error.issues[0]?.message || t("errors.invalidReportPayload")
    )
  }

  const input = parsed.data
  const access = await assertPsychologyAccess(actor.id)
  if (!access.allowed) {
    throw new Error(t("errors.forbiddenSpecialty"))
  }

  const [{ data: recordRow }, { data: patientRow }, isAssignedToPatient] =
    await Promise.all([
      supabase
        .from("psychology_records")
        .select("id, practitioner_id, patient_id, specialty")
        .eq("id", input.psychology_record_id)
        .is("deleted_at", null)
        .single(),
      supabase
        .from("patients")
        .select("id, date_of_birth")
        .eq("id", input.patient_id)
        .is("deleted_at", null)
        .single(),
      resolvePatientAssignmentFlag(supabase, actor, input.patient_id),
    ])

  if (!recordRow || !patientRow) {
    throw new Error(t("errors.recordOrPatientNotFound"))
  }

  const existingReport = input.id
    ? (
        await supabase
          .from("psychology_reports")
          .select("id, practitioner_id")
          .eq("id", input.id)
          .eq("patient_id", input.patient_id)
          .maybeSingle()
      ).data
    : null

  const scope = resolveCrudScope(actor, "PSYCHOLOGY_SUITE", {
    ownerPractitionerId:
      existingReport?.practitioner_id ?? recordRow.practitioner_id ?? null,
    isAssignedToPatient,
    recordSpecialty: recordRow.specialty ?? "PSYCHOLOGY",
  })

  const isUpdate = Boolean(input.id)
  if ((isUpdate && !scope.canUpdate) || (!isUpdate && !scope.canCreate)) {
    throw new Error(t("errors.forbiddenSaveReport"))
  }

  const signer = await resolvePractitionerSigner(
    actor.id,
    input.practice_location
  )
  const countryCode = input.country_code.trim().toUpperCase() || "VE"
  const regulatoryBody = resolveDefaultRegulatoryBody(
    countryCode,
    input.regulatory_body
  )
  const patientAgeAtEval = computeAgeLabel(
    patientRow.date_of_birth,
    input.evaluation_date
  )
  const nowIso = new Date().toISOString()

  const payload = {
    psychology_record_id: input.psychology_record_id,
    appointment_id: input.appointment_id ?? null,
    patient_id: input.patient_id,
    practitioner_id: existingReport?.practitioner_id ?? actor.id,
    practitioner_license_id: signer.practitioner_license_id,
    country_code: countryCode,
    regulatory_body: regulatoryBody,
    session_number: input.session_number,
    report_type: input.report_type,
    evaluation_date: input.evaluation_date,
    evaluation_period: input.evaluation_period?.trim() || null,
    report_date: input.report_date,
    patient_age_at_eval: patientAgeAtEval,
    education_level: input.education_level?.trim() || null,
    motive_of_consultation: encryptNullableClinicalData(
      input.motive_of_consultation
    ),
    exploration_methods: encryptStringList(input.exploration_methods),
    physical_appearance: encryptNullableClinicalData(input.physical_appearance),
    behavior_during_evaluation: encryptNullableClinicalData(
      input.behavior_during_evaluation
    ),
    cognitive_affective_areas: encryptStringMap(
      input.cognitive_affective_areas
    ),
    applied_tests: encryptStringList(input.applied_tests),
    tests_summary: encryptNullableClinicalData(input.tests_summary),
    primary_diagnosis: encryptNullableClinicalData(input.primary_diagnosis),
    secondary_diagnoses: encryptStringList(input.secondary_diagnoses),
    general_conclusion: encryptNullableClinicalData(input.general_conclusion),
    recommendations: encryptStringList(input.recommendations),
    intervention_areas: encryptStringMap(input.intervention_areas),
    professional_signature: {
      ...signer.signature,
      country_code: countryCode,
      regulatory_body: regulatoryBody,
      signed_at: input.status === "FINALIZED" ? nowIso : null,
    },
    signed_at: input.status === "FINALIZED" ? nowIso : null,
    status: input.status,
    updated_at: nowIso,
  }

  let reportId = input.id

  if (input.id) {
    const { error } = await supabase
      .from("psychology_reports")
      .update(payload)
      .eq("id", input.id)
      .eq("patient_id", input.patient_id)

    if (error) {
      throw new Error(
        t("errors.updateReportFailed", { message: error.message })
      )
    }
  } else {
    const reportCode = `FPV-${new Date().getUTCFullYear()}-${String(
      input.session_number
    ).padStart(2, "0")}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`

    const { data: created, error } = await supabase
      .from("psychology_reports")
      .insert({
        ...payload,
        report_code: reportCode,
        created_at: nowIso,
      })
      .select("id")
      .single()

    if (error || !created) {
      throw new Error(
        t("errors.createReportFailed", {
          message: error?.message ?? t("errors.unknownError"),
        })
      )
    }
    reportId = created.id
  }

  if (input.status === "FINALIZED") {
    await logAuditEvent(
      supabase,
      {
        actionType: AUDIT_ACTIONS.SIGN_PSYCHOLOGY_REPORT,
        targetTable: "psychology_reports",
        targetRecordId: reportId ?? null,
        ipAddress: actor.ip_address,
        metadata: {
          patientId: input.patient_id,
          psychologyRecordId: input.psychology_record_id,
          sessionNumber: input.session_number,
        },
      },
      actor.ip_address
    )
  }

  revalidatePath(`/dashboard/patients/${input.patient_id}`)
  revalidatePath(`/dashboard/patients/${input.patient_id}/psychology`)
  revalidatePath("/dashboard")

  return { success: true, reportId }
}
