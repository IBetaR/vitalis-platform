/**
 * @file financial-profile.ts
 * @description Server action for loading a profile's financial ledger balances
 * and transactions (including persisted audit metadata snapshots and linked
 * invoice IDs) for personal or institutional scope.
 */

"use server"

import {
  AUDIT_ACTIONS,
  logAuditEvent,
  requireActiveActor,
} from "@/lib/auth/server-guard"
import { hasExecutiveClinicalAccess } from "@/lib/auth/permissions"
import type {
  LedgerBalanceItem,
  PersistedTransactionMetadata,
  ProfileTransactionItem,
} from "@/lib/types/financial-analytics"

export async function getProfileFinancialDataAction(options?: {
  targetProfileId?: string
  scopeAll?: boolean
}): Promise<{
  ledgers: LedgerBalanceItem[]
  transactions: ProfileTransactionItem[]
  profileId: string
  isGlobalView: boolean
}> {
  const { supabase, actor } = await requireActiveActor()

  const normalizedRole = String(actor.role ?? "")
    .trim()
    .toUpperCase()
  const hasInstitutionalFinancialAccess =
    hasExecutiveClinicalAccess(actor) ||
    normalizedRole === "FINANCE_ADMIN" ||
    normalizedRole === "AUDITOR"

  const requestedOtherProfile =
    Boolean(options?.targetProfileId) && options?.targetProfileId !== actor.id
  const requestedGlobalScope = Boolean(options?.scopeAll)

  if (
    !hasInstitutionalFinancialAccess &&
    (requestedOtherProfile || requestedGlobalScope)
  ) {
    await logAuditEvent(
      supabase,
      {
        actionType: AUDIT_ACTIONS.FORBIDDEN_ACCESS,
        targetTable: "financial_ledgers",
        targetRecordId: options?.targetProfileId ?? null,
        ipAddress: actor.ip_address,
        metadata: {
          deniedOperation: "view_scoped_financial_data",
          domain: "BILLING",
          requestedTargetProfileId: options?.targetProfileId ?? null,
          requestedScopeAll: requestedGlobalScope,
          actorRole: actor.role,
        },
      },
      actor.ip_address
    )
  }

  const canViewAll =
    Boolean(options?.scopeAll) && hasInstitutionalFinancialAccess

  // Non-privileged actors can only inspect their own ledger & transactions
  const effectiveOwnerId = hasInstitutionalFinancialAccess
    ? options?.targetProfileId || actor.id
    : actor.id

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
      metadata,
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

  const txRows = transactions ?? []
  const txIds = txRows.map((row) => row.id).filter(Boolean)

  // Backfill linked invoice_id if an invoice already exists for source_transaction_id
  const invoiceBySourceTxId = new Map<string, string>()
  if (txIds.length > 0) {
    const { data: linkedInvoices } = await supabase
      .from("invoices")
      .select("id, source_transaction_id")
      .in("source_transaction_id", txIds)

    for (const inv of linkedInvoices ?? []) {
      if (inv.source_transaction_id && inv.id) {
        invoiceBySourceTxId.set(
          String(inv.source_transaction_id),
          String(inv.id)
        )
      }
    }
  }

  return {
    ledgers: (ledgers ?? []).map((row) => ({
      ...row,
      balance_amount: Number(row.balance_amount) || 0,
    })) as LedgerBalanceItem[],
    transactions: txRows.map((row) => {
      const meta = (row.metadata ?? {}) as PersistedTransactionMetadata
      const resolvedInvoiceId =
        row.invoice_id ||
        invoiceBySourceTxId.get(String(row.id)) ||
        meta.invoice_id ||
        null

      return {
        ...row,
        invoice_id: resolvedInvoiceId,
        amount: Number(row.amount) || 0,
        practitioner_name: meta.practitioner_name ?? null,
        partner_name: meta.partner_name ?? null,
        reference_label: meta.reference_label ?? null,
        metadata: meta,
      }
    }) as ProfileTransactionItem[],
    profileId: effectiveOwnerId,
    isGlobalView: canViewAll && !options?.targetProfileId,
  }
}
