/**
 * @file clinical-records-server.ts
 * @description Server-side Supabase API service for fetching individual clinical records,
 * decrypting sensitive health data securely, synchronizing financial/service metadata,
 * hydrating patient general_data and practitioner_credentials from practitioner_licenses,
 * and handling dynamic attribution.
 */

import "server-only"
import { createClient } from "@/lib/supabase/server"
import { decryptClinicalData } from "@/lib/security/encryption"
import type {
  ClinicalRecordItem,
  PsychologyReportMetadata,
  GeneralOrOdontologyMetadata,
} from "@/lib/types/dashboard"
import type { PaymentMethodType } from "@/lib/types/financial"

interface PractitionerLicenseRow {
  credential_code?: string | null
  credential_type?: string | null
  issuing_body?: string | null
  status?: string | null
}

interface PractitionerSpecialtyRow {
  specialty?: string | null
  license_number?: string | null
}

interface PractitionerProfileRow {
  full_name?: string | null
  specialty?: string | null
  practitioner_licenses?: PractitionerLicenseRow[] | null
  practitioner_specialties?: PractitionerSpecialtyRow[] | null
}

interface RawClinicalRecordRow {
  id: string
  patient_id: string
  practitioner_id?: string | null
  specialty?: string | null
  service_type?: string | null
  session_number?: number | null
  price?: number | string | null
  currency?: string | null
  is_paid?: boolean | null
  partner_id?: string | null
  status?: string | null
  date?: string | null
  diagnosis?: string | null
  diagnosis_summary?: string | null
  clinical_notes?: string | null
  metadata?: unknown
  custom_metadata?: unknown
  patients?:
    | { full_name?: string | null; date_of_birth?: string | null }
    | Array<{ full_name?: string | null; date_of_birth?: string | null }>
    | null
  profiles?: PractitionerProfileRow | PractitionerProfileRow[] | null
}

function parseUtcDate(dateStr?: string | null): Date | null {
  if (!dateStr) return null
  const trimmed = dateStr.trim()
  const isoDateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed)
  if (isoDateMatch) {
    const year = Number(isoDateMatch[1])
    const month = Number(isoDateMatch[2]) - 1
    const day = Number(isoDateMatch[3])
    const dt = new Date(Date.UTC(year, month, day))
    return Number.isNaN(dt.getTime()) ? null : dt
  }
  const dt = new Date(trimmed)
  return Number.isNaN(dt.getTime()) ? null : dt
}

function calculateAgeFromBirthDate(
  birthDateStr?: string | null,
  referenceDateStr?: string
): string {
  const birthDate = parseUtcDate(birthDateStr)
  if (!birthDate) return ""

  const refDate = parseUtcDate(referenceDateStr) ?? new Date()
  let age = refDate.getUTCFullYear() - birthDate.getUTCFullYear()
  const monthDiff = refDate.getUTCMonth() - birthDate.getUTCMonth()
  if (
    monthDiff < 0 ||
    (monthDiff === 0 && refDate.getUTCDate() < birthDate.getUTCDate())
  ) {
    age--
  }
  return age >= 0 ? `${age} años` : ""
}

function safeDecryptField(value?: string | null): string | undefined {
  if (!value) return undefined
  try {
    return decryptClinicalData(value)
  } catch {
    return value
  }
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

function hydrateMetadataFields(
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

export async function getClinicalRecordByIdServer(
  recordId: string
): Promise<ClinicalRecordItem | null> {
  const supabase = await createClient()

  const selectWithFk =
    "id, patient_id, practitioner_id, specialty, service_type, session_number, price, currency, is_paid, partner_id, status, date, diagnosis, diagnosis_summary, clinical_notes, metadata, custom_metadata, patients(full_name, date_of_birth), profiles!clinical_records_practitioner_id_fkey(full_name, specialty, practitioner_licenses!practitioner_licenses_practitioner_id_fkey(credential_code, credential_type, issuing_body, status), practitioner_specialties(specialty, license_number))"

  const selectFallback =
    "id, patient_id, practitioner_id, specialty, service_type, session_number, price, is_paid, partner_id, status, date, diagnosis, diagnosis_summary, clinical_notes, metadata, custom_metadata, patients(full_name, date_of_birth), profiles(full_name, specialty)"

  const [primaryRes, txRes] = await Promise.all([
    supabase
      .from("clinical_records")
      .select(selectWithFk)
      .eq("id", recordId)
      .maybeSingle(),
    supabase
      .from("financial_transactions")
      .select("currency, payment_method")
      .eq("reference_id", recordId)
      .maybeSingle(),
  ])

  let data: unknown = primaryRes.data
  let error: { message?: string } | null = primaryRes.error

  if (error || !data) {
    const fallbackRes = await supabase
      .from("clinical_records")
      .select(selectFallback)
      .eq("id", recordId)
      .maybeSingle()
    data = fallbackRes.data
    error = fallbackRes.error
  }

  if (error || !data) return null

  const rawRecord = data as unknown as RawClinicalRecordRow
  const linkedTx = txRes.data as {
    currency?: string | null
    payment_method?: PaymentMethodType | null
  } | null

  // Extract patient name and birth date
  const patientObj = Array.isArray(rawRecord.patients)
    ? rawRecord.patients[0]
    : rawRecord.patients
  const patientName = patientObj?.full_name || "Patient Record"
  const patientBirthDate = patientObj?.date_of_birth || ""

  // Extract practitioner information and license from joined relational tables
  let practitionerName = "Unassigned Practitioner (Requires Update)"
  let practitionerCredential = "License not provided / Pending verification"
  let rawCredentialCode = ""
  let issuingBody = ""

  const profileObj = Array.isArray(rawRecord.profiles)
    ? rawRecord.profiles[0]
    : rawRecord.profiles

  if (profileObj) {
    if (profileObj.full_name) {
      practitionerName = profileObj.full_name
    }

    const licenses = profileObj.practitioner_licenses || []
    const activeLicense =
      licenses.find((l) => l.status === "VERIFIED") ?? licenses[0]

    const matchingSpec = (profileObj.practitioner_specialties || []).find(
      (s) => s.specialty === (rawRecord.specialty || "PSYCHOLOGY")
    )

    rawCredentialCode =
      activeLicense?.credential_code || matchingSpec?.license_number || ""
    issuingBody = activeLicense?.issuing_body || ""

    if (rawCredentialCode) {
      practitionerCredential = issuingBody
        ? `${issuingBody} - ${rawCredentialCode}`
        : `F.P.V. / Credential: ${rawCredentialCode}`
    }
  }

  // Parse canonical metadata and fallback custom_metadata
  const parsedPrimaryMeta = parseJsonObject(rawRecord.metadata)
  const parsedCustomMeta = parseJsonObject(rawRecord.custom_metadata)

  const parsedMetadata: Record<string, unknown> = hydrateMetadataFields(
    Object.keys(parsedPrimaryMeta).length > 0
      ? parsedPrimaryMeta
      : parsedCustomMeta
  )

  const recordDate = rawRecord.date || new Date().toISOString().split("T")[0]
  const computedAge = calculateAgeFromBirthDate(patientBirthDate, recordDate)

  // Hydrate general_data and practitioner_credentials for psychology / F.P.V. records
  if ((rawRecord.specialty || "PSYCHOLOGY") === "PSYCHOLOGY") {
    const psychMeta = parsedMetadata as PsychologyReportMetadata

    const existingGeneralData =
      psychMeta.general_data && typeof psychMeta.general_data === "object"
        ? psychMeta.general_data
        : {}

    psychMeta.general_data = {
      ...existingGeneralData,
      birth_date: existingGeneralData.birth_date || patientBirthDate,
      age: existingGeneralData.age || computedAge,
      evaluation_date:
        existingGeneralData.evaluation_date ||
        psychMeta.evaluation_date ||
        recordDate,
      report_date: existingGeneralData.report_date || recordDate,
      schooling:
        existingGeneralData.schooling || psychMeta.education_level || "",
      consultation_reason:
        existingGeneralData.consultation_reason ||
        psychMeta.motive_of_consultation ||
        "",
      exploration_methods:
        Array.isArray(existingGeneralData.exploration_methods) &&
        existingGeneralData.exploration_methods.length > 0
          ? existingGeneralData.exploration_methods
          : Array.isArray(psychMeta.exploration_methods)
            ? psychMeta.exploration_methods
            : [],
    }

    const existingCreds =
      psychMeta.practitioner_credentials &&
      typeof psychMeta.practitioner_credentials === "object"
        ? psychMeta.practitioner_credentials
        : {}

    const hydratedCreds = {
      ...existingCreds,
      name: profileObj?.full_name || existingCreds.name || practitionerName,
      title:
        existingCreds.title ||
        (issuingBody
          ? `Psicólogo/a (${issuingBody})`
          : profileObj?.specialty
            ? `Especialista en ${profileObj.specialty}`
            : "Psicólogo/a"),
      fpv_number: rawCredentialCode || existingCreds.fpv_number || "",
      location:
        existingCreds.location ||
        psychMeta.professional_signature?.location ||
        "Consultorio Psicológico",
    }

    psychMeta.practitioner_credentials = hydratedCreds

    psychMeta.professional_signature = {
      name: practitionerName,
      credential: practitionerCredential,
      location:
        hydratedCreds.location ||
        psychMeta.professional_signature?.location ||
        "Institutional Clinical Center",
    }
  }

  // Decrypt sensitive fields (supporting both diagnosis and diagnosis_summary columns)
  const diagnosisSource = rawRecord.diagnosis || rawRecord.diagnosis_summary
  const decryptedDiagnosis = safeDecryptField(diagnosisSource)
  const decryptedNotes = safeDecryptField(rawRecord.clinical_notes)

  const parsedPrice = Number(rawRecord.price)
  const safePrice =
    rawRecord.price !== undefined &&
    rawRecord.price !== null &&
    Number.isFinite(parsedPrice)
      ? parsedPrice
      : 0

  const effectiveCustomMeta = hydrateMetadataFields(
    Object.keys(parsedCustomMeta).length > 0 ? parsedCustomMeta : parsedMetadata
  )

  const resolvedCurrency = rawRecord.currency || linkedTx?.currency || "USD"

  const resolvedPaymentMethod: PaymentMethodType | null =
    linkedTx?.payment_method ??
    (rawRecord.partner_id ? "CORPORATE_AGREEMENT" : null)

  return {
    id: rawRecord.id,
    patient_id: rawRecord.patient_id,
    patient: patientName,
    specialty: rawRecord.specialty || "PSYCHOLOGY",
    service_type: rawRecord.service_type || "THERAPIES",
    session_number: Number(rawRecord.session_number) || 1,
    session: Number(rawRecord.session_number) || 1,
    price: safePrice,
    currency: resolvedCurrency,
    is_paid: Boolean(rawRecord.is_paid),
    payment_method: resolvedPaymentMethod,
    partner_id: rawRecord.partner_id || null,
    status: rawRecord.status || "COMPLETED",
    date: recordDate,
    diagnosis: decryptedDiagnosis,
    diagnosis_summary: decryptedDiagnosis,
    clinical_notes: decryptedNotes,
    metadata: parsedMetadata as
      | PsychologyReportMetadata
      | GeneralOrOdontologyMetadata
      | Record<string, unknown>,
    custom_metadata: effectiveCustomMeta as
      | PsychologyReportMetadata
      | GeneralOrOdontologyMetadata
      | Record<string, unknown>,
  }
}
