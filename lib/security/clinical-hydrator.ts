/**
 * @file clinical-hydrator.ts
 * @description Server-only helper for decrypting AES-256-GCM clinical record fields
 * before passing data to Client Components.
 */

import "server-only"
import { decryptNullableClinicalData } from "@/lib/security/encryption"

function decryptMetadataObject(meta: unknown): unknown {
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) {
    return meta
  }
  const record = { ...(meta as Record<string, unknown>) }
  if (typeof record.treatment_plan === "string") {
    record.treatment_plan = decryptNullableClinicalData(record.treatment_plan)
  }
  if (
    record.general_data &&
    typeof record.general_data === "object" &&
    !Array.isArray(record.general_data)
  ) {
    const generalData = {
      ...(record.general_data as Record<string, unknown>),
    }
    if (typeof generalData.consultation_reason === "string") {
      generalData.consultation_reason = decryptNullableClinicalData(
        generalData.consultation_reason
      )
    }
    record.general_data = generalData
  }
  return record
}

/**
 * Decrypts sensitive AES-256-GCM fields on a clinical record row
 * when reading from the database before passing data to Client Components.
 */
export function hydrateClinicalRecordRow<
  T extends {
    diagnosis_summary?: string | null
    diagnosis?: string | null
    clinical_notes?: string | null
    metadata?: unknown
    custom_metadata?: unknown
  },
>(row: T): T {
  return {
    ...row,
    ...(row.diagnosis_summary !== undefined
      ? { diagnosis_summary: decryptNullableClinicalData(row.diagnosis_summary) }
      : {}),
    ...(row.diagnosis !== undefined
      ? { diagnosis: decryptNullableClinicalData(row.diagnosis) }
      : {}),
    ...(row.clinical_notes !== undefined
      ? { clinical_notes: decryptNullableClinicalData(row.clinical_notes) }
      : {}),
    ...(row.metadata !== undefined
      ? { metadata: decryptMetadataObject(row.metadata) as T["metadata"] }
      : {}),
    ...(row.custom_metadata !== undefined
      ? {
          custom_metadata: decryptMetadataObject(
            row.custom_metadata
          ) as T["custom_metadata"],
        }
      : {}),
  }
}