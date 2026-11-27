/**
 * @file page.tsx
 * @description Server Component for managing system users, specialists,
 * department heads, and role-based access control with internationalization support.
 */

import "server-only"
import { redirect } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { getCurrentUserServer } from "@/lib/api/auth-server"
import { getUsers } from "@/lib/api/users"
import { UsersManagementClient } from "@/components/users/users-management-client"
import { VitalisIcon } from "@/components/ui/vitalis-icon"
import { ShieldAlert } from "lucide-react"

const ADMIN_OR_DIRECTOR_ROLES = new Set<string>([
  "SYSTEM_ADMIN",
  "CLINICAL_DIRECTOR",
])

export default async function UsersManagementPage() {
  const currentUser = await getCurrentUserServer()
  if (!currentUser || currentUser.is_active === false) {
    redirect("/login")
  }

  const t = await getTranslations("Users")
  const tSpecialist = await getTranslations("SpecialistProfile")

  const currentRole = (currentUser.role ?? "").trim().toUpperCase()
  const isAdminOrDirector = ADMIN_OR_DIRECTOR_ROLES.has(currentRole)

  if (!isAdminOrDirector) {
    return (
      <div className="mx-auto flex h-[70vh] max-w-md flex-col items-center justify-center p-6 text-center">
        <div className="mb-3 rounded-full bg-destructive/10 p-4 text-destructive">
          <ShieldAlert className="h-8 w-8" aria-hidden />
        </div>
        <h2 className="text-xl font-bold tracking-tight text-foreground">
          {tSpecialist("accessRestricted")}
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {tSpecialist("restrictedMessage")}
        </p>
      </div>
    )
  }

  // Fetches profiles and hydrates `specialties[]` from `practitioner_specialties`
  const users = await getUsers()

  return (
    <div className="max-w-8xl mx-auto flex w-full flex-col gap-6 p-4 sm:p-6 lg:p-8">
      {/* Header Section */}
      <div className="flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <VitalisIcon name="team" size="xl" />
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-foreground sm:text-3xl">
              {t("title")}
            </h1>
            <p className="text-xs text-muted-foreground sm:text-sm">
              {t("subtitle")}
            </p>
          </div>
        </div>
        <span className="inline-flex w-fit items-center rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">
          {t("totalAccounts")}: {users.length}
        </span>
      </div>

      {/* Interactive Users Management Client Table & Tabs */}
      <UsersManagementClient initialUsers={users} />
    </div>
  )
}
