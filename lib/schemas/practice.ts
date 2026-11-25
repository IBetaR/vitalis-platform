/**
 * @file practice.ts
 * @description Zod schemas for Practice/Clinic CRUD, practitioner linkage,
 * inventory/consumables/software cost management, stock movements, and
 * billing discounts/vouchers/donations.
 */

import { z } from "zod"
import { currencyCodeSchema } from "@/lib/schemas/dental"

export const practiceRoleSchema = z.enum([
  "OWNER",
  "DIRECTOR",
  "ASSOCIATE",
  "SPECIALIST",
  "ASSISTANT",
])

export const inventoryCategorySchema = z.enum([
  "ORTHODONTICS",
  "RESTORATIVE",
  "ENDODONTICS",
  "SURGERY_IMPLANTOLOGY",
  "PROSTHODONTICS",
  "PREVENTIVE_HYGIENE",
  "PPE_STERILIZATION",
  "DIAGNOSTICS_IMAGING",
  "SOFTWARE_DIGITAL",
  "GENERAL_CLINICAL",
])

export const inventoryItemTypeSchema = z.enum([
  "CONSUMABLE",
  "MATERIAL",
  "SOFTWARE_FEE",
  "EQUIPMENT_USAGE",
  "SESSION_OVERHEAD",
])

export const inventoryMovementTypeSchema = z.enum([
  "PURCHASE_RECEIPT",
  "SESSION_CONSUMPTION",
  "SESSION_REVERSAL",
  "ADJUSTMENT",
  "WASTE_EXPIRED",
  "RETURN",
])

export const billingAdjustmentTypeSchema = z.enum([
  "REFERRAL",
  "FAMILY_GROUP",
  "FRIENDS",
  "COURTESY_VOUCHER",
  "DONATION_PRO_BONO",
  "PROMOTIONAL",
  "PARTNER_BENEFIT",
])

export const discountModeSchema = z.enum([
  "PERCENTAGE",
  "FIXED_AMOUNT",
  "FULL_WAIVER",
])

export const upsertPracticeSchema = z.object({
  id: z.uuid().optional(),
  code: z.string().trim().min(2).max(40).optional(),
  name: z.string().trim().min(2).max(160),
  legalName: z.string().trim().max(200).optional().nullable(),
  taxId: z.string().trim().max(60).optional().nullable(),
  specialtyFocus: z.string().trim().min(2).max(60).default("MULTIDISCIPLINARY"),
  countryCode: z.string().trim().length(2).default("AR"),
  city: z.string().trim().max(100).optional().nullable(),
  address: z.string().trim().max(250).optional().nullable(),
  phone: z.string().trim().max(60).optional().nullable(),
  email: z.string().trim().email().optional().nullable().or(z.literal("")),
  defaultCurrency: currencyCodeSchema.default("USD"),
  defaultSessionOverheadCost: z.coerce
    .number()
    .nonnegative()
    .max(100_000)
    .default(0),
})

export const linkPracticePractitionerSchema = z.object({
  practiceId: z.uuid(),
  practitionerId: z.uuid(),
  roleInPractice: practiceRoleSchema.default("SPECIALIST"),
  isPrimary: z.boolean().default(false),
  defaultChairLabel: z.string().trim().max(60).optional().nullable(),
  revenueSharePct: z.coerce.number().min(0).max(100).default(100),
})

export const upsertPracticeInventoryItemSchema = z.object({
  id: z.uuid().optional(),
  practiceId: z.uuid(),
  sku: z.string().trim().min(2).max(40),
  nameEn: z.string().trim().min(2).max(180),
  nameEs: z.string().trim().min(2).max(180),
  category: inventoryCategorySchema.default("RESTORATIVE"),
  itemType: inventoryItemTypeSchema.default("CONSUMABLE"),
  specialtyScope: z.string().trim().min(2).max(40).default("DENTISTRY"),
  unitOfMeasure: z.string().trim().min(1).max(30).default("UNIT"),
  supplierName: z.string().trim().max(120).optional().nullable(),
  supplierSku: z.string().trim().max(60).optional().nullable(),
  currency: currencyCodeSchema.default("USD"),
  unitCost: z.coerce.number().nonnegative().max(1_000_000).default(0),
  markupPct: z.coerce.number().min(0).max(1000).default(35),
  suggestedUnitPrice: z.coerce.number().nonnegative().max(10_000_000).optional(),
  stockQuantity: z.coerce.number().min(0).max(1_000_000).default(0),
  minStockThreshold: z.coerce.number().min(0).max(1_000_000).default(5),
  reorderQuantity: z.coerce.number().min(0).max(1_000_000).default(10),
  trackInventory: z.boolean().default(true),
  lowStockPriceMultiplier: z.coerce.number().min(0.5).max(5).default(1),
  monthlyLicenseCost: z.coerce
    .number()
    .nonnegative()
    .max(1_000_000)
    .optional()
    .nullable(),
  estimatedMonthlyUses: z.coerce
    .number()
    .int()
    .min(1)
    .max(100_000)
    .optional()
    .nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
  priceChangeReason: z.string().trim().max(250).optional().nullable(),
})

export const recordInventoryMovementSchema = z.object({
  practiceId: z.uuid(),
  inventoryItemId: z.uuid(),
  movementType: inventoryMovementTypeSchema,
  quantityDelta: z.coerce.number().refine((v) => v !== 0, {
    message: "Quantity delta must be non-zero.",
  }),
  unitCostSnapshot: z.coerce.number().nonnegative().optional(),
  notes: z.string().trim().max(300).optional().nullable(),
})

export const upsertBillingDiscountCodeSchema = z.object({
  id: z.uuid().optional(),
  practiceId: z.uuid().optional().nullable(),
  code: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .transform((s) => s.toUpperCase().replace(/\s+/g, "-")),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(400).optional().nullable(),
  adjustmentType: billingAdjustmentTypeSchema,
  discountMode: discountModeSchema.default("PERCENTAGE"),
  discountValue: z.coerce.number().nonnegative().max(10_000_000).default(0),
  currency: currencyCodeSchema.default("USD"),
  maxRedemptions: z.coerce
    .number()
    .int()
    .min(1)
    .max(1_000_000)
    .optional()
    .nullable(),
  validUntil: z.string().trim().optional().nullable(),
  familyGroupLabel: z.string().trim().max(100).optional().nullable(),
  isActive: z.boolean().default(true),
})

export const billingAdjustmentInputSchema = z.object({
  id: z.string().trim().max(80).optional(),
  discountCodeId: z.uuid().optional().nullable(),
  code: z.string().trim().max(60).optional().nullable(),
  voucherReference: z.string().trim().max(80).optional().nullable(),
  label: z.string().trim().min(1).max(160),
  adjustmentType: billingAdjustmentTypeSchema,
  discountMode: discountModeSchema,
  discountValue: z.coerce.number().nonnegative().max(10_000_000),
  reason: z.string().trim().max(300).optional().nullable(),
})

export type UpsertPracticeInput = z.infer<typeof upsertPracticeSchema>
export type LinkPracticePractitionerInput = z.infer<
  typeof linkPracticePractitionerSchema
>
export type UpsertPracticeInventoryItemInput = z.infer<
  typeof upsertPracticeInventoryItemSchema
>
export type RecordInventoryMovementInput = z.infer<
  typeof recordInventoryMovementSchema
>
export type UpsertBillingDiscountCodeInput = z.infer<
  typeof upsertBillingDiscountCodeSchema
>
export type BillingAdjustmentInput = z.infer<
  typeof billingAdjustmentInputSchema
>
