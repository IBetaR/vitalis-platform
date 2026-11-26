/**
 * @file patients.ts
 * @description Server actions for looking up existing patients by document, creating or
 * updating patient records, handling multi-specialty practitioner assignments, and
 * sanitizing B2B partner attributes with centralized RBAC.
 */

"use server"

import { revalidatePath } from "next/cache"
import {
  AUDIT_ACTIONS,
  logAuditEvent,
  requireDomainOperation,
  requireActiveActor,
} from "@/lib/auth/server-guard"
import {
  resolveCrudScope,
  hasExecutiveClinicalAccess,
} from "@/lib/auth/permissions"
import type { PatientItem } from "@/lib/types/patient"
import type { PatientFormValues } from "@/lib/schemas/patient"

export type PatientMutationValues = PatientFormValues & {
  partner_id?: string | null
  affiliation_code?: string | null
}

export interface ExistingPatientMatch {
  id: string
  full_name: string
  document_type: string
  document_number: string
  tax_id: string | null
  email: string | null
  phone: string | null
  address: string | null
  date_of_birth: string | null
  emergency_contact_name: string | null
  emergency_contact_phone: string | null
  emergency_contact_relation: string | null
  specialty: string | null
  status: string
  partner_id: string | null
  affiliation_code: string | null
}

function sanitizePartnerFields(values: {
  partner_id?: string | null
  affiliation_code?: string | null
}) {
  const sanitizedPartnerId =
    values.partner_id && values.partner_id.trim() !== ""
      ? values.partner_id.trim()
      : null
  const sanitizedAffiliationCode =
    values.affiliation_code && values.affiliation_code.trim() !== ""
      ? values.affiliation_code.trim()
      : null

  return { sanitizedPartnerId, sanitizedAffiliationCode }
}

/**
 * Resolves an active PATIENT / CLIENT_VIEWER profile id matching `email` when not yet
 * linked to another active patient record, so portal access works immediately.
 */
async function resolveMatchingPatientUserId(
  supabase: Awaited<ReturnType<typeof requireActiveActor>>["supabase"],
  email: string | null | undefined,
  excludePatientId?: string
): Promise<string | null> {
  const cleanEmail = String(email ?? "").trim()
  if (!cleanEmail) return null

  const { data: matchedProfile } = await supabase
    .from("profiles")
    .select("id")
    .ilike("email", cleanEmail)
    .in("role", ["PATIENT", "CLIENT_VIEWER"])
    .eq("is_active", true)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle()

  if (!matchedProfile?.id) return null

  let linkCheckQuery = supabase
    .from("patients")
    .select("id")
    .eq("user_id", matchedProfile.id)
    .is("deleted_at", null)

  if (excludePatientId) {
    linkCheckQuery = linkCheckQuery.neq("id", excludePatientId)
  }

  const { data: existingLink } = await linkCheckQuery.maybeSingle()
  return existingLink ? null : matchedProfile.id
}

/**
 * Looks up an existing patient by `document_type` and `document_number` so the UI
 * can auto-fill patient details and assign practitioners instead of hitting a duplicate key.
 */
export async function lookupPatientByDocumentAction(params: {
  documentType: string
  documentNumber: string
}): Promise<{
  success: boolean
  error?: string
  match?: ExistingPatientMatch | null
}> {
  const cleanDocNumber = (params.documentNumber ?? "").trim()
  const cleanDocType = (params.documentType ?? "DNI").trim().toUpperCase()

  if (!cleanDocNumber || cleanDocNumber.length < 4) {
    return { success: true, match: null }
  }

  let supabase: Awaited<ReturnType<typeof requireActiveActor>>["supabase"]
  let actor: Awaited<ReturnType<typeof requireActiveActor>>["actor"]

  try {
    const auth = await requireActiveActor()
    supabase = auth.supabase
    actor = auth.actor
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Unauthorized",
    }
  }

  const scope = resolveCrudScope(actor, "PATIENTS", {
    isAssignedToPatient: true,
  })
  if (!scope.canView && !scope.canCreate) {
    await logAuditEvent(
      supabase,
      {
        actionType: AUDIT_ACTIONS.FORBIDDEN_ACCESS,
        targetTable: "patients",
        ipAddress: actor.ip_address,
        metadata: {
          deniedOperation: "lookup_by_document",
          domain: "PATIENTS",
          actorRole: actor.role,
          actorSpecialty: actor.specialty,
        },
      },
      actor.ip_address
    )

    return {
      success: false,
      error: "Forbidden: Insufficient permissions to search patients.",
    }
  }

  const { data, error } = await supabase
    .from("patients")
    .select(
      `
      id,
      full_name,
      document_type,
      document_number,
      tax_id,
      email,
      phone,
      address,
      date_of_birth,
      emergency_contact_name,
      emergency_contact_phone,
      emergency_contact_relation,
      specialty,
      status,
      partner_id,
      affiliation_code
    `
    )
    .eq("document_type", cleanDocType)
    .eq("document_number", cleanDocNumber)
    .maybeSingle()

  if (error) {
    return { success: false, error: error.message }
  }

  return {
    success: true,
    match: (data as ExistingPatientMatch | null) ?? null,
  }
}

/**
 * Assigns an existing patient to the acting practitioner (or selected practitioners for
 * executives/department heads) under `params.specialty` without duplicating `patients`
 * or overwriting the patient's existing `specialty` column.
 */
export async function assignExistingPatientAction(params: {
  patientId: string
  specialty: string
  practitionerIds?: string[]
  partnerId?: string | null
  affiliationCode?: string | null
}): Promise<{ success: boolean; error?: string; data?: PatientItem }> {
  let supabase: Awaited<ReturnType<typeof requireActiveActor>>["supabase"]
  let actor: Awaited<ReturnType<typeof requireActiveActor>>["actor"]

  try {
    const auth = await requireActiveActor()
    supabase = auth.supabase
    actor = auth.actor
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Unauthorized",
    }
  }

  const isExecutiveOrHead = hasExecutiveClinicalAccess(actor)
  const scope = resolveCrudScope(actor, "PATIENTS", {
    isAssignedToPatient: true,
    recordSpecialty: params.specialty,
  })

  if (!scope.canCreate && !scope.canUpdate && !isExecutiveOrHead) {
    await logAuditEvent(
      supabase,
      {
        actionType: AUDIT_ACTIONS.FORBIDDEN_ACCESS,
        targetTable: "patient_assignments",
        targetRecordId: params.patientId,
        ipAddress: actor.ip_address,
        metadata: {
          deniedOperation: "assign_patient",
          domain: "PATIENTS",
          requestedSpecialty: params.specialty,
          actorRole: actor.role,
          actorSpecialty: actor.specialty,
        },
      },
      actor.ip_address
    )

    return {
      success: false,
      error: "Forbidden: Insufficient permissions to assign patient.",
    }
  }

  const { data: existingPatient, error: findErr } = await supabase
    .from("patients")
    .select("*")
    .eq("id", params.patientId)
    .single()

  if (findErr || !existingPatient) {
    return { success: false, error: "Existing patient record not found." }
  }

  const practitionersToAssign =
    isExecutiveOrHead &&
    params.practitionerIds &&
    params.practitionerIds.length > 0
      ? params.practitionerIds
      : [actor.id]

  const assignmentInserts = practitionersToAssign.map((practitionerId) => ({
    patient_id: existingPatient.id,
    practitioner_id: practitionerId,
    specialty: params.specialty,
  }))

  const { error: assignError } = await supabase
    .from("patient_assignments")
    .upsert(assignmentInserts, {
      onConflict: "patient_id,practitioner_id,specialty",
    })

  if (assignError) {
    return {
      success: false,
      error: `Failed to assign practitioner: ${assignError.message}`,
    }
  }

  const { sanitizedPartnerId, sanitizedAffiliationCode } =
    sanitizePartnerFields({
      partner_id: params.partnerId,
      affiliation_code: params.affiliationCode,
    })

  // Only fill empty B2B partner / affiliation fields; preserve existing patient specialty
  const patch: Record<string, unknown> = {}
  if (!existingPatient.partner_id && sanitizedPartnerId) {
    patch.partner_id = sanitizedPartnerId
  }
  if (!existingPatient.affiliation_code && sanitizedAffiliationCode) {
    patch.affiliation_code = sanitizedAffiliationCode
  }

  let finalPatient = existingPatient as PatientItem
  if (Object.keys(patch).length > 0) {
    patch.updated_at = new Date().toISOString()
    const { data: updated } = await supabase
      .from("patients")
      .update(patch)
      .eq("id", existingPatient.id)
      .select("*")
      .single()
    if (updated) {
      finalPatient = updated as PatientItem
    }
  }

  await logAuditEvent(
    supabase,
    {
      actionType: AUDIT_ACTIONS.ASSIGN_PATIENT_PRACTITIONER,
      targetTable: "patient_assignments",
      targetRecordId: existingPatient.id,
      ipAddress: actor.ip_address,
      metadata: {
        patientId: existingPatient.id,
        specialty: params.specialty,
        practitionerIds: practitionersToAssign,
      },
    },
    actor.ip_address
  )

  revalidatePath("/dashboard/patients")
  revalidatePath(`/dashboard/patients/${existingPatient.id}`)

  return { success: true, data: finalPatient }
}

export async function createPatientAction(
  values: PatientMutationValues
): Promise<{ success: boolean; error?: string; data?: PatientItem }> {
  let supabase: Awaited<ReturnType<typeof requireDomainOperation>>["supabase"]
  let actor: Awaited<ReturnType<typeof requireDomainOperation>>["actor"]

  try {
    const auth = await requireDomainOperation("PATIENTS", "create", {
      recordSpecialty: values.specialty,
      isAssignedToPatient: true,
      auditDenied: true,
    })
    supabase = auth.supabase
    actor = auth.actor
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Unauthorized",
    }
  }

  const { sanitizedPartnerId, sanitizedAffiliationCode } =
    sanitizePartnerFields(values)
  const matchedUserId = await resolveMatchingPatientUserId(
    supabase,
    values.email
  )

  const { data: patient, error: patientError } = await supabase
    .from("patients")
    .insert([
      {
        full_name: values.full_name,
        document_type: values.document_type,
        document_number: values.document_number,
        tax_id: values.tax_id || null,
        email: values.email || null,
        phone: values.phone || null,
        address: values.address || null,
        date_of_birth: values.date_of_birth || null,
        emergency_contact_name: values.emergency_contact_name || null,
        emergency_contact_phone: values.emergency_contact_phone || null,
        emergency_contact_relation: values.emergency_contact_relation || null,
        specialty: values.specialty,
        status: values.status,
        partner_id: sanitizedPartnerId,
        affiliation_code: sanitizedAffiliationCode,
        ...(matchedUserId ? { user_id: matchedUserId } : {}),
      },
    ])
    .select()
    .single()

  if (patientError || !patient) {
    return {
      success: false,
      error: patientError?.message || "Failed to create patient record.",
    }
  }

  const isExecutiveOrHead = hasExecutiveClinicalAccess(actor)
  const practitionersToAssign =
    isExecutiveOrHead &&
    values.practitioner_ids &&
    values.practitioner_ids.length > 0
      ? values.practitioner_ids
      : [actor.id]

  const assignmentInserts = practitionersToAssign.map((practitionerId) => ({
    patient_id: patient.id,
    practitioner_id: practitionerId,
    specialty: values.specialty,
  }))

  const { error: assignError } = await supabase
    .from("patient_assignments")
    .upsert(assignmentInserts, {
      onConflict: "patient_id,practitioner_id,specialty",
    })

  if (assignError) {
    console.error(
      "Warning: Patient created but assignment failed:",
      assignError.message
    )
  }

  revalidatePath("/dashboard/patients")
  revalidatePath(`/dashboard/patients/${patient.id}`)

  return { success: true, data: patient as PatientItem }
}

export async function updatePatientAction(
  patientId: string,
  values: PatientMutationValues
): Promise<{ success: boolean; error?: string; data?: PatientItem }> {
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

    const scope = resolveCrudScope(actor, "PATIENTS", {
      isAssignedToPatient,
      recordSpecialty: values.specialty,
    })

    if (!scope.canUpdate) {
      await logAuditEvent(
        supabase,
        {
          actionType: AUDIT_ACTIONS.FORBIDDEN_ACCESS,
          targetTable: "patients",
          targetRecordId: patientId,
          ipAddress: actor.ip_address,
          metadata: {
            deniedOperation: "update",
            domain: "PATIENTS",
            requestedSpecialty: values.specialty,
            actorRole: actor.role,
            actorSpecialty: actor.specialty,
          },
        },
        actor.ip_address
      )

      return {
        success: false,
        error: "Forbidden: Insufficient permissions to update this patient.",
      }
    }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Unauthorized",
    }
  }

  const { sanitizedPartnerId, sanitizedAffiliationCode } =
    sanitizePartnerFields(values)

  const { data: currentPatientRow } = await supabase
    .from("patients")
    .select("user_id")
    .eq("id", patientId)
    .maybeSingle()

  const matchedUserId =
    !currentPatientRow?.user_id && values.email
      ? await resolveMatchingPatientUserId(supabase, values.email, patientId)
      : null

  const { data: patient, error: patientError } = await supabase
    .from("patients")
    .update({
      full_name: values.full_name,
      document_type: values.document_type,
      document_number: values.document_number,
      tax_id: values.tax_id || null,
      email: values.email || null,
      phone: values.phone || null,
      address: values.address || null,
      date_of_birth: values.date_of_birth || null,
      emergency_contact_name: values.emergency_contact_name || null,
      emergency_contact_phone: values.emergency_contact_phone || null,
      emergency_contact_relation: values.emergency_contact_relation || null,
      specialty: values.specialty,
      status: values.status,
      partner_id: sanitizedPartnerId,
      affiliation_code: sanitizedAffiliationCode,
      ...(matchedUserId ? { user_id: matchedUserId } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq("id", patientId)
    .select()
    .single()

  if (patientError || !patient) {
    return {
      success: false,
      error: patientError?.message || "Failed to update patient record.",
    }
  }

  revalidatePath("/dashboard/patients")
  revalidatePath(`/dashboard/patients/${patientId}`)

  return { success: true, data: patient as PatientItem }
}
