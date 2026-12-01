/**
 * @file dental-records.ts
 * @description Server actions for managing master dental and orthodontic expedients
 * and their 1:1 craniofacial, functional, cephalometric (Ricketts/McNamara),
 * facial biotype, and VTO/APO sub-analyses with AES-256-GCM field encryption.
 */

"use server"

import { revalidatePath } from "next/cache"
import { getTranslations } from "next-intl/server"
import { dentalRecordUpsertSchema } from "@/lib/schemas/dental"
import {
  requireActiveActor,
  requireDomainOperation,
} from "@/lib/auth/server-guard"
import {
  resolveCrudScope,
  hasExecutiveClinicalAccess,
} from "@/lib/auth/permissions"
import {
  decryptNullableClinicalData,
  encryptClinicalData,
} from "@/lib/security/encryption"
import { hydrateDentalConsentRow } from "@/lib/security/dental-consent-crypto"
import type {
  DentalFacialAnalysis,
  DentalFacialType,
  DentalFunctionalAnalysis,
  DentalInformedConsent,
  DentalMcNamaraAnalysis,
  DentalRecord,
  DentalRickettsCephalogram,
  DentalVtoPlanning,
} from "@/lib/types/dental"

/** Standard result envelope returned by dental server actions. */
export interface DentalActionResult<T = unknown> {
  success: boolean
  data?: T
  error?: string
}

export interface PatientIdentitySummary {
  fullName: string | null
  identificationNumber: string | null
}

function encryptOptionalField(value: string | null | undefined): string | null {
  if (!value) return null
  return encryptClinicalData(value)
}

function hydrateDentalRecordRow<
  T extends {
    background_summary?: string | null
    treatment_plan?: string | null
    prognosis?: string | null
  },
>(row: T): T {
  return {
    ...row,
    background_summary:
      row.background_summary !== undefined
        ? decryptNullableClinicalData(row.background_summary)
        : row.background_summary,
    treatment_plan:
      row.treatment_plan !== undefined
        ? decryptNullableClinicalData(row.treatment_plan)
        : row.treatment_plan,
    prognosis:
      row.prognosis !== undefined
        ? decryptNullableClinicalData(row.prognosis)
        : row.prognosis,
  }
}

/**
 * Fetches a master dental/orthodontic record along with its 1:1 sub-analyses
 * and informed consents for a patient.
 *
 * @param patientId - Target patient UUID.
 * @returns Master `DentalRecord` or `null` if none exists yet.
 */
export async function getDentalRecordByPatientAction(
  patientId: string
): Promise<DentalActionResult<DentalRecord | null>> {
  const t = await getTranslations("DentalRecords")

  let supabase: Awaited<ReturnType<typeof requireActiveActor>>["supabase"]
  let actor: Awaited<ReturnType<typeof requireActiveActor>>["actor"]

  try {
    const auth = await requireActiveActor()
    supabase = auth.supabase
    actor = auth.actor
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : t("errors.unauthorized"),
    }
  }

  const { data: record, error: recError } = await supabase
    .from("dental_records")
    .select("*")
    .eq("patient_id", patientId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle()

  if (recError) {
    return { success: false, error: recError.message }
  }

  if (!record) {
    return { success: true, data: null }
  }

  const isExecutive = hasExecutiveClinicalAccess(actor)
  let isAssignedToPatient = isExecutive
  if (!isExecutive) {
    const { data: assignment } = await supabase
      .from("patient_assignments")
      .select("id")
      .eq("patient_id", patientId)
      .eq("practitioner_id", actor.id)
      .maybeSingle()
    isAssignedToPatient = Boolean(assignment)
  }

  const domain =
    String(record.specialty ?? "").toUpperCase() === "ORTHODONTICS"
      ? "ORTHODONTICS_SUITE"
      : "DENTAL_SUITE"

  const scope = resolveCrudScope(actor, domain, {
    ownerPractitionerId: record.practitioner_id,
    isAssignedToPatient,
    recordSpecialty: record.specialty ?? "DENTISTRY",
  })

  if (!scope.canView) {
    return {
      success: false,
      error: t("errors.forbiddenView"),
    }
  }

  const [
    { data: facial },
    { data: functional },
    { data: ricketts },
    { data: mcnamara },
    { data: facialType },
    { data: vtoPlanning },
    { data: consents },
  ] = await Promise.all([
    supabase
      .from("dental_facial_analyses")
      .select("*")
      .eq("dental_record_id", record.id)
      .maybeSingle(),
    supabase
      .from("dental_functional_analyses")
      .select("*")
      .eq("dental_record_id", record.id)
      .maybeSingle(),
    supabase
      .from("dental_ricketts_cephalograms")
      .select("*")
      .eq("dental_record_id", record.id)
      .maybeSingle(),
    supabase
      .from("dental_mcnamara_analyses")
      .select("*")
      .eq("dental_record_id", record.id)
      .maybeSingle(),
    supabase
      .from("dental_facial_types")
      .select("*")
      .eq("dental_record_id", record.id)
      .maybeSingle(),
    supabase
      .from("dental_vto_plannings")
      .select("*")
      .eq("dental_record_id", record.id)
      .maybeSingle(),
    supabase
      .from("dental_informed_consents")
      .select("*")
      .eq("dental_record_id", record.id)
      .order("created_at", { ascending: false }),
  ])

  const hydratedRecord = hydrateDentalRecordRow(record as DentalRecord)
  const hydratedConsents = (consents ?? []).map((c) =>
    hydrateDentalConsentRow(c as DentalInformedConsent)
  )

  return {
    success: true,
    data: {
      ...hydratedRecord,
      facial: facial ?? null,
      functional: functional ?? null,
      ricketts: ricketts ?? null,
      mcnamara: mcnamara ?? null,
      facialType: facialType ?? null,
      vtoPlanning: vtoPlanning ?? null,
      consents: hydratedConsents,
    },
  }
}

/**
 * Creates or updates a master dental/orthodontic expedient.
 *
 * @param input - Validated or raw expedient payload.
 * @returns Persisted `DentalRecord` row with decrypted clinical text fields.
 */
export async function upsertDentalRecordAction(
  input: unknown
): Promise<DentalActionResult<DentalRecord>> {
  const t = await getTranslations("DentalRecords")

  const parsed = dentalRecordUpsertSchema.safeParse(input)
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues.map((i) => i.message).join("; "),
    }
  }

  const values = parsed.data
  const domain =
    String(values.specialty ?? "").toUpperCase() === "ORTHODONTICS"
      ? "ORTHODONTICS_SUITE"
      : "DENTAL_SUITE"

  let supabase: Awaited<ReturnType<typeof requireDomainOperation>>["supabase"]
  let actor: Awaited<ReturnType<typeof requireDomainOperation>>["actor"]
  let isExecutive = false

  try {
    const auth = await requireDomainOperation(
      domain,
      values.id ? "update" : "create",
      {
        ownerPractitionerId: null,
        isAssignedToPatient: false,
        recordSpecialty: values.specialty,
      }
    )
    supabase = auth.supabase
    actor = auth.actor
    isExecutive = hasExecutiveClinicalAccess(actor)

    let existingPractitionerId: string | null = null
    if (values.id) {
      const { data: existingRow } = await supabase
        .from("dental_records")
        .select("practitioner_id")
        .eq("id", values.id)
        .is("deleted_at", null)
        .maybeSingle()

      if (!existingRow) {
        return { success: false, error: t("errors.recordNotFound") }
      }
      existingPractitionerId = existingRow.practitioner_id
    }

    let isAssignedToPatient = isExecutive
    if (!isExecutive) {
      const { data: assignment } = await supabase
        .from("patient_assignments")
        .select("id")
        .eq("patient_id", values.patientId)
        .eq("practitioner_id", actor.id)
        .maybeSingle()
      isAssignedToPatient = Boolean(assignment)
    }

    const scope = resolveCrudScope(actor, domain, {
      ownerPractitionerId: existingPractitionerId,
      isAssignedToPatient,
      recordSpecialty: values.specialty,
    })

    const allowed = values.id ? scope.canUpdate : scope.canCreate
    if (!allowed) {
      return {
        success: false,
        error: t("errors.forbiddenSave"),
      }
    }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : t("errors.unauthorized"),
    }
  }

  const practitionerId =
    isExecutive && values.practitionerId ? values.practitionerId : actor.id

  const stamp = Date.now().toString(36).toUpperCase()
  const recordCode = values.recordCode ?? `DNT-${stamp}`
  const recordIdentifier =
    values.recordIdentifier ??
    `EXP-${values.patientId.slice(0, 8).toUpperCase()}-${stamp}`

  const payload = {
    ...(values.id ? { id: values.id } : {}),
    record_code: recordCode,
    record_identifier: recordIdentifier,
    patient_id: values.patientId,
    practitioner_id: practitionerId,
    specialty: values.specialty,
    background_summary: encryptOptionalField(values.backgroundSummary),
    treatment_start_date: values.treatmentStartDate ?? null,
    treatment_plan: encryptOptionalField(values.treatmentPlan),
    techniques: values.techniques,
    equipments: values.equipments,
    estimated_treatment_time: values.estimatedTreatmentTime ?? null,
    prognosis: encryptOptionalField(values.prognosis),
    status: values.status,
    updated_at: new Date().toISOString(),
  }

  const query = values.id
    ? supabase
        .from("dental_records")
        .update(payload)
        .eq("id", values.id)
        .is("deleted_at", null)
        .select("*")
        .single()
    : supabase.from("dental_records").insert(payload).select("*").single()

  const { data, error: dbError } = await query
  if (dbError || !data) {
    return {
      success: false,
      error: dbError?.message ?? t("errors.saveFailed"),
    }
  }

  try {
    await supabase.from("patient_assignments").upsert(
      {
        patient_id: values.patientId,
        practitioner_id: practitionerId,
        specialty: values.specialty || actor.specialty || "DENTISTRY",
      },
      { onConflict: "patient_id,practitioner_id,specialty" }
    )
  } catch {
    // Non-fatal if environment RLS restricts direct assignment upserts
  }

  revalidatePath(`/dashboard/patients/${values.patientId}`)
  revalidatePath("/dashboard/records")
  return {
    success: true,
    data: hydrateDentalRecordRow(data as DentalRecord),
  }
}

/**
 * Upserts the 1:1 orthodontic sub-analyses (facial, functional, Ricketts,
 * McNamara, facial biotype/discrepancy, and VTO/APO planning) for a dental record.
 *
 * @param dentalRecordId - Parent `dental_records.id`.
 * @param patientId - Patient UUID for path revalidation.
 * @param subAnalyses - Partial sub-analysis objects to persist.
 */
export async function upsertOrthodonticSubAnalysesAction(
  dentalRecordId: string,
  patientId: string,
  subAnalyses: {
    facial?: Omit<DentalFacialAnalysis, "dental_record_id"> | null
    functional?: Omit<DentalFunctionalAnalysis, "dental_record_id"> | null
    ricketts?: Omit<DentalRickettsCephalogram, "dental_record_id"> | null
    mcnamara?: Omit<DentalMcNamaraAnalysis, "dental_record_id"> | null
    facialType?: Omit<
      DentalFacialType,
      "dental_record_id" | "total_discrepancy"
    > | null
    vtoPlanning?: Omit<DentalVtoPlanning, "dental_record_id"> | null
  }
): Promise<DentalActionResult<void>> {
  const t = await getTranslations("DentalRecords")

  let supabase: Awaited<ReturnType<typeof requireActiveActor>>["supabase"]
  let actor: Awaited<ReturnType<typeof requireActiveActor>>["actor"]

  try {
    const auth = await requireActiveActor()
    supabase = auth.supabase
    actor = auth.actor
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : t("errors.unauthorized"),
    }
  }

  const { data: parent, error: parentError } = await supabase
    .from("dental_records")
    .select("id, practitioner_id, specialty")
    .eq("id", dentalRecordId)
    .is("deleted_at", null)
    .single()

  if (parentError || !parent) {
    return { success: false, error: t("errors.recordNotFound") }
  }

  const isExecutive = hasExecutiveClinicalAccess(actor)
  let isAssignedToPatient = isExecutive
  if (!isExecutive) {
    const { data: assignment } = await supabase
      .from("patient_assignments")
      .select("id")
      .eq("patient_id", patientId)
      .eq("practitioner_id", actor.id)
      .maybeSingle()
    isAssignedToPatient = Boolean(assignment)
  }

  const domain =
    String(parent.specialty ?? "").toUpperCase() === "ORTHODONTICS"
      ? "ORTHODONTICS_SUITE"
      : "DENTAL_SUITE"

  const scope = resolveCrudScope(actor, domain, {
    ownerPractitionerId: parent.practitioner_id,
    isAssignedToPatient,
    recordSpecialty: parent.specialty ?? "ORTHODONTICS",
  })

  if (!scope.canUpdate) {
    return {
      success: false,
      error: t("errors.forbiddenSubAnalyses"),
    }
  }

  const now = new Date().toISOString()
  const operations: PromiseLike<{ error: { message: string } | null }>[] = []

  if (subAnalyses.facial) {
    operations.push(
      supabase.from("dental_facial_analyses").upsert(
        {
          ...subAnalyses.facial,
          dental_record_id: dentalRecordId,
          updated_at: now,
        },
        { onConflict: "dental_record_id" }
      )
    )
  }
  if (subAnalyses.functional) {
    operations.push(
      supabase.from("dental_functional_analyses").upsert(
        {
          ...subAnalyses.functional,
          dental_record_id: dentalRecordId,
          updated_at: now,
        },
        { onConflict: "dental_record_id" }
      )
    )
  }
  if (subAnalyses.ricketts) {
    operations.push(
      supabase.from("dental_ricketts_cephalograms").upsert(
        {
          ...subAnalyses.ricketts,
          dental_record_id: dentalRecordId,
          updated_at: now,
        },
        { onConflict: "dental_record_id" }
      )
    )
  }
  if (subAnalyses.mcnamara) {
    operations.push(
      supabase.from("dental_mcnamara_analyses").upsert(
        {
          ...subAnalyses.mcnamara,
          dental_record_id: dentalRecordId,
          updated_at: now,
        },
        { onConflict: "dental_record_id" }
      )
    )
  }
  if (subAnalyses.facialType) {
    operations.push(
      supabase.from("dental_facial_types").upsert(
        {
          ...subAnalyses.facialType,
          dental_record_id: dentalRecordId,
          updated_at: now,
        },
        { onConflict: "dental_record_id" }
      )
    )
  }
  if (subAnalyses.vtoPlanning) {
    operations.push(
      supabase.from("dental_vto_plannings").upsert(
        {
          ...subAnalyses.vtoPlanning,
          dental_record_id: dentalRecordId,
          updated_at: now,
        },
        { onConflict: "dental_record_id" }
      )
    )
  }

  const results = await Promise.all(operations)
  const failed = results.find((r) => r.error)
  if (failed?.error) {
    return { success: false, error: failed.error.message }
  }

  revalidatePath(`/dashboard/patients/${patientId}`)
  return { success: true }
}

/**
 * Fetches basic patient identity fields (name and DNI/document/tax ID)
 * for consent and clinical autofill when authorized by RBAC/RLS.
 */
export async function getPatientIdentificationAction(
  patientId: string
): Promise<DentalActionResult<PatientIdentitySummary | null>> {
  const t = await getTranslations("DentalRecords")

  let supabase: Awaited<ReturnType<typeof requireActiveActor>>["supabase"]
  let actor: Awaited<ReturnType<typeof requireActiveActor>>["actor"]

  try {
    const auth = await requireActiveActor()
    supabase = auth.supabase
    actor = auth.actor
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : t("errors.unauthorized"),
    }
  }

  const isExecutive = hasExecutiveClinicalAccess(actor)
  let isAssignedToPatient = isExecutive
  if (!isExecutive) {
    const { data: assignment } = await supabase
      .from("patient_assignments")
      .select("id")
      .eq("patient_id", patientId)
      .eq("practitioner_id", actor.id)
      .maybeSingle()
    isAssignedToPatient = Boolean(assignment)
  }

  const scope = resolveCrudScope(actor, "PATIENTS", {
    isAssignedToPatient,
    recordSpecialty: "DENTISTRY",
  })

  if (!scope.canView) {
    return {
      success: false,
      error: t("errors.forbiddenPatientIdentity"),
    }
  }

  const { data: patient, error } = await supabase
    .from("patients")
    .select("full_name, document_number, tax_id")
    .eq("id", patientId)
    .is("deleted_at", null)
    .maybeSingle()

  if (error) {
    return { success: false, error: error.message }
  }

  if (!patient) {
    return { success: true, data: null }
  }

  return {
    success: true,
    data: {
      fullName: patient.full_name ?? null,
      identificationNumber: patient.document_number || patient.tax_id || null,
    },
  }
}
