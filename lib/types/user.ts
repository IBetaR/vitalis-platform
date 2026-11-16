import { z } from "zod"
import { createClinicalRecordSchema, psychologyMetadataSchema } from "@/lib/schemas/clinical"
import { createUserSchema } from "@/lib/schemas/auth"

// =========================================================================
// 1. Roles, Specialties, and Audit Actions
// =========================================================================
export type UserRole = 
  | "SYSTEM_ADMIN"
  | "CLINICAL_DIRECTOR"
  | "PSYCHOLOGIST"
  | "CLINICAL_ASSISTANT"
  | "AUDITOR"
  | "CLIENT_VIEWER"

export type AuditAction = "SELECT" | "INSERT" | "UPDATE" | "DELETE" | "EXPORT"

// =========================================================================
// 2. Entities and Interfaces
// =========================================================================

export interface User {
  id: string
  name: string
  email: string
  role: UserRole
  avatarUrl?: string
  createdAt: string
}

// Interface for user profile, extending the base User interface
export interface UserProfile extends User {
  phone?: string
  isActive?: boolean
  updatedAt?: string
}

export interface SecurityAuditLog {
  id: string
  actor_id?: string
  action_type: AuditAction
  target_table: string
  target_record_id?: string
  ip_address?: string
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