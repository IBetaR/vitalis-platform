/**
 * @file page.tsx
 * @description Role-aware route for inspecting invoices and financial transactions.
 * Admins/directors/auditors see all records; practitioners/specialists see only their own.
 */

import { redirect } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { createClient } from "@/lib/supabase/server"
import { getInvoicesAndTransactionsLedgerAction } from "@/app/actions/invoices-ledger"
import { InvoicesTransactionsView } from "@/components/dashboard/invoices-transactions-view"
import { VitalisIcon } from "@/components/ui/vitalis-icon"

export default async function DashboardInvoicesPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/login")
  }

  const [t, data] = await Promise.all([
    getTranslations("Dashboard.invoicesLedger"),
    getInvoicesAndTransactionsLedgerAction(),
  ])

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <VitalisIcon name="ledger" size="lg" />
          <div>
            <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              {t("title")}
            </h1>
            <p className="text-xs text-muted-foreground sm:text-sm">
              {data.isAdminView
                ? t("subtitleAdmin")
                : data.isPatientView
                  ? t("subtitlePatient")
                  : t("subtitleSpecialist")}
            </p>
          </div>
        </div>
      </div>

      <InvoicesTransactionsView
        initialRows={data.rows}
        practitioners={data.practitioners}
        isAdminView={data.isAdminView}
        isPatientView={data.isPatientView}
        viewerRole={data.viewerRole}
      />
    </div>
  )
}
