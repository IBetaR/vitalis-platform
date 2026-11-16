/**
 * @file page.tsx
 * @description Server Component for managing system users, specialists, and role-based access control with internationalization support.
 */

import "server-only"
import { redirect } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { getCurrentUserServer } from "@/lib/api/auth-server"
import { getUserById } from "@/lib/api/users"
import { createClient } from "@/lib/supabase/server"
import { UsersManagementClient } from "@/components/users/users-management-client"
import { ShieldAlert } from "lucide-react"
import { UserProfile } from "@/lib/types/user"

export default async function UsersManagementPage() {
  const sessionUser = await getCurrentUserServer()
  if (!sessionUser) redirect("/login")

  const fullUser = await getUserById(sessionUser.id)
  if (!fullUser) redirect("/login")

  const t = await getTranslations("Users")
  const tSpecialist = await getTranslations("SpecialistProfile")

  // Strict role verification: Only SYSTEM_ADMIN and CLINICAL_DIRECTOR can access user administration
  const isAdminOrDirector =
    fullUser.role === "SYSTEM_ADMIN" || fullUser.role === "CLINICAL_DIRECTOR"

  if (!isAdminOrDirector) {
    return (
      <div className="mx-auto flex h-[70vh] max-w-md flex-col items-center justify-center p-6 text-center">
        <div className="mb-3 rounded-full bg-destructive/10 p-4 text-destructive">
          <ShieldAlert className="h-8 w-8" />
        </div>
        <h2 className="text-xl font-bold tracking-tight text-foreground">
          {tSpecialist("accessRestricted")}
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          {tSpecialist("restrictedMessage")}
        </p>
      </div>
    )
  }

  const supabase = await createClient()

  // Fetch all user profiles from database
  const { data: profilesData, error } = await supabase
    .from("profiles")
    .select("*")
    .order("created_at", { ascending: false })

  if (error) {
    console.error(
      "Error fetching user profiles:",
      JSON.stringify(error, null, 2)
    )
  }

  const users: UserProfile[] = (profilesData || []).map((p) => ({
    id: p.id,
    name: p.full_name || "Unnamed User",
    email: p.email || "",
    role: p.role || "PSYCHOLOGIST",
    phone: p.phone || undefined,
    specialty: p.specialty || undefined,
    isActive: p.is_active ?? true,
    createdAt: p.created_at || new Date().toISOString(),
  }))

  return (
    <div className="max-w-8xl mx-auto flex w-full flex-col gap-6 p-4 sm:p-6 lg:p-8">
      {/* Header Section */}
      <div className="flex flex-col gap-2 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            {t("title") || "User & Specialist Management"}
          </h1>
          <p className="text-xs text-muted-foreground">
            {t("subtitle") ||
              "Monitor institutional accounts, specialist roles, credentials, and access privileges."}
          </p>
        </div>
        <span className="inline-flex items-center rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">
          {t("totalAccounts") || "Total Accounts"}: {users.length}
        </span>
      </div>

      {/* Interactive Users Management Client Table & Tabs */}
      <UsersManagementClient initialUsers={users} />
    </div>
  )
}
