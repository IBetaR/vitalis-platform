/**
 * @file psychology.ts
 * @description Server-only queries for longitudinal psychology records, F.P.V. reports,
 * AES-256-GCM decryption, dynamic patient age computation, and practitioner credential resolution.
 */

import "server-only"

import { getTranslations } from "next-intl/server"
import { createClient } from "@/lib/supabase/server"
import {
  decryptClinicalData,
  decryptNullableClinicalData,
} from "@/lib/security/encryption"
import type {
  CognitiveAffectiveAreas,
  ProfessionalSignature,
  PsychologyInterventionAreas,
  PsychologyPatientSummary,
  PsychologyRecord,
  PsychologyReport,
  PsychologyWorkspaceData,
} from "@/lib/types/psychology"

const ALLOWED_PSYCHOLOGY_SPECIALTIES = new Set([
  "PSYCHOLOGY",
  "NEURODEVELOPMENT",
  "PSYCHIATRY",
])

const ADMIN_OVERRIDE_ROLES = new Set(["SYSTEM_ADMIN", "CLINICAL_DIRECTOR"])

export interface ResolvedPractitionerSigner {
  practitioner_id: string
  full_name: string
  practitioner_license_id: string | null
  credential_label: string | null
  signature: ProfessionalSignature
}

function decryptStringList(items: unknown): string[] {
  if (!Array.isArray(items)) return []
  return items
    .map((item) =>
      typeof item === "string" ? decryptClinicalData(item).trim() : ""
    )
    .filter(Boolean)
}

function decryptStringMap<T extends Record<string, string | undefined>>(
  raw: unknown
): T {
  if (!raw || typeof raw !== "object") return {} as T
  const result: Record<string, string | undefined> = {}
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof val === "string" && val.trim()) {
      result[key] = decryptClinicalData(val)
    }
  }
  return result as T
}

function resolveCountryAndBody(
  rawCountry?: string | null,
  rawBody?: string | null
): { country_code: string; regulatory_body: string | null } {
  const countryCode = (rawCountry ?? "VE").trim().toUpperCase() || "VE"
  const explicitBody = rawBody ? String(rawBody).trim() : ""
  const regulatoryBody = explicitBody || (countryCode === "VE" ? "FPV" : null)
  return { country_code: countryCode, regulatory_body: regulatoryBody }
}

function hydratePsychologyRecord(
  row: Record<string, unknown>
): PsychologyRecord {
  const { country_code, regulatory_body } = resolveCountryAndBody(
    row.country_code as string | null | undefined,
    row.regulatory_body as string | null | undefined
  )

  return {
    ...(row as unknown as PsychologyRecord),
    country_code,
    regulatory_body,
    motive_of_consultation:
      decryptNullableClinicalData(
        row.motive_of_consultation as string | null | undefined
      ) ?? null,
    background_summary:
      decryptNullableClinicalData(
        row.background_summary as string | null | undefined
      ) ?? null,
    treatment_plan:
      decryptNullableClinicalData(
        row.treatment_plan as string | null | undefined
      ) ?? null,
    treatment_goals: decryptStringList(row.treatment_goals),
    current_diagnosis:
      decryptNullableClinicalData(
        row.current_diagnosis as string | null | undefined
      ) ?? null,
    secondary_diagnoses: decryptStringList(row.secondary_diagnoses),
    metadata:
      row.metadata && typeof row.metadata === "object"
        ? (row.metadata as Record<string, unknown>)
        : {},
  }
}

function hydratePsychologyReport(
  row: Record<string, unknown>,
  patient: PsychologyPatientSummary
): PsychologyReport {
  const { country_code, regulatory_body } = resolveCountryAndBody(
    row.country_code as string | null | undefined,
    row.regulatory_body as string | null | undefined
  )

  const evaluationDate = String(row.evaluation_date ?? "")
  const resolvedAge =
    (row.patient_age_at_eval as string | null | undefined) ??
    computeAgeLabel(patient.date_of_birth, evaluationDate || undefined)

  return {
    ...(row as unknown as PsychologyReport),
    country_code,
    regulatory_body,
    patient_age_at_eval: resolvedAge,
    motive_of_consultation:
      decryptNullableClinicalData(
        row.motive_of_consultation as string | null | undefined
      ) ?? null,
    exploration_methods: decryptStringList(row.exploration_methods),
    physical_appearance:
      decryptNullableClinicalData(
        row.physical_appearance as string | null | undefined
      ) ?? null,
    behavior_during_evaluation:
      decryptNullableClinicalData(
        row.behavior_during_evaluation as string | null | undefined
      ) ?? null,
    cognitive_affective_areas: decryptStringMap<CognitiveAffectiveAreas>(
      row.cognitive_affective_areas
    ),
    applied_tests: decryptStringList(row.applied_tests),
    tests_summary:
      decryptNullableClinicalData(
        row.tests_summary as string | null | undefined
      ) ?? null,
    primary_diagnosis:
      decryptNullableClinicalData(
        row.primary_diagnosis as string | null | undefined
      ) ?? null,
    secondary_diagnoses: decryptStringList(row.secondary_diagnoses),
    general_conclusion:
      decryptNullableClinicalData(
        row.general_conclusion as string | null | undefined
      ) ?? null,
    recommendations: decryptStringList(row.recommendations),
    intervention_areas: decryptStringMap<PsychologyInterventionAreas>(
      row.intervention_areas
    ),
    professional_signature:
      row.professional_signature &&
      typeof row.professional_signature === "object"
        ? (row.professional_signature as ProfessionalSignature)
        : {},
    record_snapshot:
      row.record_snapshot && typeof row.record_snapshot === "object"
        ? (row.record_snapshot as Record<string, unknown>)
        : {},
    patient: {
      ...patient,
      computed_age: resolvedAge,
    },
  }
}

export function computeAgeLabel(
  dateOfBirth?: string | null,
  referenceDate?: string | null
): string | null {
  if (!dateOfBirth) return null
  const dob = new Date(dateOfBirth)
  if (Number.isNaN(dob.getTime())) return null

  const ref = referenceDate ? new Date(referenceDate) : new Date()
  if (Number.isNaN(ref.getTime())) return null

  let years = ref.getUTCFullYear() - dob.getUTCFullYear()
  let months = ref.getUTCMonth() - dob.getUTCMonth()
  if (ref.getUTCDate() < dob.getUTCDate()) {
    months -= 1
  }
  if (months < 0) {
    years -= 1
    months += 12
  }
  if (years < 0) return null

  if (years === 0) return `${months} month${months === 1 ? "" : "s"}`
  if (months === 0) return `${years} year${years === 1 ? "" : "s"}`
  return `${years} year${years === 1 ? "" : "s"}, ${months} month${months === 1 ? "" : "s"}`
}

export async function assertPsychologyAccess(
  userId: string
): Promise<{ allowed: boolean; role: string }> {
  const supabase = await createClient()

  const [{ data: profile }, { data: specRows }] = await Promise.all([
    supabase
      .from("profiles")
      .select("role, specialty, is_active, is_department_head")
      .eq("id", userId)
      .single(),
    supabase
      .from("practitioner_specialties")
      .select("specialty")
      .eq("practitioner_id", userId),
  ])

  if (!profile || profile.is_active === false) {
    return { allowed: false, role: "" }
  }

  const normalizedRole = String(profile.role ?? "")
    .trim()
    .toUpperCase()
  if (
    ADMIN_OVERRIDE_ROLES.has(normalizedRole) ||
    Boolean(profile.is_department_head)
  ) {
    return { allowed: true, role: normalizedRole }
  }

  const userSpecialties = new Set<string>([
    ...(profile.specialty
      ? [String(profile.specialty).trim().toUpperCase()]
      : []),
    ...(specRows ?? []).map((r) =>
      String(r.specialty ?? "")
        .trim()
        .toUpperCase()
    ),
  ])

  for (const spec of userSpecialties) {
    if (ALLOWED_PSYCHOLOGY_SPECIALTIES.has(spec)) {
      return { allowed: true, role: normalizedRole }
    }
  }

  return { allowed: false, role: normalizedRole }
}

export async function resolvePractitionerSigner(
  practitionerId: string,
  practiceLocation?: string
): Promise<ResolvedPractitionerSigner> {
  const supabase = await createClient()

  const [{ data: profile }, { data: licenses }, { data: specRow }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("id, full_name")
        .eq("id", practitionerId)
        .single(),
      supabase
        .from("practitioner_licenses")
        .select(
          "id, credential_type, credential_code, issuing_body, jurisdiction, scope, status"
        )
        .eq("practitioner_id", practitionerId)
        .is("deleted_at", null)
        .order("verified_at", { ascending: false, nullsFirst: false }),
      supabase
        .from("practitioner_specialties")
        .select("license_number")
        .eq("practitioner_id", practitionerId)
        .eq("specialty", "PSYCHOLOGY")
        .maybeSingle(),
    ])

  const fullName = profile?.full_name?.trim() || "Practitioner"

  const matchingLicense =
    (licenses ?? []).find(
      (l) =>
        l.status === "VERIFIED" &&
        /psych|neuro|fpv/i.test(
          `${l.scope} ${l.credential_type} ${l.issuing_body}`
        )
    ) ??
    (licenses ?? []).find((l) => l.status === "VERIFIED") ??
    (licenses ?? [])[0] ??
    null

  const credentialLabel = matchingLicense
    ? [
        matchingLicense.credential_type,
        matchingLicense.issuing_body,
        matchingLicense.credential_code,
      ]
        .filter(Boolean)
        .join(" - ")
    : specRow?.license_number
      ? `F.P.V. ${specRow.license_number}`
      : null

  return {
    practitioner_id: practitionerId,
    full_name: fullName,
    practitioner_license_id: matchingLicense?.id ?? null,
    credential_label: credentialLabel,
    signature: {
      name: fullName,
      credential: credentialLabel ?? undefined,
      location: practiceLocation?.trim() || undefined,
    },
  }
}

export async function getPatientPsychologyWorkspace(
  patientId: string,
  currentUserId: string
): Promise<PsychologyWorkspaceData | null> {
  const t = await getTranslations("Psychology")
  const access = await assertPsychologyAccess(currentUserId)
  if (!access.allowed) {
    throw new Error(t("errors.accessDeniedSpecialty"))
  }

  const supabase = await createClient()

  const [{ data: patientRow, error: patientErr }, { data: recordRow }] =
    await Promise.all([
      supabase
        .from("patients")
        .select("id, full_name, document_type, document_number, date_of_birth")
        .eq("id", patientId)
        .is("deleted_at", null)
        .single(),
      supabase
        .from("psychology_records")
        .select("*")
        .eq("patient_id", patientId)
        .is("deleted_at", null)
        .maybeSingle(),
    ])

  if (patientErr || !patientRow) {
    return null
  }

  const patient: PsychologyPatientSummary = {
    id: patientRow.id,
    full_name: patientRow.full_name,
    document_type: patientRow.document_type,
    document_number: patientRow.document_number,
    date_of_birth: patientRow.date_of_birth,
    computed_age: computeAgeLabel(patientRow.date_of_birth),
  }

  if (!recordRow) {
    return {
      patient,
      record: null,
      reports: [],
      nextSessionNumber: 1,
    }
  }

  const hydratedRecord = hydratePsychologyRecord(
    recordRow as Record<string, unknown>
  )

  const { data: reportRows } = await supabase
    .from("psychology_reports")
    .select("*")
    .eq("psychology_record_id", hydratedRecord.id)
    .is("deleted_at", null)
    .order("session_number", { ascending: false })
    .order("evaluation_date", { ascending: false })

  const reports = ((reportRows ?? []) as Array<Record<string, unknown>>).map(
    (rep) => hydratePsychologyReport(rep, patient)
  )

  const maxSession = reports.reduce(
    (max, r) => Math.max(max, Number(r.session_number) || 0),
    0
  )

  return {
    patient,
    record: hydratedRecord,
    reports,
    nextSessionNumber: maxSession + 1,
  }
}
