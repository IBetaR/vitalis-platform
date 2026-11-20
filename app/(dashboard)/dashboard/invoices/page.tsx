/**
 * @file page.tsx
 * @description Role-aware route for inspecting invoices and financial transactions.
 * Admins/directors/auditors see all records; practitioners/specialists see only their own.
 */

import { redirect } from "next/navigation"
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

  const data = await getInvoicesAndTransactionsLedgerAction()

  return (
    <div className="space-y-6 p-4 md:p-6">
      <InvoicesTransactionsView
        initialRows={data.rows}
        practitioners={data.practitioners}
        isAdminView={data.isAdminView}
        viewerRole={data.viewerRole}
      />
    </div>
  )
}
