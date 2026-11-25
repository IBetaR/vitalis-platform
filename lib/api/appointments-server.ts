/**
 * @file appointments-server.ts
 * @description Server-side loader for appointments scoped by role, practitioner ownership,
 * and patient_assignments, with hydration for patient, practitioner, partner,
 * financial transaction, and linked dental record/session metadata.
 */

import "server-only"

import { requireActiveActor } from "@/lib/auth/server-guard"
import {
  hasExecutiveClinicalAccess,
  matchesAssistantSpecialty,
} from "@/lib/auth/permissions"
import {
  APPOINTMENT_CURRENCIES,
  type AppointmentCurrency,
  type AppointmentRecordItem,
  type AppointmentPatientOption,
  type AppointmentPractitionerOption,
  type AppointmentsWorkspaceData,
} from "@/lib/types/appointments"
import type {
  PaymentMethodType,
  PaymentStatus,
  TransactionStatus,
} from "@/lib/types/financial"

export {
  APPOINTMENT_CURRENCIES,
  type AppointmentCurrency,
  type AppointmentRecordItem,
  type AppointmentPatientOption,
  type AppointmentPractitionerOption,
  type AppointmentsWorkspaceData,
}

const PRACTITIONER_ROLES = new Set([
  "PSYCHOLOGIST",
  "PHYSICIAN",
  "DENTIST",
  "ORTHODONTIST",
  "ODONTOLOGIST",
  "CLINICAL_ASSISTANT",
])

const DENTAL_SPECIALTIES = new Set(["DENTISTRY", "ORTHODONTICS"])

const CURRENCY_SET = new Set<string>(APPOINTMENT_CURRENCIES)

const PAYMENT_STATUS_SET = new Set<PaymentStatus>([
  "PENDING",
  "PAID",
  "PARTIAL",
  "REFUNDED",
])

const PAYMENT_METHOD_SET = new Set<PaymentMethodType>([
  "CASH",
  "BANK_TRANSFER",
  "BINANCE",
  "INSURANCE",
  "CORPORATE_AGREEMENT",
])

const TRANSACTION_STATUS_SET = new Set<TransactionStatus>([
  "PENDING",
  "CONFIRMED",
  "PAID",
  "PARTIAL",
  "REFUNDED",
  "CANCELLED",
])

function normalizeCurrency(raw: unknown): AppointmentCurrency {
  const upper = String(raw ?? "USD")
    .trim()
    .toUpperCase()
  return CURRENCY_SET.has(upper) ? (upper as AppointmentCurrency) : "USD"
}

function normalizePaymentStatus(raw: unknown, isPaid: boolean): PaymentStatus {
  const upper = String(raw ?? "")
    .trim()
    .toUpperCase() as PaymentStatus
  return PAYMENT_STATUS_SET.has(upper) ? upper : isPaid ? "PAID" : "PENDING"
}

function normalizePaymentMethod(
  raw: unknown,
  partnerId: string | null
): PaymentMethodType | null {
  const upper = String(raw ?? "")
    .trim()
    .toUpperCase() as PaymentMethodType
  if (PAYMENT_METHOD_SET.has(upper)) {
    return upper
  }
  return partnerId ? "CORPORATE_AGREEMENT" : null
}

function normalizeTransactionStatus(
  raw: unknown,
  isPaid: boolean
): TransactionStatus {
  const upper = String(raw ?? "")
    .trim()
    .toUpperCase() as TransactionStatus
  return TRANSACTION_STATUS_SET.has(upper) ? upper : isPaid ? "PAID" : "PENDING"
}

export async function getAppointmentsWorkspaceData(): Promise<AppointmentsWorkspaceData> {
  const { supabase, actor } = await requireActiveActor()
  const role = String(actor.role ?? "")
    .trim()
    .toUpperCase()
  const isExecutive = hasExecutiveClinicalAccess(actor)
  const isFinanceOrAuditor = role === "FINANCE_ADMIN" || role === "AUDITOR"
  const isPatientOrViewer = role === "PATIENT" || role === "CLIENT_VIEWER"
  const isPractitionerLike = PRACTITIONER_ROLES.has(role)

  // Fetch accessible appointments (RLS + application-level scoping)
  const { data: rawAppointments, error: aptError } = await supabase
    .from("appointments")
    .select(
      "id, patient_id, practitioner_id, service_type, status, price, is_paid, partner_id, scheduled_at, created_at, currency, paid_at"
    )
    .is("deleted_at", null)
    .order("scheduled_at", { ascending: false })

  if (aptError) {
    throw new Error(`Failed to load appointments: ${aptError.message}`)
  }

  const appointmentRows = rawAppointments ?? []
  const appointmentIds = appointmentRows.map((a) => a.id)

  // Fetch patient_assignments to identify practitioner-assigned patients for booking/management
  const { data: assignmentsData } = await supabase
    .from("patient_assignments")
    .select("patient_id, practitioner_id, specialty")

  const assignmentRows = assignmentsData ?? []
  const actorAssignedPatientIds = new Set(
    assignmentRows
      .filter((a) => a.practitioner_id === actor.id)
      .map((a) => a.patient_id)
  )

  // Fetch active patients, practitioners, partners, and linked financial/dental records in parallel
  const [
    patientsRes,
    practitionersRes,
    partnersRes,
    transactionsRes,
    dentalRecordsRes,
    odontogramSessionsRes,
  ] = await Promise.all([
    supabase
      .from("patients")
      .select("id, full_name, document_number, partner_id, specialty, user_id")
      .is("deleted_at", null)
      .order("full_name", { ascending: true }),
    supabase
      .from("profiles")
      .select("id, full_name, role, specialty, is_active")
      .eq("is_active", true)
      .in("role", [
        "PSYCHOLOGIST",
        "PHYSICIAN",
        "DENTIST",
        "ORTHODONTIST",
        "ODONTOLOGIST",
        "CLINICAL_ASSISTANT",
        "CLINICAL_DIRECTOR",
        "SYSTEM_ADMIN",
      ])
      .order("full_name", { ascending: true }),
    supabase.from("partner_organizations").select("id, name"),
    appointmentIds.length > 0
      ? supabase
          .from("financial_transactions")
          .select(
            "id, reference_id, status, payment_status, payment_method, payment_reference, invoice_id, paid_at, amount, currency"
          )
          .eq("service_type", "APPOINTMENT")
          .in("reference_id", appointmentIds)
      : Promise.resolve({ data: [], error: null }),
    supabase
      .from("dental_records")
      .select("id, record_code, patient_id, practitioner_id, specialty, status")
      .is("deleted_at", null),
    appointmentIds.length > 0
      ? supabase
          .from("odontogram_sessions")
          .select("id, dental_record_id, appointment_id, session_number")
          .in("appointment_id", appointmentIds)
      : Promise.resolve({ data: [], error: null }),
  ])

  const allPatients = patientsRes.data ?? []
  const allPractitioners = practitionersRes.data ?? []
  const allPartners = partnersRes.data ?? []
  const allTransactions = transactionsRes.data ?? []
  const allDentalRecords = dentalRecordsRes.data ?? []
  const allOdontogramSessions = odontogramSessionsRes.data ?? []

  const patientMap = new Map(allPatients.map((p) => [p.id, p]))
  const practitionerMap = new Map(allPractitioners.map((pr) => [pr.id, pr]))
  const partnerMap = new Map(allPartners.map((pt) => [pt.id, pt.name]))

  const txByAppointmentId = new Map(
    allTransactions.map((tx) => [tx.reference_id, tx])
  )

  const sessionsByAppointmentId = new Map<
    string,
    { count: number; dentalRecordId: string | null }
  >()
  for (const sess of allOdontogramSessions) {
    if (!sess.appointment_id) continue
    const existing = sessionsByAppointmentId.get(sess.appointment_id)
    if (!existing) {
      sessionsByAppointmentId.set(sess.appointment_id, {
        count: 1,
        dentalRecordId: sess.dental_record_id ?? null,
      })
    } else {
      existing.count += 1
      if (!existing.dentalRecordId && sess.dental_record_id) {
        existing.dentalRecordId = sess.dental_record_id
      }
    }
  }

  // Filter patient options by role/ownership
  const accessiblePatients = allPatients.filter((p) => {
    if (isExecutive || isFinanceOrAuditor) return true
    if (isPatientOrViewer) {
      return p.user_id === actor.id
    }
    if (role === "CLINICAL_ASSISTANT") {
      return (
        actorAssignedPatientIds.has(p.id) &&
        matchesAssistantSpecialty(actor, p.specialty)
      )
    }
    if (isPractitionerLike) {
      return (
        actorAssignedPatientIds.has(p.id) ||
        appointmentRows.some(
          (a) => a.patient_id === p.id && a.practitioner_id === actor.id
        )
      )
    }
    return false
  })

  const accessiblePatientIds = new Set(accessiblePatients.map((p) => p.id))

  // Scope appointments strictly:
  // - Supervisors / Finance / Auditors: all appointments
  // - Patients / Client Viewers: all of their own appointments across every practitioner
  // - Practitioners / Assistants: ONLY appointments where practitioner_id === actor.id
  const scopedAppointments = appointmentRows.filter((apt) => {
    if (isExecutive || isFinanceOrAuditor) return true
    if (isPatientOrViewer) {
      return accessiblePatientIds.has(apt.patient_id)
    }
    if (role === "CLINICAL_ASSISTANT") {
      const pat = patientMap.get(apt.patient_id)
      return (
        apt.practitioner_id === actor.id &&
        matchesAssistantSpecialty(actor, pat?.specialty ?? null)
      )
    }
    if (isPractitionerLike) {
      return apt.practitioner_id === actor.id
    }
    return false
  })

  const items: AppointmentRecordItem[] = scopedAppointments.map((apt) => {
    const pat = patientMap.get(apt.patient_id)
    const prac = practitionerMap.get(apt.practitioner_id)
    const tx = txByAppointmentId.get(apt.id)
    const linkedSession = sessionsByAppointmentId.get(apt.id)

    const isAssignedToActor =
      apt.practitioner_id === actor.id ||
      actorAssignedPatientIds.has(apt.patient_id)

    const assistantAllowed =
      role !== "CLINICAL_ASSISTANT" ||
      matchesAssistantSpecialty(actor, pat?.specialty ?? null)

    const isOwnAppointment = apt.practitioner_id === actor.id
    const canManage =
      isExecutive ||
      (isPractitionerLike && assistantAllowed && isOwnAppointment)

    const normalizedStatus = String(apt.status ?? "SCHEDULED").toUpperCase()
    const canConfirmOrCancel =
      isPatientOrViewer &&
      accessiblePatientIds.has(apt.patient_id) &&
      normalizedStatus !== "CANCELLED" &&
      normalizedStatus !== "COMPLETED"

    const isPaid =
      Boolean(apt.is_paid) ||
      String(tx?.payment_status ?? "").toUpperCase() === "PAID"

    const partnerId = apt.partner_id ?? null

    const matchingDentalRecord =
      (linkedSession?.dentalRecordId
        ? allDentalRecords.find((r) => r.id === linkedSession.dentalRecordId)
        : null) ??
      allDentalRecords.find(
        (r) =>
          r.patient_id === apt.patient_id &&
          DENTAL_SPECIALTIES.has(String(r.specialty ?? "").toUpperCase())
      ) ??
      null

    return {
      id: apt.id,
      patientId: apt.patient_id,
      patientName: pat?.full_name ?? "Patient",
      patientDocument: pat?.document_number ?? null,
      practitionerId: apt.practitioner_id,
      practitionerName: prac?.full_name ?? "Practitioner",
      practitionerSpecialty: prac?.specialty ?? null,
      serviceType: String(apt.service_type ?? "APPOINTMENT"),
      status: normalizedStatus,
      price: Number(tx?.amount ?? apt.price ?? 0),
      currency: normalizeCurrency(tx?.currency ?? apt.currency),
      isPaid,
      paymentStatus: normalizePaymentStatus(tx?.payment_status, isPaid),
      paymentMethod: normalizePaymentMethod(tx?.payment_method, partnerId),
      transactionStatus: normalizeTransactionStatus(tx?.status, isPaid),
      transactionId: tx?.id ?? null,
      externalReference: tx?.payment_reference ?? null,
      invoiceId: tx?.invoice_id ?? null,
      paidAt: tx?.paid_at ?? apt.paid_at ?? null,
      isCorporateBilling: Boolean(partnerId),
      partnerId,
      partnerName: partnerId ? (partnerMap.get(partnerId) ?? null) : null,
      dentalRecordId: matchingDentalRecord?.id ?? null,
      dentalRecordCode: matchingDentalRecord?.record_code ?? null,
      linkedOdontogramSessionCount: linkedSession?.count ?? 0,
      scheduledAt: apt.scheduled_at,
      createdAt: apt.created_at,
      isAssignedToActor,
      canManage,
      canConfirmOrCancel,
    }
  })

  const practitionerOptions: AppointmentPractitionerOption[] = allPractitioners
    .filter((pr) => isExecutive || pr.id === actor.id)
    .map((pr) => ({
      id: pr.id,
      fullName: pr.full_name,
      role: String(pr.role),
      specialty: pr.specialty ?? null,
    }))

  const patientOptions: AppointmentPatientOption[] = accessiblePatients.map(
    (p) => ({
      id: p.id,
      fullName: p.full_name,
      documentNumber: p.document_number ?? null,
      partnerId: p.partner_id ?? null,
      partnerName: p.partner_id ? (partnerMap.get(p.partner_id) ?? null) : null,
      specialty: p.specialty ?? null,
    })
  )

  return {
    appointments: items,
    patientOptions,
    practitionerOptions,
    canCreate: isExecutive || isPractitionerLike,
    canSelectAnyPractitioner: isExecutive,
    actorId: actor.id,
    actorRole: role,
  }
}
