/**
 * @file dental-odontogram.ts
 * @description Server actions for loading dental catalogs, reading immutable FDI
 * odontogram session history, and atomically saving a clinical session +
 * odontogram snapshot + optional financial transaction.
 */

"use server"

import { revalidatePath } from "next/cache"
import { saveDentalSessionSchema } from "@/lib/schemas/dental"
import {
  requireActiveActor,
  requireDomainOperation,
} from "@/lib/auth/server-guard"
import {
  resolveCrudScope,
  hasExecutiveClinicalAccess,
} from "@/lib/auth/permissions"
import type {
  DentalCondition,
  DentalProcedureTariff,
  OdontogramSessionRecord,
} from "@/lib/types/dental"
import type { DentalActionResult } from "@/app/actions/dental-records"

/**
 * Fetches active dental conditions and regional procedure tariffs.
 *
 * @param countryCode - Optional ISO country filter (e.g. `'AR'`, `'VE'`, `'CO'`, `'BR'`, `'US'`).
 */
export async function getDentalCatalogsAction(countryCode?: string): Promise<
  DentalActionResult<{
    conditions: DentalCondition[]
    tariffs: DentalProcedureTariff[]
  }>
> {
  let supabase: Awaited<ReturnType<typeof requireActiveActor>>["supabase"]
  try {
    const auth = await requireActiveActor()
    supabase = auth.supabase
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Unauthorized",
    }
  }

  const conditionsQuery = supabase
    .from("dental_conditions")
    .select("*")
    .eq("is_active", true)
    .order("code", { ascending: true })

  let tariffsQuery = supabase
    .from("dental_procedure_tariffs")
    .select("*")
    .eq("is_active", true)
    .order("internal_code", { ascending: true })

  if (countryCode) {
    tariffsQuery = tariffsQuery.eq("country_code", countryCode)
  }

  const [
    { data: conditions, error: condErr },
    { data: tariffs, error: tarErr },
  ] = await Promise.all([conditionsQuery, tariffsQuery])

  if (condErr || tarErr) {
    return {
      success: false,
      error: condErr?.message ?? tarErr?.message ?? "Catalog load failed",
    }
  }

  return {
    success: true,
    data: {
      conditions: (conditions ?? []) as DentalCondition[],
      tariffs: (tariffs ?? []) as DentalProcedureTariff[],
    },
  }
}

/**
 * Lists immutable odontogram session snapshots and their entries for a patient.
 *
 * @param patientId - Patient UUID.
 * @param dentalRecordId - Optional master dental record UUID filter.
 */
export async function listOdontogramSessionsAction(
  patientId: string,
  dentalRecordId?: string
): Promise<DentalActionResult<OdontogramSessionRecord[]>> {
  let supabase: Awaited<ReturnType<typeof requireActiveActor>>["supabase"]
  let actor: Awaited<ReturnType<typeof requireActiveActor>>["actor"]

  try {
    const auth = await requireActiveActor()
    supabase = auth.supabase
    actor = auth.actor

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

    const scope = resolveCrudScope(actor, "DENTAL_SUITE", {
      isAssignedToPatient,
      recordSpecialty: "DENTISTRY",
    })

    if (!scope.canView) {
      return {
        success: false,
        error:
          "Forbidden: Insufficient permissions to view odontogram sessions.",
      }
    }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Unauthorized",
    }
  }

  let query = supabase
    .from("odontogram_sessions")
    .select(
      `
      id,
      dental_record_id,
      clinical_record_id,
      appointment_id,
      patient_id,
      practitioner_id,
      session_number,
      dentition_type,
      session_notes,
      recorded_at,
      odontogram_entries (
        id,
        tooth_fdi,
        surface,
        condition_id,
        status,
        notes
      )
    `
    )
    .eq("patient_id", patientId)
    .order("session_number", { ascending: false })

  if (dentalRecordId) {
    query = query.eq("dental_record_id", dentalRecordId)
  }

  const { data, error } = await query
  if (error) {
    return { success: false, error: error.message }
  }

  const sessions: OdontogramSessionRecord[] = (data ?? []).map((row) => ({
    id: row.id,
    dental_record_id: row.dental_record_id,
    clinical_record_id: row.clinical_record_id,
    appointment_id: row.appointment_id,
    patient_id: row.patient_id,
    practitioner_id: row.practitioner_id,
    session_number: row.session_number,
    dentition_type: row.dentition_type,
    session_notes: row.session_notes,
    recorded_at: row.recorded_at,
    entries: Array.isArray(row.odontogram_entries)
      ? row.odontogram_entries
      : [],
  }))

  return { success: true, data: sessions }
}

/**
 * Saves an immutable odontogram session snapshot, inserts its findings, links a
 * `clinical_records` entry, and optionally creates a `financial_transactions` record.
 * Rolls back created rows if a downstream step fails.
 *
 * @param input - Session payload matching `saveDentalSessionSchema`.
 */
export async function saveDentalSessionAction(input: unknown): Promise<
  DentalActionResult<{
    sessionId: string
    clinicalRecordId: string
    transactionId?: string
  }>
> {
  const parsed = saveDentalSessionSchema.safeParse(input)
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues.map((i) => i.message).join("; "),
    }
  }

  const values = parsed.data
  const domain =
    values.specialty === "ORTHODONTICS" ? "ORTHODONTICS_SUITE" : "DENTAL_SUITE"

  let supabase: Awaited<ReturnType<typeof requireDomainOperation>>["supabase"]
  let actor: Awaited<ReturnType<typeof requireDomainOperation>>["actor"]

  try {
    const baseAuth = await requireDomainOperation(domain, "create", {
      ownerPractitionerId: null,
      isAssignedToPatient: true,
      recordSpecialty: values.specialty,
    })
    supabase = baseAuth.supabase
    actor = baseAuth.actor

    const { data: dentalRecord, error: drError } = await supabase
      .from("dental_records")
      .select("id, practitioner_id, patient_id")
      .eq("id", values.dentalRecordId)
      .single()

    if (drError || !dentalRecord) {
      return { success: false, error: "Master dental record not found" }
    }

    const isExecutive = hasExecutiveClinicalAccess(actor)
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

    const recordScope = resolveCrudScope(actor, domain, {
      ownerPractitionerId: dentalRecord.practitioner_id,
      isAssignedToPatient,
      recordSpecialty: values.specialty,
    })

    if (!recordScope.canCreate || !recordScope.canUpdate) {
      return {
        success: false,
        error:
          "Forbidden: practitioner does not own or have write scope for this dental record",
      }
    }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Unauthorized",
    }
  }

  const { data: latestSession } = await supabase
    .from("odontogram_sessions")
    .select("session_number")
    .eq("dental_record_id", values.dentalRecordId)
    .order("session_number", { ascending: false })
    .limit(1)
    .maybeSingle()

  const nextSessionNumber = (latestSession?.session_number ?? 0) + 1

  // 1. Create linked clinical_records row
  const { data: clinicalRecord, error: crError } = await supabase
    .from("clinical_records")
    .insert({
      patient_id: values.patientId,
      practitioner_id: actor.id,
      specialty: values.specialty,
      session_number: nextSessionNumber,
      diagnosis_summary: values.diagnosisSummary,
      clinical_notes: values.sessionNotes?.trim() || values.diagnosisSummary,
      metadata: {
        source: "dental_odontogram_suite",
        appointment_id: values.appointmentId ?? null,
        dentition_type: values.dentitionType,
        findings_count: values.entries.length,
      },
    })
    .select("id")
    .single()

  if (crError || !clinicalRecord) {
    return {
      success: false,
      error: crError?.message ?? "Failed to create clinical record",
    }
  }

  // 2. Create immutable odontogram session snapshot
  const { data: sessionRow, error: sessError } = await supabase
    .from("odontogram_sessions")
    .insert({
      dental_record_id: values.dentalRecordId,
      clinical_record_id: clinicalRecord.id,
      appointment_id: values.appointmentId ?? null,
      patient_id: values.patientId,
      practitioner_id: actor.id,
      session_number: nextSessionNumber,
      dentition_type: values.dentitionType,
      session_notes: values.sessionNotes || null,
    })
    .select("id")
    .single()

  if (sessError || !sessionRow) {
    await supabase.from("clinical_records").delete().eq("id", clinicalRecord.id)
    return {
      success: false,
      error: sessError?.message ?? "Failed to create odontogram session",
    }
  }

  // 3. Insert odontogram entries
  if (values.entries.length > 0) {
    const entryRows = values.entries.map((e) => ({
      odontogram_session_id: sessionRow.id,
      tooth_fdi: e.tooth_fdi,
      surface: e.surface,
      condition_id: e.condition_id,
      status: e.status,
      notes: e.notes ?? null,
    }))

    const { error: entriesError } = await supabase
      .from("odontogram_entries")
      .insert(entryRows)
    if (entriesError) {
      await supabase
        .from("odontogram_sessions")
        .delete()
        .eq("id", sessionRow.id)
      await supabase
        .from("clinical_records")
        .delete()
        .eq("id", clinicalRecord.id)
      return { success: false, error: entriesError.message }
    }
  }

  // 4. Optional financial transaction bridge
  let transactionId: string | undefined
  if (values.billing && values.billing.price > 0) {
    const serviceType =
      values.specialty === "ORTHODONTICS"
        ? "ORTHODONTIC_TREATMENT"
        : "DENTAL_PROCEDURE"
    const isCorporate = Boolean(
      values.billing.isCorporateBilling && values.billing.partnerId
    )

    const { data: txRow, error: txError } = await supabase
      .from("financial_transactions")
      .insert({
        practitioner_id: actor.id,
        service_type: serviceType,
        reference_id: sessionRow.id,
        amount: values.billing.price,
        currency: values.billing.currency,
        status: values.billing.isPaid ? "PAID" : "PENDING",
        payment_status: values.billing.isPaid ? "PAID" : "PENDING",
        payment_method: values.billing.paymentMethod ?? null,
        is_corporate_billing: isCorporate,
        billed_to_partner_id: isCorporate ? values.billing.partnerId : null,
        paid_at: values.billing.isPaid ? new Date().toISOString() : null,
      })
      .select("id")
      .single()

    if (txError || !txRow) {
      return {
        success: false,
        error: `Session saved (${sessionRow.id}), but billing transaction failed: ${txError?.message ?? "unknown"}`,
      }
    }
    transactionId = txRow.id
  }

  revalidatePath(`/dashboard/patients/${values.patientId}`)
  revalidatePath("/dashboard/records")
  revalidatePath("/dashboard/invoices")

  return {
    success: true,
    data: {
      sessionId: sessionRow.id,
      clinicalRecordId: clinicalRecord.id,
      transactionId,
    },
  }
}
