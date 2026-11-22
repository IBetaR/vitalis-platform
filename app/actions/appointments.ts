"use server"

/**
 * @file appointments.ts
 * @description Role- and ownership-scoped server actions for creating, updating,
 * and soft-deleting appointments.
 */

import { revalidatePath } from "next/cache"
import {
  AUDIT_ACTIONS,
  logAuditEvent,
  requireActiveActor,
} from "@/lib/auth/server-guard"
import { hasExecutiveClinicalAccess } from "@/lib/auth/permissions"
import {
  APPOINTMENT_CURRENCIES,
  type AppointmentCurrency,
  type AppointmentRecordItem,
} from "@/lib/types/appointments"
import type { PaymentStatus } from "@/lib/types/financial"
import {
  createAppointmentSchema,
  updateAppointmentSchema,
  type CreateAppointmentInput,
  type UpdateAppointmentInput,
} from "@/lib/schemas/appointments"

const CURRENCY_SET = new Set<string>(APPOINTMENT_CURRENCIES)

function normalizeCurrency(raw: unknown): AppointmentCurrency {
  const upper = String(raw ?? "USD")
    .trim()
    .toUpperCase()
  return CURRENCY_SET.has(upper) ? (upper as AppointmentCurrency) : "USD"
}

async function canActorAccessPatient(
  supabase: Awaited<ReturnType<typeof requireActiveActor>>["supabase"],
  actorId: string,
  role: string,
  isExecutive: boolean,
  patientId: string
): Promise<boolean> {
  if (isExecutive) return true
  if (role === "FINANCE_ADMIN" || role === "AUDITOR") return false

  const { data: assignment } = await supabase
    .from("patient_assignments")
    .select("id")
    .eq("patient_id", patientId)
    .eq("practitioner_id", actorId)
    .maybeSingle()

  if (assignment) return true

  const { data: ownApt } = await supabase
    .from("appointments")
    .select("id")
    .eq("patient_id", patientId)
    .eq("practitioner_id", actorId)
    .is("deleted_at", null)
    .limit(1)
    .maybeSingle()

  return Boolean(ownApt)
}

export async function createAppointmentAction(
  input: CreateAppointmentInput
): Promise<{
  success: boolean
  error?: string
  data?: AppointmentRecordItem
}> {
  const parsed = createAppointmentSchema.safeParse(input)
  if (!parsed.success) {
    return { success: false, error: "Invalid appointment details provided." }
  }

  const { supabase, actor } = await requireActiveActor()
  const role = String(actor.role ?? "")
    .trim()
    .toUpperCase()
  const isExecutive = hasExecutiveClinicalAccess(actor)

  const targetPractitionerId =
    isExecutive && parsed.data.practitionerId
      ? parsed.data.practitionerId
      : actor.id

  const allowedPatient = await canActorAccessPatient(
    supabase,
    actor.id,
    role,
    isExecutive,
    parsed.data.patientId
  )

  if (!allowedPatient) {
    await logAuditEvent(
      supabase,
      {
        actionType: AUDIT_ACTIONS.FORBIDDEN_ACCESS,
        targetTable: "appointments",
        targetRecordId: parsed.data.patientId,
        ipAddress: actor.ip_address,
        metadata: {
          deniedOperation: "create_appointment",
          patientId: parsed.data.patientId,
          actorRole: actor.role,
        },
      },
      actor.ip_address
    )
    return {
      success: false,
      error: "Forbidden: Patient is not assigned to your practice.",
    }
  }

  const { data: patientRow } = await supabase
    .from("patients")
    .select("id, full_name, document_number, partner_id")
    .eq("id", parsed.data.patientId)
    .is("deleted_at", null)
    .single()

  if (!patientRow) {
    return { success: false, error: "Patient record not found." }
  }

  const resolvedPartnerId =
    parsed.data.partnerId !== undefined
      ? parsed.data.partnerId
      : (patientRow.partner_id ?? null)

  const scheduledIso = new Date(parsed.data.scheduledAt).toISOString()
  if (Number.isNaN(Date.parse(scheduledIso))) {
    return { success: false, error: "Invalid scheduled date/time." }
  }

  const normalizedCurrency = normalizeCurrency(parsed.data.currency)

  const { data: created, error: insertError } = await supabase
    .from("appointments")
    .insert({
      patient_id: parsed.data.patientId,
      practitioner_id: targetPractitionerId,
      service_type: parsed.data.serviceType,
      status: parsed.data.status,
      price: parsed.data.price,
      currency: normalizedCurrency,
      is_paid: parsed.data.isPaid,
      paid_at: parsed.data.isPaid ? new Date().toISOString() : null,
      partner_id: resolvedPartnerId,
      scheduled_at: scheduledIso,
    })
    .select(
      "id, patient_id, practitioner_id, service_type, status, price, is_paid, partner_id, scheduled_at, created_at, currency, paid_at"
    )
    .single()

  if (insertError || !created) {
    return {
      success: false,
      error: insertError?.message || "Failed to create appointment.",
    }
  }

  // Ensure assignment exists for practitioner & patient
  await supabase.from("patient_assignments").upsert(
    {
      patient_id: parsed.data.patientId,
      practitioner_id: targetPractitionerId,
      specialty: actor.specialty || "GENERAL_PRACTICE",
    },
    { onConflict: "patient_id,practitioner_id,specialty" }
  )

  const { data: pracProfile } = await supabase
    .from("profiles")
    .select("full_name, specialty")
    .eq("id", targetPractitionerId)
    .maybeSingle()

  let partnerName: string | null = null
  if (created.partner_id) {
    const { data: partnerRow } = await supabase
      .from("partner_organizations")
      .select("name")
      .eq("id", created.partner_id)
      .maybeSingle()
    partnerName = partnerRow?.name ?? null
  }

  const isPaid = Boolean(created.is_paid)
  const paymentStatus: PaymentStatus = isPaid ? "PAID" : "PENDING"
  const partnerId = created.partner_id ?? null

  revalidatePath("/dashboard")
  revalidatePath("/dashboard/appointments")
  revalidatePath(`/dashboard/patients/${created.patient_id}`)

  return {
    success: true,
    data: {
      id: created.id,
      patientId: created.patient_id,
      patientName: patientRow.full_name,
      patientDocument: patientRow.document_number ?? null,
      practitionerId: created.practitioner_id,
      practitionerName: pracProfile?.full_name ?? "Practitioner",
      practitionerSpecialty: pracProfile?.specialty ?? null,
      serviceType: String(created.service_type),
      status: String(created.status).toUpperCase(),
      price: Number(created.price ?? 0),
      currency: normalizeCurrency(created.currency),
      isPaid,
      paymentStatus,
      paymentMethod: partnerId ? "CORPORATE_AGREEMENT" : null,
      transactionStatus: isPaid ? "PAID" : "PENDING",
      paidAt: created.paid_at ?? null,
      isCorporateBilling: Boolean(partnerId),
      partnerId,
      partnerName,
      scheduledAt: created.scheduled_at,
      createdAt: created.created_at,
      isAssignedToActor: true,
      canManage: true,
    },
  }
}

export async function updateAppointmentAction(
  input: UpdateAppointmentInput
): Promise<{ success: boolean; error?: string }> {
  const parsed = updateAppointmentSchema.safeParse(input)
  if (!parsed.success) {
    return { success: false, error: "Invalid update payload." }
  }

  const { supabase, actor } = await requireActiveActor()
  const isExecutive = hasExecutiveClinicalAccess(actor)

  const { data: existing, error: fetchError } = await supabase
    .from("appointments")
    .select("id, patient_id, practitioner_id, is_paid, paid_at")
    .eq("id", parsed.data.id)
    .is("deleted_at", null)
    .single()

  if (fetchError || !existing) {
    return { success: false, error: "Appointment not found." }
  }

  let hasAssignment = existing.practitioner_id === actor.id
  if (!hasAssignment && !isExecutive) {
    const { data: assignment } = await supabase
      .from("patient_assignments")
      .select("id")
      .eq("patient_id", existing.patient_id)
      .eq("practitioner_id", actor.id)
      .maybeSingle()
    hasAssignment = Boolean(assignment)
  }

  if (!isExecutive && !hasAssignment) {
    await logAuditEvent(
      supabase,
      {
        actionType: AUDIT_ACTIONS.FORBIDDEN_ACCESS,
        targetTable: "appointments",
        targetRecordId: existing.id,
        ipAddress: actor.ip_address,
        metadata: {
          deniedOperation: "update_appointment",
          appointmentId: existing.id,
          actorRole: actor.role,
        },
      },
      actor.ip_address
    )
    return {
      success: false,
      error:
        "Forbidden: You can only update your own or assigned appointments.",
    }
  }

  const patch: Record<string, unknown> = {}
  if (parsed.data.status !== undefined) patch.status = parsed.data.status
  if (parsed.data.serviceType !== undefined)
    patch.service_type = parsed.data.serviceType
  if (parsed.data.price !== undefined) patch.price = parsed.data.price
  if (parsed.data.currency !== undefined)
    patch.currency = normalizeCurrency(parsed.data.currency)
  if (parsed.data.scheduledAt !== undefined) {
    const iso = new Date(parsed.data.scheduledAt).toISOString()
    if (Number.isNaN(Date.parse(iso))) {
      return { success: false, error: "Invalid date/time format." }
    }
    patch.scheduled_at = iso
  }
  if (parsed.data.isPaid !== undefined) {
    patch.is_paid = parsed.data.isPaid
    patch.paid_at = parsed.data.isPaid
      ? (existing.paid_at ?? new Date().toISOString())
      : null
  }

  const { error: updateError } = await supabase
    .from("appointments")
    .update(patch)
    .eq("id", existing.id)

  if (updateError) {
    return { success: false, error: updateError.message }
  }

  revalidatePath("/dashboard")
  revalidatePath("/dashboard/appointments")
  revalidatePath(`/dashboard/patients/${existing.patient_id}`)

  return { success: true }
}

export async function softDeleteAppointmentAction(
  appointmentId: string
): Promise<{ success: boolean; error?: string }> {
  const { supabase, actor } = await requireActiveActor()
  const isExecutive = hasExecutiveClinicalAccess(actor)

  const { data: existing, error: fetchError } = await supabase
    .from("appointments")
    .select("id, patient_id, practitioner_id")
    .eq("id", appointmentId)
    .is("deleted_at", null)
    .single()

  if (fetchError || !existing) {
    return { success: false, error: "Appointment not found." }
  }

  if (!isExecutive && existing.practitioner_id !== actor.id) {
    await logAuditEvent(
      supabase,
      {
        actionType: AUDIT_ACTIONS.FORBIDDEN_ACCESS,
        targetTable: "appointments",
        targetRecordId: existing.id,
        ipAddress: actor.ip_address,
        metadata: {
          deniedOperation: "soft_delete_appointment",
          appointmentId: existing.id,
          actorRole: actor.role,
        },
      },
      actor.ip_address
    )
    return {
      success: false,
      error:
        "Forbidden: Only the owning practitioner or admin can remove this appointment.",
    }
  }

  const nowIso = new Date().toISOString()
  const { error: delError } = await supabase
    .from("appointments")
    .update({
      deleted_at: nowIso,
      deleted_by: actor.id,
    })
    .eq("id", existing.id)

  if (delError) {
    return { success: false, error: delError.message }
  }

  await logAuditEvent(
    supabase,
    {
      actionType: AUDIT_ACTIONS.SOFT_DELETE,
      targetTable: "appointments",
      targetRecordId: existing.id,
      ipAddress: actor.ip_address,
      metadata: {
        patientId: existing.patient_id,
        practitionerId: existing.practitioner_id,
      },
    },
    actor.ip_address
  )

  revalidatePath("/dashboard")
  revalidatePath("/dashboard/appointments")
  revalidatePath(`/dashboard/patients/${existing.patient_id}`)

  return { success: true }
}
