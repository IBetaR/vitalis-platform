/**
 * @file financial.ts
 * @description Financial ledger, B2B partner organization, invoice, and transaction definitions.
 */

import { ServiceType } from "./clinical"

export type PartnerEntityType =
  | "INDIVIDUAL"
  | "CLINIC"
  | "HOSPITAL"
  | "SCHOOL"
  | "COMPANY"
  | "GOVERNMENT"
  | "CONSULTANCY"

export type TransactionStatus =
  "PENDING" | "CONFIRMED" | "PAID" | "PARTIAL" | "REFUNDED" | "CANCELLED"

export type CurrencyCode = "USD" | "USDT" | "VES" | "ARS" | "COP" | "USDC"

export type PaymentStatus = "PENDING" | "PAID" | "PARTIAL" | "REFUNDED"

export type PaymentMethodType =
  "CASH" | "BANK_TRANSFER" | "BINANCE" | "INSURANCE" | "CORPORATE_AGREEMENT"

export type InvoiceStatus =
  "DRAFT" | "ISSUED" | "PAID" | "OVERDUE" | "CANCELLED"

export interface FinancialSummary {
  total_balance: number
  monthly_income: number
  monthly_expenses: number
  currency: string
}

export interface FinancialLedger {
  id: string
  owner_id: string
  balance_amount: number
  currency: string
  encrypted_metadata?: string
  created_at: string
  updated_at: string
}

export interface PartnerOrganization {
  id: string
  name: string
  entity_type: PartnerEntityType
  tax_id?: string | null
  contact_email?: string | null
  contact_phone?: string | null
  billing_address?: string | null
  is_active: boolean
  created_at: string
}

export interface PartnerInvoice {
  id: string
  partner_id: string
  invoice_number: string
  total_amount: number
  currency: string
  status: InvoiceStatus
  due_date: string
  issued_at: string
  paid_at?: string | null
}

export interface FinancialTransaction {
  id: string
  practitioner_id: string
  service_type: ServiceType | string
  reference_id: string
  amount: number
  currency: string
  status: TransactionStatus
  payment_status: PaymentStatus
  payment_method?: PaymentMethodType | null
  payment_reference?: string | null
  external_gateway_id?: string | null
  invoice_id?: string | null
  is_corporate_billing: boolean
  billed_to_partner_id?: string | null
  paid_at?: string | null
  created_at: string
  metadata?: Record<string, unknown>
}
