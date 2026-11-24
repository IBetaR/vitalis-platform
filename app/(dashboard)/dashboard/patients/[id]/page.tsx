/**
 * @file page.tsx
 * @description Server Component for patient detail view with corporate partner
 * affiliation indicators, role/specialty-gated workspace access, psychology
 * workspace shortcut, edit capabilities, and internationalization support.
 */

import "server-only"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { getLocale, getTranslations } from "next-intl/server"
import { Brain, ArrowUpRight } from "lucide-react"
import { getCurrentUserServer } from "@/lib/api/auth-server"
import { getUserById } from "@/lib/api/users"
import { getPatientByIdServer } from "@/lib/api/patients-server"
import { createClient } from "@/lib/supabase/server"
import {
  isDentalSpecialist,
  isPsychologySpecialist,
  PSYCH_SPECIALTIES,
  resolveCrudScope,
} from "@/lib/auth/permissions"
import { getDentalWorkspaceAccess } from "@/lib/types/dental"
import { Button } from "@/components/ui/button"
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

  const [
    { data: assignment },
    { data: dentalRecord },
    { data: specialtyRows },
  ] = await Promise.all([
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
    supabase
      .from("practitioner_specialties")
      .select("specialty")
      .eq("practitioner_id", sessionUser.id),
  ])

  const hasDentalRecordInHistory =
    Boolean(dentalRecord) ||
    records.some((r) =>
      ["ODONTOLOGY", "DENTISTRY", "ORTHODONTICS"].includes(
        String(r.specialty ?? "").toUpperCase()
      )
    )

  const practitionerSpecialties = Array.from(
    new Set(
      (specialtyRows ?? [])
        .map((row) =>
          String(row.specialty ?? "")
            .trim()
            .toUpperCase()
        )
        .filter(Boolean)
    )
  )

  const effectiveRole = String(
    fullUser.role ?? sessionUser.role ?? ""
  ).toUpperCase()
  const effectivePrimarySpecialty = String(
    fullUser.specialty ?? sessionUser.specialty ?? ""
  ).toUpperCase()

  const actorContext = {
    ...sessionUser,
    role: effectiveRole,
    specialty: effectivePrimarySpecialty || sessionUser.specialty,
    specialties: practitionerSpecialties,
    is_active: fullUser.is_active ?? sessionUser.is_active ?? true,
    is_department_head:
      fullUser.is_department_head ?? sessionUser.is_department_head,
  }

  const isOdontologist = isDentalSpecialist({
    role: effectiveRole,
    primarySpecialty: effectivePrimarySpecialty,
    additionalSpecialties: practitionerSpecialties,
  })

  const isPsychologist = isPsychologySpecialist(actorContext)
  const isAdmin = [
    "ADMIN",
    "SUPER_ADMIN",
    "SYSTEM_ADMIN",
    "CLINICAL_DIRECTOR",
  ].includes(effectiveRole)

  const patientSpecUpper = String(patient.specialty ?? "")
    .trim()
    .toUpperCase()
  const isPsychologyPatient =
    PSYCH_SPECIALTIES.has(patientSpecUpper) ||
    records.some((r) =>
      PSYCH_SPECIALTIES.has(String(r.specialty ?? "").toUpperCase())
    )

  const psychologyScope = resolveCrudScope(actorContext, "PSYCHOLOGY_SUITE", {
    isAssignedToPatient: Boolean(assignment),
    recordSpecialty: patient.specialty ?? "PSYCHOLOGY",
  })

  const canOpenPsychologyWorkspace =
    psychologyScope.canView &&
    (isPsychologist || isAdmin || isPsychologyPatient)

  const dentalAccess = getDentalWorkspaceAccess(
    actorContext as Parameters<typeof getDentalWorkspaceAccess>[0],
    {
      patientSpecialty: patient.specialty,
      recordSpecialty: dentalRecord?.specialty ?? null,
      hasDentalRecord: hasDentalRecordInHistory,
      isAssignedToPatient: Boolean(assignment),
    }
  )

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
        isDentalSpecialist={isOdontologist}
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

      {canOpenPsychologyWorkspace && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-500/25 bg-teal-500/5 px-4 py-3">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm">
            <Brain
              className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-300"
              aria-hidden
            />
            <span className="font-medium text-foreground">
              {uiLocale === "es"
                ? "Historia Clínica Psicológica e Informes F.P.V."
                : "Longitudinal Psychology Record & F.P.V. Reports"}
            </span>
          </div>
          <Button
            asChild
            size="sm"
            className="bg-teal-600 text-white hover:bg-teal-700"
          >
            <Link href={`/dashboard/patients/${patient.id}/psychology`}>
              <span>
                {uiLocale === "es"
                  ? "Abrir Espacio de Psicología"
                  : "Open Psychology Workspace"}
              </span>
              <ArrowUpRight className="ml-1.5 h-3.5 w-3.5" aria-hidden />
            </Link>
          </Button>
        </div>
      )}

      <PatientWorkspaceTabs
        records={visibleRecords}
        patientId={patient.id}
        patientName={patient.full_name}
        practitionerName={practitionerDisplayName}
        canViewDental={dentalAccess.canView}
        canMutateDental={dentalAccess.canMutate}
        canViewPsychology={psychologyScope.canView}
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
