/**
 * @file practitioner-licenses.ts
 * @description Server actions for managing professional practitioner licenses and credentials.
 */

"use server"

import { createClient } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"

interface CreateLicenseInput {
  practitioner_id: string
  credential_type: string
  credential_code: string
  issuing_body: string
  jurisdiction: string
  scope: string
  issued_date?: string
  expiration_date?: string
  verification_url?: string
  document_url?: string
}

export async function getLicensesByPractitionerServer(practitionerId: string) {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from("practitioner_licenses")
    .select("*")
    .eq("practitioner_id", practitionerId)
    .order("created_at", { ascending: false })

  if (error) {
    console.error("Error fetching practitioner licenses:", error.message)
    return []
  }

  return data || []
}

export async function createPractitionerLicenseAction(
  input: CreateLicenseInput
) {
  const supabase = await createClient()

  // 1. Verify user session and admin/director privileges or self-management
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    throw new Error("Unauthorized: Active session required.")
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", user.id)
    .single()

  if (
    !profile ||
    !profile.is_active ||
    (!["SYSTEM_ADMIN", "CLINICAL_DIRECTOR"].includes(profile.role) &&
      user.id !== input.practitioner_id)
  ) {
    throw new Error(
      "Forbidden: You do not have permissions to manage licenses for this user."
    )
  }

  // 2. Insert the license record
  const { error } = await supabase.from("practitioner_licenses").insert({
    practitioner_id: input.practitioner_id,
    credential_type: input.credential_type,
    credential_code: input.credential_code,
    issuing_body: input.issuing_body,
    jurisdiction: input.jurisdiction,
    scope: input.scope,
    issued_date: input.issued_date || null,
    expiration_date: input.expiration_date || null,
    verification_url: input.verification_url || null,
    document_url: input.document_url || null,
    status: "PENDING_VERIFICATION",
  })

  if (error) {
    console.error("Error creating practitioner license:", error.message)
    throw new Error(`Failed to save credential: ${error.message}`)
  }

  revalidatePath(`/dashboard/users/${input.practitioner_id}`)
  revalidatePath(`/dashboard/team`)

  return { success: true }
}

export async function updatePractitionerLicenseAction(
  licenseId: string,
  practitionerId: string,
  input: Partial<CreateLicenseInput>
) {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    throw new Error("Unauthorized: Active session required.")
  }

  // When updating, we reset the status to "PENDING_VERIFICATION" to ensure re-verification of the updated license.
  const { error } = await supabase
    .from("practitioner_licenses")
    .update({
      ...input,
      status: "PENDING_VERIFICATION",
      updated_at: new Date().toISOString(),
    })
    .eq("id", licenseId)

  if (error) {
    console.error("Error updating practitioner license:", error.message)
    throw new Error(`Failed to update credential: ${error.message}`)
  }

  revalidatePath(`/dashboard/users/${practitionerId}`)
  return { success: true }
}

export async function deletePractitionerLicenseAction(
  licenseId: string,
  practitionerId: string
) {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    throw new Error("Unauthorized: Active session required.")
  }

  const { error } = await supabase
    .from("practitioner_licenses")
    .delete()
    .eq("id", licenseId)

  if (error) {
    console.error("Error deleting license:", error.message)
    throw new Error(`Failed to delete credential: ${error.message}`)
  }

  revalidatePath(`/dashboard/users/${practitionerId}`)
  return { success: true }
}
