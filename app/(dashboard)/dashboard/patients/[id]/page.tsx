/**
 * @file page.tsx
 * @description Server Component for patient detail view with corporate partner
 * affiliation indicators, role/specialty-gated workspace access, edit
 * capabilities, and internationalization support.
 */

import "server-only"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { getLocale, getTranslations } from "next-intl/server"
import { getCurrentUserServer } from "@/lib/api/auth-server"
import { getUserById } from "@/lib/api/users"
import { getPatientByIdServer } from "@/lib/api/patients-server"
import { createClient } from "@/lib/supabase/server"
import { getDentalWorkspaceAccess } from "@/lib/types/dental"
import { PatientDetailHeader } from "@/components/patients/patient-detail-header"
import { PatientWorkspaceTabs } from "@/components/patients/patient-workspace-tabs"
import {
  ArrowLeft,
  FileText,
  Phone,
  ShieldCheck,
  Mail,
  CreditCard,
  Building2,
} from "lucide-react"
import { hydrateClinicalRecordRow } from "@/lib/security/clinical-hydrator"

interface PatientDetailPageProps {
  params: Promise<{ id: string }>
}

export default async function PatientDetailPage({
  params,
}: PatientDetailPageProps) {
  const { id } = await params
  const sessionUser = await getCurrentUserServer()
  if (!sessionUser) redirect("/login")

  const fullUser = await getUserById(sessionUser.id)
  if (!fullUser) redirect("/login")

  const [t, tDental, locale] = await Promise.all([
    getTranslations("Patients"),
    getTranslations("DentalSuite"),
    getLocale(),
  ])

  const { patient, records } = await getPatientByIdServer(id)
  if (!patient) notFound()

  const supabase = await createClient()

  // Fetch partner organization name if partner_id is assigned
  let partnerName: string | null = null
  if (patient.partner_id) {
    const { data: partnerData } = await supabase
      .from("partner_organizations")
      .select("name")
      .eq("id", patient.partner_id)
      .single()
    if (partnerData) {
      partnerName = partnerData.name
    }
  }

  // Check care-team assignment and existing dental expedient for the patient
  const [{ data: assignment }, { data: dentalRecord }] = await Promise.all([
    supabase
      .from("patient_assignments")
      .select("id")
      .eq("patient_id", patient.id)
      .eq("practitioner_id", sessionUser.id)
      .maybeSingle(),
    supabase
      .from("dental_records")
      .select("id, specialty")
      .eq("patient_id", patient.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ])

  const hasDentalRecordInHistory =
    Boolean(dentalRecord) ||
    records.some((r) =>
      ["ODONTOLOGY", "DENTISTRY", "ORTHODONTICS"].includes(
        String(r.specialty ?? "").toUpperCase()
      )
    )

  // Evaluate using sessionUser (guaranteed role, specialty & is_active from profiles)
  const dentalAccess = getDentalWorkspaceAccess(sessionUser, {
    patientSpecialty: patient.specialty,
    recordSpecialty: dentalRecord?.specialty ?? null,
    hasDentalRecord: hasDentalRecordInHistory,
    isAssignedToPatient: Boolean(assignment),
  })

  const normalizedRole = String(
    fullUser.role ?? sessionUser.role ?? ""
  ).toUpperCase()
  const normalizedSpecialty = String(
    fullUser.specialty ?? sessionUser.specialty ?? ""
  ).toUpperCase()

  const isAdmin = ["ADMIN", "SUPER_ADMIN"].includes(normalizedRole)
  const isOdontologist =
    ["ODONTOLOGY", "DENTISTRY", "ORTHODONTICS"].includes(normalizedSpecialty) ||
    ["ODONTOLOGY", "DENTISTRY", "ORTHODONTICS"].includes(normalizedRole)

  // Filter out PSYCHOLOGY records for odontologists (unless ADMIN)
  const visibleRecords = (
    isAdmin
      ? records
      : isOdontologist
        ? records.filter(
            (r) => String(r.specialty ?? "").toUpperCase() !== "PSYCHOLOGY"
          )
        : records
  ).map(hydrateClinicalRecordRow)

  const uiLocale: "en" | "es" = locale === "es" ? "es" : "en"
  const practitionerDisplayName =
    sessionUser.full_name || fullUser.full_name || "Practitioner"

  return (
    <div className="max-w-8xl mx-auto flex w-full flex-col gap-4 p-4 sm:gap-6 sm:p-6 lg:p-4">
      {/* 1. Institutional Header, Summary Data & Actions */}
      <div className="flex flex-col gap-4 rounded-2xl border bg-card p-4 shadow-sm sm:p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Link
            href="/dashboard/patients"
            className="inline-flex w-fit items-center gap-1.5 py-1 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" /> {t("backToList")}
          </Link>
          <div className="flex items-center gap-2.5">
            <PatientDetailHeader patient={patient} />
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-3.5 py-1 text-xs font-bold tracking-wide text-primary uppercase">
              <ShieldCheck className="h-3.5 w-3.5" />
              {patient.specialty || "PSYCHOLOGY"}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            {patient.full_name}
          </h1>

          {patient.partner_id && (
            <div className="inline-flex w-fit items-center gap-1.5 rounded-lg bg-blue-500/10 px-3 py-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400">
              <Building2 className="h-4 w-4" />
              <span>
                {t("partnerLabel", {
                  name: partnerName || t("corporateDefault"),
                  code: patient.affiliation_code
                    ? `(${patient.affiliation_code})`
                    : "",
                })}
              </span>
            </div>
          )}
        </div>

        {/* Compact Demographic and Emergency Data Bar */}
        <div className="grid grid-cols-2 gap-3 border-t pt-3 text-xs sm:grid-cols-3 lg:grid-cols-6">
          <div className="space-y-0.5">
            <span className="flex items-center gap-1 font-medium text-muted-foreground">
              <CreditCard className="h-3 w-3 text-primary" />{" "}
              {patient.document_type || "DNI"}
            </span>
            <span className="block truncate font-semibold text-foreground">
              {patient.document_number}
            </span>
          </div>

          <div className="space-y-0.5">
            <span className="flex items-center gap-1 font-medium text-muted-foreground">
              <Mail className="h-3 w-3 text-primary" /> {t("emailLabel")}
            </span>
            <span
              className="block truncate font-semibold text-foreground"
              title={patient.email || ""}
            >
              {patient.email || "N/A"}
            </span>
          </div>

          <div className="space-y-0.5">
            <span className="flex items-center gap-1 font-medium text-muted-foreground">
              <Phone className="h-3 w-3 text-primary" /> {t("phoneLabel")}
            </span>
            <span className="block truncate font-semibold text-foreground">
              {patient.phone || "N/A"}
            </span>
          </div>

          <div className="col-span-2 space-y-0.5 sm:col-span-1">
            <span className="flex items-center gap-1 font-medium text-muted-foreground">
              <FileText className="h-3 w-3 text-primary" /> {t("addressLabel")}
            </span>
            <span
              className="block truncate font-semibold text-foreground"
              title={patient.address || ""}
            >
              {patient.address || "N/A"}
            </span>
          </div>

          <div className="col-span-2 space-y-0.5 rounded-xl border border-destructive/20 bg-muted/40 p-2 sm:col-span-2">
            <span className="flex items-center gap-1 font-bold text-destructive">
              <Phone className="h-3 w-3" /> {t("emergencyContact")}:{" "}
              {patient.emergency_contact_name || "N/A"} (
              {patient.emergency_contact_relation || "N/A"})
            </span>
            <span className="block font-semibold text-foreground">
              {patient.emergency_contact_phone || "N/A"}
            </span>
          </div>
        </div>
      </div>

      {/* 2. Unified Workspace Tabs (Clinical History vs. Dental & Orthodontics Suite) */}
      <PatientWorkspaceTabs
        records={visibleRecords}
        patientId={patient.id}
        patientName={patient.full_name}
        practitionerName={practitionerDisplayName}
        canViewDental={dentalAccess.canView}
        canMutateDental={dentalAccess.canMutate}
        defaultTab={
          dentalAccess.canView && isOdontologist
            ? "dental_suite"
            : "clinical_history"
        }
        locale={uiLocale}
        clinicalHistoryTitle={t("clinicalHistory")}
        totalRecordsLabel={t("totalRecords")}
        dentalTitle={tDental("title")}
      />
    </div>
  )
}
