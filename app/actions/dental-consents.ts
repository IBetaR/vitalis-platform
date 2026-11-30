/**
 * @file dental-consents.ts
 * @description Server actions for Vitalis Native Two-Party Dental Informed Consents:
 * - `issueDentalConsentAction`: Practitioner issues a locked consent request awaiting patient signature.
 * - `respondToDentalConsentAction`: Authenticated patient (or guardian) signs or declines in Patient Portal.
 * - `revokeDentalConsentAction`: Authenticated patient revokes a previously signed consent (audit-preserved).
 * - `signDentalInformedConsentAction`: In-clinic Chairside Tablet/Kiosk co-signing with full attribution & SHA-256 sealing.
 */

"use server"

import { randomUUID } from "node:crypto"
import { revalidatePath } from "next/cache"
import {
  dispatchDomainEvent,
  resolvePatientPortalUserId,
} from "@/lib/notifications/dispatch"
import {
  issueDentalConsentSchema,
  respondToDentalConsentSchema,
  revokeDentalConsentSchema,
  signInformedConsentSchema,
} from "@/lib/schemas/dental"
import {
  AUDIT_ACTIONS,
  logAuditEvent,
  requireActiveActor,
  requireDomainOperation,
} from "@/lib/auth/server-guard"
import { hasExecutiveClinicalAccess } from "@/lib/auth/permissions"
import {
  buildFinalTwoPartyConsentHash,
  buildPractitionerConsentHash,
  encryptConsentOptionalText,
  encryptConsentRequiredText,
  hydrateDentalConsentRow,
  type DentalConsentTermsContent,
} from "@/lib/security/dental-consent-crypto"
import type { DentalInformedConsent } from "@/lib/types/dental"
import type { DentalActionResult } from "@/app/actions/dental-records"

const DENTAL_CONSENT_ROLES = new Set([
  "DENTIST",
  "ORTHODONTIST",
  "ODONTOLOGIST",
])

const DENTAL_CONSENT_SPECIALTIES = new Set([
  "DENTISTRY",
  "ODONTOLOGY",
  "ORTHODONTICS",
])

async function assertPractitionerConsentAccess(
  patientId: string,
  dentalRecordId: string
): Promise<
  | {
      ok: true
      supabase: Awaited<ReturnType<typeof requireDomainOperation>>["supabase"]
      actor: Awaited<ReturnType<typeof requireDomainOperation>>["actor"]
    }
  | { ok: false; error: string }
> {
  try {
    const auth = await requireDomainOperation("DENTAL_SUITE", "create", {
      ownerPractitionerId: null,
      isAssignedToPatient: true,
      recordSpecialty: "DENTISTRY",
      targetRecordId: dentalRecordId,
      auditDenied: true,
    })

    const roleUpper = String(auth.actor.role ?? "")
      .trim()
      .toUpperCase()
    const specialtyUpper = String(auth.actor.specialty ?? "")
      .trim()
      .toUpperCase()
    const isDentalPractitioner =
      DENTAL_CONSENT_ROLES.has(roleUpper) ||
      DENTAL_CONSENT_SPECIALTIES.has(specialtyUpper)

    if (!hasExecutiveClinicalAccess(auth.actor) && !isDentalPractitioner) {
      const { data: assignment } = await auth.supabase
        .from("patient_assignments")
        .select("id")
        .eq("patient_id", patientId)
        .eq("practitioner_id", auth.actor.id)
        .maybeSingle()

      if (!assignment) {
        await logAuditEvent(
          auth.supabase,
          {
            actionType: AUDIT_ACTIONS.FORBIDDEN_ACCESS,
            targetTable: "dental_informed_consents",
            targetRecordId: dentalRecordId,
            ipAddress: auth.actor.ip_address,
            metadata: {
              deniedOperation: "dental_consent_unassigned_patient",
              domain: "DENTAL_SUITE",
              patientId,
              dentalRecordId,
              actorRole: auth.actor.role,
              actorSpecialty: auth.actor.specialty,
            },
          },
          auth.actor.ip_address
        )

        return {
          ok: false,
          error:
            "Forbidden: You must be assigned to this patient or have dental/executive access to manage informed consents.",
        }
      }
    }

    return { ok: true, supabase: auth.supabase, actor: auth.actor }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unauthorized",
    }
  }
}

function buildTermsFromRow(
  row: DentalInformedConsent
): DentalConsentTermsContent {
  return {
    dentalRecordId: row.dental_record_id,
    patientId: row.patient_id,
    treatmentPlace: row.treatment_place,
    patientName: row.patient_name,
    identificationNumber: row.identification_number,
    medicalStaffName: row.medical_staff_name,
    medicalStaffLicenseCode: row.medical_staff_license_code,
    consentMainContent: row.consent_main_content,
    recommendations: row.recommendations ?? "",
    indications: row.indications ?? "",
    observations: row.observations ?? "",
    stillOnTreatment: row.still_on_treatment,
    treatmentAbandonment: row.treatment_abandonment ?? "",
    consentFinalContent: row.consent_final_content ?? "",
  }
}

/**
 * Step 1 (Two-Party Portal Flow): Practitioner drafts and issues an immutable
 * informed consent request (`status = 'PENDING_PATIENT_SIGNATURE'`) for the
 * patient to review and sign on their own Patient Portal.
 */
export async function issueDentalConsentAction(
  input: unknown
): Promise<DentalActionResult<DentalInformedConsent>> {
  const parsed = issueDentalConsentSchema.safeParse(input)
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues.map((i) => i.message).join("; "),
    }
  }

  const values = parsed.data
  const access = await assertPractitionerConsentAccess(
    values.patientId,
    values.dentalRecordId
  )
  if (!access.ok) {
    return { success: false, error: access.error }
  }

  const { supabase, actor } = access
  const consentId = randomUUID()
  const issuedAt = new Date().toISOString()
  const expiresAt = values.expiresInHours
    ? new Date(Date.now() + values.expiresInHours * 3600 * 1000).toISOString()
    : null

  const terms: DentalConsentTermsContent = {
    dentalRecordId: values.dentalRecordId,
    patientId: values.patientId,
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
  }

  const practitionerSignatureHash = buildPractitionerConsentHash({
    consentId,
    practitionerId: actor.id,
    issuedAt,
    terms,
  })

  const { data, error } = await supabase
    .from("dental_informed_consents")
    .insert({
      id: consentId,
      dental_record_id: values.dentalRecordId,
      patient_id: values.patientId,
      practitioner_id: actor.id,
      treatment_place: values.treatmentPlace,
      patient_name: values.patientName,
      identification_number: encryptConsentRequiredText(
        values.identificationNumber
      ),
      medical_staff_name: values.medicalStaffName,
      medical_staff_license_code: values.medicalStaffLicenseCode,
      consent_main_content: encryptConsentRequiredText(
        values.consentMainContent
      ),
      recommendations: encryptConsentOptionalText(values.recommendations),
      indications: encryptConsentOptionalText(values.indications),
      observations: encryptConsentOptionalText(values.observations),
      still_on_treatment: values.stillOnTreatment,
      treatment_abandonment: encryptConsentOptionalText(
        values.treatmentAbandonment
      ),
      consent_final_content: values.consentFinalContent
        ? encryptConsentRequiredText(values.consentFinalContent)
        : "",
      give_consent: false,
      status: "PENDING_PATIENT_SIGNATURE",
      signature_provider: "NATIVE_VITALIS",
      signer_role: "PATIENT",
      practitioner_signed_at: issuedAt,
      practitioner_signature_hash: practitionerSignatureHash,
      expires_at: expiresAt,
      signed_at: null,
      signature_hash: null,
    })
    .select("*")
    .single()

  if (error || !data) {
    return {
      success: false,
      error: error?.message ?? "Failed to issue informed consent request",
    }
  }

  await logAuditEvent(
    supabase,
    {
      actionType: AUDIT_ACTIONS.ISSUE_CONSENT,
      targetTable: "dental_informed_consents",
      targetRecordId: data.id,
      ipAddress: actor.ip_address,
      metadata: {
        patientId: values.patientId,
        dentalRecordId: values.dentalRecordId,
        practitionerSignatureHash,
        issuedAt,
        expiresAt,
        medicalStaffLicenseCode: values.medicalStaffLicenseCode,
      },
    },
    actor.ip_address
  )

  const issuedPatientUserId = await resolvePatientPortalUserId(
    supabase,
    values.patientId
  )
  await dispatchDomainEvent({
    supabase,
    eventType: "CONSENT_ISSUED",
    recipientUserIds: [issuedPatientUserId],
    actorUserId: actor.id,
    params: {
      practitionerName: values.medicalStaffName,
    },
    actionUrl: "/dashboard#portal-consents",
    referenceTable: "dental_informed_consents",
    referenceId: data.id,
    dedupeKey: `consent:issued:${data.id}`,
  })

  revalidatePath(`/dashboard/patients/${values.patientId}`)
  revalidatePath("/dashboard")
  return {
    success: true,
    data: hydrateDentalConsentRow(data as DentalInformedConsent),
  }
}

/**
 * Step 2 (Patient Portal Approval / Decline): Authenticated PATIENT / CLIENT_VIEWER
 * reviews a pending consent linked to their own patient record and either
 * approves & signs (sealing the canonical two-party SHA-256 hash) or declines.
 */
export async function respondToDentalConsentAction(
  input: unknown
): Promise<DentalActionResult<DentalInformedConsent>> {
  const parsed = respondToDentalConsentSchema.safeParse(input)
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues.map((i) => i.message).join("; "),
    }
  }

  const values = parsed.data
  let supabase: Awaited<ReturnType<typeof requireActiveActor>>["supabase"]
  let actor: Awaited<ReturnType<typeof requireActiveActor>>["actor"]

  try {
    const auth = await requireActiveActor()
    supabase = auth.supabase
    actor = auth.actor
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Unauthorized",
    }
  }

  const normalizedRole = String(actor.role ?? "")
    .trim()
    .toUpperCase()
  if (normalizedRole !== "PATIENT" && normalizedRole !== "CLIENT_VIEWER") {
    await logAuditEvent(
      supabase,
      {
        actionType: AUDIT_ACTIONS.FORBIDDEN_ACCESS,
        targetTable: "dental_informed_consents",
        targetRecordId: values.consentId,
        ipAddress: actor.ip_address,
        metadata: {
          deniedOperation: "patient_respond_consent_invalid_role",
          actorRole: actor.role,
        },
      },
      actor.ip_address
    )
    return {
      success: false,
      error:
        "Forbidden: Only the authenticated patient account can approve or decline consents in the Patient Portal.",
    }
  }

  // Verify the patient owns this consent
  const { data: ownPatient } = await supabase
    .from("patients")
    .select("id, document_number")
    .eq("user_id", actor.id)
    .is("deleted_at", null)
    .maybeSingle()

  if (!ownPatient) {
    return {
      success: false,
      error: "Forbidden: No patient record linked to your account.",
    }
  }

  const { data: rawConsent, error: fetchError } = await supabase
    .from("dental_informed_consents")
    .select("*")
    .eq("id", values.consentId)
    .eq("patient_id", ownPatient.id)
    .maybeSingle()

  if (fetchError || !rawConsent) {
    return {
      success: false,
      error: fetchError?.message ?? "Informed consent not found.",
    }
  }

  const currentStatus =
    (rawConsent as DentalInformedConsent).status ??
    (rawConsent.give_consent ? "SIGNED" : "PENDING_PATIENT_SIGNATURE")

  if (currentStatus !== "PENDING_PATIENT_SIGNATURE") {
    return {
      success: false,
      error: `This consent is already in status ${currentStatus} and cannot be answered again.`,
    }
  }

  if (
    rawConsent.expires_at &&
    Date.parse(String(rawConsent.expires_at)) < Date.now()
  ) {
    await supabase
      .from("dental_informed_consents")
      .update({ status: "EXPIRED" })
      .eq("id", values.consentId)
    return {
      success: false,
      error:
        "This informed consent request has expired. Please ask your practitioner to issue a new one.",
    }
  }

  const hydrated = hydrateDentalConsentRow(rawConsent as DentalInformedConsent)
  const nowIso = new Date().toISOString()

  const { data: consentDentalRecord } = await supabase
    .from("dental_records")
    .select("practitioner_id")
    .eq("id", hydrated.dental_record_id)
    .maybeSingle()
  const consentPractitionerId = consentDentalRecord?.practitioner_id ?? null

  if (values.decision === "DECLINE") {
    const { data: declined, error: declineError } = await supabase
      .from("dental_informed_consents")
      .update({
        status: "DECLINED",
        give_consent: false,
        verification_method: "PORTAL_SESSION",
        patient_signer_user_id: actor.id,
        patient_ip_address: actor.ip_address,
        patient_user_agent: actor.user_agent,
        patient_decision_note: encryptConsentOptionalText(values.decisionNote),
        updated_at: nowIso,
      })
      .eq("id", values.consentId)
      .select("*")
      .single()

    if (declineError || !declined) {
      return {
        success: false,
        error: declineError?.message ?? "Failed to decline informed consent.",
      }
    }

    await logAuditEvent(
      supabase,
      {
        actionType: AUDIT_ACTIONS.DECLINE_CONSENT,
        targetTable: "dental_informed_consents",
        targetRecordId: declined.id,
        ipAddress: actor.ip_address,
        metadata: {
          patientId: ownPatient.id,
          dentalRecordId: hydrated.dental_record_id,
          verificationMethod: "PORTAL_SESSION",
          userAgent: actor.user_agent,
        },
      },
      actor.ip_address
    )

    await dispatchDomainEvent({
      supabase,
      eventType: "CONSENT_DECLINED",
      recipientUserIds: [consentPractitionerId],
      actorUserId: actor.id,
      params: {
        signerName: actor.full_name,
      },
      actionUrl: `/dashboard/patients/${ownPatient.id}`,
      referenceTable: "dental_informed_consents",
      referenceId: declined.id,
      dedupeKey: `consent:declined:${declined.id}`,
    })

    revalidatePath("/dashboard")
    revalidatePath(`/dashboard/patients/${ownPatient.id}`)
    return {
      success: true,
      data: hydrateDentalConsentRow(declined as DentalInformedConsent),
    }
  }

  // Optional document-number check when the patient provides confirmation
  const expectedDoc = (
    hydrated.identification_number ||
    ownPatient.document_number ||
    ""
  )
    .trim()
    .toUpperCase()
  const providedDoc = (values.documentNumberConfirmation ?? "")
    .trim()
    .toUpperCase()
  if (
    values.signerRole === "PATIENT" &&
    expectedDoc &&
    providedDoc &&
    expectedDoc !== providedDoc
  ) {
    return {
      success: false,
      error:
        "Document number confirmation does not match the patient identification on record.",
    }
  }

  const verificationMethod =
    values.signerRole === "LEGAL_GUARDIAN" ? "LEGAL_GUARDIAN" : "PORTAL_SESSION"

  const finalSignatureHash = buildFinalTwoPartyConsentHash({
    consentId: values.consentId,
    signerId: actor.id,
    signedAt: nowIso,
    practitionerId: hydrated.practitioner_id,
    practitionerSignatureHash: hydrated.practitioner_signature_hash ?? null,
    verificationMethod,
    signerRole: values.signerRole,
    patientTypedName: values.typedFullName.trim(),
    guardianName:
      values.signerRole === "LEGAL_GUARDIAN"
        ? (values.guardianName?.trim() ?? null)
        : null,
    guardianIdentificationNumber:
      values.signerRole === "LEGAL_GUARDIAN"
        ? (values.guardianIdentificationNumber?.trim() ?? null)
        : null,
    guardianRelationship:
      values.signerRole === "LEGAL_GUARDIAN"
        ? (values.guardianRelationship?.trim() ?? null)
        : null,
    terms: buildTermsFromRow(hydrated),
  })

  const { data: signedRow, error: signError } = await supabase
    .from("dental_informed_consents")
    .update({
      status: "SIGNED",
      give_consent: true,
      signed_at: nowIso,
      signature_hash: finalSignatureHash,
      verification_method: verificationMethod,
      signer_role: values.signerRole,
      patient_signer_user_id: actor.id,
      patient_typed_name: values.typedFullName.trim(),
      guardian_name:
        values.signerRole === "LEGAL_GUARDIAN"
          ? (values.guardianName?.trim() ?? null)
          : null,
      guardian_identification_number:
        values.signerRole === "LEGAL_GUARDIAN"
          ? encryptConsentOptionalText(values.guardianIdentificationNumber)
          : null,
      guardian_relationship:
        values.signerRole === "LEGAL_GUARDIAN"
          ? (values.guardianRelationship?.trim() ?? null)
          : null,
      patient_ip_address: actor.ip_address,
      patient_user_agent: actor.user_agent,
      patient_decision_note: encryptConsentOptionalText(values.decisionNote),
      updated_at: nowIso,
    })
    .eq("id", values.consentId)
    .select("*")
    .single()

  if (signError || !signedRow) {
    return {
      success: false,
      error: signError?.message ?? "Failed to sign informed consent.",
    }
  }

  await logAuditEvent(
    supabase,
    {
      actionType: AUDIT_ACTIONS.PATIENT_SIGN_CONSENT,
      targetTable: "dental_informed_consents",
      targetRecordId: signedRow.id,
      ipAddress: actor.ip_address,
      metadata: {
        patientId: ownPatient.id,
        dentalRecordId: hydrated.dental_record_id,
        signerRole: values.signerRole,
        verificationMethod,
        signedAt: nowIso,
        signatureHash: finalSignatureHash,
        userAgent: actor.user_agent,
      },
    },
    actor.ip_address
  )

  await dispatchDomainEvent({
    supabase,
    eventType: "CONSENT_SIGNED",
    recipientUserIds: [consentPractitionerId],
    actorUserId: actor.id,
    params: {
      signerName: values.typedFullName.trim() || actor.full_name,
      verificationMethod,
    },
    actionUrl: `/dashboard/patients/${ownPatient.id}`,
    referenceTable: "dental_informed_consents",
    referenceId: signedRow.id,
    dedupeKey: `consent:signed:${signedRow.id}`,
  })

  revalidatePath("/dashboard")
  revalidatePath(`/dashboard/patients/${ownPatient.id}`)
  return {
    success: true,
    data: hydrateDentalConsentRow(signedRow as DentalInformedConsent),
  }
}

/**
 * Right to Withdraw Consent: Authenticated PATIENT / CLIENT_VIEWER revokes a
 * previously signed consent while preserving the original signature evidence.
 */
export async function revokeDentalConsentAction(
  input: unknown
): Promise<DentalActionResult<DentalInformedConsent>> {
  const parsed = revokeDentalConsentSchema.safeParse(input)
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues.map((i) => i.message).join("; "),
    }
  }

  const values = parsed.data
  let supabase: Awaited<ReturnType<typeof requireActiveActor>>["supabase"]
  let actor: Awaited<ReturnType<typeof requireActiveActor>>["actor"]

  try {
    const auth = await requireActiveActor()
    supabase = auth.supabase
    actor = auth.actor
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Unauthorized",
    }
  }

  const { data: ownPatient } = await supabase
    .from("patients")
    .select("id")
    .eq("user_id", actor.id)
    .is("deleted_at", null)
    .maybeSingle()

  if (!ownPatient) {
    return {
      success: false,
      error: "Forbidden: No patient record linked to your account.",
    }
  }

  const { data: existing, error: fetchError } = await supabase
    .from("dental_informed_consents")
    .select("*")
    .eq("id", values.consentId)
    .eq("patient_id", ownPatient.id)
    .maybeSingle()

  if (fetchError || !existing) {
    return {
      success: false,
      error: fetchError?.message ?? "Informed consent not found.",
    }
  }

  const currentStatus =
    (existing as DentalInformedConsent).status ??
    (existing.give_consent ? "SIGNED" : "PENDING_PATIENT_SIGNATURE")

  if (currentStatus !== "SIGNED") {
    return {
      success: false,
      error: "Only a signed informed consent can be revoked.",
    }
  }

  const nowIso = new Date().toISOString()
  const { data: revoked, error: revokeError } = await supabase
    .from("dental_informed_consents")
    .update({
      status: "REVOKED",
      revoked_at: nowIso,
      revocation_reason: encryptConsentOptionalText(values.reason),
      updated_at: nowIso,
    })
    .eq("id", values.consentId)
    .select("*")
    .single()

  if (revokeError || !revoked) {
    return {
      success: false,
      error: revokeError?.message ?? "Failed to revoke informed consent.",
    }
  }

  await logAuditEvent(
    supabase,
    {
      actionType: AUDIT_ACTIONS.REVOKE_CONSENT,
      targetTable: "dental_informed_consents",
      targetRecordId: revoked.id,
      ipAddress: actor.ip_address,
      metadata: {
        patientId: ownPatient.id,
        dentalRecordId: existing.dental_record_id,
        revokedAt: nowIso,
        userAgent: actor.user_agent,
      },
    },
    actor.ip_address
  )

  await dispatchDomainEvent({
    supabase,
    eventType: "CONSENT_REVOKED",
    recipientUserIds: [existing.practitioner_signer_id ?? null],
    actorUserId: actor.id,
    params: {
      signerName: actor.full_name,
    },
    actionUrl: `/dashboard/patients/${ownPatient.id}`,
    referenceTable: "dental_informed_consents",
    referenceId: revoked.id,
    dedupeKey: `consent:revoked:${revoked.id}`,
  })

  revalidatePath("/dashboard")
  revalidatePath(`/dashboard/patients/${ownPatient.id}`)
  return {
    success: true,
    data: hydrateDentalConsentRow(revoked as DentalInformedConsent),
  }
}

/**
 * In-Clinic Chairside Tablet/Kiosk Co-Signing (also backwards-compatible with
 * direct consent creation): Issues the practitioner hash and, when the patient
 * or guardian confirms consent on the clinic device (`giveConsent = true`),
 * seals the two-party canonical SHA-256 hash immediately.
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
  const access = await assertPractitionerConsentAccess(
    values.patientId,
    values.dentalRecordId
  )
  if (!access.ok) {
    return { success: false, error: access.error }
  }

  const { supabase, actor } = access
  const consentId = randomUUID()
  const nowIso = new Date().toISOString()
  const signedAt = values.giveConsent ? nowIso : null

  const terms: DentalConsentTermsContent = {
    dentalRecordId: values.dentalRecordId,
    patientId: values.patientId,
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
  }

  const practitionerSignatureHash = buildPractitionerConsentHash({
    consentId,
    practitionerId: actor.id,
    issuedAt: nowIso,
    terms,
  })

  const typedName =
    values.patientTypedName?.trim() ||
    (values.signerRole === "LEGAL_GUARDIAN"
      ? values.guardianName?.trim() || values.patientName
      : values.patientName)

  const verificationMethod = values.giveConsent
    ? values.signerRole === "LEGAL_GUARDIAN"
      ? "LEGAL_GUARDIAN"
      : values.verificationMethod
    : null

  const signatureHash =
    values.giveConsent && signedAt && verificationMethod
      ? buildFinalTwoPartyConsentHash({
          consentId,
          signerId: actor.id,
          signedAt,
          practitionerId: actor.id,
          practitionerSignatureHash,
          verificationMethod,
          signerRole: values.signerRole,
          patientTypedName: typedName,
          guardianName:
            values.signerRole === "LEGAL_GUARDIAN"
              ? (values.guardianName?.trim() ?? null)
              : null,
          guardianIdentificationNumber:
            values.signerRole === "LEGAL_GUARDIAN"
              ? (values.guardianIdentificationNumber?.trim() ?? null)
              : null,
          guardianRelationship:
            values.signerRole === "LEGAL_GUARDIAN"
              ? (values.guardianRelationship?.trim() ?? null)
              : null,
          terms,
        })
      : null

  const { data, error } = await supabase
    .from("dental_informed_consents")
    .insert({
      id: consentId,
      dental_record_id: values.dentalRecordId,
      patient_id: values.patientId,
      practitioner_id: actor.id,
      treatment_place: values.treatmentPlace,
      patient_name: values.patientName,
      identification_number: encryptConsentRequiredText(
        values.identificationNumber
      ),
      medical_staff_name: values.medicalStaffName,
      medical_staff_license_code: values.medicalStaffLicenseCode,
      consent_main_content: encryptConsentRequiredText(
        values.consentMainContent
      ),
      recommendations: encryptConsentOptionalText(values.recommendations),
      indications: encryptConsentOptionalText(values.indications),
      observations: encryptConsentOptionalText(values.observations),
      still_on_treatment: values.stillOnTreatment,
      treatment_abandonment: encryptConsentOptionalText(
        values.treatmentAbandonment
      ),
      consent_final_content: values.consentFinalContent
        ? encryptConsentRequiredText(values.consentFinalContent)
        : "",
      give_consent: values.giveConsent,
      status: values.giveConsent ? "SIGNED" : "PENDING_PATIENT_SIGNATURE",
      signature_provider: "NATIVE_VITALIS",
      verification_method: verificationMethod,
      signer_role: values.signerRole,
      practitioner_signed_at: nowIso,
      practitioner_signature_hash: practitionerSignatureHash,
      patient_typed_name: values.giveConsent ? typedName : null,
      guardian_name:
        values.giveConsent && values.signerRole === "LEGAL_GUARDIAN"
          ? (values.guardianName?.trim() ?? null)
          : null,
      guardian_identification_number:
        values.giveConsent && values.signerRole === "LEGAL_GUARDIAN"
          ? encryptConsentOptionalText(values.guardianIdentificationNumber)
          : null,
      guardian_relationship:
        values.giveConsent && values.signerRole === "LEGAL_GUARDIAN"
          ? (values.guardianRelationship?.trim() ?? null)
          : null,
      patient_ip_address: values.giveConsent ? actor.ip_address : null,
      patient_user_agent: values.giveConsent ? actor.user_agent : null,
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
      actionType: values.giveConsent
        ? AUDIT_ACTIONS.SIGN_CONSENT
        : AUDIT_ACTIONS.ISSUE_CONSENT,
      targetTable: "dental_informed_consents",
      targetRecordId: data.id,
      ipAddress: actor.ip_address,
      metadata: {
        patientId: values.patientId,
        dentalRecordId: values.dentalRecordId,
        giveConsent: values.giveConsent,
        verificationMethod,
        signerRole: values.signerRole,
        signedAt,
        signatureHash,
        practitionerSignatureHash,
        medicalStaffLicenseCode: values.medicalStaffLicenseCode,
      },
    },
    actor.ip_address
  )

  revalidatePath(`/dashboard/patients/${values.patientId}`)
  revalidatePath("/dashboard")
  return {
    success: true,
    data: hydrateDentalConsentRow(data as DentalInformedConsent),
  }
}
