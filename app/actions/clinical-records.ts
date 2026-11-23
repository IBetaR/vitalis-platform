/**
 * @file clinical-records.ts
 * @description Server actions for securely creating and updating clinical records with Zod validation,
 * AES-256-GCM encryption, dual-column metadata synchronization, centralized RBAC enforcement,
 * and practitioner license hydration. Payment settlement is handled separately in financial actions.
 */

"use server"

import { createClient } from "@/lib/supabase/server"
import { encryptClinicalData } from "@/lib/security/encryption"
import { revalidatePath } from "next/cache"
import { createClinicalRecordSchema } from "@/lib/schemas/clinical"
import {
  AUDIT_ACTIONS,
  logAuditEvent,
  requireActiveActor,
} from "@/lib/auth/server-guard"
import {
  resolveCrudScope,
  hasExecutiveClinicalAccess,
} from "@/lib/auth/permissions"
import type { CurrencyCode } from "@/lib/types/clinical"

const SUPPORTED_CURRENCIES: CurrencyCode[] = [
  "USD",
  "USDT",
  "USDC",
  "ARS",
  "VES",
  "COP",
]

function normalizeCurrencyCode(raw: unknown): CurrencyCode {
  if (typeof raw === "string") {
    const upper = raw.trim().toUpperCase() as CurrencyCode
    if (SUPPORTED_CURRENCIES.includes(upper)) {
      return upper
    }
  }
  return "USD"
}

function computeAgeLabel(
  birthDateStr?: string | null,
  referenceDateStr?: string
): string {
  if (!birthDateStr) return ""
  const birthDate = new Date(birthDateStr)
  if (Number.isNaN(birthDate.getTime())) return ""

  const refDate = referenceDateStr ? new Date(referenceDateStr) : new Date()
  let age = refDate.getUTCFullYear() - birthDate.getUTCFullYear()
  const monthDiff = refDate.getUTCMonth() - birthDate.getUTCMonth()
  if (
    monthDiff < 0 ||
    (monthDiff === 0 && refDate.getUTCDate() < birthDate.getUTCDate())
  ) {
    age--
  }
  return age >= 0 ? `${age} años` : ""
}

function normalizeSpecialtyForLookup(specialty: string): string {
  const upper = specialty.trim().toUpperCase()
  if (upper === "CLINICAL_REPORT") return "PSYCHOLOGY"
  if (upper === "ODONTOLOGY") return "DENTISTRY"
  return upper
}

function resolvePractitionerTitle(
  lookupSpecialty: string,
  profileSpecialty: string | null | undefined,
  issuingBody: string | null | undefined
): string {
  const suffix = issuingBody ? ` (${issuingBody})` : ""
  if (lookupSpecialty === "PSYCHOLOGY") {
    return `Psicólogo/a${suffix}`
  }
  if (lookupSpecialty === "ORTHODONTICS") {
    return `Ortodoncista${suffix}`
  }
  if (lookupSpecialty === "DENTISTRY") {
    return `Odontólogo/a${suffix}`
  }
  if (profileSpecialty) {
    return `Especialista en ${profileSpecialty}${suffix}`
  }
  return `Especialista${suffix}`
}

export async function upsertClinicalRecordAction(input: unknown) {
  const rawInput = (input || {}) as Record<string, unknown>
  const normalizedInput = {
    ...rawInput,
    diagnosis_summary: rawInput.diagnosis_summary || rawInput.diagnosis || "",
  }

  // 1. Validate incoming payload against strict Zod schema
  const parsedResult = createClinicalRecordSchema.safeParse(normalizedInput)
  if (!parsedResult.success) {
    const errorMessages = parsedResult.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join(", ")
    throw new Error(`Validation failed: ${errorMessages}`)
  }

  const data = parsedResult.data

  // 2. Verify authenticated session and active profile via centralized guard
  const { actor } = await requireActiveActor()
  const supabase = await createClient()

  const isExecutive = hasExecutiveClinicalAccess(actor)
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

  const targetRecordId = (rawInput.record_id as string | undefined) || undefined

  let existingRecord: {
    is_paid?: boolean
    practitioner_id?: string
    specialty?: string | null
  } | null = null

  if (targetRecordId) {
    const { data: foundRecord } = await supabase
      .from("clinical_records")
      .select("is_paid, practitioner_id, specialty")
      .eq("id", targetRecordId)
      .maybeSingle()
    existingRecord = foundRecord
  }

  // 3. Enforce centralized CRUD scope (handles roles, specialty & is_department_head)
  const crudScope = resolveCrudScope(actor, "CLINICAL_RECORDS", {
    ownerPractitionerId: existingRecord?.practitioner_id ?? null,
    isAssignedToPatient,
    recordSpecialty: existingRecord?.specialty ?? data.specialty,
  })

  if (targetRecordId) {
    if (!existingRecord) {
      throw new Error("Clinical record not found.")
    }
    if (!crudScope.canUpdate) {
      await logAuditEvent(
        supabase,
        {
          actionType: AUDIT_ACTIONS.FORBIDDEN_ACCESS,
          targetTable: "clinical_records",
          targetRecordId,
          ipAddress: actor.ip_address,
          metadata: {
            deniedOperation: "update",
            domain: "CLINICAL_RECORDS",
            patientId: data.patient_id,
            recordSpecialty: existingRecord.specialty ?? data.specialty,
            actorRole: actor.role,
            actorSpecialty: actor.specialty,
          },
        },
        actor.ip_address
      )

      throw new Error(
        "Forbidden: You do not have permission to update this clinical record."
      )
    }
  } else if (!crudScope.canCreate) {
    await logAuditEvent(
      supabase,
      {
        actionType: AUDIT_ACTIONS.FORBIDDEN_ACCESS,
        targetTable: "clinical_records",
        ipAddress: actor.ip_address,
        metadata: {
          deniedOperation: "create",
          domain: "CLINICAL_RECORDS",
          patientId: data.patient_id,
          recordSpecialty: data.specialty,
          actorRole: actor.role,
          actorSpecialty: actor.specialty,
        },
      },
      actor.ip_address
    )

    throw new Error(
      "Forbidden: You do not have permissions to create clinical records."
    )
  }

  const lookupSpecialty = normalizeSpecialtyForLookup(data.specialty)

  // Fetch practitioner license from practitioner_licenses (and fallback to practitioner_specialties)
  const [{ data: licenses }, { data: specRow }] = await Promise.all([
    supabase
      .from("practitioner_licenses")
      .select("credential_code, credential_type, issuing_body, status")
      .eq("practitioner_id", actor.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("practitioner_specialties")
      .select("license_number, specialty")
      .eq("practitioner_id", actor.id)
      .eq("specialty", lookupSpecialty)
      .maybeSingle(),
  ])

  const activeLicense =
    licenses?.find((l) => l.status === "VERIFIED") ?? licenses?.[0] ?? null

  const resolvedLicenseCode =
    activeLicense?.credential_code || specRow?.license_number || ""

  const resolvedTitle = resolvePractitionerTitle(
    lookupSpecialty,
    actor.specialty,
    activeLicense?.issuing_body
  )

  // Fetch patient data to hydrate F.P.V. general_data and default partner billing
  const { data: patientRow } = await supabase
    .from("patients")
    .select("full_name, date_of_birth, partner_id")
    .eq("id", data.patient_id)
    .maybeSingle()

  // 5. Encrypt sensitive health data (AES-256-GCM)
  const encryptedDiagnosis = encryptClinicalData(data.diagnosis_summary)
  const encryptedNotes = encryptClinicalData(data.clinical_notes)

  const serviceType = data.service_type || "THERAPIES"
  const rawPrice = Number(data.price)
  const price = Number.isFinite(rawPrice) && rawPrice >= 0 ? rawPrice : 0.0
  const currency = normalizeCurrencyCode(
    (data as { currency?: unknown }).currency ?? rawInput.currency
  )
  const partnerId = data.partner_id ?? patientRow?.partner_id ?? null
  const sessionNumber = Math.max(1, Number(data.session_number) || 1)

  const incomingMeta =
    (data.custom_metadata as Record<string, unknown> | undefined) ??
    (rawInput.metadata as Record<string, unknown> | undefined) ??
    {}

  const recordDate = new Date().toISOString().split("T")[0]

  // Hydrate general_data and practitioner_credentials for psychology records
  let finalMetadata: Record<string, unknown> = { ...incomingMeta }

  if (
    typeof finalMetadata.treatment_plan === "string" &&
    finalMetadata.treatment_plan.trim()
  ) {
    finalMetadata.treatment_plan = encryptClinicalData(
      finalMetadata.treatment_plan
    )
  }

  if (lookupSpecialty === "PSYCHOLOGY") {
    const existingGeneralData =
      incomingMeta.general_data && typeof incomingMeta.general_data === "object"
        ? (incomingMeta.general_data as Record<string, unknown>)
        : {}

    const birthDate =
      (existingGeneralData.birth_date as string | undefined) ||
      patientRow?.date_of_birth ||
      ""
    const ageLabel =
      (existingGeneralData.age as string | undefined) ||
      computeAgeLabel(birthDate, recordDate)

    const rawConsultationReason =
      (existingGeneralData.consultation_reason as string | undefined) ||
      (incomingMeta.motive_of_consultation as string | undefined) ||
      ""

    const existingCreds =
      incomingMeta.practitioner_credentials &&
      typeof incomingMeta.practitioner_credentials === "object"
        ? (incomingMeta.practitioner_credentials as Record<string, unknown>)
        : {}

    finalMetadata = {
      ...finalMetadata,
      general_data: {
        ...existingGeneralData,
        birth_date: birthDate,
        age: ageLabel,
        evaluation_date:
          (existingGeneralData.evaluation_date as string | undefined) ||
          (incomingMeta.evaluation_date as string | undefined) ||
          recordDate,
        report_date:
          (existingGeneralData.report_date as string | undefined) || recordDate,
        schooling:
          (existingGeneralData.schooling as string | undefined) ||
          (incomingMeta.education_level as string | undefined) ||
          "",
        consultation_reason: rawConsultationReason
          ? encryptClinicalData(rawConsultationReason)
          : "",
        exploration_methods: Array.isArray(
          existingGeneralData.exploration_methods
        )
          ? existingGeneralData.exploration_methods
          : Array.isArray(incomingMeta.exploration_methods)
            ? incomingMeta.exploration_methods
            : [],
      },
      practitioner_credentials: {
        ...existingCreds,
        name:
          actor.full_name ||
          (existingCreds.name as string | undefined) ||
          "Especialista",
        title: (existingCreds.title as string | undefined) || resolvedTitle,
        fpv_number:
          resolvedLicenseCode ||
          (existingCreds.fpv_number as string | undefined) ||
          "",
        location:
          (existingCreds.location as string | undefined) ||
          "Consultorio Psicológico",
      },
    }
  }

  let persistedRecordId: string | undefined = targetRecordId

  if (targetRecordId) {
    // --- UPDATE EXISTING RECORD ---
    const preservedIsPaid =
      existingRecord?.is_paid !== undefined
        ? Boolean(existingRecord.is_paid)
        : Boolean(data.is_paid)

    const resolvedPractitionerId = isExecutive
      ? (rawInput.practitioner_id as string | undefined) ||
        existingRecord?.practitioner_id ||
        actor.id
      : existingRecord?.practitioner_id || actor.id

    const updatePayload = {
      practitioner_id: resolvedPractitionerId,
      specialty: data.specialty,
      service_type: serviceType,
      session_number: sessionNumber,
      diagnosis_summary: encryptedDiagnosis,
      diagnosis: encryptedDiagnosis,
      clinical_notes: encryptedNotes,
      price,
      currency,
      is_paid: preservedIsPaid,
      partner_id: partnerId,
      metadata: finalMetadata,
      custom_metadata: finalMetadata,
      updated_at: new Date().toISOString(),
    }

    let { error } = await supabase
      .from("clinical_records")
      .update(updatePayload)
      .eq("id", targetRecordId)

    if (error && error.message.toLowerCase().includes("currency")) {
      const { currency: _ignoredCurrency, ...fallbackPayload } = updatePayload
      const fallbackRes = await supabase
        .from("clinical_records")
        .update(fallbackPayload)
        .eq("id", targetRecordId)
      error = fallbackRes.error
    }

    if (error) {
      console.error("Error updating clinical record:", error.message)
      throw new Error(error.message)
    }
  } else {
    // --- INSERT NEW RECORD ---
    const insertPayload = {
      patient_id: data.patient_id,
      practitioner_id: actor.id,
      specialty: data.specialty,
      service_type: serviceType,
      session_number: sessionNumber,
      diagnosis_summary: encryptedDiagnosis,
      diagnosis: encryptedDiagnosis,
      clinical_notes: encryptedNotes,
      price,
      currency,
      is_paid: false,
      partner_id: partnerId,
      metadata: finalMetadata,
      custom_metadata: finalMetadata,
      status: "COMPLETED",
      date: recordDate,
    }

    let { data: newRecord, error } = await supabase
      .from("clinical_records")
      .insert(insertPayload)
      .select("id")
      .single()

    if (error && error.message.toLowerCase().includes("currency")) {
      const { currency: _ignoredCurrency, ...fallbackInsertPayload } =
        insertPayload
      const fallbackRes = await supabase
        .from("clinical_records")
        .insert(fallbackInsertPayload)
        .select("id")
        .single()
      newRecord = fallbackRes.data
      error = fallbackRes.error
    }

    if (error || !newRecord) {
      console.error("Error creating clinical record:", error?.message)
      throw new Error(error?.message || "Failed to create clinical record.")
    }

    persistedRecordId = newRecord.id
  }

  revalidatePath(`/dashboard/patients/${data.patient_id}`)
  revalidatePath("/dashboard/partners")
  revalidatePath("/dashboard/finance")
  if (persistedRecordId) {
    revalidatePath(`/dashboard/records/${persistedRecordId}`)
  }

  return { success: true, recordId: persistedRecordId }
}
