/**
 * @file patients-server.ts
 * @description Server-side Supabase API service for fetching patients
 * with corporate partner mapping and clinical records.
 */

import "server-only"

import { createClient } from "@/lib/supabase/server"
import { decryptClinicalData } from "@/lib/security/encryption"
import type { CurrencyCode } from "@/lib/types/clinical"
import type {
  ClinicalRecordItem,
  GeneralOrOdontologyMetadata,
  PsychologyReportMetadata,
} from "@/lib/types/dashboard"
import type { PaymentMethodType } from "@/lib/types/financial"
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
  partner_id?: string | null
  affiliation_code?: string | null
  created_at?: string | null
}

interface RawRecordRow {
  id: string
  patient_id: string
  practitioner_id?: string | null
  specialty?: string | null
  service_type?: string | null
  session_number?: number | null
  price?: number | string | null
  currency?: string | null
  is_paid?: boolean | null
  payment_method?: PaymentMethodType | null
  payment_reference?: string | null
  external_gateway_id?: string | null
  partner_id?: string | null
  status?: string | null
  date?: string | null
  diagnosis?: string | null
  diagnosis_summary?: string | null
  clinical_notes?: string | null
  metadata?: unknown
  custom_metadata?: unknown
}

function hydrateMetaObject(
  meta: Record<string, unknown>
): Record<string, unknown> {
  if (typeof meta.treatment_plan === "string") {
    return {
      ...meta,
      treatment_plan:
        safeDecryptField(meta.treatment_plan) ?? meta.treatment_plan,
    }
  }
  return meta
}

const SUPPORTED_CURRENCIES: CurrencyCode[] = [
  "USD",
  "USDT",
  "USDC",
  "ARS",
  "VES",
  "COP",
]

function normalizeCurrency(raw?: string | null): CurrencyCode {
  if (typeof raw === "string") {
    const upper = raw.trim().toUpperCase() as CurrencyCode
    if (SUPPORTED_CURRENCIES.includes(upper)) {
      return upper
    }
  }
  return "USD"
}

function parseJsonObject(source: unknown): Record<string, unknown> {
  if (!source) return {}
  if (typeof source === "string") {
    try {
      const parsed = JSON.parse(source)
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {}
    } catch {
      return {}
    }
  }
  if (typeof source === "object" && !Array.isArray(source)) {
    return { ...(source as Record<string, unknown>) }
  }
  return {}
}

function safeDecryptField(value?: string | null): string | undefined {
  if (!value) return undefined
  try {
    return decryptClinicalData(value)
  } catch {
    return value
  }
}

export async function getPatientsServer(
  userId: string,
  userRole: string
): Promise<PatientItem[]> {
  const supabase = await createClient()
  const isAdminOrDirector =
    userRole === "SYSTEM_ADMIN" || userRole === "CLINICAL_DIRECTOR"

  let query = supabase
    .from("patients")
    .select("*")
    .order("created_at", { ascending: false })

  if (!isAdminOrDirector) {
    const { data: assignments } = await supabase
      .from("patient_assignments")
      .select("patient_id")
      .eq("practitioner_id", userId)

    const patientIds = (assignments || []).map((a) => a.patient_id)
    if (patientIds.length === 0) {
      return []
    }
    query = query.in("id", patientIds)
  }

  const { data, error } = await query

  if (error || !data || data.length === 0) {
    return []
  }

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
    partner_id: p.partner_id || undefined,
    affiliation_code: p.affiliation_code || undefined,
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
    partner_id: rawPatient.partner_id || undefined,
    affiliation_code: rawPatient.affiliation_code || undefined,
    created_at: rawPatient.created_at || new Date().toISOString(),
  }

  const { data: recordsData } = await supabase
    .from("clinical_records")
    .select("*")
    .eq("patient_id", patientId)
    .order("created_at", { ascending: false })

  const rawRecords = (recordsData || []) as unknown as RawRecordRow[]

  const records: ClinicalRecordItem[] = rawRecords.map((rec) => {
    const parsedPrimaryMeta = hydrateMetaObject(parseJsonObject(rec.metadata))
    const parsedCustomMeta = hydrateMetaObject(
      parseJsonObject(rec.custom_metadata)
    )

    const effectiveMeta: Record<string, unknown> =
      Object.keys(parsedPrimaryMeta).length > 0
        ? parsedPrimaryMeta
        : parsedCustomMeta

    const parsedPrice = Number(rec.price)
    const safePrice =
      rec.price !== undefined &&
      rec.price !== null &&
      Number.isFinite(parsedPrice)
        ? parsedPrice
        : 0

    const diagnosisSource = rec.diagnosis || rec.diagnosis_summary
    const decryptedDiagnosis = safeDecryptField(diagnosisSource)
    const decryptedNotes = safeDecryptField(rec.clinical_notes)
    const sessionNum = Number(rec.session_number) || 1

    return {
      id: rec.id,
      patient_id: rec.patient_id,
      patient: patient.full_name,
      specialty: rec.specialty || "PSYCHOLOGY",
      service_type: rec.service_type || "THERAPIES",
      session: sessionNum,
      session_number: sessionNum,
      price: safePrice,
      currency: normalizeCurrency(rec.currency),
      is_paid: Boolean(rec.is_paid),
      payment_method: rec.payment_method ?? null,
      payment_reference: rec.payment_reference ?? null,
      external_gateway_id: rec.external_gateway_id ?? null,
      partner_id: rec.partner_id ?? rawPatient.partner_id ?? null,
      status: rec.status || "COMPLETED",
      date: rec.date || new Date().toISOString().split("T")[0],
      diagnosis: decryptedDiagnosis,
      diagnosis_summary: decryptedDiagnosis,
      clinical_notes: decryptedNotes,
      metadata: effectiveMeta as
        | PsychologyReportMetadata
        | GeneralOrOdontologyMetadata
        | Record<string, unknown>,
      custom_metadata: (Object.keys(parsedCustomMeta).length > 0
        ? parsedCustomMeta
        : effectiveMeta) as
        | PsychologyReportMetadata
        | GeneralOrOdontologyMetadata
        | Record<string, unknown>,
    }
  })

  return { patient, records }
}
