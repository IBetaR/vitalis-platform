/**
 * @file billing-anchor.ts
 * @description Canonical billing anchor resolution (preventing double-counted payments
 * across Appointments, Sessions, Reports, and Quote Items), currency homogeneity guards,
 * and pure ledger-vs-transactions balance reconciliation audit helpers.
 */

import type { CurrencyCode } from "@/lib/types/clinical"

export type BillingAnchorKind =
  | "APPOINTMENT"
  | "ODONTOGRAM_SESSION"
  | "CLINICAL_RECORD"
  | "STANDALONE"

export interface CanonicalBillingAnchorInput {
  appointmentId?: string | null
  odontogramSessionId?: string | null
  clinicalRecordId?: string | null
  fallbackEntityId: string
}

export interface CanonicalBillingAnchorResult {
  referenceId: string
  anchorKind: BillingAnchorKind
}

const SUPPORTED_CURRENCIES = new Set<CurrencyCode>([
  "USD",
  "USDT",
  "USDC",
  "ARS",
  "VES",
  "COP",
])

export function normalizeSupportedCurrency(
  raw: unknown,
  fallback: CurrencyCode = "USD"
): CurrencyCode {
  if (typeof raw === "string") {
    const upper = raw.trim().toUpperCase() as CurrencyCode
    if (SUPPORTED_CURRENCIES.has(upper)) {
      return upper
    }
  }
  return fallback
}

/**
 * Enforces the Single Billable Encounter Rule:
 * If a clinical report or session is linked to an Appointment (or Odontogram Session),
 * payment settlement MUST target that shared anchor `reference_id` so `financial_transactions`
 * upserts in place instead of creating duplicate paid rows for the same visit.
 */
export function resolveCanonicalBillingAnchor(
  input: CanonicalBillingAnchorInput
): CanonicalBillingAnchorResult {
  const appt = input.appointmentId?.trim()
  if (appt) {
    return { referenceId: appt, anchorKind: "APPOINTMENT" }
  }

  const odoSession = input.odontogramSessionId?.trim()
  if (odoSession) {
    return { referenceId: odoSession, anchorKind: "ODONTOGRAM_SESSION" }
  }

  const clinRec = input.clinicalRecordId?.trim()
  if (clinRec) {
    return { referenceId: clinRec, anchorKind: "CLINICAL_RECORD" }
  }

  return {
    referenceId: input.fallbackEntityId.trim(),
    anchorKind: "STANDALONE",
  }
}

/**
 * Determines whether a dental quote item is already settled by another transaction,
 * preventing double-billing between direct Quote settlement and Odontogram Session billing.
 */
export function isQuoteItemSettledElsewhere(
  item: {
    status?: string | null
    settled_transaction_id?: string | null
  },
  currentTransactionId?: string | null
): boolean {
  const settledTxId = item.settled_transaction_id?.trim() || null
  if (settledTxId) {
    if (currentTransactionId && settledTxId === currentTransactionId.trim()) {
      return false
    }
    return true
  }
  return String(item.status ?? "").trim().toUpperCase() === "INVOICED"
}

export interface AuditTransactionSample {
  id: string
  practitioner_id: string
  amount: number | string | null
  currency: string | null
  status: string | null
  payment_status: string | null
  direction?: "INFLOW" | "OUTFLOW" | string | null
}

export interface AuditLedgerSample {
  owner_id: string
  currency: string
  balance_amount: number | string | null
}

export interface CurrencyLedgerAuditRow {
  ownerId: string
  currency: CurrencyCode
  persistedLedgerBalance: number
  expectedTransactionsBalance: number
  paidInflowsTotal: number
  paidOutflowsTotal: number
  pendingReceivablesTotal: number
  driftDelta: number
  isBalanced: boolean
}

function roundMoney(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100
}

/**
 * Pure audit calculator verifying whether `financial_ledgers` rows match the exact
 * sum of settled `financial_transactions` per `(owner_id, currency)`.
 */
export function auditLedgerBalancesAgainstTransactions(params: {
  ledgers: AuditLedgerSample[]
  transactions: AuditTransactionSample[]
}): {
  rows: CurrencyLedgerAuditRow[]
  hasAnyDrift: boolean
  usdParityConsolidatedBalance: number
  usdParityPaidIncome: number
  usdParityPendingReceivables: number
} {
  const map = new Map<
    string,
    {
      ownerId: string
      currency: CurrencyCode
      persisted: number
      paidInflows: number
      paidOutflows: number
      pendingReceivables: number
    }
  >()

  const getBucket = (ownerId: string, rawCurrency: unknown) => {
    const currency = normalizeSupportedCurrency(rawCurrency, "USD")
    const key = `${ownerId}::${currency}`
    let bucket = map.get(key)
    if (!bucket) {
      bucket = {
        ownerId,
        currency,
        persisted: 0,
        paidInflows: 0,
        paidOutflows: 0,
        pendingReceivables: 0,
      }
      map.set(key, bucket)
    }
    return bucket
  }

  for (const l of params.ledgers) {
    if (!l.owner_id) continue
    const b = getBucket(l.owner_id, l.currency)
    b.persisted = roundMoney(b.persisted + (Number(l.balance_amount) || 0))
  }

  for (const tx of params.transactions) {
    if (!tx.practitioner_id) continue
    const statusUpper = String(tx.status ?? "")
      .trim()
      .toUpperCase()
    if (
      statusUpper === "CANCELLED" ||
      statusUpper === "VOID" ||
      statusUpper === "REFUNDED"
    ) {
      continue
    }

    const payStatusUpper = String(tx.payment_status ?? "")
      .trim()
      .toUpperCase()
    const amount = roundMoney(Math.max(0, Number(tx.amount) || 0))
    const direction = String(tx.direction ?? "INFLOW")
      .trim()
      .toUpperCase()
    const b = getBucket(tx.practitioner_id, tx.currency)

    const isSettled =
      (statusUpper === "CONFIRMED" || statusUpper === "PAID") &&
      payStatusUpper === "PAID"

    if (isSettled) {
      if (direction === "OUTFLOW") {
        b.paidOutflows = roundMoney(b.paidOutflows + amount)
      } else {
        b.paidInflows = roundMoney(b.paidInflows + amount)
      }
    } else if (
      direction !== "OUTFLOW" &&
      (payStatusUpper === "PENDING" || payStatusUpper === "PARTIAL")
    ) {
      b.pendingReceivables = roundMoney(b.pendingReceivables + amount)
    }
  }

  let hasAnyDrift = false
  let usdParityConsolidatedBalance = 0
  let usdParityPaidIncome = 0
  let usdParityPendingReceivables = 0

  const rows: CurrencyLedgerAuditRow[] = Array.from(map.values()).map((b) => {
    const expected = roundMoney(b.paidInflows - b.paidOutflows)
    const driftDelta = roundMoney(b.persisted - expected)
    const isBalanced = Math.abs(driftDelta) < 0.01
    if (!isBalanced) hasAnyDrift = true

    // 1:1 USD parity consolidation for USD, USDT, USDC (Phase 2 adds FX rates for ARS/VES/COP)
    if (
      b.currency === "USD" ||
      b.currency === "USDT" ||
      b.currency === "USDC"
    ) {
      usdParityConsolidatedBalance = roundMoney(
        usdParityConsolidatedBalance + expected
      )
      usdParityPaidIncome = roundMoney(usdParityPaidIncome + b.paidInflows)
      usdParityPendingReceivables = roundMoney(
        usdParityPendingReceivables + b.pendingReceivables
      )
    }

    return {
      ownerId: b.ownerId,
      currency: b.currency,
      persistedLedgerBalance: b.persisted,
      expectedTransactionsBalance: expected,
      paidInflowsTotal: b.paidInflows,
      paidOutflowsTotal: b.paidOutflows,
      pendingReceivablesTotal: b.pendingReceivables,
      driftDelta,
      isBalanced,
    }
  })

  return {
    rows,
    hasAnyDrift,
    usdParityConsolidatedBalance,
    usdParityPaidIncome,
    usdParityPendingReceivables,
  }
}

/**
 * Validates that a set of corporate partner transactions can be safely batched into
 * a single-currency invoice without summing mixed nominal currencies (e.g. ARS + USD).
 */
export function validatePartnerBatchCurrencies(
  transactions: Array<{ id: string; currency?: string | null; amount?: number }>
): {
  valid: boolean
  currencies: CurrencyCode[]
  primaryCurrency: CurrencyCode
  error?: string
} {
  const currenciesSet = new Set<CurrencyCode>()
  for (const tx of transactions) {
    currenciesSet.add(normalizeSupportedCurrency(tx.currency, "USD"))
  }
  const currencies = Array.from(currenciesSet)
  if (currencies.length <= 1) {
    return {
      valid: true,
      currencies: currencies.length === 1 ? currencies : ["USD"],
      primaryCurrency: currencies[0] ?? "USD",
    }
  }
  return {
    valid: false,
    currencies,
    primaryCurrency: currencies[0],
    error: `Mixed currencies detected in partner batch (${currencies.join(
      ", "
    )}). Filter or batch per currency, or normalize via FX conversion first.`,
  }
}
