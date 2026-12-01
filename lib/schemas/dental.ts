/**
 * @file dental.ts
 * @description Zod validation schemas for Dental & Orthodontics records,
 * craniofacial and cephalometric analyses, odontogram sessions, SHA-256
 * informed consents, and treatment quotes.
 */

import { z } from "zod"
import type { CurrencyCode, PaymentMethodType } from "@/lib/types/financial"
import { ISO_3950_VALID_CODES } from "@/lib/dental/iso3950"

const ALL_VALID_FDI_TEETH = ISO_3950_VALID_CODES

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
  icd10_code: z
    .string()
    .trim()
    .regex(/^[A-Z]\d{2}(\.\d)?$/, "Invalid WHO ICD-10-DA code")
    .optional()
    .nullable(),
  notes: z.string().trim().max(255).optional().nullable(),
})

const probingTripleSchema = z.tuple([
  z.number().int().min(1).max(12),
  z.number().int().min(1).max(12),
  z.number().int().min(1).max(12),
])

export const periodontalToothSchema = z.object({
  toothFdi: z
    .number()
    .int()
    .refine(
      (v) =>
        (v >= 11 && v <= 18) ||
        (v >= 21 && v <= 28) ||
        (v >= 31 && v <= 38) ||
        (v >= 41 && v <= 48),
      "Permanent ISO 3950 tooth (11–48) required for periodontogram"
    ),
  pdBuccal: probingTripleSchema,
  pdLingual: probingTripleSchema,
  recessionMm: z.number().int().min(0).max(10),
  bleedingOnProbing: z.boolean(),
  plaquePresent: z.boolean(),
  mobilityGrade: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  furcationGrade: z.union([
    z.literal(0),
    z.literal(1),
    z.literal(2),
    z.literal(3),
    z.literal(4),
  ]),
})

export const savePeriodontalChartSchema = z.object({
  patientId: z.uuid(),
  dentalRecordId: z.uuid().optional().nullable(),
  notes: z.string().trim().max(4000).optional().nullable(),
  records: z.array(periodontalToothSchema).min(1).max(32),
})

/** Zod schema for a billing adjustment (referral, family/friends, courtesy voucher, or pro-bono donation). */
export const dentalBillingAdjustmentSchema = z.object({
  id: z.string().trim().max(80).optional(),
  discountCodeId: z.uuid().optional().nullable(),
  code: z.string().trim().max(60).optional().nullable(),
  voucherReference: z.string().trim().max(80).optional().nullable(),
  label: z.string().trim().min(1).max(160),
  adjustmentType: z.enum([
    "REFERRAL",
    "FAMILY_GROUP",
    "FRIENDS",
    "COURTESY_VOUCHER",
    "DONATION_PRO_BONO",
    "PROMOTIONAL",
    "PARTNER_BENEFIT",
  ]),
  discountMode: z.enum(["PERCENTAGE", "FIXED_AMOUNT", "FULL_WAIVER"]),
  discountValue: z.number().nonnegative().max(10_000_000),
  reason: z.string().trim().max(300).optional().nullable(),
})

/** Zod schema for an itemized billable line attached to a dental session. */
export const dentalSessionBillingItemSchema = z.object({
  id: z.string().trim().max(80).optional(),
  source: z
    .enum([
      "APPOINTMENT_BASE",
      "QUOTE_ITEM",
      "TARIFF",
      "INVENTORY",
      "SOFTWARE_FEE",
      "MATERIAL",
      "CUSTOM",
    ])
    .default("CUSTOM"),
  quoteItemId: z.uuid().optional().nullable(),
  tariffId: z.uuid().optional().nullable(),
  inventoryItemId: z.uuid().optional().nullable(),
  itemType: z
    .enum([
      "CONSUMABLE",
      "MATERIAL",
      "SOFTWARE_FEE",
      "EQUIPMENT_USAGE",
      "SESSION_OVERHEAD",
    ])
    .optional()
    .nullable(),
  code: z.string().trim().min(1).max(32),
  description: z.string().trim().min(1).max(200),
  toothFdi: fdiToothSchema.optional().nullable(),
  surface: toothSurfaceSchema.optional().nullable(),
  quantity: z.number().int().min(1).max(500).default(1),
  unitPrice: z.number().nonnegative().max(10_000_000),
  unitCost: z.number().nonnegative().max(10_000_000).optional().default(0),
  coveragePct: z.number().min(0).max(100).optional(),
})

/** Zod schema for saving a dental session, odontogram snapshot, linked appointment & itemized billing. */
export const saveDentalSessionSchema = z.object({
  dentalRecordId: z.uuid(),
  patientId: z.uuid(),
  practiceId: z.uuid().optional().nullable(),
  appointmentId: z.uuid().optional().nullable(),
  quoteId: z.uuid().optional().nullable(),
  specialty: z.enum(["DENTISTRY", "ORTHODONTICS"]).default("DENTISTRY"),
  dentitionType: dentitionTypeSchema.default("PERMANENT"),
  diagnosisSummary: z.string().trim().min(1).max(2000),
  sessionNotes: z.string().trim().max(5000).default(""),
  entries: z.array(odontogramEntrySchema).default([]),
  billing: z
    .object({
      appointmentBasePrice: z.number().nonnegative().max(10_000_000).optional(),
      price: z.number().nonnegative().max(10_000_000),
      currency: currencyCodeSchema.default("USD"),
      isPaid: z.boolean().default(false),
      paymentMethod: paymentMethodTypeSchema.optional().nullable(),
      paymentReference: z.string().trim().max(255).optional().nullable(),
      externalGatewayId: z.string().trim().max(255).optional().nullable(),
      partnerId: z.uuid().optional().nullable(),
      isCorporateBilling: z.boolean().optional(),
      partnerCoveragePct: z.number().min(0).max(100).optional().default(0),
      items: z.array(dentalSessionBillingItemSchema).optional().default([]),
      adjustments: z
        .array(dentalBillingAdjustmentSchema)
        .optional()
        .default([]),
    })
    .optional(),
})

/** Zod schema for updating billing & payment status on an already-saved dental session and its linked appointment. */
export const updateDentalSessionBillingSchema = z.object({
  sessionId: z.uuid(),
  patientId: z.uuid(),
  practiceId: z.uuid().optional().nullable(),
  appointmentId: z.uuid().optional().nullable(),
  quoteId: z.uuid().optional().nullable(),
  appointmentBasePrice: z.number().nonnegative().max(10_000_000).default(0),
  currency: currencyCodeSchema.default("USD"),
  isPaid: z.boolean().default(false),
  paymentMethod: paymentMethodTypeSchema.optional().nullable(),
  partnerId: z.uuid().optional().nullable(),
  isCorporateBilling: z.boolean().optional().default(false),
  partnerCoveragePct: z.number().min(0).max(100).optional().default(0),
  items: z.array(dentalSessionBillingItemSchema).default([]),
  adjustments: z.array(dentalBillingAdjustmentSchema).optional().default([]),
})

/** Zod schema for updating quote status (practitioner or owning patient approval). */
export const updateDentalQuoteStatusSchema = z.object({
  quoteId: z.uuid(),
  status: z.enum(["PROPOSED", "APPROVED", "CANCELLED"]),
})

/** Zod schema validating two-party informed consent signer role. */
export const dentalConsentSignerRoleSchema = z.enum([
  "PATIENT",
  "LEGAL_GUARDIAN",
])

/** Zod schema validating consent verification channel. */
export const dentalConsentVerificationMethodSchema = z.enum([
  "PORTAL_SESSION",
  "CHAIRSIDE_KIOSK",
  "MAGIC_LINK_OTP",
  "LEGAL_GUARDIAN",
])

const baseInformedConsentTermsSchema = z.object({
  dentalRecordId: z.uuid(),
  patientId: z.uuid(),
  treatmentPlace: z.string().trim().min(2).max(180),
  patientName: z.string().trim().min(2).max(180),
  identificationNumber: z.string().trim().min(2).max(60),
  medicalStaffName: z.string().trim().min(2).max(180),
  medicalStaffLicenseCode: z.string().trim().min(2).max(80),
  consentMainContent: z.string().trim().min(10).max(10_000),
  recommendations: z.string().trim().max(4000).optional().nullable(),
  indications: z.string().trim().max(4000).optional().nullable(),
  observations: z.string().trim().max(4000).optional().nullable(),
  stillOnTreatment: z.boolean().default(true),
  treatmentAbandonment: z.string().trim().max(4000).optional().nullable(),
  consentFinalContent: z.string().trim().max(10_000).default(""),
})

/** Zod schema for a practitioner issuing a consent request awaiting patient approval. */
export const issueDentalConsentSchema = baseInformedConsentTermsSchema.extend({
  expiresInHours: z.number().int().min(1).max(720).optional().nullable(),
})

/** Zod schema for signing a dental informed consent (chairside kiosk or legacy call). */
export const signInformedConsentSchema = baseInformedConsentTermsSchema
  .extend({
    giveConsent: z.boolean(),
    verificationMethod: dentalConsentVerificationMethodSchema
      .optional()
      .default("CHAIRSIDE_KIOSK"),
    signerRole: dentalConsentSignerRoleSchema.optional().default("PATIENT"),
    patientTypedName: z.string().trim().min(2).max(180).optional(),
    guardianName: z.string().trim().max(180).optional().nullable(),
    guardianIdentificationNumber: z.string().trim().max(60).optional().nullable(),
    guardianRelationship: z.string().trim().max(80).optional().nullable(),
  })
  .superRefine((val, ctx) => {
    if (val.giveConsent && val.signerRole === "LEGAL_GUARDIAN") {
      if (!val.guardianName?.trim()) {
        ctx.addIssue({
          code: "custom",
          path: ["guardianName"],
          message: "Legal guardian full name is required.",
        })
      }
      if (!val.guardianIdentificationNumber?.trim()) {
        ctx.addIssue({
          code: "custom",
          path: ["guardianIdentificationNumber"],
          message: "Legal guardian identification number is required.",
        })
      }
      if (!val.guardianRelationship?.trim()) {
        ctx.addIssue({
          code: "custom",
          path: ["guardianRelationship"],
          message: "Legal guardian relationship is required.",
        })
      }
    }
  })

/** Zod schema for an authenticated patient or guardian responding to a pending consent. */
export const respondToDentalConsentSchema = z
  .object({
    consentId: z.uuid(),
    decision: z.enum(["SIGN", "DECLINE"]),
    hasReadAndUnderstood: z.boolean().default(false),
    typedFullName: z.string().trim().max(180).optional().default(""),
    documentNumberConfirmation: z.string().trim().max(60).optional().default(""),
    signerRole: dentalConsentSignerRoleSchema.default("PATIENT"),
    guardianName: z.string().trim().max(180).optional().nullable(),
    guardianIdentificationNumber: z.string().trim().max(60).optional().nullable(),
    guardianRelationship: z.string().trim().max(80).optional().nullable(),
    decisionNote: z.string().trim().max(2000).optional().nullable(),
  })
  .superRefine((val, ctx) => {
    if (val.decision === "SIGN") {
      if (!val.hasReadAndUnderstood) {
        ctx.addIssue({
          code: "custom",
          path: ["hasReadAndUnderstood"],
          message:
            "You must confirm that you have read and understood the informed consent.",
        })
      }
      if (!val.typedFullName || val.typedFullName.trim().length < 2) {
        ctx.addIssue({
          code: "custom",
          path: ["typedFullName"],
          message: "Please type your full legal name to sign.",
        })
      }
      if (val.signerRole === "LEGAL_GUARDIAN") {
        if (!val.guardianName?.trim()) {
          ctx.addIssue({
            code: "custom",
            path: ["guardianName"],
            message: "Legal guardian full name is required.",
          })
        }
        if (!val.guardianIdentificationNumber?.trim()) {
          ctx.addIssue({
            code: "custom",
            path: ["guardianIdentificationNumber"],
            message: "Legal guardian identification number is required.",
          })
        }
        if (!val.guardianRelationship?.trim()) {
          ctx.addIssue({
            code: "custom",
            path: ["guardianRelationship"],
            message: "Legal guardian relationship is required.",
          })
        }
      }
    }
  })

/** Zod schema for a patient revoking a previously signed informed consent. */
export const revokeDentalConsentSchema = z.object({
  consentId: z.uuid(),
  reason: z.string().trim().min(5).max(2000),
})

/** Zod schema for creating a dental treatment quote with partner coverage splits & adjustments. */
export const createDentalQuoteSchema = z.object({
  dentalRecordId: z.uuid(),
  patientId: z.uuid(),
  practiceId: z.uuid().optional().nullable(),
  partnerId: z.uuid().optional().nullable(),
  isCorporateBilling: z.boolean().default(false),
  currency: currencyCodeSchema.default("USD"),
  validUntil: z.string().trim().optional().nullable(),
  adjustments: z.array(dentalBillingAdjustmentSchema).optional().default([]),
  items: z
    .array(
      z.object({
        tariffId: z.uuid().optional().nullable(),
        inventoryItemId: z.uuid().optional().nullable(),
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
