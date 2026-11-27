import { z } from "zod"
import { USER_ROLES } from "@/lib/types/user"

// 1. Login schema
export const loginSchema = z.object({
  email: z.email(),
  password: z
    .string()
    .min(1, "Password is required")
    .min(8, "Password must be at least 8 characters"),
  remember: z.boolean().optional().default(false),
})

export type LoginInput = z.input<typeof loginSchema>
export type LoginOutput = z.output<typeof loginSchema>

// 2. User / specialist creation and update schema aligned with `USER_ROLES`
export const createUserSchema = z.object({
  full_name: z.string().min(2, "Name is required"),
  email: z.email(),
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

// 3. Password update schema (recovery flow)
export const updatePasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(128, "Password is too long"),
    confirmPassword: z.string().min(1, "Please confirm your new password"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  })

export type UpdatePasswordInput = z.infer<typeof updatePasswordSchema>
