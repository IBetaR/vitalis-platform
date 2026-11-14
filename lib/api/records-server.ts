/**
 * @file clinical-records-server.ts
 * @description Server-side Supabase API service for fetching individual clinical records and associated patient metadata.
 */

import "server-only"
import { createClient } from "@/lib/supabase/server"
import type {
  ClinicalRecordItem,
  PsychologyReportMetadata,
  GeneralOrOdontologyMetadata,
} from "@/lib/types/dashboard"

interface RawClinicalRecordRow {
  id: string
  patient_id: string
  specialty?: string | null
  session_number?: number | null
  status?: string | null
  date?: string | null
  diagnosis?: string | null
  clinical_notes?: string | null
  metadata?: unknown
  patients?:
    { full_name?: string | null } | Array<{ full_name?: string | null }> | null
}

export async function getClinicalRecordByIdServer(
  recordId: string
): Promise<ClinicalRecordItem | null> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from("clinical_records")
    .select(
      "id, patient_id, specialty, session_number, status, date, diagnosis, clinical_notes, metadata, patients(full_name)"
    )
    .eq("id", recordId)
    .single()

  if (error || !data) return null

  const rawRecord = data as unknown as RawClinicalRecordRow

  // Safely extract patient full name whether returned as array or single object by PostgREST
  const patientRelation = rawRecord.patients
  let patientName = "Patient Record"

  if (Array.isArray(patientRelation)) {
    if (patientRelation.length > 0 && patientRelation[0]?.full_name) {
      patientName = patientRelation[0].full_name
    }
  } else if (
    patientRelation &&
    typeof patientRelation === "object" &&
    "full_name" in patientRelation
  ) {
    if (patientRelation.full_name) {
      patientName = patientRelation.full_name
    }
  }

  // Safely parse JSON metadata
  let parsedMetadata:
    | PsychologyReportMetadata
    | GeneralOrOdontologyMetadata
    | Record<string, unknown>
    | undefined = undefined

  if (typeof rawRecord.metadata === "string") {
    try {
      parsedMetadata = JSON.parse(rawRecord.metadata) as Record<string, unknown>
    } catch {
      parsedMetadata = {}
    }
  } else if (rawRecord.metadata && typeof rawRecord.metadata === "object") {
    parsedMetadata = rawRecord.metadata as Record<string, unknown>
  }

  return {
    id: rawRecord.id,
    patient_id: rawRecord.patient_id,
    patient: patientName,
    specialty: rawRecord.specialty || "PSYCHOLOGY",
    session: rawRecord.session_number || 1,
    status: rawRecord.status || "COMPLETED",
    date: rawRecord.date || new Date().toISOString().split("T")[0],
    diagnosis: rawRecord.diagnosis || undefined,
    clinical_notes: rawRecord.clinical_notes || undefined,
    metadata: parsedMetadata,
  }
}
