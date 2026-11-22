/**
 * @file page.tsx
 * @description Enterprise B2B Partners and Corporate Clients management page with role-based access control and localized headers.
 */

import { createClient } from "@/lib/supabase/server"
import { redirect } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { getPartnerOrganizationsServer } from "@/lib/api/partners-server"
import { PartnersDataTable } from "@/components/partners/partners-data-table"
import { Building2 } from "lucide-react"

export default async function PartnersManagementPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    redirect("/auth/login")
  }

  // Verify Role permissions (System Admin, Clinical Director, Auditor, Psychologist, Clinical Assistant)
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single()

  const isAuthorized =
    profile?.role === "SYSTEM_ADMIN" ||
    profile?.role === "CLINICAL_DIRECTOR" ||
    profile?.role === "AUDITOR" ||
    profile?.role === "PSYCHOLOGIST" ||
    profile?.role === "CLINICAL_ASSISTANT"

  if (!isAuthorized) {
    redirect("/dashboard?error=unauthorized")
  }

  const [t, partners] = await Promise.all([
    getTranslations("Partners"),
    getPartnerOrganizationsServer(),
  ])

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-foreground">
            <Building2 className="h-6 w-6 text-primary" />
            {t("title")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
      </div>

      <PartnersDataTable partners={partners} />
    </div>
  )
}
