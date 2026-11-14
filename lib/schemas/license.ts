/**
 * @file license.ts
 * @description Zod validation schema generator for professional practitioner licenses and credentials.
 */

import { z } from "zod"

export function createPractitionerLicenseSchema(t: (key: string) => string) {
  return z.object({
    credential_type: z.string().min(2, t("Validation.required")),
    credential_code: z.string().min(1, t("Validation.license.codeRequired")),
    issuing_body: z.string().min(3, t("Validation.license.issuingBodyRequired")),
    jurisdiction: z.string().min(2, t("Validation.required")),
    scope: z.string().min(5, t("Validation.required")),
    issued_date: z.string().optional(),
    expiration_date: z.string().optional().nullable(),
    status: z.enum(["PENDING_VERIFICATION", "VERIFIED", "REJECTED", "EXPIRED"]).default("PENDING_VERIFICATION"),
    verification_url: z.url(t("Validation.invalidUrl")).optional().or(z.literal("")),
    document_url: z.string().url(t("Validation.invalidUrl")).optional().or(z.literal("")),
  })
}

export type PractitionerLicenseFormValues = z.infer<ReturnType<typeof createPractitionerLicenseSchema>>