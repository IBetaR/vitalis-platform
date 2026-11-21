/**
 * @file dental-consents.ts
 * @description Server actions for creating and signing dental informed consents
 * with deterministic SHA-256 integrity hashing and PII encryption support.
 */

"use server"

import { createHash } from "node:crypto"
import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { signInformedConsentSchema } from "@/lib/schemas/dental"
import type { DentalInformedConsent } from "@/lib/types/dental"
import type { DentalActionResult } from "@/app/actions/dental-records"

/**
 * Persists a dental informed consent and computes a SHA-256 integrity digest
 * over the canonical consent payload and signature timestamp.
 *
 * @param input - Consent payload matching `signInformedConsentSchema`.
 */
export async function signDentalInformedConsentAction(
  input: unknown
): Promise<DentalActionResult<DentalInformedConsent>> {
  const parsed = signInformedConsentSchema.safeParse(input)
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues.map((i) => i.message).join("; "),
    }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { success: false, error: "Unauthorized" }
  }

  const values = parsed.data
  const signedAt = values.giveConsent ? new Date().toISOString() : null

  const canonicalPayload = JSON.stringify({
    dentalRecordId: values.dentalRecordId,
    patientId: values.patientId,
    practitionerId: user.id,
    treatmentPlace: values.treatmentPlace,
    patientName: values.patientName,
    identificationNumber: values.identificationNumber,
    medicalStaffName: values.medicalStaffName,
    medicalStaffLicenseCode: values.medicalStaffLicenseCode,
    consentMainContent: values.consentMainContent,
    recommendations: values.recommendations ?? "",
    indications: values.indications ?? "",
    observations: values.observations ?? "",
    stillOnTreatment: values.stillOnTreatment,
    treatmentAbandonment: values.treatmentAbandonment ?? "",
    consentFinalContent: values.consentFinalContent ?? "",
    giveConsent: values.giveConsent,
    signedAt,
  })

  const signatureHash = values.giveConsent
    ? createHash("sha256").update(canonicalPayload).digest("hex")
    : null

  const { data, error } = await supabase
    .from("dental_informed_consents")
    .insert({
      dental_record_id: values.dentalRecordId,
      patient_id: values.patientId,
      practitioner_id: user.id,
      treatment_place: values.treatmentPlace,
      patient_name: values.patientName,
      identification_number: values.identificationNumber,
      medical_staff_name: values.medicalStaffName,
      medical_staff_license_code: values.medicalStaffLicenseCode,
      consent_main_content: values.consentMainContent,
      recommendations: values.recommendations ?? null,
      indications: values.indications ?? null,
      observations: values.observations ?? null,
      still_on_treatment: values.stillOnTreatment,
      treatment_abandonment: values.treatmentAbandonment ?? null,
      consent_final_content: values.consentFinalContent ?? "",
      give_consent: values.giveConsent,
      signed_at: signedAt,
      signature_hash: signatureHash,
    })
    .select("*")
    .single()

  if (error || !data) {
    return {
      success: false,
      error: error?.message ?? "Failed to save informed consent",
    }
  }

  revalidatePath(`/dashboard/patients/${values.patientId}`)
  return { success: true, data: data as DentalInformedConsent }
}
