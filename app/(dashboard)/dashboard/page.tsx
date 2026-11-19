import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"
import { redirect } from "next/navigation"

import { getCurrentUserServer } from "@/lib/api/auth-server"
import { getUserById } from "@/lib/api/users"
import { getDashboardData } from "@/lib/api/dashboard"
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
  const sessionUser = await getCurrentUserServer()
  if (!sessionUser) redirect("/login")

  const fullUser = await getUserById(sessionUser.id)
  if (!fullUser) redirect("/login")

  const data = await getDashboardData(fullUser.id, fullUser.role)
  const isAdminOrDirector =
    fullUser.role === "SYSTEM_ADMIN" || fullUser.role === "CLINICAL_DIRECTOR"

  return (
    <div className="flex flex-col pb-10">
      <UnauthorizedAlert />
      {isAdminOrDirector ? (
        <AdminDashboardView data={data} user={fullUser} />
      ) : (
        <SpecialistDashboardView data={data} user={fullUser} />
      )}
    </div>
  )
}
