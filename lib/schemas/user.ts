/**
 * @file user.ts
 * @description Zod validation schemas and inferred DTO types for creating and
 * updating system user and specialist profiles aligned with `USER_ROLES` and
 * multi-specialty assignments.
 */

import { z } from "zod"
import { USER_ROLES } from "@/lib/types/user"

const normalizedSpecialtyArraySchema = z
  .array(z.string().trim().min(1))
  .transform((items) =>
    Array.from(
      new Set(items.map((item) => item.trim().toUpperCase()).filter(Boolean))
    )
  )
  .optional()

export const createUserSchema = z.object({
  full_name: z.string().trim().min(2, "Name is required"),
  email: z.string().trim().email("Enter a valid email"),
  phone: z.string().trim().optional(),
  role: z.enum(USER_ROLES),
  specialty: z.string().trim().nullable().optional(),
  specialties: normalizedSpecialtyArraySchema,
  is_department_head: z.boolean().optional().default(false),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .optional(),
})

export const updateUserSchema = createUserSchema
  .omit({ password: true })
  .partial()
  .extend({
    id: z.string().min(1, "User ID is required"),
    is_active: z.boolean().optional(),
  })

export type CreateUserFormInput = z.input<typeof createUserSchema>
export type CreateUserFormOutput = z.output<typeof createUserSchema>
export type UpdateUserFormInput = z.input<typeof updateUserSchema>
export type UpdateUserFormOutput = z.output<typeof updateUserSchema>
