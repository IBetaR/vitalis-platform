/**
 * @file psychology.ts
 * @description Server Actions for managing a patient's single longitudinal psychology record
 * (`public.psychology_records`) and session/evaluation reports (`public.psychology_reports`)
 * with Zod validation, centralized RBAC/PSYCHOLOGY_SUITE scope checks, AES-256-GCM encryption,
 * practitioner license hydration, and audit logging.
 */

"use server"

import { createHash } from "node:crypto"
import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { encryptClinicalData } from "@/lib/security/encryption"
import {
  createPsychologyReportSchema,
  upsertPsychologyRecordSchema,
} from "@/lib/schemas/psychology"
import {
  AUDIT_ACTIONS,
  logAuditEvent,
  requireActiveActor,
} from "@/lib/auth/server-guard"
import {
  hasExecutiveClinicalAccess,
  isPsychologySpecialist,
  PSYCH_SPECIALTIES,
  resolveCrudScope,
} from "@/lib/auth/permissions"

function canonicalize(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value)
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalize).join(",")}]`
  }
  const obj = value as Record<string, unknown>
  const keys = Object.keys(obj).sort()
  return `{${keys
    .map((k) => `${JSON.stringify(k)}:${canonicalize(obj[k])}`)
    .join(",")}}`
}

function buildReportSignatureHash(payload: Record<string, unknown>): string {
  return createHash("sha256").update(canonicalize(payload)).digest("hex")
}

function computeAgeLabel(
  birthDateStr?: string | null,
  referenceDateStr?: string
): string | null {
  if (!birthDateStr) return null
  const birthDate = new Date(birthDateStr)
  if (Number.isNaN(birthDate.getTime())) return null

  const refDate = referenceDateStr ? new Date(referenceDateStr) : new Date()
  if (Number.isNaN(refDate.getTime())) return null

  let years = refDate.getUTCFullYear() - birthDate.getUTCFullYear()
  let months = refDate.getUTCMonth() - birthDate.getUTCMonth()
  if (refDate.getUTCDate() < birthDate.getUTCDate()) {
    months -= 1
  }
  if (months < 0) {
    years -= 1
    months += 12
  }
  if (years < 0) return null

  if (years === 0) return `${months} month${months === 1 ? "" : "s"}`
  if (months === 0) return `${years} year${years === 1 ? "" : "s"}`
  return `${years} year${years === 1 ? "" : "s"}, ${months} month${months === 1 ? "" : "s"}`
}

function resolveDefaultRegulatoryBody(
  countryCode: string,
  explicitBody?: string | null
): string | null {
  if (explicitBody && explicitBody.trim()) return explicitBody.trim()
  if (countryCode.toUpperCase() === "VE") return "FPV"
  return null
}

function encryptTextArray(items: string[] | undefined): string[] {
  return (items ?? [])
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => encryptClinicalData(item))
}

function encryptStringRecord(
  obj: Record<string, unknown> | undefined
): Record<string, string> {
  const encrypted: Record<string, string> = {}
  for (const [key, val] of Object.entries(obj ?? {})) {
    if (typeof val === "string" && val.trim()) {
      encrypted[key] = encryptClinicalData(val.trim())
    }
  }
  return encrypted
}

function buildCode(prefix: string): string {
  const year = new Date().getFullYear()
  const suffix = Math.floor(1000 + Math.random() * 9000)
  return `${prefix}-${year}-${suffix}`
}

async function resolvePractitionerCredentials(
  supabase: Awaited<ReturnType<typeof createClient>>,
  practitionerId: string,
  specialty: string,
  fallbackName?: string | null,
  fallbackSpecialty?: string | null,
  practiceLocation?: string
) {
  const [{ data: licenses }, { data: specRow }] = await Promise.all([
    supabase
      .from("practitioner_licenses")
      .select(
        "id, credential_code, credential_type, issuing_body, jurisdiction, scope, status"
      )
      .eq("practitioner_id", practitionerId)
      .is("deleted_at", null)
      .order("created_at", { ascending: false }),
    supabase
      .from("practitioner_specialties")
      .select("license_number, specialty")
      .eq("practitioner_id", practitionerId)
      .eq("specialty", specialty)
      .maybeSingle(),
  ])

  const activeLicense =
    (licenses ?? []).find(
      (l) =>
        l.status === "VERIFIED" &&
        /psych|neuro|fpv/i.test(
          `${l.scope ?? ""} ${l.credential_type ?? ""} ${l.issuing_body ?? ""}`
        )
    ) ??
    (licenses ?? []).find((l) => l.status === "VERIFIED") ??
    (licenses ?? [])[0] ??
    null

  const licenseCode =
    activeLicense?.credential_code || specRow?.license_number || ""

  const titleParts = [
    activeLicense?.credential_type ||
      (specialty === "PSYCHIATRY"
        ? "Psychiatrist"
        : specialty === "NEURODEVELOPMENT"
          ? "Neurodevelopment Specialist"
          : fallbackSpecialty || "Psychologist"),
    activeLicense?.issuing_body || null,
  ].filter(Boolean)

  const credentialSummary = [titleParts.join(" - "), licenseCode]
    .filter(Boolean)
    .join(" N° ")

  return {
    practitioner_license_id: activeLicense?.id ?? null,
    jurisdiction: activeLicense?.jurisdiction ?? null,
    signature: {
      name: fallbackName?.trim() || "Specialist",
      credential: credentialSummary || undefined,
      license_code: licenseCode || undefined,
      issuing_body: activeLicense?.issuing_body || undefined,
      location: practiceLocation?.trim() || "Psychology Consultation",
    },
  }
}

export async function upsertPsychologyRecordAction(input: unknown) {
  const rawInput = (input || {}) as Record<string, unknown>

  const parsedResult = upsertPsychologyRecordSchema.safeParse(rawInput)
  if (!parsedResult.success) {
    const errorMessages = parsedResult.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join(", ")
    throw new Error(`Validation failed: ${errorMessages}`)
  }

  const data = parsedResult.data
  if (!PSYCH_SPECIALTIES.has(data.specialty)) {
    throw new Error("Invalid specialty for a psychology record.")
  }

  const { actor } = await requireActiveActor()
  const supabase = await createClient()

  const isExecutive = hasExecutiveClinicalAccess(actor)
  if (!isExecutive && !isPsychologySpecialist(actor)) {
    await logAuditEvent(
      supabase,
      {
        actionType: AUDIT_ACTIONS.FORBIDDEN_ACCESS,
        targetTable: "psychology_records",
        ipAddress: actor.ip_address,
        metadata: {
          deniedOperation: "upsert_record",
          reason: "missing_psychology_specialty",
          patientId: data.patient_id,
          actorRole: actor.role,
          actorSpecialty: actor.specialty,
          actorSpecialties: actor.specialties,
        },
      },
      actor.ip_address
    )
    throw new Error(
      "Forbidden: Psychology specialty or executive clinical access is required."
    )
  }

  let isAssignedToPatient = isExecutive
  if (!isExecutive) {
    const { data: assignment } = await supabase
      .from("patient_assignments")
      .select("id")
      .eq("patient_id", data.patient_id)
      .eq("practitioner_id", actor.id)
      .maybeSingle()
    isAssignedToPatient = Boolean(assignment)
  }

  // Always check for the patient's single active longitudinal psychology record
  const { data: existingRecord } = await supabase
    .from("psychology_records")
    .select("id, practitioner_id, specialty, record_code, record_identifier")
    .eq("patient_id", data.patient_id)
    .is("deleted_at", null)
    .maybeSingle()

  const crudScope = resolveCrudScope(actor, "PSYCHOLOGY_SUITE", {
    ownerPractitionerId: existingRecord?.practitioner_id ?? null,
    isAssignedToPatient,
    recordSpecialty: existingRecord?.specialty ?? data.specialty,
  })

  if (existingRecord) {
    if (!crudScope.canUpdate) {
      await logAuditEvent(
        supabase,
        {
          actionType: AUDIT_ACTIONS.FORBIDDEN_ACCESS,
          targetTable: "psychology_records",
          targetRecordId: existingRecord.id,
          ipAddress: actor.ip_address,
          metadata: {
            deniedOperation: "update",
            domain: "PSYCHOLOGY_SUITE",
            patientId: data.patient_id,
            actorRole: actor.role,
            actorSpecialty: actor.specialty,
          },
        },
        actor.ip_address
      )
      throw new Error(
        "Forbidden: You do not have permission to update this psychology record."
      )
    }
  } else if (!crudScope.canCreate) {
    await logAuditEvent(
      supabase,
      {
        actionType: AUDIT_ACTIONS.FORBIDDEN_ACCESS,
        targetTable: "psychology_records",
        ipAddress: actor.ip_address,
        metadata: {
          deniedOperation: "create",
          domain: "PSYCHOLOGY_SUITE",
          patientId: data.patient_id,
          actorRole: actor.role,
          actorSpecialty: actor.specialty,
        },
      },
      actor.ip_address
    )
    throw new Error(
      "Forbidden: You do not have permission to create a psychology record."
    )
  }

  const countryCode = data.country_code.toUpperCase()
  const regulatoryBody = resolveDefaultRegulatoryBody(
    countryCode,
    data.regulatory_body
  )

  const encryptedPayload = {
    specialty: data.specialty,
    country_code: countryCode,
    regulatory_body: regulatoryBody,
    motive_of_consultation: data.motive_of_consultation
      ? encryptClinicalData(data.motive_of_consultation)
      : null,
    background_summary: data.background_summary
      ? encryptClinicalData(data.background_summary)
      : null,
    education_level: data.education_level ?? null,
    occupation: data.occupation ?? null,
    therapeutic_approach: data.therapeutic_approach ?? null,
    treatment_plan: data.treatment_plan
      ? encryptClinicalData(data.treatment_plan)
      : null,
    treatment_goals: encryptTextArray(data.treatment_goals),
    current_diagnosis: data.current_diagnosis
      ? encryptClinicalData(data.current_diagnosis)
      : null,
    secondary_diagnoses: encryptTextArray(data.secondary_diagnoses),
    status: data.status,
    metadata: data.metadata,
    updated_at: new Date().toISOString(),
  }

  let recordId: string

  if (existingRecord) {
    const resolvedPractitionerId = isExecutive
      ? (rawInput.practitioner_id as string | undefined) ||
        existingRecord.practitioner_id ||
        actor.id
      : existingRecord.practitioner_id || actor.id

    const { data: updated, error } = await supabase
      .from("psychology_records")
      .update({
        ...encryptedPayload,
        practitioner_id: resolvedPractitionerId,
      })
      .eq("id", existingRecord.id)
      .select("id")
      .single()

    if (error || !updated) {
      throw new Error(error?.message || "Failed to update psychology record.")
    }
    recordId = updated.id
  } else {
    const recordCode = buildCode("PSY")
    const recordIdentifier = `${recordCode}-${data.patient_id.slice(0, 8).toUpperCase()}`

    const { data: inserted, error } = await supabase
      .from("psychology_records")
      .insert({
        ...encryptedPayload,
        record_code: recordCode,
        record_identifier: recordIdentifier,
        patient_id: data.patient_id,
        practitioner_id: actor.id,
      })
      .select("id")
      .single()

    if (error || !inserted) {
      throw new Error(error?.message || "Failed to create psychology record.")
    }
    recordId = inserted.id
  }

  await logAuditEvent(
    supabase,
    {
      actionType: AUDIT_ACTIONS.UPSERT_PSYCHOLOGY_RECORD,
      targetTable: "psychology_records",
      targetRecordId: recordId,
      ipAddress: actor.ip_address,
      metadata: {
        operation: existingRecord ? "update" : "create",
        patientId: data.patient_id,
        specialty: data.specialty,
        countryCode,
        regulatoryBody,
      },
    },
    actor.ip_address
  )

  revalidatePath(`/dashboard/patients/${data.patient_id}`)
  revalidatePath(`/dashboard/patients/${data.patient_id}/psychology`)

  return { success: true, recordId }
}

export async function savePsychologyReportAction(input: unknown) {
  const rawInput = (input || {}) as Record<string, unknown>

  const parsedResult = createPsychologyReportSchema.safeParse(rawInput)
  if (!parsedResult.success) {
    const errorMessages = parsedResult.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join(", ")
    throw new Error(`Validation failed: ${errorMessages}`)
  }

  const data = parsedResult.data
  const { actor } = await requireActiveActor()
  const supabase = await createClient()

  const isExecutive = hasExecutiveClinicalAccess(actor)
  if (!isExecutive && !isPsychologySpecialist(actor)) {
    await logAuditEvent(
      supabase,
      {
        actionType: AUDIT_ACTIONS.FORBIDDEN_ACCESS,
        targetTable: "psychology_reports",
        targetRecordId: data.id ?? null,
        ipAddress: actor.ip_address,
        metadata: {
          deniedOperation: data.id ? "update" : "create",
          reason: "missing_psychology_specialty",
          patientId: data.patient_id,
          psychologyRecordId: data.psychology_record_id,
          actorRole: actor.role,
          actorSpecialty: actor.specialty,
          actorSpecialties: actor.specialties,
        },
      },
      actor.ip_address
    )
    throw new Error(
      "Forbidden: Psychology specialty or executive clinical access is required."
    )
  }

  let isAssignedToPatient = isExecutive
  if (!isExecutive) {
    const { data: assignment } = await supabase
      .from("patient_assignments")
      .select("id")
      .eq("patient_id", data.patient_id)
      .eq("practitioner_id", actor.id)
      .maybeSingle()
    isAssignedToPatient = Boolean(assignment)
  }

  const [{ data: record }, { data: patientRow }] = await Promise.all([
    supabase
      .from("psychology_records")
      .select(
        "id, patient_id, practitioner_id, specialty, country_code, regulatory_body, education_level, motive_of_consultation, therapeutic_approach, treatment_plan, treatment_goals, current_diagnosis, secondary_diagnoses, status"
      )
      .eq("id", data.psychology_record_id)
      .is("deleted_at", null)
      .maybeSingle(),
    supabase
      .from("patients")
      .select("id, full_name, date_of_birth, partner_id")
      .eq("id", data.patient_id)
      .maybeSingle(),
  ])

  if (!record) {
    throw new Error("Longitudinal psychology record not found.")
  }
  if (!patientRow) {
    throw new Error("Patient not found.")
  }

  const crudScope = resolveCrudScope(actor, "PSYCHOLOGY_SUITE", {
    ownerPractitionerId: record.practitioner_id,
    isAssignedToPatient,
    recordSpecialty: record.specialty,
  })

  if (data.id ? !crudScope.canUpdate : !crudScope.canCreate) {
    await logAuditEvent(
      supabase,
      {
        actionType: AUDIT_ACTIONS.FORBIDDEN_ACCESS,
        targetTable: "psychology_reports",
        targetRecordId: data.id,
        ipAddress: actor.ip_address,
        metadata: {
          deniedOperation: data.id ? "update" : "create",
          domain: "PSYCHOLOGY_SUITE",
          patientId: data.patient_id,
          psychologyRecordId: record.id,
          actorRole: actor.role,
          actorSpecialty: actor.specialty,
        },
      },
      actor.ip_address
    )
    throw new Error(
      "Forbidden: You do not have permission to save this psychology report."
    )
  }

  const countryCode = (data.country_code || record.country_code || "VE")
    .trim()
    .toUpperCase()
  const regulatoryBody = resolveDefaultRegulatoryBody(
    countryCode,
    data.regulatory_body ?? record.regulatory_body
  )

  const signer = await resolvePractitionerCredentials(
    supabase,
    actor.id,
    record.specialty,
    actor.full_name,
    actor.specialty,
    data.practice_location
  )

  const computedAgeAtEval = computeAgeLabel(
    patientRow.date_of_birth,
    data.evaluation_date
  )

  const signedAt =
    data.status === "FINALIZED" || data.status === "AMENDED"
      ? new Date().toISOString()
      : null

  // Compute cryptographic hash over canonical plaintext before encrypting clinical fields
  const signatureHash = signedAt
    ? buildReportSignatureHash({
        patientId: patientRow.id,
        psychologyRecordId: record.id,
        sessionNumber: data.session_number,
        reportType: data.report_type,
        countryCode,
        regulatoryBody,
        evaluationDate: data.evaluation_date,
        reportDate: data.report_date,
        signerId: actor.id,
        licenseCode: signer.signature.license_code ?? null,
        signedAt,
        motiveOfConsultation: data.motive_of_consultation ?? null,
        testsSummary: data.tests_summary ?? null,
        primaryDiagnosis: data.primary_diagnosis ?? null,
        secondaryDiagnoses: data.secondary_diagnoses,
        generalConclusion: data.general_conclusion ?? null,
        recommendations: data.recommendations,
        interventionAreas: data.intervention_areas,
      })
    : null

  const encryptedReportPayload = {
    psychology_record_id: record.id,
    appointment_id: data.appointment_id ?? null,
    patient_id: data.patient_id,
    practitioner_id: actor.id,
    practitioner_license_id: signer.practitioner_license_id,
    country_code: countryCode,
    regulatory_body: regulatoryBody,
    session_number: data.session_number,
    report_type: data.report_type,
    evaluation_date: data.evaluation_date,
    evaluation_period: data.evaluation_period ?? null,
    report_date: data.report_date,
    patient_age_at_eval: computedAgeAtEval,
    education_level: data.education_level ?? record.education_level ?? null,
    motive_of_consultation: data.motive_of_consultation
      ? encryptClinicalData(data.motive_of_consultation)
      : null,
    exploration_methods: encryptTextArray(data.exploration_methods),
    physical_appearance: data.physical_appearance
      ? encryptClinicalData(data.physical_appearance)
      : null,
    behavior_during_evaluation: data.behavior_during_evaluation
      ? encryptClinicalData(data.behavior_during_evaluation)
      : null,
    cognitive_affective_areas: encryptStringRecord(
      data.cognitive_affective_areas
    ),
    applied_tests: encryptTextArray(data.applied_tests),
    tests_summary: data.tests_summary
      ? encryptClinicalData(data.tests_summary)
      : null,
    primary_diagnosis: data.primary_diagnosis
      ? encryptClinicalData(data.primary_diagnosis)
      : null,
    secondary_diagnoses: encryptTextArray(data.secondary_diagnoses),
    general_conclusion: data.general_conclusion
      ? encryptClinicalData(data.general_conclusion)
      : null,
    recommendations: encryptTextArray(data.recommendations),
    intervention_areas: encryptStringRecord(data.intervention_areas),
    professional_signature: {
      ...signer.signature,
      country_code: countryCode,
      regulatory_body: regulatoryBody,
      signed_at: signedAt,
    },
    record_snapshot: {
      record_id: record.id,
      specialty: record.specialty,
      country_code: record.country_code,
      regulatory_body: record.regulatory_body,
      captured_at: new Date().toISOString(),
    },
    signed_at: signedAt,
    signature_hash: signatureHash,
    signer_ip: actor.ip_address ?? null,
    signer_user_agent: actor.user_agent ?? null,
    status: data.status,
    updated_at: new Date().toISOString(),
  }

  let persistedReportId: string

  if (data.id) {
    const { data: updated, error } = await supabase
      .from("psychology_reports")
      .update(encryptedReportPayload)
      .eq("id", data.id)
      .select("id")
      .single()

    if (error || !updated) {
      throw new Error(error?.message || "Failed to update psychology report.")
    }
    persistedReportId = updated.id
  } else {
    const reportCode = buildCode("INF")
    const { data: inserted, error } = await supabase
      .from("psychology_reports")
      .insert({
        ...encryptedReportPayload,
        report_code: reportCode,
      })
      .select("id")
      .single()

    if (error || !inserted) {
      throw new Error(error?.message || "Failed to create psychology report.")
    }
    persistedReportId = inserted.id
  }

  if (signedAt && signatureHash) {
    await logAuditEvent(
      supabase,
      {
        actionType: AUDIT_ACTIONS.SIGN_PSYCHOLOGY_REPORT,
        targetTable: "psychology_reports",
        targetRecordId: persistedReportId,
        ipAddress: actor.ip_address,
        metadata: {
          patientId: data.patient_id,
          psychologyRecordId: record.id,
          sessionNumber: data.session_number,
          reportType: data.report_type,
          countryCode,
          regulatoryBody,
          signatureHashPrefix: signatureHash.slice(0, 12),
        },
      },
      actor.ip_address
    )
  }

  revalidatePath(`/dashboard/patients/${data.patient_id}`)
  revalidatePath(`/dashboard/patients/${data.patient_id}/psychology`)

  return { success: true, reportId: persistedReportId }
}
