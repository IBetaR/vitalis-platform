/**
 * @file page.tsx
 * @description Server Component for managing system users, specialists,
 * department heads, and role-based access control with internationalization support.
 */

import "server-only"
import { redirect } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { getCurrentUserServer } from "@/lib/api/auth-server"
import { createClient } from "@/lib/supabase/server"
import { UsersManagementClient } from "@/components/users/users-management-client"
import { ShieldAlert } from "lucide-react"
import type { ProfileRow, UserProfile, UserRole } from "@/lib/types/user"

const ADMIN_OR_DIRECTOR_ROLES = new Set<string>([
  "SYSTEM_ADMIN",
  "CLINICAL_DIRECTOR",
])

const KNOWN_ROLE_FALLBACK: UserRole = "PSYCHOLOGIST"

function normalizeRole(rawRole?: string | null): UserRole {
  const normalized = (rawRole ?? "").trim().toUpperCase()
  return (normalized || KNOWN_ROLE_FALLBACK) as UserRole
}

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

  const supabase = await createClient()

  const { data: profilesData, error } = await supabase
    .from("profiles")
    .select(
      "id, full_name, email, phone, role, is_active, created_at, specialty, is_department_head"
    )
    .order("created_at", { ascending: false })

  if (error) {
    console.error(
      "Error fetching user profiles:",
      JSON.stringify(error, null, 2)
    )
  }

  const rows = (profilesData ?? []) as ProfileRow[]

  const users: UserProfile[] = rows.map((p) => {
    const resolvedName = p.full_name?.trim() || "Unnamed User"
    const resolvedCreatedAt = p.created_at || new Date().toISOString()
    const resolvedActive = Boolean(p.is_active ?? true)
    const resolvedRole = normalizeRole(p.role)
    const resolvedSpecialty = p.specialty ? String(p.specialty).trim() : null

    return {
      id: p.id,
      name: resolvedName,
      full_name: resolvedName,
      email: p.email || "",
      role: resolvedRole,
      phone: p.phone ?? null,
      specialty: resolvedSpecialty,
      is_department_head: Boolean(p.is_department_head),
      is_active: resolvedActive,
      isActive: resolvedActive,
      created_at: resolvedCreatedAt,
      createdAt: resolvedCreatedAt,
    }
  })

  return (
    <div className="max-w-8xl mx-auto flex w-full flex-col gap-6 p-4 sm:p-6 lg:p-8">
      {/* Header Section */}
      <div className="flex flex-col gap-2 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            {t("title")}
          </h1>
          <p className="text-xs text-muted-foreground">{t("subtitle")}</p>
        </div>
        <span className="inline-flex items-center rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">
          {t("totalAccounts")}: {users.length}
        </span>
      </div>

      {/* Interactive Users Management Client Table & Tabs */}
      <UsersManagementClient initialUsers={users} />
    </div>
  )
}
