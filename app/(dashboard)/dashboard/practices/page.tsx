/**
 * @file page.tsx
 * @description Practices/Clinics, Inventory & Software Fees, and Discounts/Vouchers/Donations management page.
 */

import { redirect } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { Building2 } from "lucide-react"
import { createClient } from "@/lib/supabase/server"
import { listPracticesWorkspaceAction } from "@/app/actions/practices"
import { PracticeManagementView } from "@/components/practices/practice-management-view"

export default async function DashboardPracticesPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/login")
  }

  const [t, workspaceRes] = await Promise.all([
    getTranslations("Practices"),
    listPracticesWorkspaceAction(),
  ])

  const workspace =
    workspaceRes.success && workspaceRes.data
      ? workspaceRes.data
      : {
          migrationPending: false,
          practices: [],
          activePracticeId: null,
          inventoryItems: [],
          templateCatalogCount: 0,
          recentMovements: [],
          discountCodes: [],
          availablePractitioners: [],
        }

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-col gap-1">
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-foreground">
          <Building2 className="h-6 w-6 text-primary" aria-hidden />
          {t("title")}
        </h1>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      <PracticeManagementView initialData={workspace} />
    </div>
  )
}
