/**
 * @file page.tsx
 * @description Practices/Clinics, Inventory & Software Fees, and Discounts/Vouchers/Donations management page.
 */

import { redirect } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { createClient } from "@/lib/supabase/server"
import { listPracticesWorkspaceAction } from "@/app/actions/practices"
import { PracticeManagementView } from "@/components/practices/practice-management-view"
import { VitalisIcon } from "@/components/ui/vitalis-icon"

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
      <div className="flex items-center gap-3">
        <VitalisIcon name="inventory" size="lg" />
        <div className="flex flex-col gap-0.5">
          <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            {t("title")}
          </h1>
          <p className="text-xs text-muted-foreground sm:text-sm">
            {t("subtitle")}
          </p>
        </div>
      </div>

      <PracticeManagementView initialData={workspace} />
    </div>
  )
}
