/**
 * @file patient.ts
 * @description Zod validation schema generator for patient creation and management, including corporate partner attributes.
 */

import { z } from "zod"
import { Specialty } from "@/lib/types/patient"

export function createPatientFormSchema(t: (key: string) => string) {
  return z.object({
    full_name: z.string().min(3, t("Validation.patient.nameMin")),
    document_type: z.string().min(1, t("Validation.required")),
    document_number: z.string().min(5, t("Validation.patient.docNumber")),
    tax_id: z.string().optional().nullable(),
    email: z
      .email(t("Validation.invalidEmail"))
      .optional()
      .or(z.literal(""))
      .nullable(),
    phone: z.string().optional().nullable(),
    address: z.string().optional().nullable(),
    date_of_birth: z.string().optional().nullable(),
    emergency_contact_name: z.string().optional().nullable(),
    emergency_contact_phone: z.string().optional().nullable(),
    emergency_contact_relation: z.string().optional().nullable(),
    specialty: z.enum(Specialty),
    status: z.enum(["ACTIVE", "INACTIVE", "ARCHIVED"]).default("ACTIVE"),
    partner_id: z.string().optional().nullable(),
    affiliation_code: z.string().optional().nullable(),
    practitioner_ids: z.array(z.string()).optional(),
  })
}

export type PatientFormValues = z.infer<
  ReturnType<typeof createPatientFormSchema>
>
