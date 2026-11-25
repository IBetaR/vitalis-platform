/**
 * @file dental-consent-crypto.ts
 * @description Server-only encryption/hydration and canonical two-party SHA-256
 * signature payload builders for `dental_informed_consents`.
 */

import "server-only"
import { generateDocumentSignatureHash } from "@/lib/security/document-signature"
import {
  decryptClinicalData,
  decryptNullableClinicalData,
  encryptClinicalData,
  encryptNullableClinicalData,
} from "@/lib/security/encryption"
import type {
  DentalConsentSignerRole,
  DentalConsentVerificationMethod,
  DentalInformedConsent,
} from "@/lib/types/dental"

export function encryptConsentOptionalText(
  value: string | null | undefined
): string | null {
  return encryptNullableClinicalData(value)
}

export function encryptConsentRequiredText(value: string): string {
  return encryptClinicalData(value)
}

/**
 * Decrypts all AES-256-GCM encrypted fields on a `dental_informed_consents` row
 * before returning it to Client Components or computing verification hashes.
 */
export function hydrateDentalConsentRow(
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
    guardian_identification_number:
      decryptNullableClinicalData(row.guardian_identification_number) ?? null,
    patient_decision_note:
      decryptNullableClinicalData(row.patient_decision_note) ?? null,
    revocation_reason:
      decryptNullableClinicalData(row.revocation_reason) ?? null,
  }
}

export interface DentalConsentTermsContent {
  dentalRecordId: string
  patientId: string
  treatmentPlace: string
  patientName: string
  identificationNumber: string
  medicalStaffName: string
  medicalStaffLicenseCode: string
  consentMainContent: string
  recommendations: string
  indications: string
  observations: string
  stillOnTreatment: boolean
  treatmentAbandonment: string
  consentFinalContent: string
}

/**
 * Computes the practitioner's issuance hash locking the clinical terms before
 * the patient reviews and approves the consent.
 */
export function buildPractitionerConsentHash(params: {
  consentId: string
  practitionerId: string
  issuedAt: string
  terms: DentalConsentTermsContent
}): string {
  return generateDocumentSignatureHash({
    documentId: params.consentId,
    documentType: "DENTAL_INFORMED_CONSENT",
    signerId: params.practitionerId,
    signedAt: params.issuedAt,
    content: {
      stage: "PRACTITIONER_ISSUANCE",
      ...params.terms,
    },
  })
}

/**
 * Computes the final two-party canonical SHA-256 seal binding the frozen
 * practitioner terms + practitioner hash + patient/guardian attestation.
 */
export function buildFinalTwoPartyConsentHash(params: {
  consentId: string
  signerId: string
  signedAt: string
  practitionerId: string
  practitionerSignatureHash: string | null
  verificationMethod: DentalConsentVerificationMethod
  signerRole: DentalConsentSignerRole
  patientTypedName: string
  guardianName?: string | null
  guardianIdentificationNumber?: string | null
  guardianRelationship?: string | null
  terms: DentalConsentTermsContent
}): string {
  return generateDocumentSignatureHash({
    documentId: params.consentId,
    documentType: "DENTAL_INFORMED_CONSENT",
    signerId: params.signerId,
    signedAt: params.signedAt,
    content: {
      stage: "TWO_PARTY_SEAL",
      practitionerId: params.practitionerId,
      practitionerSignatureHash: params.practitionerSignatureHash,
      verificationMethod: params.verificationMethod,
      signerRole: params.signerRole,
      patientTypedName: params.patientTypedName,
      guardianName: params.guardianName ?? null,
      guardianIdentificationNumber: params.guardianIdentificationNumber ?? null,
      guardianRelationship: params.guardianRelationship ?? null,
      giveConsent: true,
      ...params.terms,
    },
  })
}
