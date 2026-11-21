/**
 * @file user.ts
 * @description Zod validation schemas and inferred DTO types for creating and
 * updating system user and specialist profiles aligned with `USER_ROLES`.
 */

import { z } from "zod"
import { USER_ROLES } from "@/lib/types/user"

export const createUserSchema = z.object({
  full_name: z.string().min(2, "Name is required"),
  email: z.email("Enter a valid email").trim(),
  phone: z.string().optional(),
  role: z.enum(USER_ROLES),
  specialty: z.string().nullable().optional(),
  is_department_head: z.boolean().optional().default(false),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .optional(),
})

export type CreateUserFormInput = z.input<typeof createUserSchema>
export type CreateUserFormOutput = z.output<typeof createUserSchema>
