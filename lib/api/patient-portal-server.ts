/**
 * @file patient-portal-server.ts
 * @description Server-side data loader scoped strictly to a PATIENT / CLIENT_VIEWER user.
 */

import "server-only"
import { requireActiveActor } from "@/lib/auth/server-guard"
import { decryptClinicalData } from "@/lib/security/encryption"
import { hydrateDentalConsentRow } from "@/lib/security/dental-consent-crypto"
import type {
  DentalInformedConsent,
  DentalSessionBillingSummary,
  DentalTreatmentQuote,
} from "@/lib/types/dental"
import type { InvoiceLineItemRecord } from "@/lib/types/financial-analytics"
import type { BillingAdjustmentEntry } from "@/lib/types/practice"
import type {
  PatientLoyaltyProfile,
  PatientLoyaltySnapshot,
  PatientRewardGrant,
} from "@/lib/loyalty/types"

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
  billingSummary?: DentalSessionBillingSummary | null
}

export interface PatientInvoiceItem {
  id: string
  invoiceNumber: string
  status: string
  concept: string
  grossAmount: number
  discountTotal: number
  donationWaiverTotal: number
  isNonMonetary: boolean
  adjustments: BillingAdjustmentEntry[]
  subtotalAmount: number
  taxAmount: number
  totalAmount: number
  currency: string
  issuedAt: string
  dueDate: string | null
  practitionerName: string
  lineItems: InvoiceLineItemRecord[]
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
  quotes: DentalTreatmentQuote[]
  loyalty: PatientLoyaltySnapshot | null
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
      quotes: [],
      loyalty: null,
    }
  }

  // 2. Fetch partner org, assignments, appointments, invoices, consents, quotes, and session summaries in parallel
  const [
    partnerRes,
    assignmentsRes,
    appointmentsRes,
    invoicesRes,
    consentsRes,
    quotesRes,
    sessionsRes,
  ] = await Promise.all([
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
        "id, invoice_number, status, concept, line_items, subtotal_amount, tax_amount, total_amount, currency, issued_at, due_date, practitioner_id"
      )
      .eq("patient_id", patient.id)
      .order("issued_at", { ascending: false }),

    supabase
      .from("dental_informed_consents")
      .select("*")
      .eq("patient_id", patient.id)
      .order("created_at", { ascending: false }),

    supabase
      .from("dental_treatment_quotes")
      .select("*, dental_treatment_quote_items (*)")
      .eq("patient_id", patient.id)
      .order("created_at", { ascending: false }),

    supabase
      .from("odontogram_sessions")
      .select("id, appointment_id, billing_summary")
      .eq("patient_id", patient.id)
      .order("recorded_at", { ascending: false }),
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

  const sessionSummaryByAppointment = new Map<
    string,
    DentalSessionBillingSummary
  >()
  for (const row of sessionsRes.data ?? []) {
    const raw = row as unknown as Record<string, unknown>
    const aptId = raw.appointment_id as string | null
    const summary = raw.billing_summary as
      | DentalSessionBillingSummary
      | undefined
    if (
      aptId &&
      summary &&
      typeof summary === "object" &&
      Object.keys(summary).length > 0 &&
      !sessionSummaryByAppointment.has(aptId)
    ) {
      sessionSummaryByAppointment.set(aptId, summary)
    }
  }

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
      billingSummary: sessionSummaryByAppointment.get(apt.id) ?? null,
    }
  })

  const invoices: PatientInvoiceItem[] = invoiceRows.map((inv) => {
    const prof = profileMap.get(inv.practitioner_id)
    const rawLines = (inv as unknown as { line_items?: unknown }).line_items
    const lineItems: InvoiceLineItemRecord[] = Array.isArray(rawLines)
      ? rawLines.map((item) => {
          const obj = (item ?? {}) as Record<string, unknown>
          return {
            description: String(obj.description ?? ""),
            quantity: Number(obj.quantity ?? 1),
            unit_subtotal: Number(obj.unit_subtotal ?? obj.unit_price ?? 0),
            tax_rate: Number(obj.tax_rate ?? 0),
            tax_amount: Number(obj.tax_amount ?? 0),
            line_total: Number(obj.line_total ?? obj.total ?? 0),
          }
        })
      : []

    const rawAdj = (inv as unknown as { adjustments?: unknown }).adjustments
    const adjustments: BillingAdjustmentEntry[] = Array.isArray(rawAdj)
      ? (rawAdj as BillingAdjustmentEntry[])
      : []

    return {
      id: inv.id,
      invoiceNumber: inv.invoice_number,
      status: inv.status,
      concept: decryptClinicalData(inv.concept),
      grossAmount: Number(
        (inv as unknown as { gross_amount?: number }).gross_amount ??
          inv.subtotal_amount ??
          0
      ),
      discountTotal: Number(
        (inv as unknown as { discount_total?: number }).discount_total ?? 0
      ),
      donationWaiverTotal: Number(
        (inv as unknown as { donation_waiver_total?: number })
          .donation_waiver_total ?? 0
      ),
      isNonMonetary: Boolean(
        (inv as unknown as { is_non_monetary?: boolean }).is_non_monetary
      ),
      adjustments,
      subtotalAmount: Number(inv.subtotal_amount ?? 0),
      taxAmount: Number(inv.tax_amount ?? 0),
      totalAmount: Number(inv.total_amount ?? 0),
      currency: inv.currency,
      issuedAt: inv.issued_at,
      dueDate: inv.due_date,
      practitionerName: prof?.full_name ?? "Practitioner",
      lineItems,
    }
  })

  const consents: DentalInformedConsent[] = (consentsRes.data ?? []).map((row) =>
    hydrateDentalConsentRow(row as DentalInformedConsent)
  )

  const quotes: DentalTreatmentQuote[] = (quotesRes.data ?? []).map((q) => {
    const rawQ = q as unknown as Record<string, unknown>
    return {
      id: q.id,
      quote_number: q.quote_number,
      practice_id: (rawQ.practice_id as string | null) ?? null,
      dental_record_id: q.dental_record_id,
      patient_id: q.patient_id,
      practitioner_id: q.practitioner_id,
      partner_id: q.partner_id,
      is_corporate_billing: Boolean(q.is_corporate_billing),
      currency: q.currency,
      status: q.status,
      gross_amount: Number(q.gross_amount ?? 0),
      discount_total: Number(rawQ.discount_total ?? 0),
      donation_waiver_total: Number(rawQ.donation_waiver_total ?? 0),
      net_amount:
        rawQ.net_amount !== undefined && rawQ.net_amount !== null
          ? Number(rawQ.net_amount)
          : Number(q.gross_amount ?? 0),
      adjustments: Array.isArray(rawQ.adjustments)
        ? (rawQ.adjustments as BillingAdjustmentEntry[])
        : [],
      partner_coverage_amount: Number(q.partner_coverage_amount ?? 0),
      patient_copay_amount: Number(q.patient_copay_amount ?? 0),
      estimated_cost_amount: Number(q.estimated_cost_amount ?? 0),
      valid_until: q.valid_until,
      created_at: q.created_at,
      items: Array.isArray(q.dental_treatment_quote_items)
        ? q.dental_treatment_quote_items
        : [],
    }
  })

  const loyalty: PatientLoyaltySnapshot = {
    profile: {
      patient_id: patient.id,
      total_points: 0,
      completed_questionnaires_count: 0,
      completed_appointments_count: 0,
      tier: "STANDARD",
      scheduling_priority: 0,
      last_activity_at: new Date().toISOString(),
    },
    rewards: [],
  }

  try {
    const [loyaltyProfileRes, rewardGrantsRes] = await Promise.all([
      supabase
        .from("patient_loyalty_profiles")
        .select("*")
        .eq("patient_id", patient.id)
        .maybeSingle(),
      supabase
        .from("patient_reward_grants")
        .select("*")
        .eq("patient_id", patient.id)
        .order("created_at", { ascending: false })
        .limit(20),
    ])

    if (
      loyaltyProfileRes.error &&
      /relation.*patient_loyalty_|does not exist|schema cache/i.test(
        loyaltyProfileRes.error.message
      )
    ) {
      loyalty.migrationPending = true
    } else {
      if (loyaltyProfileRes.data) {
        loyalty.profile = loyaltyProfileRes.data as PatientLoyaltyProfile
      }
      if (Array.isArray(rewardGrantsRes.data)) {
        loyalty.rewards = rewardGrantsRes.data.map((r) => ({
          ...(r as PatientRewardGrant),
          discount_value: Number(
            (r as { discount_value?: number | string }).discount_value ?? 0
          ),
        }))
      }
    }
  } catch {
    loyalty.migrationPending = true
  }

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
    quotes,
    loyalty,
  }
}
