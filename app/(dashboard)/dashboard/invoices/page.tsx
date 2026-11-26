/**
 * @file page.tsx
 * @description Role-aware route for inspecting invoices and financial transactions.
 * Admins/directors/auditors see all records; practitioners/specialists see only their own.
 */

import { redirect } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { ReceiptText } from "lucide-react"
import { createClient } from "@/lib/supabase/server"
import { getInvoicesAndTransactionsLedgerAction } from "@/app/actions/invoices-ledger"
import { InvoicesTransactionsView } from "@/components/dashboard/invoices-transactions-view"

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
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-foreground">
            <ReceiptText className="h-6 w-6 text-primary" aria-hidden />
            {t("title")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {data.isAdminView
              ? t("subtitleAdmin")
              : data.isPatientView
                ? t("subtitlePatient")
                : t("subtitleSpecialist")}
          </p>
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
