"use server"

import { createClient } from "@/lib/supabase/server"
import type {
  LedgerBalanceItem,
  ProfileTransactionItem,
} from "@/lib/types/financial-analytics"

const GLOBAL_FINANCIAL_ROLES = new Set([
  "SYSTEM_ADMIN",
  "CLINICAL_DIRECTOR",
  "FINANCE_ADMIN",
  "AUDITOR",
])

export async function getProfileFinancialDataAction(options?: {
  targetProfileId?: string
  scopeAll?: boolean
}): Promise<{
  ledgers: LedgerBalanceItem[]
  transactions: ProfileTransactionItem[]
  profileId: string
  isGlobalView: boolean
}> {
  const supabase = await createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    throw new Error("Unauthorized: active session required.")
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle()

  const canViewAll =
    Boolean(options?.scopeAll) &&
    Boolean(profile?.role && GLOBAL_FINANCIAL_ROLES.has(String(profile.role)))

  const effectiveOwnerId = options?.targetProfileId || user.id

  let ledgersQuery = supabase
    .from("financial_ledgers")
    .select("id, owner_id, balance_amount, currency, updated_at")
    .order("currency", { ascending: true })

  let txQuery = supabase
    .from("financial_transactions")
    .select(
      `
      id,
      practitioner_id,
      service_type,
      reference_id,
      amount,
      currency,
      status,
      payment_status,
      payment_method,
      payment_reference,
      external_gateway_id,
      invoice_id,
      is_corporate_billing,
      billed_to_partner_id,
      paid_at,
      created_at
    `
    )
    .order("created_at", { ascending: false })
    .limit(500)

  if (!canViewAll) {
    ledgersQuery = ledgersQuery.eq("owner_id", effectiveOwnerId)
    txQuery = txQuery.eq("practitioner_id", effectiveOwnerId)
  } else if (options?.targetProfileId) {
    ledgersQuery = ledgersQuery.eq("owner_id", options.targetProfileId)
    txQuery = txQuery.eq("practitioner_id", options.targetProfileId)
  }

  const [
    { data: ledgers, error: ledgerError },
    { data: transactions, error: txError },
  ] = await Promise.all([ledgersQuery, txQuery])

  if (ledgerError) {
    throw new Error(`Failed to load financial ledgers: ${ledgerError.message}`)
  }
  if (txError) {
    throw new Error(`Failed to load financial transactions: ${txError.message}`)
  }

  return {
    ledgers: (ledgers ?? []).map((row) => ({
      ...row,
      balance_amount: Number(row.balance_amount) || 0,
    })) as LedgerBalanceItem[],
    transactions: (transactions ?? []).map((row) => ({
      ...row,
      amount: Number(row.amount) || 0,
    })) as ProfileTransactionItem[],
    profileId: effectiveOwnerId,
    isGlobalView: canViewAll && !options?.targetProfileId,
  }
}
