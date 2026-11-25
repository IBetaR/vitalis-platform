import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { signDentalInformedConsentAction } from "@/app/actions/dental-consents"
import { createPsychologyReportAction } from "@/app/actions/psychology"
import { verifyDocumentSignatureHash } from "@/lib/security/document-signature"
import { isEncryptedClinicalPayload } from "@/lib/security/encryption"
import { AUDIT_ACTIONS } from "@/lib/auth/server-guard"

vi.mock("next-intl/server", () => ({
  getTranslations: vi.fn(
    async (ns?: string) => (key: string) => (ns ? `${ns}.${key}` : key)
  ),
}))

vi.mock("@/lib/api/request-ip", () => ({
  getClientIpAddress: vi.fn().mockResolvedValue("198.51.100.25"),
}))

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
}))

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}))

vi.mock("@/lib/api/psychology", () => ({
  assertPsychologyAccess: vi.fn().mockResolvedValue({ allowed: true }),
  computeAgeLabel: vi.fn().mockReturnValue("28 años"),
  resolvePractitionerSigner: vi.fn().mockResolvedValue({
    practitioner_license_id: "77777777-7777-4777-8777-777777777777",
    signature: {
      name: "Dra. María Psicóloga",
      title: "Psicóloga Clínica",
      license_code: "FPV-7040",
      location: "Consultorio Central",
    },
  }),
}))

vi.mock("next-intl/server", () => ({
  getTranslations: vi.fn(async (ns?: string) => (key: string) =>
    ns ? `${ns}.${key}` : key
  ),
}))

const TEST_KEY = "d".repeat(64)
const DENTAL_RECORD_ID = "11111111-1111-4111-8111-111111111111"
const PSYCH_RECORD_ID = "22222222-2222-4222-8222-222222222222"
const PATIENT_ID = "33333333-3333-4333-8333-333333333333"
const DENTIST_ID = "44444444-4444-4444-8444-444444444444"
const PSYCHOLOGIST_ID = "55555555-5555-4555-8555-555555555555"

describe("Document signature wiring in dental-consents and psychology actions", () => {
  const originalKey = process.env.CLINICAL_ENCRYPTION_KEY

  beforeEach(() => {
    vi.clearAllMocks()
    process.env.CLINICAL_ENCRYPTION_KEY = TEST_KEY
  })

  afterEach(() => {
    if (originalKey === undefined) {
      delete process.env.CLINICAL_ENCRYPTION_KEY
    } else {
      process.env.CLINICAL_ENCRYPTION_KEY = originalKey
    }
  })

  it("signs dental informed consent with canonical SHA-256 hash verifiable from decrypted output", async () => {
    const { createClient } = await import("@/lib/supabase/server")
    let insertedRow: Record<string, unknown> | null = null
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null })

    const sb = {
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { id: DENTIST_ID, email: "dentist@example.com" } },
          error: null,
        }),
      },
      rpc,
      from: vi.fn((table: string) => {
        if (table === "profiles") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({
              data: {
                id: DENTIST_ID,
                full_name: "Dr. Dental",
                email: "dentist@example.com",
                role: "DENTIST",
                specialty: "DENTISTRY",
                is_active: true,
                is_department_head: false,
              },
              error: null,
            }),
          }
        }
        if (table === "practitioner_specialties") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockResolvedValue({ data: [], error: null }),
          }
        }
        if (table === "patient_assignments") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({
              data: { id: "assign-1" },
              error: null,
            }),
          }
        }
        if (table === "dental_informed_consents") {
          return {
            insert: vi.fn((row: Record<string, unknown>) => {
              insertedRow = row
              return {
                select: vi.fn().mockReturnValue({
                  single: vi.fn().mockResolvedValue({ data: row, error: null }),
                }),
              }
            }),
          }
        }
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
        }
      }),
    }

    vi.mocked(createClient).mockResolvedValue(sb as never)

    const res = await signDentalInformedConsentAction({
      dentalRecordId: DENTAL_RECORD_ID,
      patientId: PATIENT_ID,
      treatmentPlace: "Clínica Vitalis Centro",
      patientName: "Juan Pérez",
      identificationNumber: "V-12345678",
      medicalStaffName: "Dr. Dental",
      medicalStaffLicenseCode: "COV-9876",
      consentMainContent:
        "Autorizo el tratamiento endodóntico en pieza 36 tras explicación de riesgos.",
      recommendations: "Evitar alimentos duros 48h",
      indications: "Analgésico según prescripción",
      observations: "Sin alergias conocidas",
      stillOnTreatment: true,
      consentFinalContent: "Acepto los términos del consentimiento informado.",
      giveConsent: true,
    })

    expect(res.success).toBe(true)
    expect(insertedRow).not.toBeNull()
    expect(isEncryptedClinicalPayload(String(insertedRow!.consent_main_content))).toBe(true)
    expect(isEncryptedClinicalPayload(String(insertedRow!.identification_number))).toBe(true)

    const consent = res.data!
    expect(consent.id).toBeTruthy()
    expect(consent.signed_at).toBeTruthy()
    expect(consent.signature_hash).toMatch(/^[0-9a-f]{64}$/)
    expect(consent.identification_number).toBe("V-12345678")

    // Verify signature reconstructs identically from decrypted fields
    const isValid = verifyDocumentSignatureHash(
      {
        documentId: consent.id!,
        documentType: "DENTAL_INFORMED_CONSENT",
        signerId: DENTIST_ID,
        signedAt: consent.signed_at!,
        content: {
          dentalRecordId: consent.dental_record_id,
          patientId: consent.patient_id,
          treatmentPlace: consent.treatment_place,
          patientName: consent.patient_name,
          identificationNumber: consent.identification_number,
          medicalStaffName: consent.medical_staff_name,
          medicalStaffLicenseCode: consent.medical_staff_license_code,
          consentMainContent: consent.consent_main_content,
          recommendations: consent.recommendations ?? "",
          indications: consent.indications ?? "",
          observations: consent.observations ?? "",
          stillOnTreatment: consent.still_on_treatment,
          treatmentAbandonment: consent.treatment_abandonment ?? "",
          consentFinalContent: consent.consent_final_content ?? "",
          giveConsent: consent.give_consent,
        },
      },
      consent.signature_hash!
    )
    expect(isValid).toBe(true)
  })

  it("persists a verifiable SHA-256 signature_hash for FINALIZED psychology reports and null for DRAFT", async () => {
    const { createClient } = await import("@/lib/supabase/server")
    const insertedReports: Record<string, unknown>[] = []
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null })

    const sb = {
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { id: PSYCHOLOGIST_ID, email: "psy@example.com" } },
          error: null,
        }),
      },
      rpc,
      from: vi.fn((table: string) => {
        if (table === "profiles") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({
              data: {
                id: PSYCHOLOGIST_ID,
                full_name: "Dra. María Psicóloga",
                email: "psy@example.com",
                role: "PSYCHOLOGIST",
                specialty: "PSYCHOLOGY",
                is_active: true,
                is_department_head: false,
              },
              error: null,
            }),
          }
        }
        if (table === "practitioner_specialties") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockResolvedValue({ data: [], error: null }),
          }
        }
        if (table === "patient_assignments") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({
              data: { id: "assign-psy" },
              error: null,
            }),
          }
        }
        if (table === "psychology_records") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            is: vi.fn().mockReturnThis(),
            single: vi.fn().mockResolvedValue({
              data: {
                id: PSYCH_RECORD_ID,
                practitioner_id: PSYCHOLOGIST_ID,
                patient_id: PATIENT_ID,
                specialty: "PSYCHOLOGY",
              },
              error: null,
            }),
          }
        }
        if (table === "patients") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            is: vi.fn().mockReturnThis(),
            single: vi.fn().mockResolvedValue({
              data: { id: PATIENT_ID, date_of_birth: "1998-05-12" },
              error: null,
            }),
          }
        }
        if (table === "psychology_reports") {
          return {
            insert: vi.fn((row: Record<string, unknown>) => {
              insertedReports.push(row)
              return {
                select: vi.fn().mockReturnValue({
                  single: vi.fn().mockResolvedValue({
                    data: { id: row.id },
                    error: null,
                  }),
                }),
              }
            }),
          }
        }
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
        }
      }),
    }

    vi.mocked(createClient).mockResolvedValue(sb as never)

    const baseInput = {
      psychology_record_id: PSYCH_RECORD_ID,
      patient_id: PATIENT_ID,
      country_code: "VE" as const,
      session_number: 1,
      report_type: "INITIAL_EVALUATION" as const,
      evaluation_date: "2026-11-25",
      report_date: "2026-11-25",
      motive_of_consultation: "Ansiedad laboral persistente",
      exploration_methods: ["Entrevista clínica", "Observación conductual"],
      primary_diagnosis: "F41.1 Trastorno de ansiedad generalizada",
      secondary_diagnoses: [],
      applied_tests: ["BAI"],
      recommendations: ["Terapia cognitivo-conductual"],
      cognitive_affective_areas: { mood: "Ansioso" },
      intervention_areas: { follow_up_and_goals: "Control en 15 días" },
    }

    // 1. DRAFT report must NOT be signed
    const draftRes = await createPsychologyReportAction({
      ...baseInput,
      status: "DRAFT",
    })
    expect(draftRes.success).toBe(true)
    expect(draftRes.signatureHash).toBeNull()
    expect(insertedReports[0].signed_at).toBeNull()
    expect(insertedReports[0].signature_hash).toBeNull()

    // 2. FINALIZED report must compute and audit canonical SHA-256 signature_hash
    const finalRes = await createPsychologyReportAction({
      ...baseInput,
      status: "FINALIZED",
    })
    expect(finalRes.success).toBe(true)
    expect(finalRes.signatureHash).toMatch(/^[0-9a-f]{64}$/)

    const saved = insertedReports[1]
    expect(saved.id).toBe(finalRes.reportId)
    expect(saved.signature_hash).toBe(finalRes.signatureHash)
    expect(saved.signed_at).toBeTruthy()
    expect(isEncryptedClinicalPayload(String(saved.primary_diagnosis))).toBe(true)

    const verified = verifyDocumentSignatureHash(
      {
        documentId: String(saved.id),
        documentType: "PSYCHOLOGY_REPORT",
        signerId: PSYCHOLOGIST_ID,
        signedAt: String(saved.signed_at),
        content: {
          reportCode: saved.report_code,
          psychologyRecordId: PSYCH_RECORD_ID,
          appointmentId: null,
          patientId: PATIENT_ID,
          practitionerId: PSYCHOLOGIST_ID,
          practitionerLicenseId: "77777777-7777-4777-8777-777777777777",
          countryCode: "VE",
          regulatoryBody: "FPV",
          sessionNumber: 1,
          reportType: "INITIAL_EVALUATION",
          evaluationDate: "2026-11-25",
          evaluationPeriod: null,
          reportDate: "2026-11-25",
          patientAgeAtEval: "28 años",
          educationLevel: null,
          motiveOfConsultation: "Ansiedad laboral persistente",
          explorationMethods: ["Entrevista clínica", "Observación conductual"],
          physicalAppearance: null,
          behaviorDuringEvaluation: null,
          cognitiveAffectiveAreas: { mood: "Ansioso" },
          appliedTests: ["BAI"],
          testsSummary: null,
          primaryDiagnosis: "F41.1 Trastorno de ansiedad generalizada",
          secondaryDiagnoses: [],
          generalConclusion: null,
          recommendations: ["Terapia cognitivo-conductual"],
          interventionAreas: { follow_up_and_goals: "Control en 15 días" },
          professionalSignature: saved.professional_signature,
        },
      },
      String(saved.signature_hash)
    )
    expect(verified).toBe(true)

    expect(rpc).toHaveBeenCalledWith(
      "record_security_audit_event",
      expect.objectContaining({
        p_action_type: AUDIT_ACTIONS.SIGN_PSYCHOLOGY_REPORT,
        p_target_table: "psychology_reports",
        p_target_record_id: finalRes.reportId,
        p_metadata: expect.objectContaining({
          signatureHash: finalRes.signatureHash,
          signedAt: saved.signed_at,
        }),
      })
    )
  })
})
