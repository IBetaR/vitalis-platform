/**
 * @file user.ts
 * @description Core RBAC roles, clinical specialties, audit log types,
 * and Zod-inferred DTOs aligned with `public.profiles` and multi-specialty assignments.
 */

import { z } from "zod"
import {
  createClinicalRecordSchema,
  psychologyMetadataSchema,
} from "@/lib/schemas/clinical"
import { createUserSchema } from "@/lib/schemas/auth"

// =========================================================================
// 1. Roles, Specialties, and Audit Actions
// =========================================================================

export const USER_ROLES = [
  "SYSTEM_ADMIN",
  "CLINICAL_DIRECTOR",
  "FINANCE_ADMIN",
  "PSYCHOLOGIST",
  "PHYSICIAN",
  "DENTIST",
  "ORTHODONTIST",
  "ODONTOLOGIST",
  "CLINICAL_ASSISTANT",
  "AUDITOR",
  "CLIENT_VIEWER",
  "PATIENT",
] as const

export type UserRole = (typeof USER_ROLES)[number]

export const CLINICAL_SPECIALTIES = [
  "PSYCHOLOGY",
  "PSYCHIATRY",
  "DENTISTRY",
  "GENERAL_MEDICINE",
  "NEURODEVELOPMENT",
  "PEDIATRICS",
  "ORTHODONTICS",
] as const

export type ClinicalSpecialty = (typeof CLINICAL_SPECIALTIES)[number]

export type AuditAction =
  "SELECT" | "INSERT" | "UPDATE" | "DELETE" | "EXPORT" | "PRINT" | "LOGIN"

// =========================================================================
// 2. Entities and Interfaces
// =========================================================================

export interface ProfileRow {
  id: string
  full_name: string
  email: string
  phone: string | null
  role: UserRole
  is_active: boolean
  created_at: string
  specialty: ClinicalSpecialty | string | null
  is_department_head: boolean | null
}

export interface User {
  id: string
  name: string
  full_name: string
  email: string
  phone?: string | null
  role: UserRole
  specialty?: ClinicalSpecialty | string | null
  specialties?: Array<ClinicalSpecialty | string>
  is_department_head?: boolean
  is_active?: boolean
  isActive?: boolean
  avatarUrl?: string
  createdAt?: string
  created_at?: string
}

export interface UserProfile extends User {
  updatedAt?: string
}

export interface SecurityAuditLog {
  id: string
  actor_id?: string | null
  action_type: AuditAction
  target_table: string
  target_record_id?: string | null
  ip_address?: string | null
  timestamp: string
  metadata?: Record<string, unknown>
}

// =========================================================================
// 3. Types for Input and Output based on Zod Schemas
// =========================================================================

export type CreateUserInput = z.input<typeof createUserSchema>
export type CreateUserOutput = z.output<typeof createUserSchema>

export type ClinicalRecordInput = z.infer<typeof createClinicalRecordSchema>
export type PsychologyReportMetadata = z.infer<typeof psychologyMetadataSchema>
