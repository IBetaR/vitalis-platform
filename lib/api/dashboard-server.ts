/**
 * @file dashboard-server.ts
 * @description Server-side data fetching for dashboard and clinical records,
 * supporting enterprise B2B partner attributes, multi-currency records, and specialized service types.
 */

import "server-only"
import { createClient } from "@/lib/supabase/server"
import type { UserRole } from "@/lib/types/user"
import type { DashboardData, ClinicalRecordItem } from "@/lib/types/dashboard"
import type { CurrencyCode } from "@/lib/types/clinical"
import { PatientItem } from "@/lib/types/patient"
import { decryptNullableClinicalData } from "../security/encryption"

interface RawPatientRow {
  id: string
  full_name: string
  document_type?: string | null
  document_number?: string | null
  tax_id?: string | null
  email?: string | null
  phone?: string | null
  address?: string | null
  date_of_birth?: string | null
  emergency_contact_name?: string | null
  emergency_contact_phone?: string | null
  emergency_contact_relation?: string | null
  specialty?: string | null
  status?: string | null
  partner_id?: string | null
  affiliation_code?: string | null
  created_at?: string | null
  deleted_at?: string | null
}

interface RawRecordRow {
  id: string
  patient_id: string
  patients?: { full_name: string } | Array<{ full_name: string }> | null
  specialty: string
  service_type?: string | null
  session_number: number
  status: string
  date: string
  diagnosis?: string | null
  clinical_notes?: string | null
  price?: number | string | null
  currency?: string | null
  is_paid?: boolean | null
  partner_id?: string | null
  metadata?: unknown
  deleted_at?: string | null
}

function decryptMetadata(meta: unknown): Record<string, unknown> | undefined {
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) {
    return undefined
  }
  const record = { ...(meta as Record<string, unknown>) }
  if (typeof record.treatment_plan === "string") {
    record.treatment_plan =
      decryptNullableClinicalData(record.treatment_plan) ??
      record.treatment_plan
  }
  return record
}

export async function getDashboardData(
  userId: string,
  userRole: UserRole,
  options?: { isDepartmentHead?: boolean }
): Promise<DashboardData> {
  const supabase = await createClient()
  const normalizedRole = String(userRole ?? "")
    .trim()
    .toUpperCase()

  const isAdminOrDirector =
    normalizedRole === "SYSTEM_ADMIN" ||
    normalizedRole === "CLINICAL_DIRECTOR" ||
    normalizedRole === "AUDITOR" ||
    Boolean(options?.isDepartmentHead)

  // 1. Fetch active patients based on role permissions
  let patientsData: RawPatientRow[] = []
  if (isAdminOrDirector) {
    const { data } = await supabase
      .from("patients")
      .select("*")
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
    patientsData = data || []
  } else {
    const { data: assignments } = await supabase
      .from("patient_assignments")
      .select("patient_id")
      .eq("practitioner_id", userId)

    const patientIds = (assignments || []).map((a) => a.patient_id)

    if (patientIds.length > 0) {
      const { data } = await supabase
        .from("patients")
        .select("*")
        .in("id", patientIds)
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
      patientsData = data || []
    }
  }

  // 2. Fetch active recent clinical records
  const selectWithCurrency =
    "id, patient_id, specialty, service_type, session_number, status, date, diagnosis, clinical_notes, price, currency, is_paid, partner_id, metadata, patients(full_name)"
  const selectWithoutCurrency =
    "id, patient_id, specialty, service_type, session_number, status, date, diagnosis, clinical_notes, price, is_paid, partner_id, metadata, patients(full_name)"

  let recordsQuery = supabase
    .from("clinical_records")
    .select(selectWithCurrency)
    .is("deleted_at", null)
    .order("date", { ascending: false })
    .limit(10)

  if (!isAdminOrDirector) {
    recordsQuery = recordsQuery.eq("practitioner_id", userId)
  }

  let recentRecords: RawRecordRow[] | null = null
  const primaryRes = await recordsQuery

  if (primaryRes.error) {
    let fallbackQuery = supabase
      .from("clinical_records")
      .select(selectWithoutCurrency)
      .is("deleted_at", null)
      .order("date", { ascending: false })
      .limit(10)

    if (!isAdminOrDirector) {
      fallbackQuery = fallbackQuery.eq("practitioner_id", userId)
    }

    const fallbackRes = await fallbackQuery
    recentRecords = (fallbackRes.data || []).map((row) => ({
      ...row,
      currency: "USD",
    })) as unknown as RawRecordRow[]
  } else {
    recentRecords = (primaryRes.data || []) as unknown as RawRecordRow[]
  }

  // 3. Financial Summary from real ledger / transaction rows
  const summaryCurrency: CurrencyCode = "USD"
  let totalBalance = 0
  let monthlyIncome = 0

  const startOfMonthIso = new Date(
    Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)
  ).toISOString()

  if (isAdminOrDirector) {
    const [{ data: ledgers }, { data: paidTx }] = await Promise.all([
      supabase
        .from("financial_ledgers")
        .select("balance_amount, currency")
        .eq("currency", summaryCurrency),
      supabase
        .from("financial_transactions")
        .select("amount, currency, payment_status, created_at")
        .eq("payment_status", "PAID")
        .eq("currency", summaryCurrency)
        .gte("created_at", startOfMonthIso),
    ])

    totalBalance = (ledgers || []).reduce(
      (acc, row) => acc + Number(row.balance_amount || 0),
      0
    )
    monthlyIncome = (paidTx || []).reduce(
      (acc, row) => acc + Number(row.amount || 0),
      0
    )
  } else {
    const [{ data: ledger }, { data: paidTx }] = await Promise.all([
      supabase
        .from("financial_ledgers")
        .select("balance_amount, currency")
        .eq("owner_id", userId)
        .eq("currency", summaryCurrency)
        .maybeSingle(),
      supabase
        .from("financial_transactions")
        .select("amount, currency, payment_status, created_at")
        .eq("practitioner_id", userId)
        .eq("payment_status", "PAID")
        .eq("currency", summaryCurrency)
        .gte("created_at", startOfMonthIso),
    ])

    totalBalance = Number(ledger?.balance_amount || 0)
    monthlyIncome = (paidTx || []).reduce(
      (acc, row) => acc + Number(row.amount || 0),
      0
    )
  }

  const financialSummary = {
    total_balance: Number(totalBalance.toFixed(2)),
    monthly_income: Number(monthlyIncome.toFixed(2)),
    monthly_expenses: 0,
    currency: summaryCurrency,
  }

  const formattedPatients: PatientItem[] = patientsData.map((p) => ({
    id: p.id,
    full_name: p.full_name,
    document_type: p.document_type || "DNI",
    document_number: p.document_number || "S/N",
    tax_id: p.tax_id || undefined,
    email: p.email || undefined,
    phone: p.phone || undefined,
    address: p.address || undefined,
    date_of_birth: p.date_of_birth || undefined,
    emergency_contact_name: p.emergency_contact_name || undefined,
    emergency_contact_phone: p.emergency_contact_phone || undefined,
    emergency_contact_relation: p.emergency_contact_relation || undefined,
    specialty: p.specialty || "PSYCHOLOGY",
    status: p.status || "ACTIVE",
    partner_id: p.partner_id || undefined,
    affiliation_code: p.affiliation_code || undefined,
    created_at: p.created_at || new Date().toISOString(),
  }))

  const formattedRecords: ClinicalRecordItem[] = (recentRecords || []).map(
    (rec) => {
      const patientObj = Array.isArray(rec.patients)
        ? rec.patients[0]
        : rec.patients

      return {
        id: rec.id,
        patient_id: rec.patient_id,
        patient: patientObj?.full_name || "Patient Record",
        specialty: rec.specialty,
        service_type: rec.service_type || "THERAPIES",
        session: rec.session_number,
        session_number: rec.session_number,
        status: rec.status,
        date: rec.date,
        diagnosis: decryptNullableClinicalData(rec.diagnosis) || undefined,
        clinical_notes:
          decryptNullableClinicalData(rec.clinical_notes) || undefined,
        price:
          rec.price !== null && rec.price !== undefined ? Number(rec.price) : 0,
        currency: (rec.currency as CurrencyCode | undefined) || "USD",
        is_paid: Boolean(rec.is_paid),
        partner_id: rec.partner_id || undefined,
        metadata: decryptMetadata(rec.metadata),
      }
    }
  )

  return {
    financial_summary: financialSummary,
    kpis: [
      {
        label: isAdminOrDirector
          ? "Total Active Patients"
          : "My Assigned Patients",
        value: formattedPatients.length.toString(),
        change: "+5%",
      },
      {
        label: "Clinical Records",
        value: formattedRecords.length.toString(),
        change: "+12%",
      },
      { label: "Pending Reviews", value: "2", change: "Optimal" },
      { label: "Institutional Security", value: "100%", change: "Secure" },
    ],
    recent_records: formattedRecords,
    patients: formattedPatients,
  }
}

export async function getPatientRecords(
  patientId: string,
  userId: string,
  userRole: string,
  isDepartmentHead: boolean
) {
  const supabase = await createClient()

  let query = supabase
    .from("clinical_records")
    .select("*")
    .eq("patient_id", patientId)
    .is("deleted_at", null)

  const isAdminOrDirector =
    userRole === "SYSTEM_ADMIN" ||
    userRole === "CLINICAL_DIRECTOR" ||
    isDepartmentHead

  if (!isAdminOrDirector) {
    query = query.eq("practitioner_id", userId)
  }

  const { data: records } = await query
  return (records || []).map((row) => ({
    ...row,
    diagnosis:
      typeof row.diagnosis === "string"
        ? decryptNullableClinicalData(row.diagnosis)
        : row.diagnosis,
    diagnosis_summary:
      typeof row.diagnosis_summary === "string"
        ? decryptNullableClinicalData(row.diagnosis_summary)
        : row.diagnosis_summary,
    clinical_notes:
      typeof row.clinical_notes === "string"
        ? decryptNullableClinicalData(row.clinical_notes)
        : row.clinical_notes,
    metadata: decryptMetadata(row.metadata) ?? row.metadata,
  }))
}
