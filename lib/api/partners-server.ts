/**
 * @file partners-server.ts
 * @description Server-side data fetching for partner organizations and pending invoice totals.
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
      // Count active patients affiliated with this partner
      const { count: patientCount } = await supabase
        .from("patients")
        .select("*", { count: "exact", head: true })
        .eq("partner_id", partner.id)
        .eq("status", "ACTIVE")

      // Sum unbilled pending financial transactions
      const { data: pendingTx } = await supabase
        .from("financial_transactions")
        .select("amount")
        .eq("billed_to_partner_id", partner.id)
        .is("invoice_id", null)
        .eq("payment_status", "PENDING")

      const pendingTotal = (pendingTx || []).reduce(
        (sum, tx) => sum + Number(tx.amount || 0),
        0
      )

      return {
        ...partner,
        active_patients_count: patientCount || 0,
        pending_invoice_amount: pendingTotal,
      }
    })
  )

  return enrichedPartners
}
