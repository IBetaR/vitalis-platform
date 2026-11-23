/**
 * @file dental-consents.ts
 * @description Server actions for creating and signing dental informed consents
 * with deterministic SHA-256 integrity hashing, RBAC/specialty guards, and AES-256-GCM encryption.
 */

"use server"

import { createHash } from "node:crypto"
import { revalidatePath } from "next/cache"
import { signInformedConsentSchema } from "@/lib/schemas/dental"
import {
  AUDIT_ACTIONS,
  logAuditEvent,
  requireDomainOperation,
} from "@/lib/auth/server-guard"
import { hasExecutiveClinicalAccess } from "@/lib/auth/permissions"
import {
  decryptClinicalData,
  decryptNullableClinicalData,
  encryptClinicalData,
} from "@/lib/security/encryption"
import type { DentalInformedConsent } from "@/lib/types/dental"
import type { DentalActionResult } from "@/app/actions/dental-records"

function encryptOptionalConsentField(
  value: string | null | undefined
): string | null {
  if (!value) return null
  return encryptClinicalData(value)
}

function hydrateConsentForReturn(
  row: DentalInformedConsent
): DentalInformedConsent {
  return {
    ...row,
    identification_number: decryptClinicalData(row.identification_number),
    consent_main_content: decryptClinicalData(row.consent_main_content),
    recommendations: decryptNullableClinicalData(row.recommendations) ?? null,
    indications: decryptNullableClinicalData(row.indications) ?? null,
    observations: decryptNullableClinicalData(row.observations) ?? null,
    treatment_abandonment:
      decryptNullableClinicalData(row.treatment_abandonment) ?? null,
    consent_final_content: decryptClinicalData(row.consent_final_content),
  }
}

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

  const values = parsed.data

  let supabase: Awaited<ReturnType<typeof requireDomainOperation>>["supabase"]
  let actor: Awaited<ReturnType<typeof requireDomainOperation>>["actor"]

  try {
    const auth = await requireDomainOperation("DENTAL_SUITE", "create", {
      ownerPractitionerId: null,
      isAssignedToPatient: true,
      recordSpecialty: "DENTISTRY",
      targetRecordId: values.dentalRecordId,
      auditDenied: true,
    })
    supabase = auth.supabase
    actor = auth.actor

    if (!hasExecutiveClinicalAccess(actor)) {
      const { data: assignment } = await supabase
        .from("patient_assignments")
        .select("id")
        .eq("patient_id", values.patientId)
        .eq("practitioner_id", actor.id)
        .maybeSingle()

      if (!assignment) {
        await logAuditEvent(
          supabase,
          {
            actionType: AUDIT_ACTIONS.FORBIDDEN_ACCESS,
            targetTable: "dental_informed_consents",
            targetRecordId: values.dentalRecordId,
            ipAddress: actor.ip_address,
            metadata: {
              deniedOperation: "sign_informed_consent_unassigned_patient",
              domain: "DENTAL_SUITE",
              patientId: values.patientId,
              dentalRecordId: values.dentalRecordId,
              actorRole: actor.role,
              actorSpecialty: actor.specialty,
            },
          },
          actor.ip_address
        )

        return {
          success: false,
          error:
            "Forbidden: You must be assigned to this patient or have dental/executive access to sign informed consents.",
        }
      }
    }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Unauthorized",
    }
  }

  const signedAt = values.giveConsent ? new Date().toISOString() : null

  // Compute SHA-256 over plain-text canonical payload before encrypting fields at rest
  const canonicalPayload = JSON.stringify({
    dentalRecordId: values.dentalRecordId,
    patientId: values.patientId,
    practitionerId: actor.id,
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
      practitioner_id: actor.id,
      treatment_place: values.treatmentPlace,
      patient_name: values.patientName,
      identification_number: encryptClinicalData(values.identificationNumber),
      medical_staff_name: values.medicalStaffName,
      medical_staff_license_code: values.medicalStaffLicenseCode,
      consent_main_content: encryptClinicalData(values.consentMainContent),
      recommendations: encryptOptionalConsentField(values.recommendations),
      indications: encryptOptionalConsentField(values.indications),
      observations: encryptOptionalConsentField(values.observations),
      still_on_treatment: values.stillOnTreatment,
      treatment_abandonment: encryptOptionalConsentField(
        values.treatmentAbandonment
      ),
      consent_final_content: values.consentFinalContent
        ? encryptClinicalData(values.consentFinalContent)
        : "",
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

  await logAuditEvent(
    supabase,
    {
      actionType: AUDIT_ACTIONS.SIGN_CONSENT,
      targetTable: "dental_informed_consents",
      targetRecordId: data.id,
      ipAddress: actor.ip_address,
      metadata: {
        patientId: values.patientId,
        dentalRecordId: values.dentalRecordId,
        giveConsent: values.giveConsent,
        signedAt,
        signatureHash,
        medicalStaffLicenseCode: values.medicalStaffLicenseCode,
      },
    },
    actor.ip_address
  )

  revalidatePath(`/dashboard/patients/${values.patientId}`)
  return {
    success: true,
    data: hydrateConsentForReturn(data as DentalInformedConsent),
  }
}
