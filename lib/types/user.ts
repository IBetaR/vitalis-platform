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

export type Specialty = 
  | "PSYCHOLOGY"
  | "PSYCHIATRY"
  | "DENTISTRY"
  | "GENERAL_MEDICINE"
  | "NEURODEVELOPMENT"
  | "PEDIATRICS"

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

export interface PractitionerSpecialty {
  id: string
  practitioner_id: string
  specialty: Specialty
  license_number?: string
  created_at: string
}

export interface ClinicalRecord {
  id: string
  patient_id: string
  practitioner_id?: string
  specialty: Specialty
  session_number: number
  diagnosis_summary: string
  clinical_notes: string
  custom_metadata: Record<string, unknown>
  created_at: string
  updated_at: string
}

export interface FinancialLedger {
  id: string
  owner_id: string
  balance_amount: number
  currency: string
  encrypted_metadata?: string
  created_at: string
  updated_at: string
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