/**
 * @file dental-records.ts
 * @description Server actions for managing master dental and orthodontic expedients
 * and their 1:1 craniofacial, functional, cephalometric (Ricketts/McNamara),
 * facial biotype, and VTO/APO sub-analyses.
 */

"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { dentalRecordUpsertSchema } from "@/lib/schemas/dental"
import type {
  DentalFacialAnalysis,
  DentalFacialType,
  DentalFunctionalAnalysis,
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

const PRIVILEGED_ROLES = new Set([
  "SYSTEM_ADMIN",
  "CLINICAL_DIRECTOR",
  "FINANCE_ADMIN",
  "AUDITOR",
])

async function requireAuthenticatedPractitioner() {
  const supabase = await createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return {
      supabase,
      user: null,
      profile: null,
      error: "Unauthorized: active session required",
    }
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, role, specialty, is_active")
    .eq("id", user.id)
    .single()

  if (profileError || !profile || !profile.is_active) {
    return {
      supabase,
      user,
      profile: null,
      error: "Forbidden: inactive or missing profile",
    }
  }

  return { supabase, user, profile, error: null }
}

function canAccessPatientRecord(
  profileRole: string,
  userId: string,
  recordPractitionerId: string,
  isAssigned: boolean
): boolean {
  return (
    PRIVILEGED_ROLES.has(profileRole) ||
    recordPractitionerId === userId ||
    isAssigned
  )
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
  const { supabase, user, profile, error } =
    await requireAuthenticatedPractitioner()
  if (error || !user || !profile) {
    return { success: false, error: error ?? "Unauthorized" }
  }

  const { data: record, error: recError } = await supabase
    .from("dental_records")
    .select("*")
    .eq("patient_id", patientId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle()

  if (recError) {
    return { success: false, error: recError.message }
  }

  if (!record) {
    return { success: true, data: null }
  }

  const { data: assignment } = await supabase
    .from("patient_assignments")
    .select("id")
    .eq("patient_id", patientId)
    .eq("practitioner_id", user.id)
    .maybeSingle()

  if (
    !canAccessPatientRecord(
      profile.role,
      user.id,
      record.practitioner_id,
      Boolean(assignment)
    )
  ) {
    return {
      success: false,
      error: "Forbidden: insufficient access to patient dental record",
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

  return {
    success: true,
    data: {
      ...(record as DentalRecord),
      facial: facial ?? null,
      functional: functional ?? null,
      ricketts: ricketts ?? null,
      mcnamara: mcnamara ?? null,
      facialType: facialType ?? null,
      vtoPlanning: vtoPlanning ?? null,
      consents: consents ?? [],
    },
  }
}

/**
 * Creates or updates a master dental/orthodontic expedient.
 *
 * @param input - Validated or raw expedient payload.
 * @returns Persisted `DentalRecord` row.
 */
export async function upsertDentalRecordAction(
  input: unknown
): Promise<DentalActionResult<DentalRecord>> {
  const parsed = dentalRecordUpsertSchema.safeParse(input)
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues.map((i) => i.message).join("; "),
    }
  }

  const { supabase, user, profile, error } =
    await requireAuthenticatedPractitioner()
  if (error || !user || !profile) {
    return { success: false, error: error ?? "Unauthorized" }
  }

  const values = parsed.data
  const practitionerId =
    PRIVILEGED_ROLES.has(profile.role) && values.practitionerId
      ? values.practitionerId
      : user.id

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
    background_summary: values.backgroundSummary ?? null,
    treatment_start_date: values.treatmentStartDate ?? null,
    treatment_plan: values.treatmentPlan ?? null,
    techniques: values.techniques,
    equipments: values.equipments,
    estimated_treatment_time: values.estimatedTreatmentTime ?? null,
    prognosis: values.prognosis ?? null,
    status: values.status,
    updated_at: new Date().toISOString(),
  }

  const query = values.id
    ? supabase
        .from("dental_records")
        .update(payload)
        .eq("id", values.id)
        .select("*")
        .single()
    : supabase.from("dental_records").insert(payload).select("*").single()

  const { data, error: dbError } = await query
  if (dbError || !data) {
    return {
      success: false,
      error: dbError?.message ?? "Failed to save dental record",
    }
  }

  revalidatePath(`/dashboard/patients/${values.patientId}`)
  revalidatePath("/dashboard/records")
  return { success: true, data: data as DentalRecord }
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
  const { supabase, user, profile, error } =
    await requireAuthenticatedPractitioner()
  if (error || !user || !profile) {
    return { success: false, error: error ?? "Unauthorized" }
  }

  const { data: parent, error: parentError } = await supabase
    .from("dental_records")
    .select("id, practitioner_id")
    .eq("id", dentalRecordId)
    .single()

  if (parentError || !parent) {
    return { success: false, error: "Dental record not found" }
  }

  if (
    !PRIVILEGED_ROLES.has(profile.role) &&
    parent.practitioner_id !== user.id
  ) {
    return {
      success: false,
      error:
        "Forbidden: only the assigned practitioner or privileged staff may update analyses",
    }
  }

  const now = new Date().toISOString()
  const operations: PromiseLike<{ error: { message: string } | null }>[] = []

  if (subAnalyses.facial) {
    operations.push(
      supabase
        .from("dental_facial_analyses")
        .upsert(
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
      supabase
        .from("dental_functional_analyses")
        .upsert(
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
      supabase
        .from("dental_ricketts_cephalograms")
        .upsert(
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
      supabase
        .from("dental_mcnamara_analyses")
        .upsert(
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
      supabase
        .from("dental_facial_types")
        .upsert(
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
      supabase
        .from("dental_vto_plannings")
        .upsert(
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
