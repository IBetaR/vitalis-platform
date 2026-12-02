"use server"

/**
 * @file appointments.ts
 * @description Role- and ownership-scoped server actions for creating, updating,
 * and soft-deleting appointments, with financial transaction and dental session support.
 */

import { revalidatePath } from "next/cache"
import { getTranslations } from "next-intl/server"
import {
  dispatchDomainEvent,
  resolvePatientPortalUserId,
} from "@/lib/notifications/dispatch"
import {
  buildAppointmentReminderDedupeKey,
  formatReminderDateLabel,
  isAppointmentEligibleForManualReminder,
} from "@/lib/notifications/appointment-reminders"
import { awardPatientEngagementPoints } from "@/app/actions/loyalty"
import { buildAppointmentCompletionDedupeKey } from "@/lib/loyalty/engine"
import {
  AUDIT_ACTIONS,
  logAuditEvent,
  requireActiveActor,
} from "@/lib/auth/server-guard"
import { hasExecutiveClinicalAccess } from "@/lib/auth/permissions"
import {
  APPOINTMENT_CURRENCIES,
  type AppointmentConflictCode,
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

export interface PatientOdontologyAppointmentOption {
  id: string
  scheduledAt: string
  status: string
  serviceType: string
  price: number
  currency: AppointmentCurrency
  isPaid: boolean
}

const CURRENCY_SET = new Set<string>(APPOINTMENT_CURRENCIES)

const PRACTITIONER_ROLES = new Set([
  "PSYCHOLOGIST",
  "PHYSICIAN",
  "DENTIST",
  "ORTHODONTIST",
  "ODONTOLOGIST",
  "CLINICAL_ASSISTANT",
])

const RETROACTIVE_ALLOWED_STATUSES = new Set(["COMPLETED", "NO_SHOW"])
const PAST_GRACE_MS = 15 * 60 * 1000 // 15-minute walk-in arrival grace window

function normalizeCurrency(raw: unknown): AppointmentCurrency {
  const upper = String(raw ?? "USD")
    .trim()
    .toUpperCase()
  return CURRENCY_SET.has(upper) ? (upper as AppointmentCurrency) : "USD"
}

function validatePastAppointmentRules(params: {
  scheduledIso: string
  status: string
  isPatient: boolean
  t: Awaited<ReturnType<typeof getTranslations<"Appointments">>>
}): string | null {
  const scheduledMs = Date.parse(params.scheduledIso)
  if (Number.isNaN(scheduledMs)) {
    return params.t("errors.invalidDateTime")
  }

  if (scheduledMs >= Date.now() - PAST_GRACE_MS) {
    return null
  }

  if (params.isPatient) {
    return params.t("errors.pastDateTimePatientError")
  }

  const normalizedStatus = String(params.status ?? "SCHEDULED")
    .trim()
    .toUpperCase()

  if (!RETROACTIVE_ALLOWED_STATUSES.has(normalizedStatus)) {
    return params.t("errors.pastDateTimeError")
  }

  return null
}

function mapDbAppointmentError(
  rawMessage: string | undefined,
  t: Awaited<ReturnType<typeof getTranslations<"Appointments">>>
): {
  error: string
  errorCode: AppointmentConflictCode
} {
  const msg = String(rawMessage ?? "")
  if (msg.includes("APPOINTMENT_PAST_TIMESTAMP_PATIENT")) {
    return {
      errorCode: "UNKNOWN_ERROR",
      error: t("errors.pastDateTimePatientError"),
    }
  }
  if (msg.includes("APPOINTMENT_PAST_TIMESTAMP")) {
    return {
      errorCode: "UNKNOWN_ERROR",
      error: t("errors.pastDateTimeError"),
    }
  }
  if (msg.includes("PATIENT_APPOINTMENT_OVERLAP")) {
    return {
      errorCode: "PATIENT_APPOINTMENT_OVERLAP",
      error: t("errors.patientOverlap"),
    }
  }
  if (msg.includes("PRACTITIONER_APPOINTMENT_OVERLAP")) {
    return {
      errorCode: "PRACTITIONER_APPOINTMENT_OVERLAP",
      error: t("errors.practitionerOverlap"),
    }
  }
  if (msg.includes("PATIENT_INVALID_STATUS_TRANSITION")) {
    return {
      errorCode: "PATIENT_INVALID_STATUS_TRANSITION",
      error: t("errors.patientStatusOnly"),
    }
  }
  if (msg.includes("PATIENT_IMMUTABLE_APPOINTMENT_FIELDS")) {
    return {
      errorCode: "PATIENT_INVALID_STATUS_TRANSITION",
      error: t("errors.patientImmutableFields"),
    }
  }
  return {
    errorCode: "UNKNOWN_ERROR",
    error: msg || t("errors.saveFailed"),
  }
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

  if (role === "PATIENT" || role === "CLIENT_VIEWER") {
    const { data: ownPatient } = await supabase
      .from("patients")
      .select("id")
      .eq("id", patientId)
      .eq("user_id", actorId)
      .is("deleted_at", null)
      .maybeSingle()
    return Boolean(ownPatient)
  }

  if (!PRACTITIONER_ROLES.has(role)) return false

  const { data: assignment } = await supabase
    .from("patient_assignments")
    .select("id")
    .eq("patient_id", patientId)
    .eq("practitioner_id", actorId)
    .maybeSingle()

  if (assignment) return true

  const { data: specialtyAssignment } = await supabase
    .from("patient_specialties")
    .select("id")
    .eq("patient_id", patientId)
    .eq("practitioner_id", actorId)
    .maybeSingle()

  return Boolean(specialtyAssignment)
}

async function syncAppointmentFinancialTransaction(
  supabase: Awaited<ReturnType<typeof requireActiveActor>>["supabase"],
  params: {
    appointmentId: string
    practitionerId: string
    serviceType: string
    price: number
    currency: AppointmentCurrency
    isPaid: boolean
    paidAt: string | null
    partnerId: string | null
    isCancelled?: boolean
  }
) {
  const {
    appointmentId,
    practitionerId,
    serviceType,
    price,
    currency,
    isPaid,
    paidAt,
    partnerId,
    isCancelled = false,
  } = params

  const amount =
    isCancelled || !Number.isFinite(price) || price <= 0 ? 0 : price
  const effectiveIsPaid = isCancelled ? false : isPaid
  const paymentStatus = effectiveIsPaid ? "PAID" : "PENDING"
  const txStatus = isCancelled ? "CANCELLED" : "CONFIRMED"

  const { data: existingTx } = await supabase
    .from("financial_transactions")
    .select("id, payment_method, payment_reference, paid_at")
    .eq("reference_id", appointmentId)
    .maybeSingle()

  if (existingTx) {
    const preservedMethod = partnerId
      ? "CORPORATE_AGREEMENT"
      : existingTx.payment_method === "CORPORATE_AGREEMENT"
        ? null
        : (existingTx.payment_method ?? null)

    await supabase
      .from("financial_transactions")
      .update({
        amount,
        currency,
        status: txStatus,
        payment_status: paymentStatus,
        paid_at: effectiveIsPaid
          ? (paidAt ?? existingTx.paid_at ?? new Date().toISOString())
          : null,
        is_corporate_billing: Boolean(partnerId),
        billed_to_partner_id: partnerId,
        payment_method: preservedMethod,
        payment_reference:
          preservedMethod === "CASH"
            ? null
            : (existingTx.payment_reference ?? null),
      })
      .eq("id", existingTx.id)
    return
  }

  if (!isCancelled && (amount > 0 || effectiveIsPaid || partnerId)) {
    await supabase.from("financial_transactions").insert({
      practitioner_id: practitionerId,
      service_type: serviceType,
      reference_id: appointmentId,
      amount,
      currency,
      status: txStatus,
      payment_status: paymentStatus,
      paid_at: effectiveIsPaid ? (paidAt ?? new Date().toISOString()) : null,
      is_corporate_billing: Boolean(partnerId),
      billed_to_partner_id: partnerId,
      payment_method: partnerId ? "CORPORATE_AGREEMENT" : null,
    })
  }
}

export async function listPatientAppointmentsForOdontologyAction(
  targetPatientId: string
): Promise<PatientOdontologyAppointmentOption[]> {
  if (!targetPatientId) return []

  const { supabase, actor } = await requireActiveActor()
  const role = String(actor.role ?? "")
    .trim()
    .toUpperCase()
  const isExecutive = hasExecutiveClinicalAccess(actor)

  let query = supabase
    .from("appointments")
    .select(
      "id, scheduled_at, status, service_type, price, currency, is_paid, practitioner_id"
    )
    .eq("patient_id", targetPatientId)
    .is("deleted_at", null)
    .order("scheduled_at", { ascending: false })
    .limit(20)

  if (!isExecutive && role !== "FINANCE_ADMIN" && role !== "AUDITOR") {
    query = query.eq("practitioner_id", actor.id)
  }

  const { data: rows, error } = await query
  if (error || !rows) return []

  return rows.map((r) => ({
    id: r.id,
    scheduledAt: r.scheduled_at,
    status: String(r.status ?? "SCHEDULED").toUpperCase(),
    serviceType: String(r.service_type ?? "APPOINTMENT"),
    price: Number(r.price ?? 0),
    currency: normalizeCurrency(r.currency),
    isPaid: Boolean(r.is_paid),
  }))
}

export async function createAppointmentAction(
  input: CreateAppointmentInput
): Promise<{
  success: boolean
  error?: string
  errorCode?: AppointmentConflictCode
  data?: AppointmentRecordItem
}> {
  const t = await getTranslations("Appointments")

  const parsed = createAppointmentSchema.safeParse(input)
  if (!parsed.success) {
    return { success: false, error: t("errors.invalidDetails") }
  }

  const { supabase, actor } = await requireActiveActor()
  const role = String(actor.role ?? "")
    .trim()
    .toUpperCase()
  const isExecutive = hasExecutiveClinicalAccess(actor)
  const isPatientOrViewer = role === "PATIENT" || role === "CLIENT_VIEWER"

  const targetPractitionerId =
    (isExecutive || isPatientOrViewer) && parsed.data.practitionerId
      ? parsed.data.practitionerId
      : actor.id

  if (isPatientOrViewer && !parsed.data.practitionerId) {
    return { success: false, error: t("errors.invalidDetails") }
  }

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
      errorCode: "PATIENT_NOT_ASSIGNED",
      error: t("errors.patientNotAssigned"),
    }
  }

  const scheduledIso = new Date(parsed.data.scheduledAt).toISOString()
  if (Number.isNaN(Date.parse(scheduledIso))) {
    return { success: false, error: t("errors.invalidDateTime") }
  }

  const effectiveStatus = isPatientOrViewer ? "SCHEDULED" : parsed.data.status
  const pastValidationError = validatePastAppointmentRules({
    scheduledIso,
    status: effectiveStatus,
    isPatient: isPatientOrViewer,
    t,
  })
  if (pastValidationError) {
    return { success: false, error: pastValidationError }
  }

  const { data: patientRow } = await supabase
    .from("patients")
    .select("id, full_name, document_number, partner_id")
    .eq("id", parsed.data.patientId)
    .is("deleted_at", null)
    .single()

  if (!patientRow) {
    return { success: false, error: t("errors.patientNotFound") }
  }

  const resolvedPartnerId =
    parsed.data.partnerId !== undefined
      ? parsed.data.partnerId
      : (patientRow.partner_id ?? null)

  const normalizedCurrency = normalizeCurrency(parsed.data.currency)
  const effectiveIsPaid = isPatientOrViewer ? false : parsed.data.isPaid
  const paidAtIso = effectiveIsPaid ? new Date().toISOString() : null

  const baseInsert = {
    patient_id: parsed.data.patientId,
    practitioner_id: targetPractitionerId,
    service_type: parsed.data.serviceType,
    status: effectiveStatus,
    price: isPatientOrViewer ? 0 : parsed.data.price,
    currency: normalizedCurrency,
    is_paid: effectiveIsPaid,
    paid_at: paidAtIso,
    partner_id: resolvedPartnerId,
    scheduled_at: scheduledIso,
  }

  const insertPayload: Record<string, unknown> = parsed.data.practiceId
    ? { ...baseInsert, practice_id: parsed.data.practiceId }
    : baseInsert

  let { data: created, error: insertError } = await supabase
    .from("appointments")
    .insert(insertPayload)
    .select(
      "id, patient_id, practitioner_id, service_type, status, price, is_paid, partner_id, scheduled_at, created_at, currency, paid_at"
    )
    .single()

  if (insertError && /practice_id/i.test(insertError.message)) {
    const retry = await supabase
      .from("appointments")
      .insert(baseInsert)
      .select(
        "id, patient_id, practitioner_id, service_type, status, price, is_paid, partner_id, scheduled_at, created_at, currency, paid_at"
      )
      .single()
    created = retry.data
    insertError = retry.error
  }

  if (insertError || !created) {
    const mapped = mapDbAppointmentError(insertError?.message, t)
    return {
      success: false,
      errorCode: mapped.errorCode,
      error: mapped.error,
    }
  }

  if (!isPatientOrViewer) {
    await supabase.from("patient_assignments").upsert(
      {
        patient_id: parsed.data.patientId,
        practitioner_id: targetPractitionerId,
        specialty: actor.specialty || "GENERAL_PRACTICE",
      },
      { onConflict: "patient_id,practitioner_id,specialty" }
    )
  }

  await syncAppointmentFinancialTransaction(supabase, {
    appointmentId: created.id,
    practitionerId: created.practitioner_id,
    serviceType: String(created.service_type),
    price: Number(created.price ?? 0),
    currency: normalizeCurrency(created.currency),
    isPaid: Boolean(created.is_paid),
    paidAt: created.paid_at ?? null,
    partnerId: created.partner_id ?? null,
  })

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

  const createdPatientUserId = await resolvePatientPortalUserId(
    supabase,
    created.patient_id
  )
  await dispatchDomainEvent({
    supabase,
    eventType: "APPOINTMENT_CREATED",
    recipientUserIds: [createdPatientUserId, created.practitioner_id],
    actorUserId: actor.id,
    params: {
      actorName: actor.full_name,
      dateLabel: String(created.scheduled_at).slice(0, 16).replace("T", " "),
      serviceType: String(created.service_type),
    },
    actionUrl: "/dashboard/appointments",
    referenceTable: "appointments",
    referenceId: created.id,
    dedupeKey: `appointment:created:${created.id}`,
  })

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
      canManage: !isPatientOrViewer,
    },
  }
}

export async function updateAppointmentAction(
  input: UpdateAppointmentInput
): Promise<{
  success: boolean
  error?: string
  errorCode?: AppointmentConflictCode
}> {
  const t = await getTranslations("Appointments")

  const parsed = updateAppointmentSchema.safeParse(input)
  if (!parsed.success) {
    return { success: false, error: t("errors.invalidUpdate") }
  }

  const { supabase, actor } = await requireActiveActor()
  const role = String(actor.role ?? "")
    .trim()
    .toUpperCase()
  const isExecutive = hasExecutiveClinicalAccess(actor)
  const isPatientOrViewer = role === "PATIENT" || role === "CLIENT_VIEWER"

  const { data: existing, error: fetchError } = await supabase
    .from("appointments")
    .select(
      "id, patient_id, practitioner_id, service_type, status, scheduled_at, price, currency, is_paid, paid_at, partner_id"
    )
    .eq("id", parsed.data.id)
    .is("deleted_at", null)
    .single()

  if (fetchError || !existing) {
    return { success: false, error: t("errors.appointmentNotFound") }
  }

  const isPatientOwner =
    isPatientOrViewer &&
    (await canActorAccessPatient(
      supabase,
      actor.id,
      role,
      false,
      existing.patient_id
    ))

  const isOwnPractitioner = existing.practitioner_id === actor.id

  if (!isExecutive && !isOwnPractitioner && !isPatientOwner) {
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
      error: t("errors.forbiddenUpdateOwnOnly"),
    }
  }

  const patch: Record<string, unknown> = {}

  const isCancelling =
    String(
      isPatientOwner
        ? (parsed.data.status ?? "")
        : (parsed.data.status ?? existing.status ?? "")
    ).toUpperCase() === "CANCELLED"

  if (isPatientOwner) {
    const nextStatus = String(parsed.data.status ?? "").toUpperCase()
    if (nextStatus !== "CONFIRMED" && nextStatus !== "CANCELLED") {
      return {
        success: false,
        errorCode: "PATIENT_INVALID_STATUS_TRANSITION",
        error: t("errors.patientStatusOnly"),
      }
    }
    patch.status = nextStatus
  } else {
    if (parsed.data.status !== undefined) patch.status = parsed.data.status
    if (parsed.data.serviceType !== undefined)
      patch.service_type = parsed.data.serviceType
    if (parsed.data.price !== undefined) patch.price = parsed.data.price
    if (parsed.data.currency !== undefined)
      patch.currency = normalizeCurrency(parsed.data.currency)
    if (parsed.data.scheduledAt !== undefined) {
      const iso = new Date(parsed.data.scheduledAt).toISOString()
      if (Number.isNaN(Date.parse(iso))) {
        return { success: false, error: t("errors.invalidDateTime") }
      }
      const prevMs = existing.scheduled_at
        ? Date.parse(String(existing.scheduled_at))
        : Number.NaN
      const nextMs = Date.parse(iso)
      if (Number.isNaN(prevMs) || prevMs !== nextMs) {
        const pastValidationError = validatePastAppointmentRules({
          scheduledIso: iso,
          status: String(parsed.data.status ?? existing.status ?? "SCHEDULED"),
          isPatient: false,
          t,
        })
        if (pastValidationError) {
          return { success: false, error: pastValidationError }
        }
      }
      patch.scheduled_at = iso
    }
    if (parsed.data.isPaid !== undefined) {
      patch.is_paid = parsed.data.isPaid
      patch.paid_at = parsed.data.isPaid
        ? (existing.paid_at ?? new Date().toISOString())
        : null
    }
    // Cancelled appointments always reset fee to 0.00 and clear settlement so they never count in balances/pendings
    if (isCancelling) {
      patch.price = 0
      patch.is_paid = false
      patch.paid_at = null
    }
  }

  const { error: updateError } = await supabase
    .from("appointments")
    .update(patch)
    .eq("id", existing.id)

  if (updateError) {
    const mapped = mapDbAppointmentError(updateError.message, t)
    return {
      success: false,
      errorCode: mapped.errorCode,
      error: mapped.error,
    }
  }

  if (!isPatientOwner) {
    const nextPrice = isCancelling
      ? 0
      : parsed.data.price !== undefined
        ? parsed.data.price
        : Number(existing.price ?? 0)
    const nextCurrency =
      parsed.data.currency !== undefined
        ? normalizeCurrency(parsed.data.currency)
        : normalizeCurrency(existing.currency)
    const nextIsPaid = isCancelling
      ? false
      : parsed.data.isPaid !== undefined
        ? parsed.data.isPaid
        : Boolean(existing.is_paid)
    const nextPaidAt = isCancelling
      ? null
      : parsed.data.isPaid !== undefined
        ? nextIsPaid
          ? (existing.paid_at ?? new Date().toISOString())
          : null
        : (existing.paid_at ?? null)
    const nextServiceType =
      parsed.data.serviceType !== undefined
        ? parsed.data.serviceType
        : String(existing.service_type)

    await syncAppointmentFinancialTransaction(supabase, {
      appointmentId: existing.id,
      practitionerId: existing.practitioner_id,
      serviceType: nextServiceType,
      price: nextPrice,
      currency: nextCurrency,
      isPaid: nextIsPaid,
      paidAt: nextPaidAt,
      partnerId: existing.partner_id ?? null,
      isCancelled: isCancelling,
    })
  }

  const previousStatus = String(existing.status ?? "").toUpperCase()
  const resolvedNextStatus =
    typeof patch.status === "string"
      ? patch.status.toUpperCase()
      : previousStatus
  const statusChanged = resolvedNextStatus !== previousStatus

  const previousTimeMs = existing.scheduled_at
    ? Date.parse(String(existing.scheduled_at))
    : Number.NaN
  const nextScheduledIso =
    typeof patch.scheduled_at === "string" ? patch.scheduled_at : null
  const nextTimeMs = nextScheduledIso
    ? Date.parse(nextScheduledIso)
    : Number.NaN
  const dateChanged =
    !Number.isNaN(nextTimeMs) &&
    (Number.isNaN(previousTimeMs) || nextTimeMs !== previousTimeMs)

  const eventType =
    statusChanged && resolvedNextStatus === "CANCELLED"
      ? "APPOINTMENT_CANCELLED"
      : dateChanged
        ? "APPOINTMENT_RESCHEDULED"
        : statusChanged && resolvedNextStatus === "CONFIRMED"
          ? "APPOINTMENT_CONFIRMED"
          : null

  const effectiveDateIso =
    nextScheduledIso ?? String(existing.scheduled_at ?? "")

  if (eventType) {
    const updatedPatientUserId = isPatientOwner
      ? null
      : await resolvePatientPortalUserId(supabase, existing.patient_id)
    await dispatchDomainEvent({
      supabase,
      eventType,
      recipientUserIds: isPatientOwner
        ? [existing.practitioner_id]
        : [updatedPatientUserId, existing.practitioner_id],
      actorUserId: actor.id,
      params: {
        actorName: actor.full_name,
        dateLabel: effectiveDateIso.slice(0, 16).replace("T", " "),
      },
      actionUrl: "/dashboard/appointments",
      referenceTable: "appointments",
      referenceId: existing.id,
      dedupeKey: `appointment:update:${existing.id}:${eventType}:${effectiveDateIso}`,
    })
  }

  if (statusChanged && resolvedNextStatus === "COMPLETED") {
    const completedPatientUserId = await resolvePatientPortalUserId(
      supabase,
      existing.patient_id
    )
    let practitionerName = actor.full_name
    if (existing.practitioner_id && existing.practitioner_id !== actor.id) {
      const { data: pracRow } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", existing.practitioner_id)
        .maybeSingle()
      if (pracRow?.full_name) {
        practitionerName = pracRow.full_name
      }
    }

    if (completedPatientUserId) {
      await dispatchDomainEvent({
        supabase,
        eventType: "APPOINTMENT_COMPLETED_THANK_YOU",
        recipientUserIds: [completedPatientUserId],
        actorUserId: actor.id,
        params: {
          practitionerName,
          dateLabel: effectiveDateIso.slice(0, 16).replace("T", " "),
        },
        actionUrl: `/dashboard?preset=post-appointment-csat&appointment=${existing.id}#portal-feedback`,
        referenceTable: "appointments",
        referenceId: existing.id,
        dedupeKey: `appointment:completed_thank_you:${existing.id}`,
      })
    }

    await awardPatientEngagementPoints({
      supabase,
      patientId: existing.patient_id,
      patientUserId: completedPatientUserId,
      actorUserId: actor.id,
      eventType: "APPOINTMENT_COMPLETED",
      points: 25,
      referenceTable: "appointments",
      referenceId: existing.id,
      dedupeKey: buildAppointmentCompletionDedupeKey(
        existing.patient_id,
        existing.id
      ),
    })
  }

  revalidatePath("/dashboard")
  revalidatePath("/dashboard/appointments")
  revalidatePath(`/dashboard/patients/${existing.patient_id}`)

  return { success: true }
}

export async function linkOdontogramSessionToAppointmentAction(params: {
  sessionId: string
  appointmentId: string | null
}): Promise<{ success: boolean; error?: string }> {
  const t = await getTranslations("Appointments")
  const { supabase, actor } = await requireActiveActor()
  const isExecutive = hasExecutiveClinicalAccess(actor)

  const { data: sessionRow, error: sessError } = await supabase
    .from("odontogram_sessions")
    .select("id, patient_id, practitioner_id")
    .eq("id", params.sessionId)
    .single()

  if (sessError || !sessionRow) {
    return { success: false, error: t("errors.sessionNotFound") }
  }

  if (!isExecutive && sessionRow.practitioner_id !== actor.id) {
    return {
      success: false,
      error: t("errors.forbiddenLinkOwnSessionOnly"),
    }
  }

  if (params.appointmentId) {
    const { data: aptRow } = await supabase
      .from("appointments")
      .select("id, patient_id")
      .eq("id", params.appointmentId)
      .is("deleted_at", null)
      .single()

    if (!aptRow || aptRow.patient_id !== sessionRow.patient_id) {
      return {
        success: false,
        error: t("errors.appointmentPatientMismatch"),
      }
    }
  }

  const { error: updateError } = await supabase
    .from("odontogram_sessions")
    .update({ appointment_id: params.appointmentId })
    .eq("id", sessionRow.id)

  if (updateError) {
    return { success: false, error: updateError.message }
  }

  revalidatePath("/dashboard")
  revalidatePath("/dashboard/appointments")
  revalidatePath(`/dashboard/patients/${sessionRow.patient_id}`)

  return { success: true }
}

export async function softDeleteAppointmentAction(
  appointmentId: string
): Promise<{ success: boolean; error?: string }> {
  const t = await getTranslations("Appointments")
  const { supabase, actor } = await requireActiveActor()
  const isExecutive = hasExecutiveClinicalAccess(actor)

  const { data: existing, error: fetchError } = await supabase
    .from("appointments")
    .select("id, patient_id, practitioner_id, scheduled_at")
    .eq("id", appointmentId)
    .is("deleted_at", null)
    .single()

  if (fetchError || !existing) {
    return { success: false, error: t("errors.appointmentNotFound") }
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
      error: t("errors.forbiddenDeleteOwnOnly"),
    }
  }

  const nowIso = new Date().toISOString()
  const { error: delError } = await supabase
    .from("appointments")
    .update({
      price: 0,
      is_paid: false,
      paid_at: null,
      deleted_at: nowIso,
      deleted_by: actor.id,
    })
    .eq("id", existing.id)

  if (delError) {
    return { success: false, error: delError.message }
  }

  await supabase
    .from("financial_transactions")
    .update({
      amount: 0,
      status: "CANCELLED",
      payment_status: "PENDING",
      paid_at: null,
    })
    .eq("reference_id", existing.id)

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

  const deletedPatientUserId = await resolvePatientPortalUserId(
    supabase,
    existing.patient_id
  )
  await dispatchDomainEvent({
    supabase,
    eventType: "APPOINTMENT_CANCELLED",
    recipientUserIds: [deletedPatientUserId, existing.practitioner_id],
    actorUserId: actor.id,
    params: {
      actorName: actor.full_name,
      dateLabel: String(existing.scheduled_at ?? "")
        .slice(0, 16)
        .replace("T", " "),
    },
    actionUrl: "/dashboard/appointments",
    referenceTable: "appointments",
    referenceId: existing.id,
    dedupeKey: `appointment:deleted:${existing.id}`,
  })

  revalidatePath("/dashboard")
  revalidatePath("/dashboard/appointments")
  revalidatePath(`/dashboard/patients/${existing.patient_id}`)

  return { success: true }
}

export async function sendAppointmentReminderAction(
  appointmentId: string
): Promise<{
  success: boolean
  status?: "sent" | "already_sent_recently"
  error?: string
}> {
  const t = await getTranslations("Appointments")
  const { supabase, actor } = await requireActiveActor()
  const role = String(actor.role ?? "")
    .trim()
    .toUpperCase()
  const isExecutive = hasExecutiveClinicalAccess(actor)

  if (!isExecutive && !PRACTITIONER_ROLES.has(role)) {
    await logAuditEvent(
      supabase,
      {
        actionType: AUDIT_ACTIONS.FORBIDDEN_ACCESS,
        targetTable: "appointments",
        targetRecordId: appointmentId,
        ipAddress: actor.ip_address,
        metadata: {
          deniedOperation: "send_appointment_reminder",
          appointmentId,
          actorRole: actor.role,
        },
      },
      actor.ip_address
    )
    return { success: false, error: t("errors.forbiddenReminderOwnOnly") }
  }

  const { data: existing, error: fetchError } = await supabase
    .from("appointments")
    .select(
      "id, patient_id, practitioner_id, service_type, status, scheduled_at, deleted_at"
    )
    .eq("id", appointmentId)
    .is("deleted_at", null)
    .single()

  if (fetchError || !existing) {
    return { success: false, error: t("errors.appointmentNotFound") }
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
          deniedOperation: "send_appointment_reminder",
          appointmentId: existing.id,
          actorRole: actor.role,
        },
      },
      actor.ip_address
    )
    return { success: false, error: t("errors.forbiddenReminderOwnOnly") }
  }

  if (
    !isAppointmentEligibleForManualReminder({
      status: String(existing.status ?? ""),
      scheduledAt: String(existing.scheduled_at ?? ""),
      deletedAt: existing.deleted_at,
    })
  ) {
    return { success: false, error: t("errors.reminderNotEligible") }
  }

  const patientPortalUserId = await resolvePatientPortalUserId(
    supabase,
    existing.patient_id
  )

  if (!patientPortalUserId) {
    return { success: false, error: t("errors.patientNoPortalForReminder") }
  }

  let practitionerName = actor.full_name
  if (existing.practitioner_id && existing.practitioner_id !== actor.id) {
    const { data: pracRow } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("id", existing.practitioner_id)
      .maybeSingle()
    if (pracRow?.full_name) {
      practitionerName = pracRow.full_name
    }
  }

  const now = new Date()
  const dedupeKey = buildAppointmentReminderDedupeKey({
    appointmentId: existing.id,
    scheduledAt: String(existing.scheduled_at),
    kind: "manual",
    now,
  })

  const dispatchResult = await dispatchDomainEvent({
    supabase,
    eventType: "APPOINTMENT_REMINDER_MANUAL",
    recipientUserIds: [patientPortalUserId],
    actorUserId: actor.id,
    params: {
      practitionerName,
      dateLabel: formatReminderDateLabel(String(existing.scheduled_at)),
      serviceType: String(existing.service_type ?? "APPOINTMENT"),
    },
    actionUrl: "/dashboard/appointments",
    referenceTable: "appointments",
    referenceId: existing.id,
    dedupeKey,
    groupKey: `appointment:${existing.id}`,
  })

  if (dispatchResult.dispatchedCount === 0) {
    return { success: true, status: "already_sent_recently" }
  }

  // Non-blocking reminder stamp update (safe if optional migration not applied yet)
  try {
    await supabase
      .from("appointments")
      .update({ last_reminder_sent_at: now.toISOString() })
      .eq("id", existing.id)
  } catch {
    // Ignore when optional tracking column is not yet present
  }

  await logAuditEvent(
    supabase,
    {
      actionType: AUDIT_ACTIONS.SEND_APPOINTMENT_REMINDER,
      targetTable: "appointments",
      targetRecordId: existing.id,
      ipAddress: actor.ip_address,
      metadata: {
        patientId: existing.patient_id,
        practitionerId: existing.practitioner_id,
        channelScope: "INTERNAL_AND_ENABLED_ADAPTERS",
      },
    },
    actor.ip_address
  )

  return { success: true, status: "sent" }
}
