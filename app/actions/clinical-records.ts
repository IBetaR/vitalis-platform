/**
 * @file clinical-records.ts
 * @description Server actions for securely creating and updating clinical records with AES-256-GCM encryption and RBAC enforcement.
 */

"use server"

import { createClient } from "@/lib/supabase/server"
import { encryptClinicalData } from "@/lib/security/encryption"
import { revalidatePath } from "next/cache"

interface UpsertClinicalRecordInput {
  record_id?: string
  patient_id: string
  specialty: string
  session_number?: number
  diagnosis: string
  clinical_notes: string
  metadata?: Record<string, unknown>
}

export async function upsertClinicalRecordAction(
  input: UpsertClinicalRecordInput
) {
  const supabase = await createClient()

  // 1. Verify user authentication and active session
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    throw new Error("Unauthorized: Active session required.")
  }

  // 2. Validate authorized clinical roles
  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", user.id)
    .single()

  if (
    !profile ||
    !profile.is_active ||
    !["SYSTEM_ADMIN", "CLINICAL_DIRECTOR", "PSYCHOLOGIST"].includes(
      profile.role
    )
  ) {
    throw new Error(
      "Forbidden: You do not have permissions to manage clinical records."
    )
  }

  // 3. Encrypt sensitive health data (AES-256-GCM)
  const encryptedDiagnosis = encryptClinicalData(input.diagnosis)
  const encryptedNotes = encryptClinicalData(input.clinical_notes)

  if (input.record_id) {
    // --- UPDATE EXISTING RECORD ---
    const { error } = await supabase
      .from("clinical_records")
      .update({
        session_number: input.session_number || 1,
        diagnosis_summary: encryptedDiagnosis,
        diagnosis: encryptedDiagnosis,
        clinical_notes: encryptedNotes,
        metadata: input.metadata || {},
        updated_at: new Date().toISOString(),
      })
      .eq("id", input.record_id)

    if (error) {
      console.error("Error updating clinical record:", error.message)
      throw new Error(`Failed to update clinical record: ${error.message}`)
    }
  } else {
    // --- INSERT NEW RECORD ---
    const { error } = await supabase.from("clinical_records").insert({
      patient_id: input.patient_id,
      practitioner_id: user.id,
      specialty: input.specialty,
      session_number: input.session_number || 1,
      diagnosis_summary: encryptedDiagnosis,
      diagnosis: encryptedDiagnosis,
      clinical_notes: encryptedNotes,
      metadata: input.metadata || {},
      status: "COMPLETED",
      date: new Date().toISOString().split("T")[0],
    })

    if (error) {
      console.error("Error creating clinical record:", error.message)
      throw new Error(`Failed to save clinical record: ${error.message}`)
    }
  }

  revalidatePath(`/dashboard/patients/${input.patient_id}`)
  if (input.record_id) {
    revalidatePath(`/dashboard/records/${input.record_id}`)
  }

  return { success: true }
}
