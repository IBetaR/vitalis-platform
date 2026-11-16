/**
 * @file licenses-client.ts
 * @description Client-side Supabase API service for querying and managing practitioner licenses with strict RBAC.
 */

import { createServerClient } from "@/lib/supabase/client"
import type { PractitionerLicense } from "@/lib/types/practitioner"
import type { PractitionerLicenseFormValues } from "@/lib/schemas/license"

export async function getPractitionerLicenses(
  practitionerId: string
): Promise<PractitionerLicense[]> {
  const supabase = createServerClient()

  const { data, error } = await supabase
    .from("practitioner_licenses")
    .select("*")
    .eq("practitioner_id", practitionerId)
    .order("created_at", { ascending: false })

  if (error || !data) return []

  return data as PractitionerLicense[]
}

export async function createPractitionerLicense(
  practitionerId: string,
  values: PractitionerLicenseFormValues
): Promise<{ success: boolean; error?: string; data?: PractitionerLicense }> {
  const supabase = createServerClient()

  // By default, new submissions start as PENDING_VERIFICATION unless overridden by admin/compliance
  const { data, error } = await supabase
    .from("practitioner_licenses")
    .insert([
      {
        practitioner_id: practitionerId,
        credential_type: values.credential_type,
        credential_code: values.credential_code,
        issuing_body: values.issuing_body,
        jurisdiction: values.jurisdiction,
        scope: values.scope,
        issued_date: values.issued_date || null,
        expiration_date: values.expiration_date || null,
        status: values.status || "PENDING_VERIFICATION",
        verification_url: values.verification_url || null,
        document_url: values.document_url || null,
      },
    ])
    .select()
    .single()

  if (error) {
    return { success: false, error: error.message }
  }

  return { success: true, data: data as PractitionerLicense }
}

export async function updatePractitionerLicenseStatus(
  licenseId: string,
  status: "PENDING_VERIFICATION" | "VERIFIED" | "REJECTED" | "EXPIRED"
): Promise<{ success: boolean; error?: string }> {
  const supabase = createServerClient()

  // 1. Verify user session and administrative/compliance role
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) {
    return { success: false, error: "Unauthorized session." }
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single()

  if (profileError || !profile) {
    return { success: false, error: "Unable to verify user permissions." }
  }

  const allowedRoles = [
    "SYSTEM_ADMIN",
    "CLINICAL_DIRECTOR",
    "COMPLIANCE_OFFICER",
    "ADMIN",
  ]
  if (!allowedRoles.includes(profile.role)) {
    return {
      success: false,
      error:
        "Forbidden: Only administrators and compliance staff can update license verification status.",
    }
  }

  // 2. Proceed with secure status update
  const { error } = await supabase
    .from("practitioner_licenses")
    .update({
      status,
      verified_at: status === "VERIFIED" ? new Date().toISOString() : null,
      verified_by: user.id,
    })
    .eq("id", licenseId)

  if (error) {
    return { success: false, error: error.message }
  }

  return { success: true }
}
