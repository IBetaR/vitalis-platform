/**
 * @file clinical-records.ts
 * @description Server actions for securely creating and updating clinical records with Zod validation,
 * AES-256-GCM encryption, dual-column metadata synchronization, RBAC enforcement,
 * practitioner license hydration, and ledger synchronization.
 */

"use server"

import { createClient } from "@/lib/supabase/server"
import { encryptClinicalData } from "@/lib/security/encryption"
import { revalidatePath } from "next/cache"
import { createClinicalRecordSchema } from "@/lib/schemas/clinical"

function computeAgeLabel(
  birthDateStr?: string | null,
  referenceDateStr?: string
): string {
  if (!birthDateStr) return ""
  const birthDate = new Date(birthDateStr)
  if (Number.isNaN(birthDate.getTime())) return ""

  const refDate = referenceDateStr ? new Date(referenceDateStr) : new Date()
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

export async function upsertClinicalRecordAction(input: unknown) {
  const rawInput = (input || {}) as Record<string, unknown>
  const normalizedInput = {
    ...rawInput,
    diagnosis_summary: rawInput.diagnosis_summary || rawInput.diagnosis || "",
  }

  // 1. Validate incoming payload against strict Zod schema
  const parsedResult = createClinicalRecordSchema.safeParse(normalizedInput)
  if (!parsedResult.success) {
    const errorMessages = parsedResult.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join(", ")
    throw new Error(`Validation failed: ${errorMessages}`)
  }

  const data = parsedResult.data
  const supabase = await createClient()

  // 2. Verify user authentication and active session
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    throw new Error("Unauthorized: Active session required.")
  }

  // 3. Validate authorized clinical roles from profiles table (using exact columns)
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, full_name, role, is_active, specialty")
    .eq("id", user.id)
    .maybeSingle()

  if (profileError || !profile || !profile.is_active) {
    console.error("Profile check failed:", {
      userId: user.id,
      profileError: profileError?.message,
    })
    throw new Error("Forbidden: User profile not found or inactive.")
  }

  const allowedRoles = [
    "SYSTEM_ADMIN",
    "CLINICAL_DIRECTOR",
    "PSYCHOLOGIST",
    "PRACTITIONER",
    "ADMIN",
    "HEAD",
    "DIRECTOR",
  ]

  if (!allowedRoles.includes(profile.role)) {
    throw new Error(
      "Forbidden: You do not have permissions to manage clinical records."
    )
  }

  // Fetch practitioner license from practitioner_licenses (and fallback to practitioner_specialties)
  const [{ data: licenses }, { data: specRow }] = await Promise.all([
    supabase
      .from("practitioner_licenses")
      .select("credential_code, credential_type, issuing_body, status")
      .eq("practitioner_id", user.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("practitioner_specialties")
      .select("license_number, specialty")
      .eq("practitioner_id", user.id)
      .eq("specialty", data.specialty)
      .maybeSingle(),
  ])

  const activeLicense =
    licenses?.find((l) => l.status === "VERIFIED") ?? licenses?.[0] ?? null

  const resolvedLicenseCode =
    activeLicense?.credential_code || specRow?.license_number || ""

  const resolvedTitle = activeLicense?.issuing_body
    ? `Psicólogo/a (${activeLicense.issuing_body})`
    : profile.specialty
      ? `Especialista en ${profile.specialty}`
      : "Psicólogo/a"

  // Fetch patient data to hydrate F.P.V. general_data fields
  const { data: patientRow } = await supabase
    .from("patients")
    .select("full_name, date_of_birth, partner_id")
    .eq("id", data.patient_id)
    .maybeSingle()

  // 4. Encrypt sensitive health data (AES-256-GCM)
  const encryptedDiagnosis = encryptClinicalData(data.diagnosis_summary)
  const encryptedNotes = encryptClinicalData(data.clinical_notes)

  const serviceType = data.service_type || "THERAPIES"
  const rawPrice = Number(data.price)
  const price = Number.isFinite(rawPrice) && rawPrice >= 0 ? rawPrice : 0.0
  const isPaid = Boolean(data.is_paid)
  const partnerId = data.partner_id ?? patientRow?.partner_id ?? null
  const isCorporate = Boolean(partnerId)
  const sessionNumber = Math.max(1, Number(data.session_number) || 1)

  const incomingMeta =
    (data.custom_metadata as Record<string, unknown> | undefined) ??
    (rawInput.metadata as Record<string, unknown> | undefined) ??
    {}

  const targetRecordId = (rawInput.record_id as string | undefined) || undefined
  const recordDate = new Date().toISOString().split("T")[0]

  // Hydrate general_data and practitioner_credentials for psychology records
  let finalMetadata: Record<string, unknown> = incomingMeta
  if (data.specialty === "PSYCHOLOGY") {
    const existingGeneralData =
      incomingMeta.general_data && typeof incomingMeta.general_data === "object"
        ? (incomingMeta.general_data as Record<string, unknown>)
        : {}

    const birthDate =
      (existingGeneralData.birth_date as string | undefined) ||
      patientRow?.date_of_birth ||
      ""
    const ageLabel =
      (existingGeneralData.age as string | undefined) ||
      computeAgeLabel(birthDate, recordDate)

    const existingCreds =
      incomingMeta.practitioner_credentials &&
      typeof incomingMeta.practitioner_credentials === "object"
        ? (incomingMeta.practitioner_credentials as Record<string, unknown>)
        : {}

    finalMetadata = {
      ...incomingMeta,
      general_data: {
        ...existingGeneralData,
        birth_date: birthDate,
        age: ageLabel,
        evaluation_date:
          (existingGeneralData.evaluation_date as string | undefined) ||
          (incomingMeta.evaluation_date as string | undefined) ||
          recordDate,
        report_date:
          (existingGeneralData.report_date as string | undefined) || recordDate,
        schooling:
          (existingGeneralData.schooling as string | undefined) ||
          (incomingMeta.education_level as string | undefined) ||
          "",
        consultation_reason:
          (existingGeneralData.consultation_reason as string | undefined) ||
          (incomingMeta.motive_of_consultation as string | undefined) ||
          "",
        exploration_methods: Array.isArray(
          existingGeneralData.exploration_methods
        )
          ? existingGeneralData.exploration_methods
          : Array.isArray(incomingMeta.exploration_methods)
            ? incomingMeta.exploration_methods
            : [],
      },
      practitioner_credentials: {
        ...existingCreds,
        name:
          profile.full_name ||
          (existingCreds.name as string | undefined) ||
          "Especialista",
        title: (existingCreds.title as string | undefined) || resolvedTitle,
        fpv_number:
          resolvedLicenseCode ||
          (existingCreds.fpv_number as string | undefined) ||
          "",
        location:
          (existingCreds.location as string | undefined) ||
          "Consultorio Psicológico",
      },
    }
  }

  let persistedRecordId: string | undefined = targetRecordId

  if (targetRecordId) {
    // --- UPDATE EXISTING RECORD ---
    const { error } = await supabase
      .from("clinical_records")
      .update({
        practitioner_id: user.id,
        specialty: data.specialty,
        service_type: serviceType,
        session_number: sessionNumber,
        diagnosis_summary: encryptedDiagnosis,
        diagnosis: encryptedDiagnosis,
        clinical_notes: encryptedNotes,
        price: price,
        is_paid: isPaid,
        partner_id: partnerId,
        metadata: finalMetadata,
        custom_metadata: finalMetadata,
        updated_at: new Date().toISOString(),
      })
      .eq("id", targetRecordId)

    if (error) {
      console.error("Error updating clinical record:", error.message)
      throw new Error(error.message)
    }
  } else {
    // --- INSERT NEW RECORD ---
    const { data: newRecord, error } = await supabase
      .from("clinical_records")
      .insert({
        patient_id: data.patient_id,
        practitioner_id: user.id,
        specialty: data.specialty,
        service_type: serviceType,
        session_number: sessionNumber,
        diagnosis_summary: encryptedDiagnosis,
        diagnosis: encryptedDiagnosis,
        clinical_notes: encryptedNotes,
        price: price,
        is_paid: isPaid,
        partner_id: partnerId,
        metadata: finalMetadata,
        custom_metadata: finalMetadata,
        status: "COMPLETED",
        date: recordDate,
      })
      .select("id")
      .single()

    if (error || !newRecord) {
      console.error("Error creating clinical record:", error?.message)
      throw new Error(error?.message || "Failed to create clinical record.")
    }

    persistedRecordId = newRecord.id
  }

  // 5. Synchronize with Financial Transactions Ledger (Idempotent Upsert)
  if (persistedRecordId && price > 0) {
    const paymentStatus = isPaid ? "PAID" : "PENDING"
    const paidAt = isPaid ? new Date().toISOString() : null

    const { error: txError } = await supabase
      .from("financial_transactions")
      .upsert(
        {
          practitioner_id: user.id,
          service_type: serviceType,
          reference_id: persistedRecordId,
          amount: price,
          status: "CONFIRMED",
          payment_status: paymentStatus,
          payment_method: isCorporate ? "CORPORATE_AGREEMENT" : "CASH",
          is_corporate_billing: isCorporate,
          billed_to_partner_id: partnerId,
          paid_at: paidAt,
        },
        { onConflict: "reference_id" }
      )

    if (txError) {
      console.error(
        "Warning: Clinical record saved but ledger sync failed:",
        txError.message
      )
    }
  }

  revalidatePath(`/dashboard/patients/${data.patient_id}`)
  if (persistedRecordId) {
    revalidatePath(`/dashboard/records/${persistedRecordId}`)
  }

  return { success: true, recordId: persistedRecordId }
}
