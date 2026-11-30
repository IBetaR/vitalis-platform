import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  issueDentalConsentAction,
  respondToDentalConsentAction,
  revokeDentalConsentAction,
  signDentalInformedConsentAction,
} from "@/app/actions/dental-consents"
import {
  createDentalReportAction,
  listPatientDentalReportsAction,
  recordDentalReportPaymentAction,
} from "@/app/actions/dental-reports"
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
      name: "Dr. Dental",
      title: "Odontólogo",
      license_code: "COV-9876",
      location: "Consultorio Central",
    },
  }),
}))

vi.mock("@/app/actions/financial", () => ({
  processServiceCompletionAction: vi.fn().mockResolvedValue({
    currency: "ARS",
    paymentReference: "TRF-2026-001",
    transactionId: "99999999-9999-4999-8999-999999999999",
  }),
}))

vi.mock("@/lib/notifications/dispatch", () => ({
  resolvePatientPortalUserId: vi
    .fn()
    .mockResolvedValue("66666666-6666-4666-8666-666666666666"),
  dispatchDomainEvent: vi.fn().mockResolvedValue(undefined),
}))

const TEST_KEY = "d".repeat(64)
const DENTAL_RECORD_ID = "11111111-1111-4111-8111-111111111111"
const SESSION_ID = "12121212-1212-4121-8121-121212121212"
const APPOINTMENT_ID = "13131313-1313-4131-8131-131313131313"
const PSYCH_RECORD_ID = "22222222-2222-4222-8222-222222222222"
const PATIENT_ID = "33333333-3333-4333-8333-333333333333"
const DENTIST_ID = "44444444-4444-4444-8444-444444444444"
const PSYCHOLOGIST_ID = "55555555-5555-4555-8555-555555555555"
const PATIENT_USER_ID = "66666666-6666-4666-8666-666666666666"

describe("Dental reports, two-party dental E-Consent, and signature verification", () => {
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

  it("creates a DRAFT dental report, updates and finalizes it with AES-256-GCM encryption + verifiable SHA-256 signature, and blocks mutating FINALIZED reports", async () => {
    const { createClient } = await import("@/lib/supabase/server")
    const storedReports = new Map<string, Record<string, unknown>>()
    const rpc = vi.fn().mockResolvedValue({ data: "audit-evt-1", error: null })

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
        if (table === "dental_records") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            is: vi.fn().mockReturnThis(),
            single: vi.fn().mockResolvedValue({
              data: {
                id: DENTAL_RECORD_ID,
                practitioner_id: DENTIST_ID,
                patient_id: PATIENT_ID,
                specialty: "DENTISTRY",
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
        if (table === "dental_reports") {
          let filterId: string | null = null
          const chain: Record<string, unknown> = {
            select: vi.fn(() => chain),
            eq: vi.fn((col: string, val: string) => {
              if (col === "id") filterId = val
              return chain
            }),
            is: vi.fn(() => chain),
            order: vi.fn(() => {
              const rows = Array.from(storedReports.values())
              return Object.assign(
                Promise.resolve({ data: rows, error: null }),
                {
                  order: vi.fn().mockResolvedValue({ data: rows, error: null }),
                }
              )
            }),
            maybeSingle: vi.fn(async () => ({
              data: filterId ? (storedReports.get(filterId) ?? null) : null,
              error: null,
            })),
            insert: vi.fn((row: Record<string, unknown>) => {
              storedReports.set(String(row.id), { ...row })
              return {
                select: vi.fn().mockReturnValue({
                  single: vi.fn().mockResolvedValue({
                    data: { id: row.id },
                    error: null,
                  }),
                }),
              }
            }),
            update: vi.fn((patch: Record<string, unknown>) => ({
              eq: vi.fn((col: string, val: string) => {
                if (col === "id") filterId = val
                return {
                  eq: vi.fn(async () => {
                    if (filterId && storedReports.has(filterId)) {
                      storedReports.set(filterId, {
                        ...storedReports.get(filterId)!,
                        ...patch,
                      })
                    }
                    return { error: null }
                  }),
                }
              }),
            })),
          }
          return chain
        }
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
        }
      }),
    }

    vi.mocked(createClient).mockResolvedValue(sb as never)

    const basePayload = {
      dental_record_id: DENTAL_RECORD_ID,
      odontogram_session_id: SESSION_ID,
      appointment_id: APPOINTMENT_ID,
      patient_id: PATIENT_ID,
      country_code: "AR",
      specialty: "DENTISTRY" as const,
      report_type: "SOAP_SESSION" as const,
      session_number: 2,
      evaluation_date: "2026-11-29",
      report_date: "2026-11-29",
      fdi_teeth_involved: ["16", "36"],
      icd10_codes: ["K02.1"],
      snodent_codes: ["147387006"],
      chief_complaint: "Dolor al masticar en molar inferior izquierdo",
      subjective_notes: "Sensibilidad térmica de 48h de evolución",
      objective_findings: "FDI 36 (O): Caries dentinaria profunda",
      assessment_diagnosis: "K02.1 Caries de la dentina en pieza 36",
      procedures_performed: ["Restauración con resina compuesta FDI 36"],
      treatment_plan: "Control oclusal en 7 días",
      prescriptions: ["Ibuprofeno 400mg cada 8h si hay dolor"],
      clinical_justification: "Restauración funcional necesaria",
      recommendations: ["Evitar alimentos muy duros por 24h"],
    }

    // 1. Create DRAFT report -> unsigned, encrypted at rest
    const draftRes = await createDentalReportAction({
      ...basePayload,
      status: "DRAFT",
    })
    expect(draftRes.success).toBe(true)
    expect(draftRes.signatureHash).toBeNull()

    const rawDraft = storedReports.get(draftRes.reportId)!
    expect(rawDraft.status).toBe("DRAFT")
    expect(rawDraft.signed_at).toBeNull()
    expect(
      isEncryptedClinicalPayload(String(rawDraft.chief_complaint_encrypted))
    ).toBe(true)
    expect(
      isEncryptedClinicalPayload(
        String(rawDraft.assessment_diagnosis_encrypted)
      )
    ).toBe(true)

    // 2. Update DRAFT -> FINALIZED -> populates SHA-256 signature & audits
    const finalRes = await createDentalReportAction({
      ...basePayload,
      id: draftRes.reportId,
      status: "FINALIZED",
    })
    expect(finalRes.success).toBe(true)
    expect(finalRes.signatureHash).toMatch(/^[0-9a-f]{64}$/)

    const rawFinal = storedReports.get(draftRes.reportId)!
    expect(rawFinal.status).toBe("FINALIZED")
    expect(rawFinal.signed_at).toBeTruthy()
    expect(rawFinal.signature_hash).toBe(finalRes.signatureHash)

    // 3. Decrypt via listPatientDentalReportsAction & verify canonical SHA-256 hash
    const listed = await listPatientDentalReportsAction(PATIENT_ID)
    expect(listed).toHaveLength(1)
    const decrypted = listed[0]
    expect(decrypted.chief_complaint).toBe(basePayload.chief_complaint)
    expect(decrypted.objective_findings).toBe(basePayload.objective_findings)
    expect(decrypted.procedures_performed).toEqual(
      basePayload.procedures_performed
    )
    expect(decrypted.prescriptions).toEqual(basePayload.prescriptions)
    expect(decrypted.recommendations).toEqual(basePayload.recommendations)

    const isSignatureValid = verifyDocumentSignatureHash(
      {
        documentId: decrypted.id,
        documentType: "DENTAL_REPORT",
        signerId: DENTIST_ID,
        signedAt: decrypted.signed_at!,
        content: {
          reportCode: decrypted.report_code,
          dentalRecordId: DENTAL_RECORD_ID,
          odontogramSessionId: SESSION_ID,
          appointmentId: APPOINTMENT_ID,
          patientId: PATIENT_ID,
          practitionerId: DENTIST_ID,
          countryCode: "AR",
          regulatoryBody: "CORA / Ministerio de Salud",
          specialty: "DENTISTRY",
          reportType: "SOAP_SESSION",
          sessionNumber: 2,
          evaluationDate: "2026-11-29",
          reportDate: "2026-11-29",
          patientAgeAtEval: "28 años",
          fdiTeethInvolved: ["16", "36"],
          icd10Codes: ["K02.1"],
          snodentCodes: ["147387006"],
          chiefComplaint: basePayload.chief_complaint,
          subjectiveNotes: basePayload.subjective_notes,
          objectiveFindings: basePayload.objective_findings,
          radiographicFindings: null,
          periodontalSummary: null,
          assessmentDiagnosis: basePayload.assessment_diagnosis,
          proceduresPerformed: basePayload.procedures_performed,
          treatmentPlan: basePayload.treatment_plan,
          prescriptions: basePayload.prescriptions,
          clinicalJustification: basePayload.clinical_justification,
          referralTargetSpecialty: null,
          referralReason: null,
          prognosis: null,
          recommendations: basePayload.recommendations,
          orthodonticSnapshot: {},
          odontogramDiffSnapshot: {},
          professionalSignature: decrypted.professional_signature,
        },
      },
      decrypted.signature_hash!
    )
    expect(isSignatureValid).toBe(true)

    expect(rpc).toHaveBeenCalledWith(
      "record_security_audit_event",
      expect.objectContaining({
        p_target_table: "dental_reports",
        p_target_record_id: draftRes.reportId,
        p_metadata: expect.objectContaining({
          domain: "DENTAL_REPORT",
          signatureHash: finalRes.signatureHash,
        }),
      })
    )

    // 4. Attempting to mutate a FINALIZED report must throw immutability error
    await expect(
      createDentalReportAction({
        ...basePayload,
        id: draftRes.reportId,
        objective_findings: "Intento de alterar reporte firmado",
        status: "FINALIZED",
      })
    ).rejects.toThrow(/immutable/i)
  })

  it("settles dental report payment, updates record_snapshot.billing, and records audit event", async () => {
    const { createClient } = await import("@/lib/supabase/server")
    const { processServiceCompletionAction } =
      await import("@/app/actions/financial")
    const rpc = vi.fn().mockResolvedValue({ data: "audit-pay-1", error: null })
    let updatedPayload: Record<string, unknown> | null = null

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
        if (table === "dental_reports") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            is: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({
              data: {
                id: "88888888-8888-4888-8888-888888888888",
                report_code: "DEN-2026-02-AB12",
                dental_record_id: DENTAL_RECORD_ID,
                patient_id: PATIENT_ID,
                practitioner_id: DENTIST_ID,
                specialty: "DENTISTRY",
                session_number: 2,
                report_type: "SOAP_SESSION",
                record_snapshot: { existingKey: true },
              },
              error: null,
            }),
            update: vi.fn((patch: Record<string, unknown>) => {
              updatedPayload = patch
              return {
                eq: vi.fn().mockResolvedValue({ error: null }),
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

    const payRes = await recordDentalReportPaymentAction({
      reportId: "88888888-8888-4888-8888-888888888888",
      price: 45000,
      currency: "ARS",
      isPaid: true,
      paymentMethod: "BANK_TRANSFER",
      paymentReference: "TRF-2026-001",
    })

    expect(payRes.success).toBe(true)
    expect(payRes.billing.is_paid).toBe(true)
    expect(payRes.billing.price).toBe(45000)
    expect(processServiceCompletionAction).toHaveBeenCalledWith(
      expect.objectContaining({
        serviceType: "ODONTOLOGY",
        referenceId: "88888888-8888-4888-8888-888888888888",
        price: 45000,
        currency: "ARS",
        isPaid: true,
      })
    )
    expect(updatedPayload).toEqual({
      record_snapshot: expect.objectContaining({
        existingKey: true,
        billing: expect.objectContaining({
          price: 45000,
          currency: "ARS",
          is_paid: true,
          payment_method: "BANK_TRANSFER",
        }),
      }),
    })
    expect(rpc).toHaveBeenCalledWith(
      "record_security_audit_event",
      expect.objectContaining({
        p_action_type: AUDIT_ACTIONS.SETTLE_PAYMENT,
        p_target_table: "financial_transactions",
      })
    )
  })

  it("allows a DENTIST to sign/issue consents even without a patient_assignments row and tolerates missing audit RPC gracefully", async () => {
    const { createClient } = await import("@/lib/supabase/server")
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const rpc = vi.fn().mockResolvedValue({
      data: null,
      error: {
        message:
          "Could not find the function public.record_security_audit_event in the schema cache",
      },
    })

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
          // Simulate no explicit assignment row
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({
              data: null,
              error: null,
            }),
          }
        }
        if (table === "dental_informed_consents") {
          return {
            insert: vi.fn((row: Record<string, unknown>) => ({
              select: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({ data: row, error: null }),
              }),
            })),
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
      treatmentPlace: "Consultorio Odontológico",
      patientName: "Ilich Betancourt Rangel",
      identificationNumber: "12345678",
      medicalStaffName: "Dr. Dental",
      medicalStaffLicenseCode: "1230",
      consentMainContent:
        "He sido informado sobre el diagnóstico clínico, tratamientos alternativos, riesgos y resultados esperados.",
      giveConsent: true,
      verificationMethod: "CHAIRSIDE_KIOSK",
      signerRole: "PATIENT",
    })

    expect(res.success).toBe(true)
    expect(res.data!.status).toBe("SIGNED")
    expect(res.data!.signature_hash).toMatch(/^[0-9a-f]{64}$/)
    errorSpy.mockRestore()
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
    expect(issued.practitioner_signature_hash).toMatch(/^[0-9a-f]{64}$/)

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

    vi.mocked(createClient).mockResolvedValue(
      makeMockClient({
        id: PATIENT_USER_ID,
        email: "juan@example.com",
        full_name: "Juan Pérez",
        role: "PATIENT",
        specialty: null,
      }) as never
    )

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

    const revokeRes = await revokeDentalConsentAction({
      consentId: signed.id!,
      reason: "Decidí posponer el tratamiento por motivos personales.",
    })
    expect(revokeRes.success).toBe(true)
    expect(revokeRes.data!.status).toBe("REVOKED")
    expect(revokeRes.data!.signature_hash).toBe(signed.signature_hash)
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

    const draftRes = await createPsychologyReportAction({
      ...baseInput,
      status: "DRAFT",
    })
    expect(draftRes.success).toBe(true)
    expect(draftRes.signatureHash).toBeNull()

    const finalRes = await createPsychologyReportAction({
      ...baseInput,
      status: "FINALIZED",
    })
    expect(finalRes.success).toBe(true)
    expect(finalRes.signatureHash).toMatch(/^[0-9a-f]{64}$/)
  })
})
