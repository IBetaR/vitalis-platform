/**
 * @file patients-server.ts
 * @description Server-side Supabase API service for fetching patients with diagnostic logging and full column mapping.
 */

import "server-only"
import { createClient } from "@/lib/supabase/server"
import type {
  ClinicalRecordItem,
  GeneralOrOdontologyMetadata,
  PsychologyReportMetadata,
} from "@/lib/types/dashboard"
import { PatientItem } from "../types/patient"

interface RawPatientRow {
  id: string
  full_name: string
  document_type?: string | null
  document_number?: string | null
  tax_id?: string | null
  email?: string | null
  phone?: string | null
  address?: string | null
  date_of_birth?: string | null
  emergency_contact_name?: string | null
  emergency_contact_phone?: string | null
  emergency_contact_relation?: string | null
  specialty?: string | null
  status?: string | null
  user_id?: string | null
  created_at?: string | null
}

interface RawRecordRow {
  id: string
  patient_id: string
  specialty?: string | null
  session_number?: number | null
  status?: string | null
  date?: string | null
  diagnosis?: string | null
  clinical_notes?: string | null
  metadata?: unknown
}

export async function getPatientsServer(
  userId: string,
  userRole: string
): Promise<PatientItem[]> {
  const supabase = await createClient()
  const isAdminOrDirector =
    userRole === "SYSTEM_ADMIN" || userRole === "CLINICAL_DIRECTOR"

  console.log(
    `[DEBUG getPatientsServer] User ID: ${userId}, Role: ${userRole}, IsAdmin: ${isAdminOrDirector}`
  )

  let query = supabase
    .from("patients")
    .select("*")
    .order("created_at", { ascending: false })

  if (!isAdminOrDirector) {
    const { data: assignments, error: assignError } = await supabase
      .from("patient_assignments")
      .select("patient_id")
      .eq("practitioner_id", userId)

    console.log(
      `[DEBUG getPatientsServer] Assignments for practitioner:`,
      assignments,
      assignError
    )

    const patientIds = (assignments || []).map((a) => a.patient_id)
    if (patientIds.length === 0) {
      console.log(
        `[DEBUG getPatientsServer] No patient assignments found for non-admin user. Returning []`
      )
      return []
    }
    query = query.in("id", patientIds)
  }

  const { data, error } = await query

  if (error) {
    console.error(
      "[DEBUG getPatientsServer] Supabase Query Error:",
      JSON.stringify(error, null, 2)
    )
    return []
  }

  console.log(
    `[DEBUG getPatientsServer] Raw patients fetched from DB:`,
    data?.length || 0
  )

  if (!data || data.length === 0) return []

  const rawPatients = data as RawPatientRow[]

  return rawPatients.map((p) => ({
    id: p.id,
    full_name: p.full_name,
    document_type: p.document_type || "DNI",
    document_number: p.document_number || "S/N",
    tax_id: p.tax_id || undefined,
    email: p.email || undefined,
    phone: p.phone || undefined,
    address: p.address || undefined,
    date_of_birth: p.date_of_birth || undefined,
    emergency_contact_name: p.emergency_contact_name || undefined,
    emergency_contact_phone: p.emergency_contact_phone || undefined,
    emergency_contact_relation: p.emergency_contact_relation || undefined,
    specialty: p.specialty || "PSYCHOLOGY",
    status: p.status || "ACTIVE",
    user_id: p.user_id || undefined,
    created_at: p.created_at || new Date().toISOString(),
  }))
}

export async function getPatientByIdServer(
  patientId: string
): Promise<{ patient: PatientItem | null; records: ClinicalRecordItem[] }> {
  const supabase = await createClient()

  const { data: patientData, error: patientError } = await supabase
    .from("patients")
    .select("*")
    .eq("id", patientId)
    .single()

  if (patientError || !patientData) {
    return { patient: null, records: [] }
  }

  const rawPatient = patientData as RawPatientRow

  const patient: PatientItem = {
    id: rawPatient.id,
    full_name: rawPatient.full_name,
    document_type: rawPatient.document_type || "DNI",
    document_number: rawPatient.document_number || "S/N",
    tax_id: rawPatient.tax_id || undefined,
    email: rawPatient.email || undefined,
    phone: rawPatient.phone || undefined,
    address: rawPatient.address || undefined,
    date_of_birth: rawPatient.date_of_birth || undefined,
    emergency_contact_name: rawPatient.emergency_contact_name || undefined,
    emergency_contact_phone: rawPatient.emergency_contact_phone || undefined,
    emergency_contact_relation:
      rawPatient.emergency_contact_relation || undefined,
    specialty: rawPatient.specialty || "PSYCHOLOGY",
    status: rawPatient.status || "ACTIVE",
    created_at: rawPatient.created_at || new Date().toISOString(),
  }

  // Consulta robusta de clinical_records
  const { data: recordsData, error: recordsError } = await supabase
    .from("clinical_records")
    .select("*")
    .eq("patient_id", patientId)
    .order("created_at", { ascending: false })

  if (recordsError) {
    console.error(
      "Error fetching clinical records (JSON):",
      JSON.stringify(recordsError, null, 2)
    )
  }

  const rawRecords = (recordsData || []) as unknown as RawRecordRow[]

  const records: ClinicalRecordItem[] = rawRecords.map((rec) => {
    let parsedMetadata:
      | PsychologyReportMetadata
      | GeneralOrOdontologyMetadata
      | Record<string, unknown>
      | undefined = undefined

    if (typeof rec.metadata === "string") {
      try {
        parsedMetadata = JSON.parse(rec.metadata) as Record<string, unknown>
      } catch {
        parsedMetadata = {}
      }
    } else if (rec.metadata && typeof rec.metadata === "object") {
      parsedMetadata = rec.metadata as Record<string, unknown>
    }

    return {
      id: rec.id,
      patient_id: rec.patient_id,
      patient: patient.full_name,
      specialty: rec.specialty || "PSYCHOLOGY",
      session: rec.session_number || 1,
      status: rec.status || "COMPLETED",
      date: rec.date || new Date().toISOString().split("T")[0],
      diagnosis: rec.diagnosis || undefined,
      clinical_notes: rec.clinical_notes || undefined,
      metadata: parsedMetadata,
    }
  })

  return { patient, records }
}
