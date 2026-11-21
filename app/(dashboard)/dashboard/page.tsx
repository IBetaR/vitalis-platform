/**
 * @file page.tsx
 * @description Role-aware clinical dashboard entry point routing administrators,
 * department heads, specialists, and portal patients to their corresponding workspaces.
 */

import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"
import { redirect } from "next/navigation"

import { getCurrentUserServer } from "@/lib/api/auth-server"
import { getDashboardData } from "@/lib/api/dashboard-server"
import { AdminDashboardView } from "@/components/dashboard/admin-dashboard-view"
import { SpecialistDashboardView } from "@/components/dashboard/specialist-dashboard-view"
import { UnauthorizedAlert } from "@/components/dashboard/unauthorized-alert"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Dashboard")
  return {
    title: t("title"),
    description: t("subtitle"),
  }
}

export default async function DashboardPage() {
  const currentUser = await getCurrentUserServer()
  if (!currentUser || currentUser.is_active === false) {
    redirect("/login")
  }

  const normalizedRole = String(currentUser.role ?? "")
    .trim()
    .toUpperCase()

  // Route patient portal accounts away from clinical practitioner views
  if (normalizedRole === "PATIENT") {
    redirect("/dashboard/portal")
  }

  const isDepartmentHead = Boolean(currentUser.is_department_head)
  const hasExecutiveAccess =
    normalizedRole === "SYSTEM_ADMIN" ||
    normalizedRole === "CLINICAL_DIRECTOR" ||
    normalizedRole === "AUDITOR" ||
    isDepartmentHead

  const data = await getDashboardData(currentUser.id, currentUser.role, {
    isDepartmentHead,
  })

  return (
    <div className="flex flex-col pb-10">
      <UnauthorizedAlert />
      {hasExecutiveAccess ? (
        <AdminDashboardView data={data} user={currentUser} />
      ) : (
        <SpecialistDashboardView data={data} user={currentUser} />
      )}
    </div>
  )
}
