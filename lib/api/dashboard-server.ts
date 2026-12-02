/**
 * @file dashboard-server.ts
 * @description Server-side data fetching for role- and specialty-scoped dashboard summary DTOs
 * and full patient clinical records, aligned with patients, appointments, clinical_records,
 * dental_records, psychology_records, psychology_reports, financial_ledgers, and
 * financial_transactions schemas.
 */

import "server-only"
import { getTranslations } from "next-intl/server"
import { createClient } from "@/lib/supabase/server"
import {
  DENTAL_SPECIALTIES,
  PSYCH_SPECIALTIES,
  resolveSpecialtyCluster,
} from "@/lib/auth/permissions"
import type { UserRole } from "@/lib/types/user"
import type {
  CurrencyBalanceSummary,
  DashboardAppointmentSummary,
  DashboardClinicalRecordSummary,
  DashboardData,
  DashboardDentalRecordSummary,
  DashboardPatientSummary,
} from "@/lib/types/dashboard"
import type { CurrencyCode } from "@/lib/types/clinical"
import { decryptNullableClinicalData } from "../security/encryption"

interface RawPatientSummaryRow {
  id: string
  full_name: string
  document_type?: string | null
  document_number?: string | null
  specialty?: string | null
  status?: string | null
  partner_id?: string | null
  affiliation_code?: string | null
  created_at?: string | null
  updated_at?: string | null
}

interface RawRecordSummaryRow {
  id: string
  patient_id: string
  patients?: { full_name: string } | Array<{ full_name: string }> | null
  specialty: string
  service_type?: string | null
  session_number: number | null
  status: string
  date: string
  diagnosis?: string | null
  diagnosis_summary?: string | null
  price?: number | string | null
  currency?: string | null
  is_paid?: boolean | null
  partner_id?: string | null
  appointment_id?: string | null
}

interface RawPsychologyReportRow {
  id: string
  patient_id: string
  patients?: { full_name: string } | Array<{ full_name: string }> | null
  session_number: number | null
  report_type?: string | null
  report_date?: string | null
  created_at?: string | null
  status: string
  primary_diagnosis?: string | null
  general_conclusion?: string | null
  appointment_id?: string | null
  record_snapshot?: unknown
}

interface RawDentalRecordSummaryRow {
  id: string
  record_code: string
  patient_id: string
  patients?: { full_name: string } | Array<{ full_name: string }> | null
  specialty: string
  status: string
  updated_at: string
}

interface RawAppointmentSummaryRow {
  id: string
  patient_id: string
  patients?: { full_name: string } | Array<{ full_name: string }> | null
  service_type: string
  specialty?: string | null
  status: string
  scheduled_at: string
  price?: number | string | null
  currency?: string | null
  is_paid?: boolean | null
  partner_id?: string | null
  dental_record_id?: string | null
  focus_teeth?: number[] | null
}

const PATIENT_SUMMARY_SELECT =
  "id, full_name, document_type, document_number, specialty, status, partner_id, affiliation_code, created_at, updated_at"

function extractJoinedPatientName(
  patients:
    { full_name: string } | Array<{ full_name: string }> | null | undefined,
  fallback = "Patient"
): string {
  const obj = Array.isArray(patients) ? patients[0] : patients
  return obj?.full_name || fallback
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

function matchesClusterSpecialty(
  rawSpecialty: string | null | undefined,
  cluster: ReturnType<typeof resolveSpecialtyCluster>
): boolean {
  const normalized = String(rawSpecialty ?? "")
    .trim()
    .toUpperCase()
  if (!normalized) return true
  if (cluster === "PSYCHOLOGY") {
    return PSYCH_SPECIALTIES.has(normalized)
  }
  if (cluster === "DENTAL") {
    return DENTAL_SPECIALTIES.has(normalized)
  }
  if (cluster === "MEDICAL") {
    return (
      !PSYCH_SPECIALTIES.has(normalized) && !DENTAL_SPECIALTIES.has(normalized)
    )
  }
  return true
}

export async function getDashboardData(
  userId: string,
  userRole: UserRole,
  options?: {
    isDepartmentHead?: boolean
    primarySpecialty?: string | null
    additionalSpecialties?: string[]
  }
): Promise<DashboardData> {
  const [supabase, t] = await Promise.all([
    createClient(),
    getTranslations("Dashboard"),
  ])

  const normalizedRole = String(userRole ?? "")
    .trim()
    .toUpperCase()

  const isExecutive =
    normalizedRole === "SYSTEM_ADMIN" ||
    normalizedRole === "CLINICAL_DIRECTOR" ||
    Boolean(options?.isDepartmentHead)

  const hasWideReadAccess = isExecutive || normalizedRole === "AUDITOR"

  const cluster = resolveSpecialtyCluster(
    userRole,
    options?.primarySpecialty,
    options?.additionalSpecialties
  )
  const isPsychFocus = !hasWideReadAccess && cluster === "PSYCHOLOGY"
  const isDentalFocus = !hasWideReadAccess && cluster === "DENTAL"

  // 1. Fetch lightweight active patient summaries based on role permissions
  let patientsData: RawPatientSummaryRow[] = []
  if (hasWideReadAccess) {
    const { data } = await supabase
      .from("patients")
      .select(PATIENT_SUMMARY_SELECT)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
    patientsData = (data || []) as RawPatientSummaryRow[]
  } else {
    const [{ data: assignments }, { data: specialtyAssignments }] =
      await Promise.all([
        supabase
          .from("patient_assignments")
          .select("patient_id")
          .eq("practitioner_id", userId),
        supabase
          .from("patient_specialties")
          .select("patient_id")
          .eq("practitioner_id", userId),
      ])

    const patientIds = Array.from(
      new Set([
        ...(assignments || []).map((a) => a.patient_id),
        ...(specialtyAssignments || []).map((s) => s.patient_id),
      ])
    )

    if (patientIds.length > 0) {
      const { data } = await supabase
        .from("patients")
        .select(PATIENT_SUMMARY_SELECT)
        .in("id", patientIds)
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
      patientsData = ((data || []) as RawPatientSummaryRow[]).filter((p) =>
        matchesClusterSpecialty(p.specialty, cluster)
      )
    }
  }

  // 2. Build scoped queries for clinical_records, psychology_reports, dental_records, appointments, and financials
  let recordsQuery = supabase
    .from("clinical_records")
    .select(
      "id, patient_id, specialty, service_type, session_number, status, date, diagnosis, diagnosis_summary, price, currency, is_paid, partner_id, appointment_id, patients(full_name)"
    )
    .is("deleted_at", null)
    .order("date", { ascending: false })
    .limit(10)

  let psychReportsQuery =
    isPsychFocus || hasWideReadAccess
      ? supabase
          .from("psychology_reports")
          .select(
            "id, patient_id, session_number, report_type, report_date, created_at, status, primary_diagnosis, general_conclusion, appointment_id, record_snapshot, patients(full_name)"
          )
          .is("deleted_at", null)
          .order("report_date", { ascending: false })
          .limit(10)
      : null

  let dentalQuery = !isPsychFocus
    ? supabase
        .from("dental_records")
        .select(
          "id, record_code, patient_id, specialty, status, updated_at, patients(full_name)"
        )
        .is("deleted_at", null)
        .order("updated_at", { ascending: false })
        .limit(10)
    : null

  const todayStartIso = new Date(
    Date.UTC(
      new Date().getUTCFullYear(),
      new Date().getUTCMonth(),
      new Date().getUTCDate()
    )
  ).toISOString()

  let appointmentsQuery = supabase
    .from("appointments")
    .select(
      "id, patient_id, service_type, specialty, status, scheduled_at, price, currency, is_paid, partner_id, dental_record_id, focus_teeth, patients(full_name)"
    )
    .is("deleted_at", null)
    .gte("scheduled_at", todayStartIso)
    .order("scheduled_at", { ascending: true })
    .limit(10)

  const startOfMonthIso = new Date(
    Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)
  ).toISOString()

  let ledgersQuery = supabase
    .from("financial_ledgers")
    .select("balance_amount, currency")

  let txQuery = supabase
    .from("financial_transactions")
    .select("amount, currency, payment_status, status, created_at")
    .neq("status", "CANCELLED")
    .gte("created_at", startOfMonthIso)

  if (!hasWideReadAccess) {
    recordsQuery = recordsQuery.eq("practitioner_id", userId)
    if (psychReportsQuery) {
      psychReportsQuery = psychReportsQuery.eq("practitioner_id", userId)
    }
    if (dentalQuery) {
      dentalQuery = dentalQuery.eq("practitioner_id", userId)
    }
    appointmentsQuery = appointmentsQuery.eq("practitioner_id", userId)
    ledgersQuery = ledgersQuery.eq("owner_id", userId)
    txQuery = txQuery.eq("practitioner_id", userId)
  }

  const [
    recordsRes,
    psychReportsRes,
    dentalRes,
    appointmentsRes,
    ledgersRes,
    txRes,
  ] = await Promise.all([
    isPsychFocus ? Promise.resolve({ data: [] }) : recordsQuery,
    psychReportsQuery ?? Promise.resolve({ data: [] }),
    dentalQuery ?? Promise.resolve({ data: [] }),
    appointmentsQuery,
    ledgersQuery,
    txQuery,
  ])

  const recentRecords = (recordsRes.data ||
    []) as unknown as RawRecordSummaryRow[]
  const recentPsychReports = (psychReportsRes.data ||
    []) as unknown as RawPsychologyReportRow[]
  const recentDentalRecords = (
    (dentalRes.data || []) as unknown as RawDentalRecordSummaryRow[]
  ).filter((d) =>
    hasWideReadAccess ? true : matchesClusterSpecialty(d.specialty, cluster)
  )
  const upcomingAppointmentsRaw = (
    (appointmentsRes.data || []) as unknown as RawAppointmentSummaryRow[]
  ).filter((apt) =>
    hasWideReadAccess ? true : matchesClusterSpecialty(apt.specialty, cluster)
  )

  // 3. Multi-currency financial aggregation (USD primary + per-currency breakdown)
  const currencyMap = new Map<string, CurrencyBalanceSummary>()
  const ensureCurrencyBucket = (
    rawCurrency: unknown
  ): CurrencyBalanceSummary => {
    const code = String(rawCurrency || "USD")
      .trim()
      .toUpperCase()
    let bucket = currencyMap.get(code)
    if (!bucket) {
      bucket = {
        currency: code,
        balance_amount: 0,
        monthly_paid_income: 0,
        monthly_pending_amount: 0,
      }
      currencyMap.set(code, bucket)
    }
    return bucket
  }

  for (const row of ledgersRes.data || []) {
    const bucket = ensureCurrencyBucket(row.currency)
    bucket.balance_amount += Number(row.balance_amount || 0)
  }

  for (const row of txRes.data || []) {
    if (String(row.status || "").toUpperCase() === "CANCELLED") continue
    const bucket = ensureCurrencyBucket(row.currency)
    const amount = Number(row.amount || 0)
    const payStatus = String(row.payment_status || "").toUpperCase()
    if (payStatus === "PAID") {
      bucket.monthly_paid_income += amount
    } else if (payStatus === "PENDING" || payStatus === "PARTIAL") {
      bucket.monthly_pending_amount += amount
    }
  }

  const balancesByCurrency = Array.from(currencyMap.values()).map((b) => ({
    ...b,
    balance_amount: Number(b.balance_amount.toFixed(2)),
    monthly_paid_income: Number(b.monthly_paid_income.toFixed(2)),
    monthly_pending_amount: Number(b.monthly_pending_amount.toFixed(2)),
  }))

  const primaryCurrency: CurrencyCode = "USD"
  const usdParityBuckets = balancesByCurrency.filter(
    (b) => b.currency === "USD" || b.currency === "USDT" || b.currency === "USDC"
  )

  const consolidatedUsdBalance = usdParityBuckets.reduce(
    (sum, b) => sum + b.balance_amount,
    0
  )
  const consolidatedUsdPaidIncome = usdParityBuckets.reduce(
    (sum, b) => sum + b.monthly_paid_income,
    0
  )
  const consolidatedUsdPending = usdParityBuckets.reduce(
    (sum, b) => sum + b.monthly_pending_amount,
    0
  )

  const fallbackBucket = balancesByCurrency[0]
  const hasUsdParity = usdParityBuckets.length > 0

  const financialSummary = {
    total_balance: Number(
      (hasUsdParity
        ? consolidatedUsdBalance
        : (fallbackBucket?.balance_amount ?? 0)
      ).toFixed(2)
    ),
    monthly_income: Number(
      (hasUsdParity
        ? consolidatedUsdPaidIncome
        : (fallbackBucket?.monthly_paid_income ?? 0)
      ).toFixed(2)
    ),
    monthly_expenses: 0,
    pending_receivables: Number(
      (hasUsdParity
        ? consolidatedUsdPending
        : (fallbackBucket?.monthly_pending_amount ?? 0)
      ).toFixed(2)
    ),
    currency: hasUsdParity
      ? primaryCurrency
      : ((fallbackBucket?.currency as CurrencyCode | undefined) ||
          primaryCurrency),
    balances_by_currency: balancesByCurrency,
  }

  const lastSessionByPatientId = new Map<string, string>()
  for (const rec of recentRecords) {
    if (
      rec.patient_id &&
      rec.date &&
      !lastSessionByPatientId.has(rec.patient_id)
    ) {
      lastSessionByPatientId.set(rec.patient_id, rec.date)
    }
  }
  for (const rep of recentPsychReports) {
    const dt = rep.report_date || rep.created_at
    if (rep.patient_id && dt && !lastSessionByPatientId.has(rep.patient_id)) {
      lastSessionByPatientId.set(rep.patient_id, dt)
    }
  }

  const patientsWithDentalRecord = new Set(
    recentDentalRecords.map((d) => d.patient_id)
  )

  const formattedPatients: DashboardPatientSummary[] = patientsData.map(
    (p) => ({
      id: p.id,
      full_name: p.full_name,
      document_type: p.document_type ?? "DNI",
      document_number: p.document_number ?? "S/N",
      specialty:
        p.specialty ??
        (isPsychFocus ? "PSYCHOLOGY" : isDentalFocus ? "DENTISTRY" : "GENERAL"),
      status: p.status ?? "ACTIVE",
      partner_id: p.partner_id ?? null,
      affiliation_code: p.affiliation_code ?? null,
      has_dental_record: patientsWithDentalRecord.has(p.id),
      created_at: p.created_at ?? null,
      updated_at: p.updated_at ?? null,
      last_session: lastSessionByPatientId.get(p.id) ?? null,
    })
  )

  const formattedClinicalRecords: DashboardClinicalRecordSummary[] =
    recentRecords.map((rec) => {
      const decryptedDiagnosis = rec.diagnosis
        ? decryptNullableClinicalData(rec.diagnosis)
        : null
      const summaryText =
        decryptedDiagnosis || rec.diagnosis_summary || undefined

      return {
        id: rec.id,
        patient_id: rec.patient_id,
        patient: extractJoinedPatientName(rec.patients, "Patient Record"),
        specialty: rec.specialty,
        service_type: rec.service_type || "THERAPIES",
        session: rec.session_number ?? 1,
        session_number: rec.session_number ?? 1,
        status: rec.status,
        date: rec.date,
        diagnosis: summaryText,
        diagnosis_summary: rec.diagnosis_summary || undefined,
        price:
          rec.price !== null && rec.price !== undefined ? Number(rec.price) : 0,
        currency: (rec.currency as CurrencyCode | undefined) || "USD",
        is_paid: Boolean(rec.is_paid),
        partner_id: rec.partner_id ?? null,
        appointment_id: rec.appointment_id ?? null,
      }
    })

  const formattedPsychRecords: DashboardClinicalRecordSummary[] =
    recentPsychReports.map((rep) => {
      const decryptedDiag = rep.primary_diagnosis
        ? decryptNullableClinicalData(rep.primary_diagnosis)
        : null
      const decryptedConclusion = rep.general_conclusion
        ? decryptNullableClinicalData(rep.general_conclusion)
        : null

      const snapshotObj =
        rep.record_snapshot &&
        typeof rep.record_snapshot === "object" &&
        !Array.isArray(rep.record_snapshot)
          ? (rep.record_snapshot as Record<string, unknown>)
          : {}
      const billingObj =
        snapshotObj.billing &&
        typeof snapshotObj.billing === "object" &&
        !Array.isArray(snapshotObj.billing)
          ? (snapshotObj.billing as Record<string, unknown>)
          : {}
      const numericPrice = Number(billingObj.price)

      return {
        id: rep.id,
        patient_id: rep.patient_id,
        patient: extractJoinedPatientName(rep.patients, "Psychology Patient"),
        specialty: "PSYCHOLOGY",
        service_type: rep.report_type || "CLINICAL_REPORT",
        session: rep.session_number ?? 1,
        session_number: rep.session_number ?? 1,
        status: rep.status,
        date: rep.report_date || rep.created_at || new Date().toISOString(),
        diagnosis: decryptedDiag || decryptedConclusion || undefined,
        diagnosis_summary: decryptedConclusion || decryptedDiag || undefined,
        price: Number.isFinite(numericPrice) ? numericPrice : 0,
        currency:
          typeof billingObj.currency === "string"
            ? (billingObj.currency as CurrencyCode)
            : "USD",
        is_paid: Boolean(billingObj.is_paid),
        partner_id:
          typeof billingObj.partner_id === "string"
            ? billingObj.partner_id
            : null,
        appointment_id: rep.appointment_id ?? null,
      }
    })

  const formattedRecords = isPsychFocus
    ? formattedPsychRecords
    : [...formattedClinicalRecords, ...formattedPsychRecords]

  const formattedDentalRecords: DashboardDentalRecordSummary[] =
    recentDentalRecords.map((d) => ({
      id: d.id,
      record_code: d.record_code,
      patient_id: d.patient_id,
      patient: extractJoinedPatientName(d.patients, "Dental Patient"),
      specialty: d.specialty,
      status: d.status,
      updated_at: d.updated_at,
    }))

  const formattedAppointments: DashboardAppointmentSummary[] =
    upcomingAppointmentsRaw.map((apt) => ({
      id: apt.id,
      patient_id: apt.patient_id,
      patient: extractJoinedPatientName(apt.patients, "Patient"),
      service_type: apt.service_type,
      status: apt.status,
      scheduled_at: apt.scheduled_at,
      price:
        apt.price !== null && apt.price !== undefined ? Number(apt.price) : 0,
      currency: (apt.currency as CurrencyCode | undefined) || "USD",
      is_paid: Boolean(apt.is_paid),
      partner_id: apt.partner_id ?? null,
      dental_record_id: apt.dental_record_id ?? null,
      focus_teeth: apt.focus_teeth ?? [],
    }))

  const totalActiveRecordsCount = isPsychFocus
    ? formattedRecords.length
    : formattedRecords.length + formattedDentalRecords.length

  const activePatientsCount = formattedPatients.filter(
    (p) => String(p.status ?? "").toUpperCase() === "ACTIVE"
  ).length

  const finalizedRecordsCount = formattedRecords.filter((r) => {
    const st = String(r.status ?? "").toUpperCase()
    return st === "FINALIZED" || st === "SIGNED" || st === "COMPLETED"
  }).length

  const formattedMonthlyIncome = `${financialSummary.currency} ${Number(
    financialSummary.monthly_income ?? 0
  ).toFixed(2)}`

  const formattedPendingReceivables = `${financialSummary.currency} ${Number(
    financialSummary.pending_receivables ?? 0
  ).toFixed(2)}`

  return {
    financial_summary: financialSummary,
    kpis: [
      {
        label: hasWideReadAccess
          ? t("kpis.totalActivePatients")
          : t("kpis.myAssignedPatients"),
        value: formattedPatients.length.toString(),
        change: t("kpis.activePatientsBadge", { count: activePatientsCount }),
      },
      {
        label: isPsychFocus
          ? t("kpis.psychologyRecordsLabel")
          : t("kpis.clinicalDentalRecordsLabel"),
        value: totalActiveRecordsCount.toString(),
        change: isPsychFocus
          ? t("kpis.finalizedBadge", { count: finalizedRecordsCount })
          : t("kpis.dentalRecordsBadge", {
              count: formattedDentalRecords.length,
            }),
      },
      {
        label: isPsychFocus
          ? t("kpis.upcomingSessions")
          : t("kpis.upcomingAppointments"),
        value: formattedAppointments.length.toString(),
        change: t("kpis.scheduledBadge"),
      },
      {
        label: t("kpis.monthlyPaidIncome"),
        value: formattedMonthlyIncome,
        change:
          Number(financialSummary.pending_receivables ?? 0) > 0
            ? t("kpis.pendingAmountBadge", {
                amount: formattedPendingReceivables,
              })
            : t("kpis.upToDateBadge"),
      },
    ],
    recent_records: formattedRecords,
    dental_records: isPsychFocus ? [] : formattedDentalRecords,
    upcoming_appointments: formattedAppointments,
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
