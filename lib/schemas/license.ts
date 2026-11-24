/**
 * @file license.ts
 * @description Zod validation schema generator for professional practitioner licenses and credentials.
 */

import { z } from "zod"

export const LICENSE_STATUSES = [
  "PENDING_VERIFICATION",
  "VERIFIED",
  "REJECTED",
  "EXPIRED",
  "SUSPENDED",
] as const

export const EXTERNAL_VERIFICATION_STATUSES = [
  "MANUAL",
  "MATCHED",
  "MISMATCH",
  "EXPIRED",
  "UNREACHABLE",
] as const

export function createPractitionerLicenseSchema(t: (key: string) => string) {
  return z
    .object({
      country_code: z
        .string()
        .trim()
        .toUpperCase()
        .length(2, t("Validation.required"))
        .default("VE"),
      credential_type: z.string().trim().min(2, t("Validation.required")),
      credential_code: z
        .string()
        .trim()
        .min(1, t("Validation.license.codeRequired")),
      issuing_body: z
        .string()
        .trim()
        .min(3, t("Validation.license.issuingBodyRequired")),
      jurisdiction: z.string().trim().min(2, t("Validation.required")),
      scope: z.string().trim().min(3, t("Validation.required")),
      issued_date: z.string().optional().nullable(),
      expiration_date: z.string().optional().nullable(),
      status: z.enum(LICENSE_STATUSES).default("PENDING_VERIFICATION"),
      verification_url: z
        .url(t("Validation.invalidUrl"))
        .optional()
        .nullable()
        .or(z.literal("")),
      document_url: z
        .url(t("Validation.invalidUrl"))
        .optional()
        .nullable()
        .or(z.literal("")),
      external_verification_source: z
        .string()
        .trim()
        .max(64)
        .optional()
        .nullable(),
      external_verification_ref: z
        .string()
        .trim()
        .max(120)
        .optional()
        .nullable(),
      external_verification_status: z
        .enum(EXTERNAL_VERIFICATION_STATUSES)
        .default("MANUAL"),
    })
    .refine(
      (data) => {
        if (!data.issued_date || !data.expiration_date) return true
        return data.expiration_date >= data.issued_date
      },
      {
        path: ["expiration_date"],
        message: t("Validation.required"),
      }
    )
}

export type PractitionerLicenseFormValues = z.infer<
  ReturnType<typeof createPractitionerLicenseSchema>
>