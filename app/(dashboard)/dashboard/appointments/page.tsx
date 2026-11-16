/**
 * @file page.tsx
 * @description Server component for the clinical appointments and scheduling dashboard route with internationalization support.
 */

import "server-only"
import { redirect } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { getCurrentUserServer } from "@/lib/api/auth-server"
import { getUserById } from "@/lib/api/users"
import { AppointmentsManagementClient } from "@/components/appointments/appointments-management-client"
import { CalendarCheck } from "lucide-react"

export default async function AppointmentsPage() {
  const sessionUser = await getCurrentUserServer()
  if (!sessionUser) redirect("/login")

  const fullUser = await getUserById(sessionUser.id)
  if (!fullUser) redirect("/login")

  const t = await getTranslations("Appointments")

  return (
    <div className="max-w-8xl mx-auto flex w-full flex-col gap-6 p-4 sm:p-6 lg:p-8">
      {/* Header Section */}
      <div className="flex flex-col gap-2 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            {t("title") || "Appointments & Scheduling"}
          </h1>
          <p className="text-xs text-muted-foreground">
            {t("subtitle") ||
              "Manage clinical session schedules, patient consultations, and calendar allocations."}
          </p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">
          <CalendarCheck className="h-3.5 w-3.5" />{" "}
          {t("activeSchedule") || "Live Calendar"}
        </span>
      </div>

      {/* Appointments Client Component Shell with Generic Empty State */}
      <AppointmentsManagementClient />
    </div>
  )
}
