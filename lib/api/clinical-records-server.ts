/**
 * @file clinical-records-server.ts
 * @description Server-side Supabase API service for fetching individual clinical records and handling dynamic practitioner attribution.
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
  practitioner_id?: string | null
  specialty?: string | null
  session_number?: number | null
  status?: string | null
  date?: string | null
  diagnosis?: string | null
  clinical_notes?: string | null
  metadata?: unknown
  patients?:
    { full_name?: string | null } | Array<{ full_name?: string | null }> | null
  profiles?:
    | {
        full_name?: string | null
        specialty?: string | null
        credential_code?: string | null
      }
    | Array<{
        full_name?: string | null
        specialty?: string | null
        credential_code?: string | null
      }>
    | null
}

export async function getClinicalRecordByIdServer(
  recordId: string
): Promise<ClinicalRecordItem | null> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from("clinical_records")
    .select(
      "id, patient_id, practitioner_id, specialty, session_number, status, date, diagnosis, clinical_notes, metadata, patients(full_name), profiles(full_name, specialty, credential_code)"
    )
    .eq("id", recordId)
    .single()

  if (error || !data) return null

  const rawRecord = data as unknown as RawClinicalRecordRow

  // Extraer nombre del paciente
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
    if (patientRelation.full_name) patientName = patientRelation.full_name
  }

  // Extraer datos del practicante desde la relación (sin hardcodear valores institucionales)
  let practitionerName = "Unassigned Practitioner (Requires Update)"
  let practitionerCredential = "License not provided / Pending verification"

  const profileObj = Array.isArray(rawRecord.profiles)
    ? rawRecord.profiles[0]
    : rawRecord.profiles
  if (profileObj) {
    if (profileObj.full_name) {
      practitionerName = profileObj.full_name
    }
    if (profileObj.credential_code) {
      practitionerCredential = `Professional License / Credential: ${profileObj.credential_code}`
    }
  }

  // Parsear metadatos JSON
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

  // Inyectar dinámicamente en los metadatos de firma para la vista de informe
  if (parsedMetadata && typeof parsedMetadata === "object") {
    const psychMeta = parsedMetadata as PsychologyReportMetadata
    psychMeta.professional_signature = {
      name: practitionerName,
      credential: practitionerCredential,
      location:
        psychMeta.professional_signature?.location ||
        "Institutional Clinical Center",
    }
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
