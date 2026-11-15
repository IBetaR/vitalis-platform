/**
 * @file patients-client.ts
 * @description Client-side Supabase API service for patient creation, updating, and automatic assignment handling.
 */

"use client"

import { createServerClient } from "@/lib/supabase/client"
import type { PatientItem } from "@/lib/types/dashboard"
import type { PatientFormValues } from "@/lib/schemas/patient"

export async function createPatientClient(
  values: PatientFormValues
): Promise<{ success: boolean; error?: string; data?: PatientItem }> {
  const supabase = createServerClient()

  // 1. Get current user session
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) {
    return { success: false, error: "Unauthorized session." }
  }

  // 2. Insert patient record
  const { data: patient, error: patientError } = await supabase
    .from("patients")
    .insert([
      {
        full_name: values.full_name,
        document_type: values.document_type,
        document_number: values.document_number,
        tax_id: values.tax_id || null,
        email: values.email || null,
        phone: values.phone || null,
        address: values.address || null,
        emergency_contact_name: values.emergency_contact_name || null,
        emergency_contact_phone: values.emergency_contact_phone || null,
        emergency_contact_relation: values.emergency_contact_relation || null,
        specialty: values.specialty,
        status: values.status,
      },
    ])
    .select()
    .single()

  if (patientError || !patient) {
    return {
      success: false,
      error: patientError?.message || "Failed to create patient record.",
    }
  }

  // 3. Check user role to determine practitioner assignments
  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_department_head")
    .eq("id", user.id)
    .single()

  const isAdminOrHead =
    profile?.role === "SYSTEM_ADMIN" ||
    profile?.role === "CLINICAL_DIRECTOR" ||
    profile?.is_department_head === true

  let practitionersToAssign: string[] = []

  if (
    isAdminOrHead &&
    values.practitioner_ids &&
    values.practitioner_ids.length > 0
  ) {
    practitionersToAssign = values.practitioner_ids
  } else {
    // Regular specialist auto-assigns themselves
    practitionersToAssign = [user.id]
  }

  // 4. Insert into patient_assignments pivot table
  const assignmentInserts = practitionersToAssign.map((practitionerId) => ({
    patient_id: patient.id,
    practitioner_id: practitionerId,
    specialty: values.specialty,
  }))

  const { error: assignError } = await supabase
    .from("patient_assignments")
    .upsert(assignmentInserts, {
      onConflict: "patient_id,practitioner_id,specialty",
    })

  if (assignError) {
    console.error(
      "Warning: Patient created but assignment failed:",
      assignError.message
    )
  }

  return { success: true, data: patient as PatientItem }
}

export async function updatePatientClient(
  patientId: string,
  values: PatientFormValues
): Promise<{ success: boolean; error?: string; data?: PatientItem }> {
  const supabase = createServerClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) {
    return { success: false, error: "Unauthorized session." }
  }

  const { data: patient, error: patientError } = await supabase
    .from("patients")
    .update({
      full_name: values.full_name,
      document_type: values.document_type,
      document_number: values.document_number,
      tax_id: values.tax_id || null,
      email: values.email || null,
      phone: values.phone || null,
      address: values.address || null,
      date_of_birth: values.date_of_birth || null, // <--- Guardado en BD
      emergency_contact_name: values.emergency_contact_name || null,
      emergency_contact_phone: values.emergency_contact_phone || null,
      emergency_contact_relation: values.emergency_contact_relation || null,
      specialty: values.specialty,
      status: values.status,
      updated_at: new Date().toISOString(),
    })
    .eq("id", patientId)
    .select()
    .single()

  if (patientError || !patient) {
    return {
      success: false,
      error: patientError?.message || "Failed to update patient record.",
    }
  }

  return { success: true, data: patient as PatientItem }
}
