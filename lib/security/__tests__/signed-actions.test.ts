import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  issueDentalConsentAction,
  respondToDentalConsentAction,
  revokeDentalConsentAction,
  signDentalInformedConsentAction,
} from "@/app/actions/dental-consents"
import { createPsychologyReportAction } from "@/app/actions/psychology"
import {
  buildFinalTwoPartyConsentHash,
  buildPractitionerConsentHash,
} from "@/lib/security/dental-consent-crypto"
import { verifyDocumentSignatureHash } from "@/lib/security/document-signature"
import { isEncryptedClinicalPayload } from "@/lib/security/encryption"
import { AUDIT_ACTIONS } from "@/lib/auth/server-guard"

vi.mock("next-intl/server", () => ({
  getTranslations: vi.fn(
    async (ns?: string) => (key: string) => (ns ? `${ns}.${key}` : key)
  ),
}))

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => ({
    get: (name: string) =>
      name.toLowerCase() === "user-agent" ? "VitalisTestBrowser/1.0" : null,
  })),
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

const TEST_KEY = "d".repeat(64)
const DENTAL_RECORD_ID = "11111111-1111-4111-8111-111111111111"
const PSYCH_RECORD_ID = "22222222-2222-4222-8222-222222222222"
const PATIENT_ID = "33333333-3333-4333-8333-333333333333"
const DENTIST_ID = "44444444-4444-4444-8444-444444444444"
const PSYCHOLOGIST_ID = "55555555-5555-4555-8555-555555555555"
const PATIENT_USER_ID = "66666666-6666-4666-8666-666666666666"

describe("Two-party dental E-Consent and psychology document signature actions", () => {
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

  it("completes full two-party flow: practitioner issues -> patient signs in portal -> patient revokes", async () => {
    const { createClient } = await import("@/lib/supabase/server")
    let storedConsent: Record<string, unknown> | null = null
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null })

    const makeMockClient = (actor: {
      id: string
      email: string
      full_name: string
      role: string
      specialty: string | null
    }) => ({
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { id: actor.id, email: actor.email } },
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
                ...actor,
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
        if (table === "patients") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            is: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({
              data: { id: PATIENT_ID, document_number: "V-12345678" },
              error: null,
            }),
          }
        }
        if (table === "dental_informed_consents") {
          return {
            insert: vi.fn((row: Record<string, unknown>) => {
              storedConsent = { ...row }
              return {
                select: vi.fn().mockReturnValue({
                  single: vi.fn().mockResolvedValue({
                    data: storedConsent,
                    error: null,
                  }),
                }),
              }
            }),
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({
              data: storedConsent,
              error: null,
            }),
            update: vi.fn((patch: Record<string, unknown>) => {
              storedConsent = { ...(storedConsent ?? {}), ...patch }
              return {
                eq: vi.fn().mockReturnValue({
                  select: vi.fn().mockReturnValue({
                    single: vi.fn().mockResolvedValue({
                      data: storedConsent,
                      error: null,
                    }),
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
    })

    // Step 1: Dentist issues consent awaiting patient approval
    vi.mocked(createClient).mockResolvedValue(
      makeMockClient({
        id: DENTIST_ID,
        email: "dentist@example.com",
        full_name: "Dr. Dental",
        role: "DENTIST",
        specialty: "DENTISTRY",
      }) as never
    )

    const issueRes = await issueDentalConsentAction({
      dentalRecordId: DENTAL_RECORD_ID,
      patientId: PATIENT_ID,
      treatmentPlace: "Clínica Vitalis Centro",
      patientName: "Juan Pérez",
      identificationNumber: "V-12345678",
      medicalStaffName: "Dr. Dental",
      medicalStaffLicenseCode: "COV-9876",
      consentMainContent:
        "Autorizo el tratamiento endodóntico en pieza 36 tras explicación de riesgos y alternativas.",
      recommendations: "Evitar alimentos duros 48h",
      expiresInHours: 72,
    })

    expect(issueRes.success).toBe(true)
    const issued = issueRes.data!
    expect(issued.status).toBe("PENDING_PATIENT_SIGNATURE")
    expect(issued.give_consent).toBe(false)
    expect(issued.signature_hash).toBeNull()
    expect(issued.practitioner_signature_hash).toMatch(/^[0-9a-f]{64}$/)
    expect(
      isEncryptedClinicalPayload(String(storedConsent!.identification_number))
    ).toBe(true)

    const expectedPractitionerHash = buildPractitionerConsentHash({
      consentId: issued.id!,
      practitionerId: DENTIST_ID,
      issuedAt: issued.practitioner_signed_at!,
      terms: {
        dentalRecordId: DENTAL_RECORD_ID,
        patientId: PATIENT_ID,
        treatmentPlace: "Clínica Vitalis Centro",
        patientName: "Juan Pérez",
        identificationNumber: "V-12345678",
        medicalStaffName: "Dr. Dental",
        medicalStaffLicenseCode: "COV-9876",
        consentMainContent:
          "Autorizo el tratamiento endodóntico en pieza 36 tras explicación de riesgos y alternativas.",
        recommendations: "Evitar alimentos duros 48h",
        indications: "",
        observations: "",
        stillOnTreatment: true,
        treatmentAbandonment: "",
        consentFinalContent: "",
      },
    })
    expect(issued.practitioner_signature_hash).toBe(expectedPractitionerHash)

    // Step 1b: Dentist CANNOT impersonate patient via respondToDentalConsentAction
    const impersonationRes = await respondToDentalConsentAction({
      consentId: issued.id!,
      decision: "SIGN",
      hasReadAndUnderstood: true,
      typedFullName: "Juan Pérez",
    })
    expect(impersonationRes.success).toBe(false)
    expect(impersonationRes.error).toMatch(/Forbidden/i)

    // Step 2: Authenticated PATIENT reviews & signs in Patient Portal
    vi.mocked(createClient).mockResolvedValue(
      makeMockClient({
        id: PATIENT_USER_ID,
        email: "juan@example.com",
        full_name: "Juan Pérez",
        role: "PATIENT",
        specialty: null,
      }) as never
    )

    // Reject wrong document number confirmation
    const badDocRes = await respondToDentalConsentAction({
      consentId: issued.id!,
      decision: "SIGN",
      hasReadAndUnderstood: true,
      typedFullName: "Juan Pérez",
      documentNumberConfirmation: "WRONG-999",
    })
    expect(badDocRes.success).toBe(false)
    expect(badDocRes.error).toMatch(/Document number/i)

    const signRes = await respondToDentalConsentAction({
      consentId: issued.id!,
      decision: "SIGN",
      hasReadAndUnderstood: true,
      typedFullName: "Juan Pérez",
      documentNumberConfirmation: "V-12345678",
      signerRole: "PATIENT",
    })

    expect(signRes.success).toBe(true)
    const signed = signRes.data!
    expect(signed.status).toBe("SIGNED")
    expect(signed.give_consent).toBe(true)
    expect(signed.verification_method).toBe("PORTAL_SESSION")
    expect(signed.patient_signer_user_id).toBe(PATIENT_USER_ID)
    expect(signed.patient_ip_address).toBe("198.51.100.25")
    expect(signed.patient_user_agent).toBe("VitalisTestBrowser/1.0")
    expect(signed.signature_hash).toMatch(/^[0-9a-f]{64}$/)

    const expectedTwoPartyHash = buildFinalTwoPartyConsentHash({
      consentId: signed.id!,
      signerId: PATIENT_USER_ID,
      signedAt: signed.signed_at!,
      practitionerId: DENTIST_ID,
      practitionerSignatureHash: signed.practitioner_signature_hash ?? null,
      verificationMethod: "PORTAL_SESSION",
      signerRole: "PATIENT",
      patientTypedName: "Juan Pérez",
      terms: {
        dentalRecordId: signed.dental_record_id,
        patientId: signed.patient_id,
        treatmentPlace: signed.treatment_place,
        patientName: signed.patient_name,
        identificationNumber: signed.identification_number,
        medicalStaffName: signed.medical_staff_name,
        medicalStaffLicenseCode: signed.medical_staff_license_code,
        consentMainContent: signed.consent_main_content,
        recommendations: signed.recommendations ?? "",
        indications: signed.indications ?? "",
        observations: signed.observations ?? "",
        stillOnTreatment: signed.still_on_treatment,
        treatmentAbandonment: signed.treatment_abandonment ?? "",
        consentFinalContent: signed.consent_final_content ?? "",
      },
    })
    expect(signed.signature_hash).toBe(expectedTwoPartyHash)

    // Step 3: Patient revokes consent while preserving original signature hash
    const revokeRes = await revokeDentalConsentAction({
      consentId: signed.id!,
      reason: "Decidí posponer el tratamiento por motivos personales.",
    })
    expect(revokeRes.success).toBe(true)
    expect(revokeRes.data!.status).toBe("REVOKED")
    expect(revokeRes.data!.revoked_at).toBeTruthy()
    expect(revokeRes.data!.revocation_reason).toBe(
      "Decidí posponer el tratamiento por motivos personales."
    )
    expect(revokeRes.data!.signature_hash).toBe(signed.signature_hash)
    expect(
      isEncryptedClinicalPayload(String(storedConsent!.revocation_reason))
    ).toBe(true)
  })

  it("signs chairside dental informed consent for a minor via LEGAL_GUARDIAN with encrypted guardian ID", async () => {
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
      patientName: "Lucas Pérez (Menor)",
      identificationNumber: "V-55443322",
      medicalStaffName: "Dr. Dental",
      medicalStaffLicenseCode: "COV-9876",
      consentMainContent:
        "Autorizo el tratamiento ortodóntico interceptivo para mi hijo menor de edad.",
      giveConsent: true,
      verificationMethod: "CHAIRSIDE_KIOSK",
      signerRole: "LEGAL_GUARDIAN",
      patientTypedName: "María Pérez",
      guardianName: "María Pérez",
      guardianIdentificationNumber: "V-11223344",
      guardianRelationship: "Madre",
    })

    expect(res.success).toBe(true)
    expect(insertedRow).not.toBeNull()
    expect(
      isEncryptedClinicalPayload(
        String(insertedRow!.guardian_identification_number)
      )
    ).toBe(true)
    expect(res.data!.verification_method).toBe("LEGAL_GUARDIAN")
    expect(res.data!.guardian_identification_number).toBe("V-11223344")
    expect(res.data!.signature_hash).toMatch(/^[0-9a-f]{64}$/)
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
    expect(isEncryptedClinicalPayload(String(saved.primary_diagnosis))).toBe(
      true
    )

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
