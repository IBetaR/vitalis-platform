import { z } from "zod"

// 1. Esquema de inicio de sesión
export const loginSchema = z.object({
  email: z.string().email(),
  password: z
    .string()
    .min(1, "Password is required")
    .min(8, "Password must be at least 8 characters"),
  remember: z.boolean().optional().default(false),
})

export type LoginInput = z.input<typeof loginSchema>
export type LoginOutput = z.output<typeof loginSchema>

// 2. Esquema de creación de usuarios / especialistas (Exportación requerida)
export const createUserSchema = z.object({
  full_name: z.string().min(2, "Name is required"),
  email: z.email(),
  phone: z.string().optional(),
  role: z.enum([
    "SYSTEM_ADMIN",
    "CLINICAL_DIRECTOR",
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
