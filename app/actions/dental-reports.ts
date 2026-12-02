"use server"

/**
 * @file dental-reports.ts
 * @description Server actions for creating, signing, decrypting, and settling
 * ISO 3950 / HL7 FHIR-aligned dental and orthodontic clinical reports.
 */

import { randomBytes, randomUUID } from "node:crypto"
import { revalidatePath } from "next/cache"
import {
  createClient as createSupabaseAdminClient,
  type SupabaseClient,
} from "@supabase/supabase-js"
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
  computeAgeLabel,
  resolvePractitionerSigner,
} from "@/lib/api/psychology"
import {
  createDentalReportSchema,
  type CreateDentalReportInput,
  type DecryptedDentalReport,
} from "@/lib/schemas/dental-reports"
import { generateDocumentSignatureHash } from "@/lib/security/document-signature"
import {
  decryptClinicalData,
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

export interface DentalReportPaymentSummary {
  price: number
  currency: CurrencyCode
  is_paid: boolean
  payment_method?: PaymentMethodType | null
  payment_reference?: string | null
  partner_id?: string | null
  paid_at?: string | null
}

export interface RecordDentalReportPaymentInput {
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

function encryptStringList(items?: string[]): string[] {
  return normalizeStringList(items).map((item) => encryptClinicalData(item))
}

function decryptNullableSafe(value?: string | null): string | null {
  if (!value) return null
  try {
    return decryptClinicalData(value)
  } catch {
    return value
  }
}

function decryptListSafe(items?: string[] | null): string[] {
  if (!Array.isArray(items)) return []
  return items.map((item) => decryptNullableSafe(item) ?? "").filter(Boolean)
}

function resolveDentalRegulatoryBody(
  countryCode: string,
  explicit?: string | null
): string | null {
  const trimmed = (explicit ?? "").trim()
  if (trimmed) return trimmed
  if (countryCode === "AR") return "CORA / Ministerio de Salud"
  if (countryCode === "BR") return "CFO"
  if (countryCode === "CO") return "FOC / Minsalud"
  if (countryCode === "VE") return "COV"
  if (countryCode === "US") return "ADA"
  return null
}

export async function createDentalReportAction(
  rawInput: CreateDentalReportInput
) {
  const { supabase, actor } = await requireActiveActor()
  const parsed = createDentalReportSchema.safeParse(rawInput)

  if (!parsed.success) {
    throw new Error(
      parsed.error.issues[0]?.message || "Invalid dental report payload."
    )
  }

  const input = parsed.data

  const [{ data: dentalRecord }, { data: patientRow }] = await Promise.all([
    supabase
      .from("dental_records")
      .select("id, practitioner_id, patient_id, specialty")
      .eq("id", input.dental_record_id)
      .is("deleted_at", null)
      .single(),
    supabase
      .from("patients")
      .select("id, date_of_birth")
      .eq("id", input.patient_id)
      .is("deleted_at", null)
      .single(),
  ])

  if (!dentalRecord || !patientRow) {
    throw new Error("Dental record or patient not found.")
  }

  const existingReport = input.id
    ? (
        await supabase
          .from("dental_reports")
          .select("id, practitioner_id, report_code, status, record_snapshot")
          .eq("id", input.id)
          .eq("patient_id", input.patient_id)
          .maybeSingle()
      ).data
    : null

  if (existingReport?.status === "FINALIZED") {
    throw new Error(
      "FINALIZED dental reports are immutable. Issue an AMENDED report instead."
    )
  }

  const scope = resolveCrudScope(actor, "DENTAL_SUITE", {
    ownerPractitionerId:
      existingReport?.practitioner_id ?? dentalRecord.practitioner_id ?? null,
    isAssignedToPatient: true,
    recordSpecialty: input.specialty,
  })

  const isUpdate = Boolean(input.id)
  if ((isUpdate && !scope.canUpdate) || (!isUpdate && !scope.canCreate)) {
    throw new Error("Forbidden: insufficient privileges to save dental report.")
  }

  const signer = await resolvePractitionerSigner(
    actor.id,
    input.practice_location ?? undefined
  )
  const countryCode = input.country_code.trim().toUpperCase() || "AR"
  const regulatoryBody = resolveDentalRegulatoryBody(
    countryCode,
    input.regulatory_body
  )
  const patientAgeAtEval = computeAgeLabel(
    patientRow.date_of_birth,
    input.evaluation_date
  )
  const nowIso = new Date().toISOString()
  const reportId = input.id ?? randomUUID()
  const prefix = input.specialty === "ORTHODONTICS" ? "ORT" : "DEN"
  const reportCode =
    existingReport?.report_code ??
    `${prefix}-${new Date().getUTCFullYear()}-${String(
      input.session_number
    ).padStart(2, "0")}-${randomBytes(2).toString("hex").toUpperCase()}`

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

  // Canonical SHA-256 over normalized plaintext BEFORE encryption at rest
  const signatureHash =
    isFinalized && signedAt
      ? generateDocumentSignatureHash({
          documentId: reportId,
          documentType: "DENTAL_REPORT",
          signerId: actor.id,
          signedAt,
          content: {
            reportCode,
            dentalRecordId: input.dental_record_id,
            odontogramSessionId: input.odontogram_session_id ?? null,
            appointmentId: input.appointment_id ?? null,
            patientId: input.patient_id,
            practitionerId: existingReport?.practitioner_id ?? actor.id,
            countryCode,
            regulatoryBody,
            specialty: input.specialty,
            reportType: input.report_type,
            sessionNumber: input.session_number,
            evaluationDate: input.evaluation_date,
            reportDate: input.report_date,
            patientAgeAtEval,
            fdiTeethInvolved: input.fdi_teeth_involved,
            icd10Codes: input.icd10_codes,
            snodentCodes: input.snodent_codes,
            chiefComplaint: normalizeNullableText(input.chief_complaint),
            subjectiveNotes: normalizeNullableText(input.subjective_notes),
            objectiveFindings: normalizeNullableText(input.objective_findings),
            radiographicFindings: normalizeNullableText(
              input.radiographic_findings
            ),
            periodontalSummary: normalizeNullableText(
              input.periodontal_summary
            ),
            assessmentDiagnosis: normalizeNullableText(
              input.assessment_diagnosis
            ),
            proceduresPerformed: normalizeStringList(
              input.procedures_performed
            ),
            treatmentPlan: normalizeNullableText(input.treatment_plan),
            prescriptions: normalizeStringList(input.prescriptions),
            clinicalJustification: normalizeNullableText(
              input.clinical_justification
            ),
            referralTargetSpecialty: normalizeNullableText(
              input.referral_target_specialty
            ),
            referralReason: normalizeNullableText(input.referral_reason),
            prognosis: normalizeNullableText(input.prognosis),
            recommendations: normalizeStringList(input.recommendations),
            orthodonticSnapshot: input.orthodontic_snapshot ?? {},
            odontogramDiffSnapshot: input.odontogram_diff_snapshot ?? {},
            professionalSignature,
          },
        })
      : null

  const payload = {
    dental_record_id: input.dental_record_id,
    odontogram_session_id: input.odontogram_session_id ?? null,
    appointment_id: input.appointment_id ?? null,
    patient_id: input.patient_id,
    practitioner_id: existingReport?.practitioner_id ?? actor.id,
    practitioner_license_id: signer.practitioner_license_id,
    practice_id: input.practice_id ?? null,
    country_code: countryCode,
    regulatory_body: regulatoryBody,
    specialty: input.specialty,
    report_type: input.report_type,
    session_number: input.session_number,
    evaluation_date: input.evaluation_date,
    report_date: input.report_date,
    patient_age_at_eval: patientAgeAtEval,
    fdi_teeth_involved: input.fdi_teeth_involved,
    icd10_codes: input.icd10_codes,
    snodent_codes: input.snodent_codes,
    chief_complaint_encrypted: encryptNullableClinicalData(
      input.chief_complaint
    ),
    subjective_notes_encrypted: encryptNullableClinicalData(
      input.subjective_notes
    ),
    objective_findings_encrypted: encryptNullableClinicalData(
      input.objective_findings
    ),
    radiographic_findings_encrypted: encryptNullableClinicalData(
      input.radiographic_findings
    ),
    periodontal_summary_encrypted: encryptNullableClinicalData(
      input.periodontal_summary
    ),
    assessment_diagnosis_encrypted: encryptNullableClinicalData(
      input.assessment_diagnosis
    ),
    procedures_performed_encrypted: encryptStringList(
      input.procedures_performed
    ),
    treatment_plan_encrypted: encryptNullableClinicalData(input.treatment_plan),
    prescriptions_encrypted: encryptStringList(input.prescriptions),
    clinical_justification_encrypted: encryptNullableClinicalData(
      input.clinical_justification
    ),
    referral_target_specialty: normalizeNullableText(
      input.referral_target_specialty
    ),
    referral_reason_encrypted: encryptNullableClinicalData(
      input.referral_reason
    ),
    prognosis_encrypted: encryptNullableClinicalData(input.prognosis),
    recommendations_encrypted: encryptStringList(input.recommendations),
    orthodontic_snapshot: input.orthodontic_snapshot ?? {},
    odontogram_diff_snapshot: input.odontogram_diff_snapshot ?? {},
    record_snapshot: existingSnapshot,
    professional_signature: professionalSignature,
    signed_at: signedAt,
    signature_hash: signatureHash,
    status: input.status,
    amended_from_report_id: input.amended_from_report_id ?? null,
    updated_at: nowIso,
  }

  let persistedReportId = reportId

  if (input.id) {
    const { error } = await supabase
      .from("dental_reports")
      .update(payload)
      .eq("id", input.id)
      .eq("patient_id", input.patient_id)

    if (error) {
      throw new Error(`Failed to update dental report: ${error.message}`)
    }
  } else {
    const { data: created, error } = await supabase
      .from("dental_reports")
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
        `Failed to create dental report: ${error?.message ?? "Unknown error"}`
      )
    }
    persistedReportId = created.id
  }

  if (isFinalized) {
    await logAuditEvent(
      supabase,
      {
        actionType: AUDIT_ACTIONS.SIGN_PSYCHOLOGY_REPORT,
        targetTable: "dental_reports",
        targetRecordId: persistedReportId,
        ipAddress: actor.ip_address,
        metadata: {
          domain: "DENTAL_REPORT",
          patientId: input.patient_id,
          dentalRecordId: input.dental_record_id,
          reportType: input.report_type,
          sessionNumber: input.session_number,
          signedAt,
          signatureHash,
        },
      },
      actor.ip_address
    )
  }

  revalidatePath(`/dashboard/patients/${input.patient_id}`)
  revalidatePath("/dashboard/reports")

  return { success: true, reportId: persistedReportId, signatureHash }
}

export async function listPatientDentalReportsAction(
  patientId: string
): Promise<DecryptedDentalReport[]> {
  const { supabase } = await requireActiveActor()

  const { data: rows, error } = await supabase
    .from("dental_reports")
    .select("*")
    .eq("patient_id", patientId)
    .is("deleted_at", null)
    .order("report_date", { ascending: false })
    .order("session_number", { ascending: false })

  if (error || !rows) return []

  return rows.map((row: any) => ({
    id: row.id,
    report_code: row.report_code,
    dental_record_id: row.dental_record_id,
    odontogram_session_id: row.odontogram_session_id ?? null,
    appointment_id: row.appointment_id ?? null,
    patient_id: row.patient_id,
    practitioner_id: row.practitioner_id,
    practice_id: row.practice_id ?? null,
    country_code: row.country_code,
    regulatory_body: row.regulatory_body ?? null,
    specialty: row.specialty,
    report_type: row.report_type,
    session_number: row.session_number,
    evaluation_date: row.evaluation_date,
    report_date: row.report_date,
    patient_age_at_eval: row.patient_age_at_eval ?? null,
    fdi_teeth_involved: row.fdi_teeth_involved ?? [],
    icd10_codes: row.icd10_codes ?? [],
    snodent_codes: row.snodent_codes ?? [],
    chief_complaint: decryptNullableSafe(row.chief_complaint_encrypted),
    subjective_notes: decryptNullableSafe(row.subjective_notes_encrypted),
    objective_findings: decryptNullableSafe(row.objective_findings_encrypted),
    radiographic_findings: decryptNullableSafe(
      row.radiographic_findings_encrypted
    ),
    periodontal_summary: decryptNullableSafe(row.periodontal_summary_encrypted),
    assessment_diagnosis: decryptNullableSafe(
      row.assessment_diagnosis_encrypted
    ),
    procedures_performed: decryptListSafe(row.procedures_performed_encrypted),
    treatment_plan: decryptNullableSafe(row.treatment_plan_encrypted),
    prescriptions: decryptListSafe(row.prescriptions_encrypted),
    clinical_justification: decryptNullableSafe(
      row.clinical_justification_encrypted
    ),
    referral_target_specialty: row.referral_target_specialty ?? null,
    referral_reason: decryptNullableSafe(row.referral_reason_encrypted),
    prognosis: decryptNullableSafe(row.prognosis_encrypted),
    recommendations: decryptListSafe(row.recommendations_encrypted),
    orthodontic_snapshot: row.orthodontic_snapshot ?? {},
    odontogram_diff_snapshot: row.odontogram_diff_snapshot ?? {},
    record_snapshot: row.record_snapshot ?? {},
    professional_signature: row.professional_signature ?? {},
    signed_at: row.signed_at ?? null,
    signature_hash: row.signature_hash ?? null,
    status: row.status,
    amended_from_report_id: row.amended_from_report_id ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }))
}

export async function recordDentalReportPaymentAction(
  input: RecordDentalReportPaymentInput
) {
  const { supabase, actor } = await requireActiveActor()

  const { data: report, error: reportError } = await supabase
    .from("dental_reports")
    .select(
      "id, report_code, dental_record_id, odontogram_session_id, appointment_id, country_code, patient_id, practitioner_id, specialty, session_number, report_type, record_snapshot"
    )
    .eq("id", input.reportId)
    .is("deleted_at", null)
    .maybeSingle()

  if (reportError || !report) {
    throw new Error("Dental report not found.")
  }

  const scope = resolveCrudScope(actor, "DENTAL_SUITE", {
    ownerPractitionerId: report.practitioner_id,
    isAssignedToPatient: true,
    recordSpecialty: report.specialty ?? "DENTISTRY",
  })

  const normalizedRole = String(actor.role ?? "")
    .trim()
    .toUpperCase()
  const isPrivileged =
    hasExecutiveClinicalAccess(actor) || normalizedRole === "FINANCE_ADMIN"

  if (!scope.canUpdate && !isPrivileged) {
    throw new Error(
      "Forbidden: insufficient privileges to settle this dental report payment."
    )
  }

  const normalizedPrice =
    Number.isFinite(Number(input.price)) && Number(input.price) >= 0
      ? Number(input.price)
      : 0

  const anchor = resolveCanonicalBillingAnchor({
    appointmentId: report.appointment_id,
    odontogramSessionId: report.odontogram_session_id,
    fallbackEntityId: report.id,
  })

  const serviceType: ServiceType =
    anchor.anchorKind === "APPOINTMENT"
      ? "APPOINTMENT"
      : report.specialty === "ORTHODONTICS"
        ? "ORTHODONTIC_TREATMENT"
        : "DENTAL_PROCEDURE"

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
      odontogram_session_id: report.odontogram_session_id ?? null,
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

  const billingSummary: DentalReportPaymentSummary = {
    price: normalizedPrice,
    currency: ledgerResult.currency,
    is_paid: Boolean(input.isPaid),
    payment_method: input.paymentMethod,
    payment_reference: ledgerResult.paymentReference,
    partner_id: input.partnerId ?? null,
    paid_at: paidAtIso,
  }

  await writeClient
    .from("dental_reports")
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
          domain: "DENTAL_REPORT",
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
      actionUrl: `/dashboard/patients/${report.patient_id}`,
      referenceTable: "dental_reports",
      referenceId: report.id,
      dedupeKey: `dental-report:payment:${report.id}:${ledgerResult.currency}:${normalizedPrice.toFixed(2)}`,
    })
  }

  revalidatePath(`/dashboard/patients/${report.patient_id}`)
  revalidatePath("/dashboard/reports")
  revalidatePath("/dashboard/invoices")

  return { success: true, billing: billingSummary }
}
