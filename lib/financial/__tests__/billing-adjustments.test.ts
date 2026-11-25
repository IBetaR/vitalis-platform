import { describe, expect, it } from "vitest"
import {
  calculateBillingWithAdjustments,
  calculateSuggestedInventoryPrice,
} from "@/lib/financial/billing-adjustments"

describe("Practice Inventory Suggested Pricing & Billing Adjustments Engine", () => {
  it("calculates suggested price from supplier unit cost + markup and applies low-stock multiplier when at or below threshold", () => {
    const normal = calculateSuggestedInventoryPrice({
      itemType: "MATERIAL",
      unitCost: 40,
      markupPct: 50,
      stockQuantity: 15,
      minStockThreshold: 5,
      trackInventory: true,
      lowStockPriceMultiplier: 1.1,
    })

    expect(normal.effectiveUnitCost).toBe(40)
    expect(normal.suggestedUnitPrice).toBe(60)
    expect(normal.isLowStock).toBe(false)
    expect(normal.isOutOfStock).toBe(false)

    const lowStock = calculateSuggestedInventoryPrice({
      itemType: "MATERIAL",
      unitCost: 40,
      markupPct: 50,
      stockQuantity: 4,
      minStockThreshold: 5,
      trackInventory: true,
      lowStockPriceMultiplier: 1.1,
    })

    expect(lowStock.isLowStock).toBe(true)
    expect(lowStock.suggestedUnitPrice).toBe(66)
  })

  it("amortizes monthly scanner/software licenses across estimated monthly uses", () => {
    const iosScan = calculateSuggestedInventoryPrice({
      itemType: "SOFTWARE_FEE",
      unitCost: 0,
      markupPct: 40,
      trackInventory: false,
      monthlyLicenseCost: 300,
      estimatedMonthlyUses: 30,
    })

    expect(iosScan.effectiveUnitCost).toBe(10)
    expect(iosScan.suggestedUnitPrice).toBe(14)
    expect(iosScan.isLowStock).toBe(false)
  })

  it("stacks referral %, family/friends fixed voucher, and computes post-discount partner coverage vs patient copay", () => {
    const result = calculateBillingWithAdjustments({
      grossTotal: 200,
      adjustments: [
        {
          code: "REF-10",
          label: "Patient Referral 10%",
          adjustmentType: "REFERRAL",
          discountMode: "PERCENTAGE",
          discountValue: 10,
        },
        {
          code: "FAM-20",
          voucherReference: "VCH-001",
          label: "Family Group Credit",
          adjustmentType: "FAMILY_GROUP",
          discountMode: "FIXED_AMOUNT",
          discountValue: 20,
        },
      ],
      isCorporateBilling: true,
      partnerCoveragePct: 50,
    })

    // 200 - 10% (20) = 180; 180 - 20 = 160 net billable
    expect(result.grossTotal).toBe(200)
    expect(result.discountTotal).toBe(40)
    expect(result.donationWaiverTotal).toBe(0)
    expect(result.netBillableTotal).toBe(160)
    expect(result.partnerCoverageAmount).toBe(80)
    expect(result.patientCopayAmount).toBe(80)
    expect(result.isNonMonetary).toBe(false)
    expect(result.appliedAdjustments).toHaveLength(2)
  })

  it("handles 100% pro-bono donations and courtesy full waivers cleanly with $0 net collectible and isNonMonetary = true", () => {
    const result = calculateBillingWithAdjustments({
      grossTotal: 145,
      adjustments: [
        {
          code: "PRO-BONO",
          voucherReference: "DON-2026-01",
          label: "Community Pro-Bono Donation",
          adjustmentType: "DONATION_PRO_BONO",
          discountMode: "FULL_WAIVER",
          discountValue: 100,
          reason: "Charitable dental care program",
        },
      ],
      isCorporateBilling: false,
      partnerCoveragePct: 0,
    })

    expect(result.grossTotal).toBe(145)
    expect(result.discountTotal).toBe(0)
    expect(result.donationWaiverTotal).toBe(145)
    expect(result.netBillableTotal).toBe(0)
    expect(result.patientCopayAmount).toBe(0)
    expect(result.isNonMonetary).toBe(true)
    expect(result.appliedAdjustments[0]?.is_non_monetary_donation).toBe(true)
  })
})
