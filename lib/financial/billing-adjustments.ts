/**
 * @file billing-adjustments.ts
 * @description Deterministic calculation utilities for dynamic inventory/software
 * suggested pricing (cost + markup + low-stock pressure + monthly license amortization)
 * and billing adjustments (referrals, family groups, friends, courtesy vouchers,
 * and pro-bono donations reflected on estimates, sessions, and final invoices).
 */

import type {
  BillingAdjustmentEntry,
  BillingAdjustmentType,
  DiscountMode,
  InventoryItemType,
} from "@/lib/types/practice"

function round2(n: number): number {
  return Number((Number.isFinite(n) ? n : 0).toFixed(2))
}

export interface SuggestedPriceInput {
  itemType: InventoryItemType
  unitCost: number
  markupPct: number
  stockQuantity?: number
  minStockThreshold?: number
  trackInventory?: boolean
  lowStockPriceMultiplier?: number
  monthlyLicenseCost?: number | null
  estimatedMonthlyUses?: number | null
}

export interface SuggestedPriceResult {
  effectiveUnitCost: number
  suggestedUnitPrice: number
  isLowStock: boolean
  isOutOfStock: boolean
}

/**
 * Computes suggested unit price based on supplier cost, markup %, stock pressure,
 * and (for software/scanner licenses) amortized monthly subscription cost.
 */
export function calculateSuggestedInventoryPrice(
  input: SuggestedPriceInput
): SuggestedPriceResult {
  const isAmortizedSoftware =
    (input.itemType === "SOFTWARE_FEE" ||
      input.itemType === "EQUIPMENT_USAGE" ||
      input.itemType === "SESSION_OVERHEAD") &&
    Number(input.monthlyLicenseCost ?? 0) > 0 &&
    Number(input.estimatedMonthlyUses ?? 0) > 0

  const effectiveUnitCost = isAmortizedSoftware
    ? round2(
        Number(input.monthlyLicenseCost) / Number(input.estimatedMonthlyUses)
      )
    : round2(Math.max(0, Number(input.unitCost) || 0))

  const safeMarkup = Math.max(0, Number(input.markupPct) || 0)
  const stockQty = Number(input.stockQuantity ?? 0)
  const minThreshold = Number(input.minStockThreshold ?? 0)
  const tracksStock = Boolean(input.trackInventory)

  const isOutOfStock = tracksStock && stockQty <= 0
  const isLowStock = tracksStock && stockQty <= minThreshold
  const multiplier =
    isLowStock && Number(input.lowStockPriceMultiplier ?? 1) > 1
      ? Number(input.lowStockPriceMultiplier)
      : 1

  const suggestedUnitPrice = round2(
    effectiveUnitCost * (1 + safeMarkup / 100) * multiplier
  )

  return {
    effectiveUnitCost,
    suggestedUnitPrice,
    isLowStock,
    isOutOfStock,
  }
}

export interface AdjustmentCalcInput {
  id?: string
  discountCodeId?: string | null
  code?: string | null
  voucherReference?: string | null
  label: string
  adjustmentType: BillingAdjustmentType
  discountMode: DiscountMode
  discountValue: number
  reason?: string | null
}

export interface BillingAdjustmentsSummary {
  grossTotal: number
  discountTotal: number
  donationWaiverTotal: number
  totalAdjustments: number
  netBillableTotal: number
  partnerCoverageAmount: number
  patientCopayAmount: number
  isNonMonetary: boolean
  appliedAdjustments: BillingAdjustmentEntry[]
}

/**
 * Applies ordered discounts, referral/family/friends incentives, courtesy vouchers,
 * and pro-bono donations against a gross subtotal, then splits the remaining net
 * amount between partner/insurance coverage and patient copay.
 */
export function calculateBillingWithAdjustments(params: {
  grossTotal: number
  adjustments?: AdjustmentCalcInput[]
  isCorporateBilling?: boolean
  partnerCoveragePct?: number
}): BillingAdjustmentsSummary {
  const gross = round2(Math.max(0, Number(params.grossTotal) || 0))
  let remaining = gross
  let discountTotal = 0
  let donationWaiverTotal = 0
  const appliedAdjustments: BillingAdjustmentEntry[] = []

  for (const adj of params.adjustments ?? []) {
    if (remaining <= 0) {
      appliedAdjustments.push({
        id: adj.id,
        discount_code_id: adj.discountCodeId ?? null,
        code: adj.code ?? null,
        voucher_reference: adj.voucherReference ?? null,
        label: adj.label,
        adjustment_type: adj.adjustmentType,
        discount_mode: adj.discountMode,
        discount_value: adj.discountValue,
        amount_deducted: 0,
        reason: adj.reason ?? null,
        is_non_monetary_donation: adj.adjustmentType === "DONATION_PRO_BONO",
      })
      continue
    }

    let rawDeduction = 0
    if (adj.discountMode === "FULL_WAIVER") {
      rawDeduction = remaining
    } else if (adj.discountMode === "PERCENTAGE") {
      const pct = Math.min(100, Math.max(0, Number(adj.discountValue) || 0))
      rawDeduction = round2((remaining * pct) / 100)
    } else {
      rawDeduction = round2(Math.max(0, Number(adj.discountValue) || 0))
    }

    const amountDeducted = round2(Math.min(remaining, rawDeduction))
    remaining = round2(Math.max(0, remaining - amountDeducted))

    const isDonationOrWaiver =
      adj.adjustmentType === "DONATION_PRO_BONO" ||
      adj.discountMode === "FULL_WAIVER"

    if (isDonationOrWaiver) {
      donationWaiverTotal = round2(donationWaiverTotal + amountDeducted)
    } else {
      discountTotal = round2(discountTotal + amountDeducted)
    }

    appliedAdjustments.push({
      id: adj.id,
      discount_code_id: adj.discountCodeId ?? null,
      code: adj.code ?? null,
      voucher_reference: adj.voucherReference ?? null,
      label: adj.label,
      adjustment_type: adj.adjustmentType,
      discount_mode: adj.discountMode,
      discount_value: adj.discountValue,
      amount_deducted: amountDeducted,
      reason: adj.reason ?? null,
      is_non_monetary_donation:
        adj.adjustmentType === "DONATION_PRO_BONO" ||
        (adj.adjustmentType === "COURTESY_VOUCHER" &&
          adj.discountMode === "FULL_WAIVER"),
    })
  }

  const totalAdjustments = round2(discountTotal + donationWaiverTotal)
  const netBillableTotal = remaining
  const coveragePct = params.isCorporateBilling
    ? Math.min(100, Math.max(0, Number(params.partnerCoveragePct) || 0))
    : 0
  const partnerCoverageAmount = round2((netBillableTotal * coveragePct) / 100)
  const patientCopayAmount = round2(
    Math.max(0, netBillableTotal - partnerCoverageAmount)
  )

  const hasNonMonetaryAdjustment = appliedAdjustments.some(
    (a) =>
      a.is_non_monetary_donation ||
      a.adjustment_type === "DONATION_PRO_BONO" ||
      a.adjustment_type === "COURTESY_VOUCHER"
  )
  const isNonMonetary =
    gross > 0 && netBillableTotal === 0 && hasNonMonetaryAdjustment

  return {
    grossTotal: gross,
    discountTotal,
    donationWaiverTotal,
    totalAdjustments,
    netBillableTotal,
    partnerCoverageAmount,
    patientCopayAmount,
    isNonMonetary,
    appliedAdjustments,
  }
}
