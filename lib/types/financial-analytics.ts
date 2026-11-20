/**
 * @file financial-analytics.ts
 * @description Type definitions for financial ledger balances, profile transactions,
 * persisted audit metadata snapshots, period presets, currency and payment method
 * breakdowns, and period analytics results.
 */

import type { CurrencyCode, ServiceType } from "@/lib/types/clinical"
import type { PaymentMethodType } from "@/lib/types/financial"

/** Supported time window presets for financial period analytics. */
export type AnalyticsPeriodPreset = "day" | "week" | "month" | "custom"

/** Persisted human-readable audit metadata stored inside `financial_transactions.metadata`. */
export interface PersistedTransactionMetadata {
  practitioner_name?: string | null
  partner_name?: string | null
  reference_label?: string | null
  patient_name?: string | null
  session_number?: number | null
  recorded_by_user_id?: string | null
  updated_at_iso?: string
}

/** Represents a single currency balance row from `financial_ledgers`. */
export interface LedgerBalanceItem {
  id: string
  owner_id: string
  balance_amount: number
  currency: CurrencyCode
  updated_at: string
}

/** Represents a financial transaction record from `financial_transactions` used for earnings and audit views. */
export interface ProfileTransactionItem {
  id: string
  practitioner_id: string
  /** Persisted display name for the practitioner (e.g., "Maria E. Betancourt Psicologa"). */
  practitioner_name?: string | null
  service_type: ServiceType
  reference_id: string
  /** Persisted human-readable label for the referenced record/service (e.g., patient + session). */
  reference_label?: string | null
  amount: number
  currency: CurrencyCode
  status: "CONFIRMED" | "PENDING" | "CANCELLED" | "REFUNDED" | string
  payment_status: "PAID" | "PENDING" | string
  payment_method: PaymentMethodType | null
  payment_reference: string | null
  external_gateway_id: string | null
  invoice_id: string | null
  is_corporate_billing: boolean
  billed_to_partner_id: string | null
  /** Persisted display name for the billed partner organization. */
  partner_name?: string | null
  /** Raw persisted JSONB audit snapshot stored on the transaction row. */
  metadata?: PersistedTransactionMetadata | null
  paid_at: string | null
  created_at: string
}

/** Aggregated earnings and pending totals for a single currency within a selected period. */
export interface CurrencyPeriodSummary {
  currency: CurrencyCode
  settledEarnings: number
  pendingAmount: number
  txCount: number
  paidCount: number
}

/** Aggregated transaction counts and totals grouped by payment method. */
export interface MethodBreakdownItem {
  paymentMethod: PaymentMethodType | "UNSPECIFIED"
  count: number
  totalsByCurrency: Partial<Record<CurrencyCode, number>>
}

/** Complete analytics output and filtered transactions for a given period and filter set. */
export interface PeriodAnalyticsResult {
  preset: AnalyticsPeriodPreset
  startDate: string
  endDate: string
  byCurrency: CurrencyPeriodSummary[]
  byMethod: MethodBreakdownItem[]
  filteredTransactions: ProfileTransactionItem[]
}
