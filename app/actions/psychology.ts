"use server"

/**
 * @file psychology.ts
 * @description Server actions for creating/updating longitudinal psychology records,
 * F.P.V.-structured psychology evaluation/session reports, and per-report/session
 * payment settlement with RBAC, specialty checks, AES-256-GCM encryption, and
 * audit logging.
 */

import { randomBytes, randomUUID } from "node:crypto"
import { revalidatePath } from "next/cache"
import { getTranslations } from "next-intl/server"
import {
  createClient as createSupabaseAdminClient,
  type SupabaseClient,
} from "@supabase/supabase-js"
import { createClient } from "@/lib/supabase/server"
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
import { generateDocumentSignatureHash } from "@/lib/security/document-signature"
import {
  encryptClinicalData,
  encryptNullableClinicalData,
} from "@/lib/security/encryption"
import {
  dispatchDomainEvent,
  resolvePatientPortalUserId,
} from "@/lib/notifications/dispatch"
import { processServiceCompletionAction } from "@/app/actions/financial"
import { resolveCanonicalBillingAnchor } from "@/lib/financial/billing-anchor"
import type { CurrencyCode, ServiceType } from "@/lib/types/clinical"
import type { PaymentMethodType } from "@/lib/types/financial"

export interface PsychologyReportPaymentSummary {
  price: number
  currency: CurrencyCode
  is_paid: boolean
  payment_method?: PaymentMethodType | null
  payment_reference?: string | null
  partner_id?: string | null
  paid_at?: string | null
}

export interface RecordPsychologyReportPaymentInput {
  reportId: string
  price: number
  currency: CurrencyCode
  isPaid: boolean
  paymentMethod: PaymentMethodType
  paymentReference?: string | null
  partnerId?: string | null
}

function createAdminClient(): SupabaseClient<any> | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  return createSupabaseAdminClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

function normalizeNullableText(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const trimmed = value.trim()
  return trimmed || null
}

function normalizeStringList(items?: string[]): string[] {
  if (!Array.isArray(items)) return []
  return items.map((item) => item.trim()).filter(Boolean)
}

function normalizeStringMap(
  raw?: Record<string, string | undefined>
): Record<string, string> {
  if (!raw || typeof raw !== "object") return {}
  const out: Record<string, string> = {}
  for (const [key, val] of Object.entries(raw)) {
    if (typeof val === "string" && val.trim()) {
      out[key] = val.trim()
    }
  }
  return out
}

function encryptStringList(items?: string[]): string[] {
  return normalizeStringList(items).map((item) => encryptClinicalData(item))
}

function encryptStringMap(
  raw?: Record<string, string | undefined>
): Record<string, string> {
  const normalized = normalizeStringMap(raw)
  const out: Record<string, string> = {}
  for (const [key, val] of Object.entries(normalized)) {
    out[key] = encryptClinicalData(val)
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
          .select("id, practitioner_id, report_code, record_snapshot")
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
  const reportId = input.id ?? randomUUID()
  const reportCode =
    existingReport?.report_code ??
    `FPV-${new Date().getUTCFullYear()}-${String(input.session_number).padStart(
      2,
      "0"
    )}-${randomBytes(2).toString("hex").toUpperCase()}`
  const isFinalized = input.status === "FINALIZED"
  const signedAt = isFinalized ? nowIso : null

  const professionalSignature = {
    ...signer.signature,
    country_code: countryCode,
    regulatory_body: regulatoryBody,
    signed_at: signedAt,
  }

  const existingSnapshot =
    existingReport?.record_snapshot &&
    typeof existingReport.record_snapshot === "object"
      ? (existingReport.record_snapshot as Record<string, unknown>)
      : {}

  // Compute canonical SHA-256 over normalized plaintext before encrypting fields at rest
  const signatureHash =
    isFinalized && signedAt
      ? generateDocumentSignatureHash({
          documentId: reportId,
          documentType: "PSYCHOLOGY_REPORT",
          signerId: actor.id,
          signedAt,
          content: {
            reportCode,
            psychologyRecordId: input.psychology_record_id,
            appointmentId: input.appointment_id ?? null,
            patientId: input.patient_id,
            practitionerId: existingReport?.practitioner_id ?? actor.id,
            practitionerLicenseId: signer.practitioner_license_id,
            countryCode,
            regulatoryBody,
            sessionNumber: input.session_number,
            reportType: input.report_type,
            evaluationDate: input.evaluation_date,
            evaluationPeriod: normalizeNullableText(input.evaluation_period),
            reportDate: input.report_date,
            patientAgeAtEval,
            educationLevel: normalizeNullableText(input.education_level),
            motiveOfConsultation: normalizeNullableText(
              input.motive_of_consultation
            ),
            explorationMethods: normalizeStringList(input.exploration_methods),
            physicalAppearance: normalizeNullableText(
              input.physical_appearance
            ),
            behaviorDuringEvaluation: normalizeNullableText(
              input.behavior_during_evaluation
            ),
            cognitiveAffectiveAreas: normalizeStringMap(
              input.cognitive_affective_areas
            ),
            appliedTests: normalizeStringList(input.applied_tests),
            testsSummary: normalizeNullableText(input.tests_summary),
            primaryDiagnosis: normalizeNullableText(input.primary_diagnosis),
            secondaryDiagnoses: normalizeStringList(input.secondary_diagnoses),
            generalConclusion: normalizeNullableText(input.general_conclusion),
            recommendations: normalizeStringList(input.recommendations),
            interventionAreas: normalizeStringMap(input.intervention_areas),
            professionalSignature,
          },
        })
      : null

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
    evaluation_period: normalizeNullableText(input.evaluation_period),
    report_date: input.report_date,
    patient_age_at_eval: patientAgeAtEval,
    education_level: normalizeNullableText(input.education_level),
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
    professional_signature: professionalSignature,
    record_snapshot: existingSnapshot,
    signed_at: signedAt,
    signature_hash: signatureHash,
    status: input.status,
    updated_at: nowIso,
  }

  let persistedReportId = reportId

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
    const { data: created, error } = await supabase
      .from("psychology_reports")
      .insert({
        id: reportId,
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
    persistedReportId = created.id
  }

  if (isFinalized) {
    await logAuditEvent(
      supabase,
      {
        actionType: AUDIT_ACTIONS.SIGN_PSYCHOLOGY_REPORT,
        targetTable: "psychology_reports",
        targetRecordId: persistedReportId ?? null,
        ipAddress: actor.ip_address,
        metadata: {
          patientId: input.patient_id,
          psychologyRecordId: input.psychology_record_id,
          sessionNumber: input.session_number,
          signedAt,
          signatureHash,
        },
      },
      actor.ip_address
    )
  }

  revalidatePath(`/dashboard/patients/${input.patient_id}`)
  revalidatePath(`/dashboard/patients/${input.patient_id}/psychology`)
  revalidatePath("/dashboard")

  return { success: true, reportId: persistedReportId, signatureHash }
}

/**
 * Settles or updates payment metadata for an individual psychology session/evaluation report
 * against `financial_transactions` (`reference_id = report.id`) and records a lightweight
 * `billing` summary on `record_snapshot`.
 */
export async function recordPsychologyReportPaymentAction(
  input: RecordPsychologyReportPaymentInput
) {
  const supabase = await createClient()
  const { actor } = await requireActiveActor()

  const { data: report, error: reportError } = await supabase
    .from("psychology_reports")
    .select(
      "id, report_code, psychology_record_id, appointment_id, country_code, patient_id, practitioner_id, session_number, report_type, record_snapshot"
    )
    .eq("id", input.reportId)
    .is("deleted_at", null)
    .maybeSingle()

  if (reportError || !report) {
    throw new Error("Psychology report not found.")
  }

  const scope = resolveCrudScope(actor, "PSYCHOLOGY_SUITE", {
    ownerPractitionerId: report.practitioner_id,
    isAssignedToPatient: true,
    recordSpecialty: "PSYCHOLOGY",
  })

  const normalizedRole = String(actor.role ?? "")
    .trim()
    .toUpperCase()
  const isPrivileged =
    hasExecutiveClinicalAccess(actor) || normalizedRole === "FINANCE_ADMIN"

  if (!scope.canUpdate && !isPrivileged) {
    await logAuditEvent(
      supabase,
      {
        actionType: AUDIT_ACTIONS.FORBIDDEN_ACCESS,
        targetTable: "psychology_reports",
        targetRecordId: report.id,
        ipAddress: actor.ip_address,
        metadata: { deniedOperation: "psychology_report_payment_write" },
      },
      actor.ip_address
    )
    throw new Error(
      "Forbidden: insufficient privileges to settle this report payment."
    )
  }

  const normalizedPrice =
    Number.isFinite(Number(input.price)) && Number(input.price) >= 0
      ? Number(input.price)
      : 0

  const anchor = resolveCanonicalBillingAnchor({
    appointmentId: report.appointment_id,
    fallbackEntityId: report.id,
  })

  const serviceType: ServiceType =
    anchor.anchorKind === "APPOINTMENT"
      ? "APPOINTMENT"
      : String(report.report_type ?? "").toUpperCase() === "SESSION_REPORT"
        ? "THERAPIES"
        : "CLINICAL_REPORT"

  const ledgerResult = await processServiceCompletionAction({
    serviceType,
    referenceId: anchor.referenceId,
    practitionerId: report.practitioner_id,
    price: normalizedPrice,
    currency: input.currency,
    isPaid: Boolean(input.isPaid),
    paymentMethod: input.paymentMethod,
    paymentReference:
      input.paymentMethod === "CASH"
        ? null
        : input.paymentReference?.trim() || null,
    partnerId: input.partnerId ?? null,
    metadata: {
      patient_id: report.patient_id,
      country_code: report.country_code ?? null,
      report_id: report.id,
      appointment_id: report.appointment_id ?? null,
      session_number: report.session_number,
      reference_label: `${report.report_code} · Session #${report.session_number}`,
      concept: `${report.report_code} · Session #${report.session_number}`,
    },
  })

  const writeClient: SupabaseClient<any> =
    createAdminClient() ?? (supabase as unknown as SupabaseClient<any>)

  const paidAtIso = input.isPaid ? new Date().toISOString() : null

  const existingSnapshot =
    report.record_snapshot && typeof report.record_snapshot === "object"
      ? (report.record_snapshot as Record<string, unknown>)
      : {}

  const billingSummary: PsychologyReportPaymentSummary = {
    price: normalizedPrice,
    currency: ledgerResult.currency,
    is_paid: Boolean(input.isPaid),
    payment_method: input.paymentMethod,
    payment_reference: ledgerResult.paymentReference,
    partner_id: input.partnerId ?? null,
    paid_at: paidAtIso,
  }

  await writeClient
    .from("psychology_reports")
    .update({
      record_snapshot: {
        ...existingSnapshot,
        billing: billingSummary,
      },
    })
    .eq("id", report.id)

  // Synchronize linked appointment so UI views stay consistent without duplicating transactions
  if (report.appointment_id) {
    try {
      await writeClient
        .from("appointments")
        .update({
          price: normalizedPrice,
          currency: ledgerResult.currency,
          is_paid: Boolean(input.isPaid),
          paid_at: paidAtIso,
          partner_id: input.partnerId ?? null,
        })
        .eq("id", report.appointment_id)
    } catch {
      // Best-effort sync in mocked or partial test schemas
    }
  }

  if (input.isPaid) {
    await logAuditEvent(
      supabase,
      {
        actionType: AUDIT_ACTIONS.SETTLE_PAYMENT,
        targetTable: "financial_transactions",
        targetRecordId: report.id,
        ipAddress: actor.ip_address,
        metadata: {
          domain: "PSYCHOLOGY_REPORT",
          reportId: report.id,
          reportCode: report.report_code,
          sessionNumber: report.session_number,
          patientId: report.patient_id,
          practitionerId: report.practitioner_id,
          amount: normalizedPrice,
          currency: ledgerResult.currency,
          paymentMethod: input.paymentMethod,
          paymentReference: ledgerResult.paymentReference,
          partnerId: input.partnerId ?? null,
        },
      },
      actor.ip_address
    )

    const patientUserId = await resolvePatientPortalUserId(
      supabase,
      report.patient_id
    )

    await dispatchDomainEvent({
      supabase,
      eventType: "PAYMENT_SETTLED",
      recipientUserIds: [patientUserId, report.practitioner_id],
      actorUserId: actor.id,
      params: {
        amountLabel: `${ledgerResult.currency} ${normalizedPrice.toFixed(2)}`,
        paymentMethod: input.paymentMethod,
      },
      actionUrl: `/dashboard/patients/${report.patient_id}/psychology`,
      referenceTable: "psychology_reports",
      referenceId: report.id,
      dedupeKey: `psych-report:payment:${report.id}:${ledgerResult.currency}:${normalizedPrice.toFixed(2)}`,
    })
  }

  revalidatePath(`/dashboard/patients/${report.patient_id}/psychology`)
  revalidatePath(`/dashboard/patients/${report.patient_id}`)
  revalidatePath("/dashboard/invoices")

  return {
    success: true,
    billing: billingSummary,
  }
}
