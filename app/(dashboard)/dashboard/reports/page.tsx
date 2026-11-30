/**
 * @file page.tsx
 * @description Server Component for `/dashboard/reports` — central hub for
 * browsing, filtering, and opening dental/orthodontic & psychology reports
 * scoped by practitioner specialty and role.
 */

import "server-only"

import Link from "next/link"
import { redirect } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { ArrowLeft, FileSpreadsheet, ShieldCheck } from "lucide-react"

import { createClient } from "@/lib/supabase/server"
import { getCurrentUserServer } from "@/lib/api/auth-server"
import { hasExecutiveClinicalAccess } from "@/lib/auth/permissions"
import { Badge } from "@/components/ui/badge"
import {
  ReportsHubClient,
  type ReportsHubItem,
} from "@/components/reports/reports-hub-client"

const DENTAL_ROLES = new Set(["DENTIST", "ORTHODONTIST", "ODONTOLOGIST"])

const PSYCHOLOGY_ROLES = new Set(["PSYCHOLOGIST"])

export default async function DashboardReportsPage() {
  const currentUser = await getCurrentUserServer()

  if (!currentUser || currentUser.is_active === false) {
    redirect("/login")
  }

  const [supabase, tPatients, tNav] = await Promise.all([
    createClient(),
    getTranslations("Patients"),
    getTranslations("Navigation"),
  ])

  const roleUpper = String(currentUser.role ?? "")
    .trim()
    .toUpperCase()
  const specialtyUpper = String(currentUser.specialty ?? "")
    .trim()
    .toUpperCase()

  const isExecutive = hasExecutiveClinicalAccess(currentUser)
  const isDentalUser =
    isExecutive ||
    DENTAL_ROLES.has(roleUpper) ||
    ["DENTISTRY", "ODONTOLOGY", "ORTHODONTICS"].includes(specialtyUpper)
  const isPsychologyUser =
    isExecutive ||
    PSYCHOLOGY_ROLES.has(roleUpper) ||
    ["PSYCHOLOGY", "NEURODEVELOPMENT", "PSYCHIATRY"].includes(specialtyUpper)

  const items: ReportsHubItem[] = []

  if (isPsychologyUser) {
    let psychQuery = supabase
      .from("psychology_reports")
      .select(
        `
        id,
        report_code,
        psychology_record_id,
        patient_id,
        practitioner_id,
        session_number,
        report_type,
        evaluation_date,
        report_date,
        status,
        record_snapshot,
        patients (
          id,
          full_name,
          document_type,
          document_number
        ),
        psychology_records (
          specialty,
          record_code
        )
      `
      )
      .is("deleted_at", null)
      .order("report_date", { ascending: false })
      .limit(100)

    if (!isExecutive) {
      psychQuery = psychQuery.eq("practitioner_id", currentUser.id)
    }

    const { data: psychRows } = await psychQuery

    for (const row of psychRows ?? []) {
      const r = row as any
      const patient = Array.isArray(r.patients) ? r.patients[0] : r.patients
      const psychRecord = Array.isArray(r.psychology_records)
        ? r.psychology_records[0]
        : r.psychology_records
      const snapshot =
        r.record_snapshot && typeof r.record_snapshot === "object"
          ? (r.record_snapshot as Record<string, unknown>)
          : {}
      const billing =
        snapshot.billing && typeof snapshot.billing === "object"
          ? (snapshot.billing as Record<string, unknown>)
          : {}

      const docLabel =
        patient?.document_type && patient?.document_number
          ? `${patient.document_type}: ${patient.document_number}`
          : null

      items.push({
        id: String(r.id),
        domain: "PSYCHOLOGY",
        href: `/dashboard/patients/${r.patient_id}/psychology`,
        reportCode: String(r.report_code ?? ""),
        patientId: String(r.patient_id),
        patientName: String(patient?.full_name ?? "—"),
        patientDocument: docLabel,
        specialty: String(psychRecord?.specialty ?? "PSYCHOLOGY"),
        recordCode: psychRecord?.record_code
          ? String(psychRecord.record_code)
          : null,
        sessionNumber: Number(r.session_number ?? 1),
        reportType: String(r.report_type ?? "SESSION_REPORT"),
        evaluationDate: String(r.evaluation_date ?? r.report_date ?? "").slice(
          0,
          10
        ),
        status: String(r.status ?? "DRAFT"),
        isPaid: Boolean(billing.is_paid),
        price: typeof billing.price === "number" ? billing.price : null,
        currency:
          typeof billing.currency === "string" ? billing.currency : null,
      })
    }
  }

  if (isDentalUser) {
    let dentalQuery = supabase
      .from("dental_reports")
      .select(
        `
        id,
        report_code,
        dental_record_id,
        patient_id,
        practitioner_id,
        specialty,
        report_type,
        session_number,
        evaluation_date,
        report_date,
        status,
        record_snapshot,
        patients (
          id,
          full_name,
          document_type,
          document_number
        ),
        dental_records (
          specialty,
          record_code
        )
      `
      )
      .is("deleted_at", null)
      .order("report_date", { ascending: false })
      .limit(100)

    if (!isExecutive) {
      dentalQuery = dentalQuery.eq("practitioner_id", currentUser.id)
    }

    const { data: dentalRows } = await dentalQuery

    for (const row of dentalRows ?? []) {
      const r = row as any
      const patient = Array.isArray(r.patients) ? r.patients[0] : r.patients
      const dentalRecord = Array.isArray(r.dental_records)
        ? r.dental_records[0]
        : r.dental_records
      const snapshot =
        r.record_snapshot && typeof r.record_snapshot === "object"
          ? (r.record_snapshot as Record<string, unknown>)
          : {}
      const billing =
        snapshot.billing && typeof snapshot.billing === "object"
          ? (snapshot.billing as Record<string, unknown>)
          : {}

      const docLabel =
        patient?.document_type && patient?.document_number
          ? `${patient.document_type}: ${patient.document_number}`
          : null

      items.push({
        id: String(r.id),
        domain: "DENTAL",
        href: `/dashboard/patients/${r.patient_id}`,
        reportCode: String(r.report_code ?? ""),
        patientId: String(r.patient_id),
        patientName: String(patient?.full_name ?? "—"),
        patientDocument: docLabel,
        specialty: String(
          r.specialty ?? dentalRecord?.specialty ?? "DENTISTRY"
        ),
        recordCode: dentalRecord?.record_code
          ? String(dentalRecord.record_code)
          : null,
        sessionNumber: Number(r.session_number ?? 1),
        reportType: String(r.report_type ?? "SOAP_SESSION"),
        evaluationDate: String(r.evaluation_date ?? r.report_date ?? "").slice(
          0,
          10
        ),
        status: String(r.status ?? "DRAFT"),
        isPaid: Boolean(billing.is_paid),
        price: typeof billing.price === "number" ? billing.price : null,
        currency:
          typeof billing.currency === "string" ? billing.currency : null,
      })
    }
  }

  items.sort((a, b) => b.evaluationDate.localeCompare(a.evaluationDate))

  const pageTitle = tNav.has("reports" as never)
    ? tNav("reports" as never)
    : "Reports"

  return (
    <div className="mx-auto flex w-full min-w-0 flex-col gap-5 p-4 sm:p-6 lg:p-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            <span>{tPatients("backToList")}</span>
          </Link>
        </div>

        <Badge className="w-fit bg-teal-700 text-[11px] text-white hover:bg-teal-700">
          <ShieldCheck className="mr-1 h-3.5 w-3.5" aria-hidden />
          <span>{pageTitle}</span>
        </Badge>
      </div>

      <div className="flex flex-col gap-1">
        <h1 className="flex items-center gap-2.5 text-xl font-bold text-foreground sm:text-2xl">
          <FileSpreadsheet
            className="h-5 w-5 text-teal-700 dark:text-teal-300"
            aria-hidden
          />
          <span>{pageTitle}</span>
        </h1>
      </div>

      <ReportsHubClient items={items} />
    </div>
  )
}
