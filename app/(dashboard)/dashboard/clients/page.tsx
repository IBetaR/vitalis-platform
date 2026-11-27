/**
 * @file page.tsx
 * @description Enterprise B2B Partners and Corporate Clients management page with role-based access control and localized headers.
 */

import { createClient } from "@/lib/supabase/server"
import { redirect } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { getPartnerOrganizationsServer } from "@/lib/api/partners-server"
import { PartnersDataTable } from "@/components/partners/partners-data-table"
import { VitalisIcon } from "@/components/ui/vitalis-icon"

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
    <div className="space-y-6 p-2 sm:p-4 md:p-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <VitalisIcon name="partners" size="lg" />
          <div>
            <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              {t("title")}
            </h1>
            <p className="text-xs text-muted-foreground sm:text-sm">
              {t("subtitle")}
            </p>
          </div>
        </div>
      </div>

      <PartnersDataTable partners={partners} />
    </div>
  )
}
