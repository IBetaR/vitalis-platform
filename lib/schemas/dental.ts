/**
 * @file dental.ts
 * @description Zod validation schemas for Dental & Orthodontics records,
 * craniofacial and cephalometric analyses, odontogram sessions, SHA-256
 * informed consents, and treatment quotes.
 */

import { z } from "zod"
import type { CurrencyCode, PaymentMethodType } from "@/lib/types/financial"
import { FDI_QUADRANTS } from "@/lib/types/dental"

const ALL_VALID_FDI_TEETH = new Set<number>([
  ...FDI_QUADRANTS.PERMANENT.upperRight,
  ...FDI_QUADRANTS.PERMANENT.upperLeft,
  ...FDI_QUADRANTS.PERMANENT.lowerRight,
  ...FDI_QUADRANTS.PERMANENT.lowerLeft,
  ...FDI_QUADRANTS.DECIDUOUS.upperRight,
  ...FDI_QUADRANTS.DECIDUOUS.upperLeft,
  ...FDI_QUADRANTS.DECIDUOUS.lowerRight,
  ...FDI_QUADRANTS.DECIDUOUS.lowerLeft,
])

const CURRENCY_CODES = [
  "USD",
  "USDT",
  "VES",
  "ARS",
  "COP",
  "USDC",
] as const satisfies readonly CurrencyCode[]

const PAYMENT_METHOD_TYPES = [
  "CASH",
  "BANK_TRANSFER",
  "BINANCE",
  "INSURANCE",
  "CORPORATE_AGREEMENT",
] as const satisfies readonly PaymentMethodType[]

/** Zod schema validating Vitalis multi-currency codes. */
export const currencyCodeSchema = z.enum(CURRENCY_CODES)

/** Zod schema validating Vitalis supported payment methods. */
export const paymentMethodTypeSchema = z.enum(PAYMENT_METHOD_TYPES)

/** Zod schema validating ISO 3950 FDI tooth numbers (`11–48` permanent, `51–85` deciduous). */
export const fdiToothSchema = z
  .number()
  .int()
  .refine((val) => ALL_VALID_FDI_TEETH.has(val), {
    message: "Invalid ISO 3950 FDI tooth number",
  })

/** Zod schema validating tooth surface codes (`V`, `L`, `P`, `M`, `D`, `O`, `I`, `WHOLE`). */
export const toothSurfaceSchema = z.enum([
  "V",
  "L",
  "P",
  "M",
  "D",
  "O",
  "I",
  "WHOLE",
])

/** Zod schema validating odontogram finding status. */
export const dentalFindingStatusSchema = z.enum([
  "DIAGNOSED",
  "IN_PROGRESS",
  "COMPLETED",
])

/** Zod schema validating dentition type (`PERMANENT`, `DECIDUOUS`, `MIXED`). */
export const dentitionTypeSchema = z.enum(["PERMANENT", "DECIDUOUS", "MIXED"])

/** Zod schema validating supported regional tariff country codes. */
export const tariffCountryCodeSchema = z.enum(["AR", "BR", "CO", "VE", "US"])

/** Zod schema for creating or updating a master dental/orthodontic expedient. */
export const dentalRecordUpsertSchema = z.object({
  id: z.uuid().optional(),
  patientId: z.uuid(),
  practitionerId: z.string().uuid().optional(),
  specialty: z.enum(["DENTISTRY", "ORTHODONTICS"]).default("DENTISTRY"),
  recordCode: z.string().trim().min(2).max(64).optional(),
  recordIdentifier: z.string().trim().min(2).max(80).optional(),
  backgroundSummary: z.string().trim().max(5000).optional().nullable(),
  treatmentStartDate: z.string().trim().optional().nullable(),
  treatmentPlan: z.string().trim().max(5000).optional().nullable(),
  techniques: z.array(z.string().trim().min(1)).default([]),
  equipments: z.array(z.string().trim().min(1)).default([]),
  estimatedTreatmentTime: z.string().trim().max(120).optional().nullable(),
  prognosis: z.string().trim().max(2000).optional().nullable(),
  status: z
    .enum(["ACTIVE", "ON_HOLD", "COMPLETED", "ABANDONED"])
    .default("ACTIVE"),
})

/** Zod schema for an odontogram entry within a session snapshot. */
export const odontogramEntrySchema = z.object({
  id: z.uuid().optional(),
  tooth_fdi: fdiToothSchema,
  surface: toothSurfaceSchema.default("WHOLE"),
  condition_id: z.uuid(),
  status: dentalFindingStatusSchema.default("DIAGNOSED"),
  notes: z.string().trim().max(255).optional().nullable(),
})

/** Zod schema for saving a dental session, odontogram snapshot, and optional billing. */
export const saveDentalSessionSchema = z.object({
  dentalRecordId: z.uuid(),
  patientId: z.uuid(),
  appointmentId: z.uuid().optional().nullable(),
  specialty: z.enum(["DENTISTRY", "ORTHODONTICS"]).default("DENTISTRY"),
  dentitionType: dentitionTypeSchema.default("PERMANENT"),
  diagnosisSummary: z.string().trim().min(1).max(2000),
  sessionNotes: z.string().trim().max(5000).default(""),
  entries: z.array(odontogramEntrySchema).default([]),
  billing: z
    .object({
      price: z.number().nonnegative().max(10_000_000),
      currency: currencyCodeSchema.default("USD"),
      isPaid: z.boolean().default(false),
      paymentMethod: paymentMethodTypeSchema.optional().nullable(),
      paymentReference: z.string().trim().max(255).optional().nullable(),
      externalGatewayId: z.string().trim().max(255).optional().nullable(),
      partnerId: z.uuid().optional().nullable(),
      isCorporateBilling: z.boolean().optional(),
    })
    .optional(),
})

/** Zod schema for signing and SHA-256 hashing a dental informed consent. */
export const signInformedConsentSchema = z.object({
  dentalRecordId: z.uuid(),
  patientId: z.uuid(),
  treatmentPlace: z.string().trim().min(2).max(180),
  patientName: z.string().trim().min(2).max(180),
  identificationNumber: z.string().trim().min(2).max(64),
  medicalStaffName: z.string().trim().min(2).max(180),
  medicalStaffLicenseCode: z.string().trim().min(2).max(80),
  consentMainContent: z.string().trim().min(10).max(10_000),
  recommendations: z.string().trim().max(4000).optional().nullable(),
  indications: z.string().trim().max(4000).optional().nullable(),
  observations: z.string().trim().max(4000).optional().nullable(),
  stillOnTreatment: z.boolean().default(true),
  treatmentAbandonment: z.string().trim().max(4000).optional().nullable(),
  consentFinalContent: z.string().trim().max(10_000).default(""),
  giveConsent: z.boolean(),
})

/** Zod schema for creating a dental treatment quote with partner coverage splits. */
export const createDentalQuoteSchema = z.object({
  dentalRecordId: z.uuid(),
  patientId: z.uuid(),
  partnerId: z.uuid().optional().nullable(),
  isCorporateBilling: z.boolean().default(false),
  currency: currencyCodeSchema.default("USD"),
  validUntil: z.string().trim().optional().nullable(),
  items: z
    .array(
      z.object({
        tariffId: z.uuid().optional().nullable(),
        odontogramEntryId: z.uuid().optional().nullable(),
        procedureCode: z.string().trim().min(1).max(48),
        description: z.string().trim().min(1).max(200),
        toothFdi: fdiToothSchema.optional().nullable(),
        surface: toothSurfaceSchema.optional().nullable(),
        quantity: z.number().int().min(1).max(500).default(1),
        unitPrice: z.number().nonnegative(),
        unitCost: z.number().nonnegative().default(0),
        coveragePct: z.number().min(0).max(100).default(0),
      })
    )
    .min(1),
})
