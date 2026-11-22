/**
 * @file appointments-server.ts
 * @description Server-side loader for appointments scoped by role, practitioner ownership,
 * and patient_assignments, with hydration for patient, practitioner, and partner metadata.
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
import type { PaymentStatus } from "@/lib/types/financial"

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

const CURRENCY_SET = new Set<string>(APPOINTMENT_CURRENCIES)

function normalizeCurrency(raw: unknown): AppointmentCurrency {
  const upper = String(raw ?? "USD")
    .trim()
    .toUpperCase()
  return CURRENCY_SET.has(upper) ? (upper as AppointmentCurrency) : "USD"
}

export async function getAppointmentsWorkspaceData(): Promise<AppointmentsWorkspaceData> {
  const { supabase, actor } = await requireActiveActor()
  const role = String(actor.role ?? "")
    .trim()
    .toUpperCase()
  const isExecutive = hasExecutiveClinicalAccess(actor)
  const isFinanceOrAuditor = role === "FINANCE_ADMIN" || role === "AUDITOR"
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

  // Fetch patient_assignments to identify practitioner-owned / assigned patients
  const { data: assignmentsData } = await supabase
    .from("patient_assignments")
    .select("patient_id, practitioner_id, specialty")

  const assignmentRows = assignmentsData ?? []
  const actorAssignedPatientIds = new Set(
    assignmentRows
      .filter((a) => a.practitioner_id === actor.id)
      .map((a) => a.patient_id)
  )

  // Fetch active patients and practitioners for selection & lookup
  const [patientsRes, practitionersRes, partnersRes] = await Promise.all([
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
  ])

  const allPatients = patientsRes.data ?? []
  const allPractitioners = practitionersRes.data ?? []
  const allPartners = partnersRes.data ?? []

  const patientMap = new Map(allPatients.map((p) => [p.id, p]))
  const practitionerMap = new Map(allPractitioners.map((pr) => [pr.id, pr]))
  const partnerMap = new Map(allPartners.map((pt) => [pt.id, pt.name]))

  // Filter patient options by role/ownership
  const accessiblePatients = allPatients.filter((p) => {
    if (isExecutive || isFinanceOrAuditor) return true
    if (role === "PATIENT" || role === "CLIENT_VIEWER") {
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
        (rawAppointments ?? []).some(
          (a) => a.patient_id === p.id && a.practitioner_id === actor.id
        )
      )
    }
    return false
  })

  const accessiblePatientIds = new Set(accessiblePatients.map((p) => p.id))

  // Scope appointments strictly to actor's role, practitioner ownership, or assigned patients
  const scopedAppointments = (rawAppointments ?? []).filter((apt) => {
    if (isExecutive || isFinanceOrAuditor) return true
    if (role === "PATIENT" || role === "CLIENT_VIEWER") {
      return accessiblePatientIds.has(apt.patient_id)
    }
    if (role === "CLINICAL_ASSISTANT") {
      const pat = patientMap.get(apt.patient_id)
      const specialtyOk = matchesAssistantSpecialty(
        actor,
        pat?.specialty ?? null
      )
      return (
        specialtyOk &&
        (apt.practitioner_id === actor.id ||
          actorAssignedPatientIds.has(apt.patient_id))
      )
    }
    if (isPractitionerLike) {
      return (
        apt.practitioner_id === actor.id ||
        actorAssignedPatientIds.has(apt.patient_id)
      )
    }
    return false
  })

  const items: AppointmentRecordItem[] = scopedAppointments.map((apt) => {
    const pat = patientMap.get(apt.patient_id)
    const prac = practitionerMap.get(apt.practitioner_id)
    const isAssignedToActor =
      apt.practitioner_id === actor.id ||
      actorAssignedPatientIds.has(apt.patient_id)

    const canManage =
      isExecutive ||
      (isPractitionerLike &&
        (apt.practitioner_id === actor.id ||
          actorAssignedPatientIds.has(apt.patient_id)))

    const isPaid = Boolean(apt.is_paid)
    const paymentStatus: PaymentStatus = isPaid ? "PAID" : "PENDING"
    const partnerId = apt.partner_id ?? null

    return {
      id: apt.id,
      patientId: apt.patient_id,
      patientName: pat?.full_name ?? "Patient",
      patientDocument: pat?.document_number ?? null,
      practitionerId: apt.practitioner_id,
      practitionerName: prac?.full_name ?? "Practitioner",
      practitionerSpecialty: prac?.specialty ?? null,
      serviceType: String(apt.service_type ?? "APPOINTMENT"),
      status: String(apt.status ?? "SCHEDULED").toUpperCase(),
      price: Number(apt.price ?? 0),
      currency: normalizeCurrency(apt.currency),
      isPaid,
      paymentStatus,
      paymentMethod: partnerId ? "CORPORATE_AGREEMENT" : null,
      transactionStatus: isPaid ? "PAID" : "PENDING",
      paidAt: apt.paid_at ?? null,
      isCorporateBilling: Boolean(partnerId),
      partnerId,
      partnerName: partnerId ? (partnerMap.get(partnerId) ?? null) : null,
      scheduledAt: apt.scheduled_at,
      createdAt: apt.created_at,
      isAssignedToActor,
      canManage,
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
