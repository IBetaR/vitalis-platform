import { z } from "zod"

export const createUserSchema = z.object({
  full_name: z.string().min(2, "Name is required"),
  email: z.email("Enter a valid email"),
  phone: z.string().optional(),
  role: z.enum([
    "SYSTEM_ADMIN",
    "CLINICAL_DIRECTOR",
    "FINANCE_ADMIN",
    "PSYCHOLOGIST",
    "CLINICAL_ASSISTANT",
    "AUDITOR",
    "CLIENT_VIEWER",
  ]),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .optional(),
})

export type CreateUserFormInput = z.input<typeof createUserSchema>
export type CreateUserFormOutput = z.output<typeof createUserSchema>
