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

  if (partners.length === 0) {
    return []
  }

  const partnerIds = partners.map((p) => p.id)

  // 2. Batch-fetch active patients and unbilled pending transactions
  const [patientsRes, pendingTxRes] = await Promise.all([
    supabase
      .from("patients")
      .select("id, partner_id, status")
      .in("partner_id", partnerIds)
      .neq("status", "INACTIVE"),
    supabase
      .from("financial_transactions")
      .select("amount, invoice_id, payment_status, billed_to_partner_id")
      .in("billed_to_partner_id", partnerIds)
      .eq("payment_status", "PENDING")
      .neq("status", "CANCELLED"),
  ])

  if (patientsRes.error) {
    console.error(
      "Error fetching affiliated patients for partners:",
      patientsRes.error.message
    )
  }

  if (pendingTxRes.error) {
    console.error(
      "Error fetching pending transactions for partners:",
      pendingTxRes.error.message
    )
  }

  const patientCountByPartner = new Map<string, number>()
  for (const row of patientsRes.data ?? []) {
    if (!row.partner_id) continue
    patientCountByPartner.set(
      row.partner_id,
      (patientCountByPartner.get(row.partner_id) ?? 0) + 1
    )
  }

  const pendingAmountByPartner = new Map<string, number>()
  for (const tx of pendingTxRes.data ?? []) {
    if (!tx.billed_to_partner_id || tx.invoice_id) continue
    const parsed = Number(tx.amount)
    if (!Number.isFinite(parsed)) continue
    pendingAmountByPartner.set(
      tx.billed_to_partner_id,
      (pendingAmountByPartner.get(tx.billed_to_partner_id) ?? 0) + parsed
    )
  }

  return partners.map((partner) => ({
    ...partner,
    active_patients_count: patientCountByPartner.get(partner.id) ?? 0,
    pending_invoice_amount: Number(
      (pendingAmountByPartner.get(partner.id) ?? 0).toFixed(2)
    ),
  }))
}
