import "server-only"
import { createClient } from "@/lib/supabase/server"
import type { ClinicalRecordItem } from "@/lib/types/dashboard"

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

  // Manejo seguro por si Supabase infiere 'patients' como arreglo u objeto único
  const patientRelation = data.patients
  const patientName = Array.isArray(patientRelation)
    ? patientRelation[0]?.full_name
    : (patientRelation as { full_name?: string })?.full_name

  return {
    id: data.id,
    patient_id: data.patient_id,
    patient: patientName || "Patient Record",
    specialty: data.specialty,
    session: data.session_number,
    status: data.status,
    date: data.date,
    diagnosis: data.diagnosis || undefined,
    clinical_notes: data.clinical_notes || undefined,
    metadata:
      typeof data.metadata === "string"
        ? JSON.parse(data.metadata)
        : data.metadata || undefined,
  }
}
