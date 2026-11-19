/**
 * @file partners-server.ts
 * @description Server-side data fetching for partner organizations and 
 * pending invoice totals.
 */

"use server"

import { createClient } from "@/lib/supabase/server"
import type { PartnerOrganizationItem } from "@/lib/types/partner"

export async function getPartnerOrganizationsServer(): Promise<
  PartnerOrganizationItem[]
> {
  const supabase = await createClient()

  // 1. Fetch partner organizations
  const { data: partners, error } = await supabase
    .from("partner_organizations")
    .select("*")
    .order("created_at", { ascending: false })

  if (error || !partners) {
    console.error("Error fetching partner organizations:", error?.message)
    return []
  }

  // 2. Enrich with active patient counts and pending invoice amounts
  const enrichedPartners: PartnerOrganizationItem[] = await Promise.all(
    partners.map(async (partner) => {
      // Count affiliated patients (exclude archived/inactive if applicable)
      const { count: patientCount, error: countError } = await supabase
        .from("patients")
        .select("id", { count: "exact", head: true })
        .eq("partner_id", partner.id)
        .neq("status", "INACTIVE")

      if (countError) {
        console.error(
          `Error counting patients for partner ${partner.id}:`,
          countError.message
        )
      }

      // Sum unbilled pending financial transactions for this partner
      const { data: pendingTx, error: txError } = await supabase
        .from("financial_transactions")
        .select("amount, invoice_id, payment_status")
        .eq("billed_to_partner_id", partner.id)
        .eq("payment_status", "PENDING")

      if (txError) {
        console.error(
          `Error fetching pending transactions for partner ${partner.id}:`,
          txError.message
        )
      }

      const unbilledTx = (pendingTx || []).filter(
        (tx) => !(tx as { invoice_id?: string | null }).invoice_id
      )

      const pendingTotal = unbilledTx.reduce((sum, tx) => {
        const parsed = Number(tx.amount)
        return sum + (Number.isFinite(parsed) ? parsed : 0)
      }, 0)

      return {
        ...partner,
        active_patients_count: patientCount ?? 0,
        pending_invoice_amount: Number(pendingTotal.toFixed(2)),
      }
    })
  )

  return enrichedPartners
}
