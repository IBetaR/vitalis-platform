/**
 * @file patient.ts
 * @description Zod validation schema generator and identity normalization helpers for patient 
 * creation and management, including corporate partner attributes.
 */

import { z } from "zod"
import { Specialty } from "@/lib/types/patient"

export function normalizeDocumentNumber(value?: string | null): string {
  if (!value) return ""
  return value.trim().replace(/\s+/g, " ").toUpperCase()
}

export function createPatientFormSchema(t: (key: string) => string) {
  return z.object({
    full_name: z.string().trim().min(3, t("Validation.patient.nameMin")),
    document_type: z.string().trim().min(1, t("Validation.required")),
    document_number: z
      .string()
      .trim()
      .min(5, t("Validation.patient.docNumber"))
      .transform((val) => normalizeDocumentNumber(val)),
    tax_id: z.string().trim().optional().nullable(),
    email: z
      .email(t("Validation.invalidEmail"))
      .optional()
      .or(z.literal(""))
      .nullable(),
    phone: z.string().trim().optional().nullable(),
    address: z.string().trim().optional().nullable(),
    date_of_birth: z.string().optional().nullable(),
    emergency_contact_name: z.string().trim().optional().nullable(),
    emergency_contact_phone: z.string().trim().optional().nullable(),
    emergency_contact_relation: z.string().trim().optional().nullable(),
    specialty: z.enum(Specialty),
    status: z.enum(["ACTIVE", "INACTIVE", "ARCHIVED"]).default("ACTIVE"),
    partner_id: z.string().optional().nullable(),
    affiliation_code: z.string().trim().optional().nullable(),
    practitioner_ids: z.array(z.string()).optional(),
  })
}

export type PatientFormValues = z.infer<
  ReturnType<typeof createPatientFormSchema>
>
