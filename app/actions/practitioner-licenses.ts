/**
 * @file practitioner-licenses.ts
 * @description Server actions for managing professional practitioner licenses and credentials
 * (including dental, orthodontic, medical, and psychology licenses) with RBAC checks
 * and external registry verification readiness.
 */

"use server"

import { revalidatePath } from "next/cache"
import { getTranslations } from "next-intl/server"
import { dispatchDomainEvent } from "@/lib/notifications/dispatch"
import {
  AUDIT_ACTIONS,
  isSystemAdminActor,
  logAuditEvent,
  requireActiveActor,
} from "@/lib/auth/server-guard"
import {
  hasExecutiveClinicalAccess,
  resolveCrudScope,
} from "@/lib/auth/permissions"
import type {
  ExternalVerificationStatus,
  LicenseStatus,
  PractitionerLicense,
} from "@/lib/types/practitioner"

export interface CreateLicenseInput {
  practitioner_id: string
  country_code?: string
  credential_type: string
  credential_code: string
  issuing_body: string
  jurisdiction: string
  scope: string
  status?: LicenseStatus
  issued_date?: string | null
  expiration_date?: string | null
  verification_url?: string | null
  document_url?: string | null
  external_verification_source?: string | null
  external_verification_ref?: string | null
  external_verification_status?: ExternalVerificationStatus
}

function normalizeOptionalText(value?: string | null): string | null {
  const trimmed = (value ?? "").trim()
  return trimmed.length > 0 ? trimmed : null
}

function normalizeCountryCode(value?: string | null): string {
  const cleaned = (value ?? "VE").trim().toUpperCase()
  return cleaned.length === 2 ? cleaned : "VE"
}

async function authorizeLicenseOperation(
  targetPractitionerId: string,
  operation: "view" | "create" | "update" | "delete",
  targetRecordId?: string | null
) {
  const t = await getTranslations("PractitionerLicenses")
  const { supabase, actor } = await requireActiveActor()
  const isExecutive = hasExecutiveClinicalAccess(actor)
  const isAdmin = isSystemAdminActor(actor)
  const scope = resolveCrudScope(actor, "LICENSES", {
    ownerPractitionerId: targetPractitionerId,
  })

  const allowed =
    (operation === "view" && (scope.canView || isExecutive)) ||
    (operation === "create" && (scope.canCreate || isExecutive)) ||
    (operation === "update" && (scope.canUpdate || isExecutive)) ||
    (operation === "delete" && scope.canDelete && isAdmin)

  if (!allowed) {
    await logAuditEvent(
      supabase,
      {
        actionType: AUDIT_ACTIONS.FORBIDDEN_ACCESS,
        targetTable: "practitioner_licenses",
        targetRecordId: targetRecordId ?? null,
        ipAddress: actor.ip_address,
        metadata: {
          deniedOperation: operation,
          domain: "LICENSES",
          targetPractitionerId,
          actorRole: actor.role,
          actorSpecialty: actor.specialty,
        },
      },
      actor.ip_address
    )

    throw new Error(t("errors.forbiddenOperation", { operation }))
  }

  return { supabase, actor, isExecutive, isAdmin, t }
}

export async function getLicensesByPractitionerServer(
  practitionerId: string
): Promise<PractitionerLicense[]> {
  const { supabase } = await authorizeLicenseOperation(practitionerId, "view")

  const { data, error } = await supabase
    .from("practitioner_licenses")
    .select("*")
    .eq("practitioner_id", practitionerId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })

  if (error) {
    console.error("Error fetching practitioner licenses:", error.message)
    return []
  }

  return (data ?? []) as PractitionerLicense[]
}

export async function createPractitionerLicenseAction(
  input: CreateLicenseInput
) {
  const { supabase, actor, isExecutive, t } = await authorizeLicenseOperation(
    input.practitioner_id,
    "create"
  )

  const issuedDate = normalizeOptionalText(input.issued_date)
  const expirationDate = normalizeOptionalText(input.expiration_date)

  if (issuedDate && expirationDate && expirationDate < issuedDate) {
    throw new Error(t("errors.invalidDateRange"))
  }

  const countryCode = normalizeCountryCode(input.country_code)
  const resolvedStatus: LicenseStatus =
    isExecutive && input.status ? input.status : "PENDING_VERIFICATION"
  const isVerified = resolvedStatus === "VERIFIED"

  const { data: created, error } = await supabase
    .from("practitioner_licenses")
    .insert({
      practitioner_id: input.practitioner_id,
      country_code: countryCode,
      credential_type: input.credential_type.trim(),
      credential_code: input.credential_code.trim(),
      issuing_body: input.issuing_body.trim(),
      jurisdiction: input.jurisdiction.trim(),
      scope: input.scope.trim(),
      issued_date: issuedDate,
      expiration_date: expirationDate,
      verification_url: normalizeOptionalText(input.verification_url),
      document_url: normalizeOptionalText(input.document_url),
      external_verification_source: normalizeOptionalText(
        input.external_verification_source
      ),
      external_verification_ref: normalizeOptionalText(
        input.external_verification_ref
      ),
      external_verification_status:
        input.external_verification_status ?? "MANUAL",
      status: resolvedStatus,
      verified_at: isVerified ? new Date().toISOString() : null,
      verified_by: isVerified ? actor.id : null,
    })
    .select("id")
    .single()

  if (error) {
    console.error("Error creating practitioner license:", error.message)
    throw new Error(t("errors.saveFailed", { message: error.message }))
  }

  if (isExecutive && resolvedStatus !== "PENDING_VERIFICATION" && created?.id) {
    await logAuditEvent(
      supabase,
      {
        actionType: AUDIT_ACTIONS.VERIFY_LICENSE,
        targetTable: "practitioner_licenses",
        targetRecordId: created.id,
        ipAddress: actor.ip_address,
        metadata: {
          practitionerId: input.practitioner_id,
          countryCode,
          newStatus: resolvedStatus,
          verifiedBy: isVerified ? actor.id : null,
          source: "create_license",
        },
      },
      actor.ip_address
    )
  }

  revalidatePath(`/dashboard/users/${input.practitioner_id}`)
  revalidatePath("/dashboard/team")

  return { success: true, licenseId: created?.id }
}

export async function updatePractitionerLicenseAction(
  licenseId: string,
  practitionerId: string,
  input: Partial<CreateLicenseInput>
) {
  const { supabase, t } = await authorizeLicenseOperation(
    practitionerId,
    "update",
    licenseId
  )

  const issuedDate =
    input.issued_date !== undefined
      ? normalizeOptionalText(input.issued_date)
      : undefined
  const expirationDate =
    input.expiration_date !== undefined
      ? normalizeOptionalText(input.expiration_date)
      : undefined

  if (issuedDate && expirationDate && expirationDate < issuedDate) {
    throw new Error(t("errors.invalidDateRange"))
  }

  const updatePayload: Record<string, unknown> = {
    status: "PENDING_VERIFICATION",
    verified_at: null,
    verified_by: null,
    external_verification_status: "MANUAL",
    updated_at: new Date().toISOString(),
  }

  if (input.country_code !== undefined) {
    updatePayload.country_code = normalizeCountryCode(input.country_code)
  }
  if (input.credential_type !== undefined) {
    updatePayload.credential_type = input.credential_type.trim()
  }
  if (input.credential_code !== undefined) {
    updatePayload.credential_code = input.credential_code.trim()
  }
  if (input.issuing_body !== undefined) {
    updatePayload.issuing_body = input.issuing_body.trim()
  }
  if (input.jurisdiction !== undefined) {
    updatePayload.jurisdiction = input.jurisdiction.trim()
  }
  if (input.scope !== undefined) {
    updatePayload.scope = input.scope.trim()
  }
  if (issuedDate !== undefined) {
    updatePayload.issued_date = issuedDate
  }
  if (expirationDate !== undefined) {
    updatePayload.expiration_date = expirationDate
  }
  if (input.verification_url !== undefined) {
    updatePayload.verification_url = normalizeOptionalText(
      input.verification_url
    )
  }
  if (input.document_url !== undefined) {
    updatePayload.document_url = normalizeOptionalText(input.document_url)
  }
  if (input.external_verification_source !== undefined) {
    updatePayload.external_verification_source = normalizeOptionalText(
      input.external_verification_source
    )
  }
  if (input.external_verification_ref !== undefined) {
    updatePayload.external_verification_ref = normalizeOptionalText(
      input.external_verification_ref
    )
  }

  const { error } = await supabase
    .from("practitioner_licenses")
    .update(updatePayload)
    .eq("id", licenseId)
    .eq("practitioner_id", practitionerId)
    .is("deleted_at", null)

  if (error) {
    console.error("Error updating practitioner license:", error.message)
    throw new Error(t("errors.updateFailed", { message: error.message }))
  }

  revalidatePath(`/dashboard/users/${practitionerId}`)
  revalidatePath("/dashboard/team")
  return { success: true }
}

export async function verifyPractitionerLicenseStatusAction(
  licenseId: string,
  practitionerId: string,
  status: LicenseStatus,
  externalCheck?: {
    source?: string | null
    ref?: string | null
    externalStatus?: ExternalVerificationStatus
    metadata?: Record<string, unknown>
  }
) {
  const { supabase, actor, isExecutive, t } = await authorizeLicenseOperation(
    practitionerId,
    "update",
    licenseId
  )

  if (!isExecutive) {
    await logAuditEvent(
      supabase,
      {
        actionType: AUDIT_ACTIONS.FORBIDDEN_ACCESS,
        targetTable: "practitioner_licenses",
        targetRecordId: licenseId,
        ipAddress: actor.ip_address,
        metadata: {
          deniedOperation: "verify_license_status",
          requestedStatus: status,
          targetPractitionerId: practitionerId,
          actorRole: actor.role,
          actorSpecialty: actor.specialty,
        },
      },
      actor.ip_address
    )

    throw new Error(t("errors.forbiddenVerify"))
  }

  const now = new Date().toISOString()
  const isVerified = status === "VERIFIED"

  const updatePayload: Record<string, unknown> = {
    status,
    verified_at: isVerified ? now : null,
    verified_by: isVerified ? actor.id : null,
    last_checked_at: now,
    updated_at: now,
  }

  if (externalCheck) {
    if (externalCheck.source !== undefined) {
      updatePayload.external_verification_source = normalizeOptionalText(
        externalCheck.source
      )
    }
    if (externalCheck.ref !== undefined) {
      updatePayload.external_verification_ref = normalizeOptionalText(
        externalCheck.ref
      )
    }
    if (externalCheck.externalStatus !== undefined) {
      updatePayload.external_verification_status = externalCheck.externalStatus
    }
    if (externalCheck.metadata !== undefined) {
      updatePayload.verification_metadata = externalCheck.metadata
    }
  }

  const { error } = await supabase
    .from("practitioner_licenses")
    .update(updatePayload)
    .eq("id", licenseId)
    .eq("practitioner_id", practitionerId)
    .is("deleted_at", null)

  if (error) {
    console.error("Error updating license verification status:", error.message)
    throw new Error(t("errors.verifyFailed", { message: error.message }))
  }

  await logAuditEvent(
    supabase,
    {
      actionType: AUDIT_ACTIONS.VERIFY_LICENSE,
      targetTable: "practitioner_licenses",
      targetRecordId: licenseId,
      ipAddress: actor.ip_address,
      metadata: {
        practitionerId,
        newStatus: status,
        verifiedBy: isVerified ? actor.id : null,
        externalSource: externalCheck?.source ?? "MANUAL",
        externalStatus: externalCheck?.externalStatus ?? "MANUAL",
      },
    },
    actor.ip_address
  )

  if (status === "VERIFIED" || status === "REJECTED") {
    await dispatchDomainEvent({
      supabase,
      eventType: status === "VERIFIED" ? "LICENSE_VERIFIED" : "LICENSE_REJECTED",
      recipientUserIds: [practitionerId],
      actorUserId: actor.id,
      params: {
        credentialCode: licenseId.slice(0, 8).toUpperCase(),
      },
      actionUrl: `/dashboard/users/${practitionerId}`,
      referenceTable: "practitioner_licenses",
      referenceId: licenseId,
      dedupeKey: `license:status:${licenseId}:${status}`,
    })
  }

  revalidatePath(`/dashboard/users/${practitionerId}`)
  revalidatePath("/dashboard/team")
  return { success: true }
}

export async function softDeletePractitionerLicenseAction(
  licenseId: string,
  practitionerId: string,
  reason?: string | null
) {
  const { supabase, actor, t } = await authorizeLicenseOperation(
    practitionerId,
    "update",
    licenseId
  )

  const { error } = await supabase.rpc("soft_delete_record", {
    p_table: "practitioner_licenses",
    p_id: licenseId,
    p_ip_address: actor.ip_address,
    p_reason: reason ?? null,
  })

  if (error) {
    console.error("Error soft-deleting license:", error.message)
    throw new Error(t("errors.archiveFailed", { message: error.message }))
  }

  revalidatePath(`/dashboard/users/${practitionerId}`)
  revalidatePath("/dashboard/team")
  return { success: true }
}

export async function deletePractitionerLicenseAction(
  licenseId: string,
  practitionerId: string
) {
  const { supabase, actor, t } = await authorizeLicenseOperation(
    practitionerId,
    "delete",
    licenseId
  )

  const { error } = await supabase
    .from("practitioner_licenses")
    .delete()
    .eq("id", licenseId)
    .eq("practitioner_id", practitionerId)

  if (error) {
    console.error("Error deleting license:", error.message)
    throw new Error(t("errors.deleteFailed", { message: error.message }))
  }

  await logAuditEvent(
    supabase,
    {
      actionType: AUDIT_ACTIONS.DELETE_LICENSE,
      targetTable: "practitioner_licenses",
      targetRecordId: licenseId,
      ipAddress: actor.ip_address,
      metadata: {
        practitionerId,
        permanentDelete: true,
      },
    },
    actor.ip_address
  )

  revalidatePath(`/dashboard/users/${practitionerId}`)
  revalidatePath("/dashboard/team")
  return { success: true }
}
