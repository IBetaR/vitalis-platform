/**
 * @file patient-portal-server.ts
 * @description Server-side data loader scoped strictly to a PATIENT / CLIENT_VIEWER user.
 */

import "server-only"
import { requireActiveActor } from "@/lib/auth/server-guard"
import { decryptClinicalData } from "@/lib/security/encryption"
import { hydrateDentalConsentRow } from "@/lib/security/dental-consent-crypto"
import type { DentalInformedConsent } from "@/lib/types/dental"

export interface AssignedPractitionerItem {
  assignmentId: string
  practitionerId: string
  specialty: string
  assignedAt: string
  fullName: string
  email: string
  phone: string | null
  licenseNumbers: string[]
}

export interface PatientAppointmentItem {
  id: string
  scheduledAt: string
  serviceType: string
  status: string
  price: number
  currency: string
  isPaid: boolean
  practitionerId: string
  practitionerName: string
  partnerName: string | null
}

export interface PatientInvoiceItem {
  id: string
  invoiceNumber: string
  status: string
  concept: string
  subtotalAmount: number
  taxAmount: number
  totalAmount: number
  currency: string
  issuedAt: string
  dueDate: string | null
  practitionerName: string
}

export interface PatientPartnerInfo {
  id: string
  name: string
  entityType: string
  taxId: string | null
  contactEmail: string | null
  contactPhone: string | null
  affiliationCode: string | null
}

export interface PatientPortalData {
  patientId: string | null
  patientFullName: string | null
  patientPhone: string | null
  patientEmail: string | null
  patientDocumentNumber: string | null
  affiliationCode: string | null
  partner: PatientPartnerInfo | null
  assignments: AssignedPractitionerItem[]
  appointments: PatientAppointmentItem[]
  invoices: PatientInvoiceItem[]
  consents: DentalInformedConsent[]
}

export async function getPatientPortalData(
  userId?: string
): Promise<PatientPortalData> {
  const { supabase, actor } = await requireActiveActor()

  const normalizedRole = String(actor.role ?? "")
    .trim()
    .toUpperCase()

  if (
    normalizedRole !== "PATIENT" &&
    normalizedRole !== "CLIENT_VIEWER" &&
    normalizedRole !== "SYSTEM_ADMIN"
  ) {
    throw new Error(
      "Forbidden: Patient portal access requires PATIENT or CLIENT_VIEWER role."
    )
  }

  const targetUserId =
    normalizedRole === "SYSTEM_ADMIN" ? (userId ?? actor.id) : actor.id

  // 1. Locate patient row linked to this auth/profile user
  const { data: patient } = await supabase
    .from("patients")
    .select(
      "id, full_name, email, phone, document_number, partner_id, affiliation_code"
    )
    .eq("user_id", targetUserId)
    .is("deleted_at", null)
    .maybeSingle()

  if (!patient) {
    return {
      patientId: null,
      patientFullName: null,
      patientPhone: null,
      patientEmail: null,
      patientDocumentNumber: null,
      affiliationCode: null,
      partner: null,
      assignments: [],
      appointments: [],
      invoices: [],
      consents: [],
    }
  }

  // 2. Fetch partner org, assignments, appointments, invoices, and informed consents in parallel
  const [partnerRes, assignmentsRes, appointmentsRes, invoicesRes, consentsRes] =
    await Promise.all([
      patient.partner_id
        ? supabase
            .from("partner_organizations")
            .select(
              "id, name, entity_type, tax_id, contact_email, contact_phone"
            )
            .eq("id", patient.partner_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),

      supabase
        .from("patient_assignments")
        .select("id, practitioner_id, specialty, assigned_at")
        .eq("patient_id", patient.id)
        .order("assigned_at", { ascending: false }),

      supabase
        .from("appointments")
        .select(
          "id, scheduled_at, service_type, status, price, currency, is_paid, practitioner_id, partner_id"
        )
        .eq("patient_id", patient.id)
        .is("deleted_at", null)
        .order("scheduled_at", { ascending: false }),

      supabase
        .from("invoices")
        .select(
          "id, invoice_number, status, concept, subtotal_amount, tax_amount, total_amount, currency, issued_at, due_date, practitioner_id"
        )
        .eq("patient_id", patient.id)
        .order("issued_at", { ascending: false }),

      supabase
        .from("dental_informed_consents")
        .select("*")
        .eq("patient_id", patient.id)
        .order("created_at", { ascending: false }),
    ])

  const assignmentRows = assignmentsRes.data ?? []
  const appointmentRows = appointmentsRes.data ?? []
  const invoiceRows = invoicesRes.data ?? []

  // Collect all referenced practitioner IDs to hydrate names/licenses cleanly
  const practitionerIds = Array.from(
    new Set([
      ...assignmentRows.map((a) => a.practitioner_id),
      ...appointmentRows.map((a) => a.practitioner_id),
      ...invoiceRows.map((i) => i.practitioner_id),
    ])
  )

  const [profilesRes, specialtiesRes] = practitionerIds.length
    ? await Promise.all([
        supabase
          .from("profiles")
          .select("id, full_name, email, phone, specialty")
          .in("id", practitionerIds),
        supabase
          .from("practitioner_specialties")
          .select("practitioner_id, specialty, license_number")
          .in("practitioner_id", practitionerIds),
      ])
    : [{ data: [] }, { data: [] }]

  const profileMap = new Map((profilesRes.data ?? []).map((p) => [p.id, p]))

  const licenseMap = new Map<string, string[]>()
  for (const row of specialtiesRes.data ?? []) {
    if (!row.license_number) continue
    const list = licenseMap.get(row.practitioner_id) ?? []
    if (!list.includes(row.license_number)) list.push(row.license_number)
    licenseMap.set(row.practitioner_id, list)
  }

  const partner = partnerRes.data

  const assignments: AssignedPractitionerItem[] = assignmentRows.map((a) => {
    const prof = profileMap.get(a.practitioner_id)
    return {
      assignmentId: a.id,
      practitionerId: a.practitioner_id,
      specialty: a.specialty,
      assignedAt: a.assigned_at,
      fullName: prof?.full_name ?? "Practitioner",
      email: prof?.email ?? "",
      phone: prof?.phone ?? null,
      licenseNumbers: licenseMap.get(a.practitioner_id) ?? [],
    }
  })

  const appointments: PatientAppointmentItem[] = appointmentRows.map((apt) => {
    const prof = profileMap.get(apt.practitioner_id)
    const matchedPartnerName =
      partner && apt.partner_id && partner.id === apt.partner_id
        ? partner.name
        : null

    return {
      id: apt.id,
      scheduledAt: apt.scheduled_at,
      serviceType: apt.service_type,
      status: apt.status,
      price: Number(apt.price ?? 0),
      currency: apt.currency,
      isPaid: Boolean(apt.is_paid),
      practitionerId: apt.practitioner_id,
      practitionerName: prof?.full_name ?? "Practitioner",
      partnerName: matchedPartnerName,
    }
  })

  const invoices: PatientInvoiceItem[] = invoiceRows.map((inv) => {
    const prof = profileMap.get(inv.practitioner_id)
    return {
      id: inv.id,
      invoiceNumber: inv.invoice_number,
      status: inv.status,
      concept: decryptClinicalData(inv.concept),
      subtotalAmount: Number(inv.subtotal_amount ?? 0),
      taxAmount: Number(inv.tax_amount ?? 0),
      totalAmount: Number(inv.total_amount ?? 0),
      currency: inv.currency,
      issuedAt: inv.issued_at,
      dueDate: inv.due_date,
      practitionerName: prof?.full_name ?? "Practitioner",
    }
  })

  const consents: DentalInformedConsent[] = (consentsRes.data ?? []).map((row) =>
    hydrateDentalConsentRow(row as DentalInformedConsent)
  )

  return {
    patientId: patient.id,
    patientFullName: patient.full_name,
    patientPhone: patient.phone,
    patientEmail: patient.email,
    patientDocumentNumber: patient.document_number ?? null,
    affiliationCode: patient.affiliation_code,
    partner: partner
      ? {
          id: partner.id,
          name: partner.name,
          entityType: partner.entity_type,
          taxId: partner.tax_id,
          contactEmail: partner.contact_email,
          contactPhone: partner.contact_phone,
          affiliationCode: patient.affiliation_code,
        }
      : null,
    assignments,
    appointments,
    invoices,
    consents,
  }
}
