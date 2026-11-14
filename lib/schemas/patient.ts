/**
 * @file patient.ts
 * @description Zod validation schema generator for patient creation and management.
 */

import { z } from "zod"
import { Specialty } from "@/lib/types/dashboard"

export function createPatientFormSchema(t: (key: string) => string) {
  return z.object({
    full_name: z.string().min(3, t("Validation.patient.nameMin")),
    document_type: z.string().min(1, t("Validation.required")),
    document_number: z.string().min(5, t("Validation.patient.docNumber")),
    tax_id: z.string().optional(),
    email: z
      .string()
      .email(t("Validation.invalidEmail"))
      .optional()
      .or(z.literal("")),
    phone: z.string().optional(),
    address: z.string().optional(),
    emergency_contact_name: z.string().optional(),
    emergency_contact_phone: z.string().optional(),
    emergency_contact_relation: z.string().optional(),
    specialty: z.enum(Specialty),
    status: z.enum(["ACTIVE", "INACTIVE", "ARCHIVED"]).default("ACTIVE"),
    practitioner_ids: z.array(z.string()).optional(), // Permite asignación múltiple por admin/jefes
  })
}

export type PatientFormValues = z.infer<
  ReturnType<typeof createPatientFormSchema>
>
