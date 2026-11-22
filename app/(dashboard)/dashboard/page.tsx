import type { Metadata } from "next"
import { Suspense } from "react"
import { getTranslations } from "next-intl/server"
import { redirect } from "next/navigation"

import { getCurrentUserServer } from "@/lib/api/auth-server"
import { getDashboardData } from "@/lib/api/dashboard-server"
import { AdminDashboardView } from "@/components/dashboard/admin-dashboard-view"
import { SpecialistDashboardView } from "@/components/dashboard/specialist-dashboard-view"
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

async function DashboardWorkspaceStream({
  currentUser,
  hasExecutiveAccess,
  isDepartmentHead,
}: {
  currentUser: User
  hasExecutiveAccess: boolean
  isDepartmentHead: boolean
}) {
  const data = await getDashboardData(currentUser.id, currentUser.role, {
    isDepartmentHead,
  })

  return hasExecutiveAccess ? (
    <AdminDashboardView data={data} user={currentUser} />
  ) : (
    <SpecialistDashboardView data={data} user={currentUser} />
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

  if (normalizedRole === "PATIENT") {
    redirect("/dashboard/portal")
  }

  const isDepartmentHead = Boolean(currentUser.is_department_head)
  const hasExecutiveAccess =
    normalizedRole === "SYSTEM_ADMIN" ||
    normalizedRole === "CLINICAL_DIRECTOR" ||
    normalizedRole === "AUDITOR" ||
    isDepartmentHead

  return (
    <div className="flex flex-col pb-10">
      <UnauthorizedAlert />
      <Suspense fallback={<SpecialistDashboardSkeleton />}>
        <DashboardWorkspaceStream
          currentUser={currentUser}
          hasExecutiveAccess={hasExecutiveAccess}
          isDepartmentHead={isDepartmentHead}
        />
      </Suspense>
    </div>
  )
}