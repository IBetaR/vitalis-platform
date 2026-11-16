/**
 * @file financial.ts
 * @description Financial definitions.
 */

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
