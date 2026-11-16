import "server-only"
import { createClient } from "@/lib/supabase/server"
import type { UserRole } from "@/lib/types/user"
import type {
  DashboardData,
  ClinicalRecordItem,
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
  emergency_contact_name?: string | null
  emergency_contact_phone?: string | null
  emergency_contact_relation?: string | null
  specialty?: string | null
  status?: string | null
  created_at?: string | null
}

interface RawRecordRow {
  id: string
  patient_id: string
  patients?: { full_name: string } | null
  specialty: string
  session_number: number
  status: string
  date: string
  diagnosis?: string | null
  clinical_notes?: string | null
  metadata?: unknown
}

export async function getDashboardData(
  userId: string,
  userRole: UserRole
): Promise<DashboardData> {
  const supabase = await createClient()

  const isAdminOrDirector =
    userRole === "SYSTEM_ADMIN" || userRole === "CLINICAL_DIRECTOR"

  // 1. Fetch Patients based on role permissions
  let patientsData: RawPatientRow[] = []
  if (isAdminOrDirector) {
    const { data } = await supabase
      .from("patients")
      .select("*")
      .order("created_at", { ascending: false })
    patientsData = data || []
  } else {
    const { data: assignments } = await supabase
      .from("patient_assignments")
      .select("patient_id")
      .eq("practitioner_id", userId)

    const patientIds = (assignments || []).map((a) => a.patient_id)

    if (patientIds.length > 0) {
      const { data } = await supabase
        .from("patients")
        .select("*")
        .in("id", patientIds)
        .order("created_at", { ascending: false })
      patientsData = data || []
    }
  }

  // 2. Fetch Recent Clinical Records
  let recordsQuery = supabase
    .from("clinical_records")
    .select(
      "id, patient_id, specialty, session_number, status, date, diagnosis, clinical_notes, metadata, patients(full_name)"
    )
    .order("date", { ascending: false })
    .limit(10)

  if (!isAdminOrDirector) {
    recordsQuery = recordsQuery.eq("practitioner_id", userId)
  }

  const { data: recentRecords } = await recordsQuery

  // 3. Financial Summary
  const financialSummary = isAdminOrDirector
    ? {
        total_balance: 1450000.0,
        monthly_income: 380000.0,
        monthly_expenses: 95000.0,
        currency: "ARS",
      }
    : {
        total_balance: 0,
        monthly_income: 0,
        monthly_expenses: 0,
        currency: "USD",
      }

  const formattedPatients: PatientItem[] = patientsData.map((p) => ({
    id: p.id,
    full_name: p.full_name,
    document_type: p.document_type || "DNI",
    document_number: p.document_number || "S/N",
    tax_id: p.tax_id || undefined,
    email: p.email || undefined,
    phone: p.phone || undefined,
    address: p.address || undefined,
    emergency_contact_name: p.emergency_contact_name || undefined,
    emergency_contact_phone: p.emergency_contact_phone || undefined,
    emergency_contact_relation: p.emergency_contact_relation || undefined,
    specialty: p.specialty || "PSYCHOLOGY",
    status: p.status || "ACTIVE",
    created_at: p.created_at || new Date().toISOString(),
  }))

  const rawRecords = (recentRecords || []) as unknown as RawRecordRow[]
  const formattedRecords: ClinicalRecordItem[] = rawRecords.map((rec) => ({
    id: rec.id,
    patient_id: rec.patient_id,
    patient: rec.patients?.full_name || "Patient Record",
    specialty: rec.specialty,
    session: rec.session_number,
    status: rec.status,
    date: rec.date,
    diagnosis: rec.diagnosis || undefined,
    clinical_notes: rec.clinical_notes || undefined,
    metadata: (rec.metadata as Record<string, unknown>) || undefined,
  }))

  return {
    financial_summary: financialSummary,
    kpis: [
      {
        label: isAdminOrDirector
          ? "Total Active Patients"
          : "My Assigned Patients",
        value: formattedPatients.length.toString(),
        change: "+5%",
      },
      {
        label: "Clinical Records",
        value: formattedRecords.length.toString(),
        change: "+12%",
      },
      { label: "Pending Reviews", value: "2", change: "Optimal" },
      { label: "Institutional Security", value: "100%", change: "Secure" },
    ],
    recent_records: formattedRecords,
    patients: formattedPatients,
  }
}

// Ejemplo conceptual en la API de obtención de expedientes de un paciente
export async function getPatientRecords(
  patientId: string,
  userId: string,
  userRole: string,
  isDepartmentHead: boolean
) {
  const supabase = await createClient()

  let query = supabase
    .from("clinical_records")
    .select("*")
    .eq("patient_id", patientId)

  // Si no es admin, director ni jefe de departamento, solo ve sus propios expedientes clínicos
  const isAdminOrDirector =
    userRole === "SYSTEM_ADMIN" ||
    userRole === "CLINICAL_DIRECTOR" ||
    isDepartmentHead

  if (!isAdminOrDirector) {
    query = query.eq("practitioner_id", userId)
  }

  const { data: records } = await query
  return records || []
}
