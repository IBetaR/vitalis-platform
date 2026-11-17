/**
 * @file clinical-records.ts
 * @description Server actions for securely creating and updating clinical records with AES-256-GCM encryption, RBAC enforcement, and ledger synchronization.
 */

"use server"

import { createClient } from "@/lib/supabase/server"
import { encryptClinicalData } from "@/lib/security/encryption"
import { revalidatePath } from "next/cache"

interface UpsertClinicalRecordInput {
  record_id?: string
  patient_id: string
  specialty: string
  service_type?: string
  session_number?: number
  price?: number
  is_paid?: boolean
  partner_id?: string | null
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

  const serviceType = input.service_type || "THERAPIES"
  const price = input.price || 0.0
  const isPaid = Boolean(input.is_paid)
  const partnerId = input.partner_id || null
  const isCorporate = Boolean(partnerId)

  let targetRecordId = input.record_id

  if (targetRecordId) {
    // --- UPDATE EXISTING RECORD ---
    const { error } = await supabase
      .from("clinical_records")
      .update({
        specialty: input.specialty,
        service_type: serviceType,
        session_number: input.session_number || 1,
        diagnosis_summary: encryptedDiagnosis,
        diagnosis: encryptedDiagnosis,
        clinical_notes: encryptedNotes,
        price: price,
        is_paid: isPaid,
        partner_id: partnerId,
        metadata: input.metadata || {},
        updated_at: new Date().toISOString(),
      })
      .eq("id", targetRecordId)

    if (error) {
      console.error("Error updating clinical record:", error.message)
      throw new Error(`Failed to update clinical record: ${error.message}`)
    }
  } else {
    // --- INSERT NEW RECORD ---
    const { data: newRecord, error } = await supabase
      .from("clinical_records")
      .insert({
        patient_id: input.patient_id,
        practitioner_id: user.id,
        specialty: input.specialty,
        service_type: serviceType,
        session_number: input.session_number || 1,
        diagnosis_summary: encryptedDiagnosis,
        diagnosis: encryptedDiagnosis,
        clinical_notes: encryptedNotes,
        price: price,
        is_paid: isPaid,
        partner_id: partnerId,
        metadata: input.metadata || {},
        status: "COMPLETED",
        date: new Date().toISOString().split("T")[0],
      })
      .select("id")
      .single()

    if (error || !newRecord) {
      console.error("Error creating clinical record:", error?.message)
      throw new Error(`Failed to save clinical record: ${error?.message}`)
    }

    targetRecordId = newRecord.id
  }

  // 4. Synchronize with Financial Transactions Ledger (Idempotent Upsert)
  if (targetRecordId && price > 0) {
    const paymentStatus = isPaid ? "PAID" : "PENDING"
    const paidAt = isPaid ? new Date().toISOString() : null

    const { error: txError } = await supabase
      .from("financial_transactions")
      .upsert(
        {
          practitioner_id: user.id,
          service_type: serviceType,
          reference_id: targetRecordId, // Idempotency key linked to clinical record UUID
          amount: price,
          status: "CONFIRMED",
          payment_status: paymentStatus,
          payment_method: isCorporate ? "CORPORATE_AGREEMENT" : "CASH",
          is_corporate_billing: isCorporate,
          billed_to_partner_id: partnerId,
          paid_at: paidAt,
        },
        { onConflict: "reference_id" }
      )

    if (txError) {
      console.error(
        "Warning: Clinical record saved but ledger sync failed:",
        txError.message
      )
    }
  }

  revalidatePath(`/dashboard/patients/${input.patient_id}`)
  if (input.record_id) {
    revalidatePath(`/dashboard/records/${input.record_id}`)
  }

  return { success: true }
}
