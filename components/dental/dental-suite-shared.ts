/**
 * @file dental-suite-shared.ts
 * @description Shared types, currency helpers, and shadcn/ui Skeleton loaders
 * for the modular Dental & Orthodontics Suite components.
 */

import type {
  CurrencyCode,
  DentalSessionBillingItem,
  ToothSurface,
} from "@/lib/types/dental"
import type { PaymentMethodType } from "@/lib/types/financial"

export type SuiteTab =
  | "odontogram"
  | "sessions"
  | "comparator"
  | "orthodontics"
  | "periodontogram"
  | "quotes"
  | "consents"

export type SavePulseState = "saving" | "saved" | "error" | null

export interface EditableSessionLine {
  localId: string
  source: DentalSessionBillingItem["source"]
  quoteItemId?: string | null
  tariffId?: string | null
  inventoryItemId?: string | null
  itemType?: DentalSessionBillingItem["item_type"]
  code: string
  description: string
  toothFdi?: number | null
  surface?: ToothSurface | null
  quantity: number
  unitPrice: number
  unitCost?: number
}

export interface SessionBillingTotals {
  appointmentBase: number
  itemsSubtotal: number
  grossTotal: number
  discountTotal: number
  donationWaiverTotal: number
  totalAdjustments: number
  netBillableTotal: number
  isNonMonetary: boolean
  appliedAdjustments: ReturnType<
    typeof import("@/lib/financial/billing-adjustments").calculateBillingWithAdjustments
  >["appliedAdjustments"]
  effectiveCoverage: number
  partnerAmount: number
  patientCopay: number
}

export const CURRENCIES: CurrencyCode[] = [
  "USD",
  "USDT",
  "USDC",
  "ARS",
  "VES",
  "COP",
]

const CURRENCY_SET = new Set<CurrencyCode>(CURRENCIES)

export const PAYMENT_METHODS: PaymentMethodType[] = [
  "CASH",
  "BANK_TRANSFER",
  "BINANCE",
  "INSURANCE",
  "CORPORATE_AGREEMENT",
]

export function toOdontologyCurrency(raw: unknown): CurrencyCode {
  const upper = String(raw ?? "USD")
    .trim()
    .toUpperCase() as CurrencyCode
  return CURRENCY_SET.has(upper) ? upper : "USD"
}

export function roundCurrency(value: number): number {
  return Number((Number.isFinite(value) ? value : 0).toFixed(2))
}
