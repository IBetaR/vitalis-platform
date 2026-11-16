/**
 * @file clinical-records-server.ts
 * @description Server-side Supabase API service for fetching individual clinical records,
 * decrypting sensitive health data securely, and handling dynamic practitioner attribution.
 */

import "server-only"
import { createClient } from "@/lib/supabase/server"
import { decryptClinicalData } from "@/lib/security/encryption"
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
  diagnosis_summary?: string | null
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
      "id, patient_id, practitioner_id, specialty, session_number, status, date, diagnosis, diagnosis_summary, clinical_notes, metadata, patients(full_name), profiles(full_name, specialty, credential_code)"
    )
    .eq("id", recordId)
    .single()

  if (error || !data) return null

  const rawRecord = data as unknown as RawClinicalRecordRow

  // Extract patient name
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

  // Extract practitioner information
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

  // Json parse the metadata field if it's a string, otherwise use it directly if it's an object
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

  // Inject dynamic practitioner information into metadata if it's a psychology report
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

  // Decrypt sensitive fields (supporting both diagnosis and diagnosis_summary columns)
  const diagnosisSource = rawRecord.diagnosis || rawRecord.diagnosis_summary
  const decryptedDiagnosis = diagnosisSource
    ? decryptClinicalData(diagnosisSource)
    : undefined

  const decryptedNotes = rawRecord.clinical_notes
    ? decryptClinicalData(rawRecord.clinical_notes)
    : undefined

  return {
    id: rawRecord.id,
    patient_id: rawRecord.patient_id,
    patient: patientName,
    specialty: rawRecord.specialty || "PSYCHOLOGY",
    session: rawRecord.session_number || 1,
    status: rawRecord.status || "COMPLETED",
    date: rawRecord.date || new Date().toISOString().split("T")[0],
    diagnosis: decryptedDiagnosis,
    clinical_notes: decryptedNotes,
    metadata: parsedMetadata,
  }
}
