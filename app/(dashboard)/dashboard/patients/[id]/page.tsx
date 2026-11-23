/**
 * @file page.tsx
 * @description Server Component for patient detail view with corporate partner
 * affiliation indicators, role/specialty-gated workspace access, edit
 * capabilities, and internationalization support.
 */

import "server-only"
import { notFound, redirect } from "next/navigation"
import { getLocale, getTranslations } from "next-intl/server"
import { getCurrentUserServer } from "@/lib/api/auth-server"
import { getUserById } from "@/lib/api/users"
import { getPatientByIdServer } from "@/lib/api/patients-server"
import { createClient } from "@/lib/supabase/server"
import { getDentalWorkspaceAccess } from "@/lib/types/dental"
import { PatientSummaryBanner } from "@/components/patients/patient-summary-banner"
import { PatientWorkspaceTabs } from "@/components/patients/patient-workspace-tabs"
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

  const formattedPartnerLabel = patient.partner_id
    ? t("partnerLabel", {
        name: partnerName || t("corporateDefault"),
        code: patient.affiliation_code ? `(${patient.affiliation_code})` : "",
      })
    : ""

  return (
    <div className="max-w-8xl mx-auto flex w-full flex-col gap-4 p-4 sm:gap-5 sm:p-2">
      <PatientSummaryBanner
        patient={patient}
        partnerName={partnerName}
        labels={{
          backToList: t("backToList"),
          partnerLabel: formattedPartnerLabel || t("corporateDefault"),
          corporateDefault: t("corporateDefault"),
          emailLabel: t("emailLabel"),
          phoneLabel: t("phoneLabel"),
          addressLabel: t("addressLabel"),
          emergencyContact: t("emergencyContact"),
        }}
      />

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
