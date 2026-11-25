/**
 * @file page.tsx
 * @description Main dashboard Server Component streaming role- and specialty-scoped summary DTOs
 * into PatientPortalView, PsychologyDashboardView, SpecialistDashboardView, or AdminDashboardView.
 */

import type { Metadata } from "next"
import { Suspense } from "react"
import { getTranslations } from "next-intl/server"
import { redirect } from "next/navigation"

import { getCurrentUserServer } from "@/lib/api/auth-server"
import { getDashboardData } from "@/lib/api/dashboard-server"
import { getPatientPortalData } from "@/lib/api/patient-portal-server"
import { createClient } from "@/lib/supabase/server"
import {
  isDentalSpecialist,
  isPsychologySpecialist,
  PSYCH_SPECIALTIES,
  resolveCrudScope,
} from "@/lib/auth/permissions"
import { AdminDashboardView } from "@/components/dashboard/admin-dashboard-view"
import { PsychologyDashboardView } from "@/components/dashboard/psychology-dashboard-view"
import { PsychologyDashboardSkeleton } from "@/components/dashboard/psychology-dashboard-skeleton"
import { SpecialistDashboardView } from "@/components/dashboard/specialist-dashboard-view"
import { PatientPortalView } from "@/components/dashboard/patient-portal-view"
import { SpecialistDashboardSkeleton } from "@/components/dashboard/specialist-dashboard-skeleton"
import { UnauthorizedAlert } from "@/components/dashboard/unauthorized-alert"
import type { User } from "@/lib/types/user"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Dashboard")
  return {
    title: t("title"),
    description: t("subtitle"),
  }
}

async function PatientWorkspaceStream({ currentUser }: { currentUser: User }) {
  const portalData = await getPatientPortalData(currentUser.id)
  return <PatientPortalView user={currentUser} portal={portalData} />
}

async function DashboardWorkspaceStream({
  currentUser,
  hasExecutiveAccess,
  isDepartmentHead,
}: {
  currentUser: User
  hasExecutiveAccess: boolean
  isDepartmentHead: boolean
}) {
  const supabase = await createClient()

  const { data: specialtyRows } = await supabase
    .from("practitioner_specialties")
    .select("specialty")
    .eq("practitioner_id", currentUser.id)

  const additionalSpecialties = Array.from(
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

  const primarySpecialty = currentUser.specialty
    ? String(currentUser.specialty).trim().toUpperCase()
    : (additionalSpecialties[0] ?? null)

  const allSpecialties = Array.from(
    new Set([
      ...(primarySpecialty ? [primarySpecialty] : []),
      ...additionalSpecialties,
    ])
  )

  const enrichedUser: User = {
    ...currentUser,
    specialty: primarySpecialty,
    specialties: allSpecialties,
  }

  const data = await getDashboardData(enrichedUser.id, enrichedUser.role, {
    isDepartmentHead,
    primarySpecialty,
    additionalSpecialties,
  })

  const actorContext = {
    id: enrichedUser.id,
    email: enrichedUser.email,
    role: enrichedUser.role,
    specialty: primarySpecialty,
    specialties: allSpecialties,
    is_active: enrichedUser.is_active,
    is_department_head: isDepartmentHead,
  }

  const isDentalUser = isDentalSpecialist(actorContext)
  const isPsychologyUser = isPsychologySpecialist(actorContext)

  if (hasExecutiveAccess) {
    return (
      <AdminDashboardView
        data={data}
        user={enrichedUser}
        isDentalUser={isDentalUser}
      />
    )
  }

  if (
    isPsychologyUser &&
    (!isDentalUser ||
      (primarySpecialty !== null && PSYCH_SPECIALTIES.has(primarySpecialty)))
  ) {
    const psychologyScope = resolveCrudScope(actorContext, "PSYCHOLOGY_SUITE", {
      ownerPractitionerId: enrichedUser.id,
      isAssignedToPatient: true,
      recordSpecialty: primarySpecialty ?? "PSYCHOLOGY",
    })
    const patientsScope = resolveCrudScope(actorContext, "PATIENTS", {
      recordSpecialty: primarySpecialty ?? "PSYCHOLOGY",
    })

    return (
      <PsychologyDashboardView
        data={data}
        user={enrichedUser}
        psychologyScope={psychologyScope}
        patientsScope={patientsScope}
      />
    )
  }

  return (
    <SpecialistDashboardView
      data={data}
      user={enrichedUser}
      isDentalUser={isDentalUser}
    />
  )
}

export default async function DashboardPage() {
  const currentUser = await getCurrentUserServer()
  if (!currentUser || currentUser.is_active === false) {
    redirect("/login")
  }

  const normalizedRole = String(currentUser.role ?? "")
    .trim()
    .toUpperCase()

  const isPatientOrClient =
    normalizedRole === "PATIENT" || normalizedRole === "CLIENT_VIEWER"

  if (isPatientOrClient) {
    return (
      <div className="flex flex-col pb-10">
        <Suspense fallback={null}>
          <UnauthorizedAlert />
        </Suspense>
        <Suspense fallback={<SpecialistDashboardSkeleton />}>
          <PatientWorkspaceStream currentUser={currentUser} />
        </Suspense>
      </div>
    )
  }

  const isDepartmentHead = Boolean(currentUser.is_department_head)
  const hasExecutiveAccess =
    normalizedRole === "SYSTEM_ADMIN" ||
    normalizedRole === "CLINICAL_DIRECTOR" ||
    normalizedRole === "AUDITOR" ||
    isDepartmentHead

  const normalizedPrimarySpecialty = currentUser.specialty
    ? String(currentUser.specialty).trim().toUpperCase()
    : null

  const usePsychologySkeleton =
    !hasExecutiveAccess &&
    normalizedPrimarySpecialty !== null &&
    PSYCH_SPECIALTIES.has(normalizedPrimarySpecialty)

  return (
    <div className="flex flex-col pb-10">
      <Suspense fallback={null}>
        <UnauthorizedAlert />
      </Suspense>
      <Suspense
        fallback={
          usePsychologySkeleton ? (
            <PsychologyDashboardSkeleton />
          ) : (
            <SpecialistDashboardSkeleton />
          )
        }
      >
        <DashboardWorkspaceStream
          currentUser={currentUser}
          hasExecutiveAccess={hasExecutiveAccess}
          isDepartmentHead={isDepartmentHead}
        />
      </Suspense>
    </div>
  )
}
