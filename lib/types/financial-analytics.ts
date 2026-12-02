/**
 * @file financial-analytics.ts
 * @description Type definitions for financial ledger balances, profile transactions,
 * persisted audit metadata snapshots, invoices, period presets, currency and payment
 * method breakdowns, and period analytics results.
 */

import type { CurrencyCode, ServiceType } from "@/lib/types/clinical"
import type { PaymentMethodType } from "@/lib/types/financial"
import type { BillingAdjustmentEntry } from "@/lib/types/practice"

/** Supported time window presets for financial period analytics. */
export type AnalyticsPeriodPreset = "day" | "week" | "month" | "custom"

/** Persisted human-readable audit metadata stored inside `financial_transactions.metadata`. */
export interface PersistedTransactionMetadata {
  practitioner_name?: string | null
  partner_name?: string | null
  reference_label?: string | null
  patient_id?: string | null
  patient_name?: string | null
  country_code?: string | null
  report_id?: string | null
  appointment_id?: string | null
  odontogram_session_id?: string | null
  session_number?: number | null
  concept?: string | null
  invoice_id?: string | null
  invoice_number?: string | null
  recorded_by_user_id?: string | null
  updated_at_iso?: string
}

/** Itemized line stored inside an invoice. */
export interface InvoiceLineItemRecord {
  description: string
  quantity: number
  unit_subtotal: number
  tax_rate: number
  tax_amount: number
  line_total: number
}

/** Reusable invoice record generated from a transaction or partner billing flow. */
export interface GeneratedInvoiceRecord {
  id: string
  invoice_number: string
  scope: "SINGLE_TRANSACTION" | "PARTNER_BATCH" | string
  status: "DRAFT" | "ISSUED" | "PAID" | "VOID" | "CREDITED" | string
  source_transaction_id: string | null
  practice_id?: string | null
  practitioner_id: string
  patient_id: string | null
  partner_id: string | null
  concept: string
  line_items: InvoiceLineItemRecord[]
  adjustments?: BillingAdjustmentEntry[]
  gross_amount?: number
  discount_total?: number
  donation_waiver_total?: number
  partner_coverage_amount?: number
  patient_payable_amount?: number
  is_non_monetary?: boolean
  country_code: string
  tax_regime: string
  tax_name: string
  tax_rate: number
  subtotal_amount: number
  tax_amount: number
  total_amount: number
  currency: CurrencyCode
  issuer_tax_id: string | null
  recipient_tax_id: string | null
  fiscal_point_of_sale: string | null
  regulatory_authority: string | null
  authorization_code: string | null
  authorization_expires_at: string | null
  compliance_snapshot: Record<string, unknown>
  issued_at: string
  due_date: string | null
  created_at: string
  updated_at: string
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
  /** Persisted display name for the practitioner. */
  practitioner_name?: string | null
  service_type: ServiceType
  reference_id: string
  /** Persisted human-readable label for the referenced record/service. */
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
