import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  saveDentalSessionAction,
  updateDentalSessionBillingAction,
} from "@/app/actions/dental-odontogram"
import {
  createDentalTreatmentQuoteAction,
  settleQuoteItemAction,
  updateDentalQuoteStatusAction,
} from "@/app/actions/dental-quotes"
import { isEncryptedClinicalPayload } from "@/lib/security/encryption"

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
}))

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}))

vi.mock("@/lib/api/request-ip", () => ({
  getClientIpAddress: vi.fn().mockResolvedValue("198.51.100.10"),
}))

const TEST_KEY = "e".repeat(64)
const DENTAL_RECORD_ID = "11111111-1111-4111-8111-111111111111"
const PATIENT_ID = "22222222-2222-4222-8222-222222222222"
const APPOINTMENT_ID = "33333333-3333-4333-8333-333333333333"
const DENTIST_ID = "44444444-4444-4444-8444-444444444444"
const PARTNER_ID = "55555555-5555-4555-8555-555555555555"
const QUOTE_ID = "66666666-6666-4666-8666-666666666666"
const QUOTE_ITEM_ID = "77777777-7777-4777-8777-777777777777"
const CONDITION_ID = "88888888-8888-4888-8888-888888888888"
const SESSION_ID = "99999999-9999-4999-8999-999999999999"
const CLINICAL_RECORD_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
const TX_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
const PATIENT_USER_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc"

interface MockActor {
  id: string
  email: string
  full_name: string
  role: string
  specialty: string | null
}

const DENTIST_ACTOR: MockActor = {
  id: DENTIST_ID,
  email: "dentist@vitalis.test",
  full_name: "Dr. Odontólogo",
  role: "DENTIST",
  specialty: "DENTISTRY",
}

const PATIENT_ACTOR: MockActor = {
  id: PATIENT_USER_ID,
  email: "patient@vitalis.test",
  full_name: "Ana Paciente",
  role: "PATIENT",
  specialty: null,
}

describe("Dental Session ↔ Appointment ↔ Quotes ↔ Financial Ledger Sync", () => {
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

  it("saveDentalSessionAction encrypts PHI, sums appointment base + items, updates linked appointment, and creates ONE CONFIRMED financial transaction", async () => {
    const { createClient } = await import("@/lib/supabase/server")

    const captured: {
      insertedClinicalRecord: Record<string, unknown> | null
      insertedSession: Record<string, unknown> | null
      insertedEntries: Record<string, unknown>[]
      updatedAppointment: Record<string, unknown> | null
      insertedFinancialTx: Record<string, unknown> | null
    } = {
      insertedClinicalRecord: null,
      insertedSession: null,
      insertedEntries: [],
      updatedAppointment: null,
      insertedFinancialTx: null,
    }

    const mockSupabase = {
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: {
            user: { id: DENTIST_ACTOR.id, email: DENTIST_ACTOR.email },
          },
          error: null,
        }),
      },
      rpc: vi.fn().mockResolvedValue({ data: null, error: null }),
      from: vi.fn((table: string) => {
        if (table === "profiles") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({
              data: {
                ...DENTIST_ACTOR,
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
            maybeSingle: vi
              .fn()
              .mockResolvedValue({ data: { id: "assign-1" }, error: null }),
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
                patient_id: PATIENT_ID,
                practitioner_id: DENTIST_ID,
              },
              error: null,
            }),
          }
        }
        if (table === "appointments") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            is: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({
              data: {
                id: APPOINTMENT_ID,
                patient_id: PATIENT_ID,
                practitioner_id: DENTIST_ID,
                price: 10,
                currency: "USD",
                partner_id: null,
              },
              error: null,
            }),
            update: vi.fn((payload: Record<string, unknown>) => {
              captured.updatedAppointment = payload
              return {
                eq: vi.fn().mockReturnValue({
                  is: vi.fn().mockResolvedValue({ error: null }),
                }),
              }
            }),
          }
        }
        if (table === "patients") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            is: vi.fn().mockReturnThis(),
            maybeSingle: vi
              .fn()
              .mockResolvedValue({ data: { partner_id: PARTNER_ID }, error: null }),
          }
        }
        if (table === "partner_organizations") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({
              data: { id: PARTNER_ID, name: "OSDE Dental" },
              error: null,
            }),
          }
        }
        if (table === "odontogram_sessions") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            order: vi.fn().mockReturnThis(),
            limit: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
            insert: vi.fn((payload: Record<string, unknown>) => {
              captured.insertedSession = payload
              return {
                select: vi.fn().mockReturnThis(),
                single: vi.fn().mockResolvedValue({
                  data: { id: SESSION_ID },
                  error: null,
                }),
              }
            }),
            update: vi.fn(() => ({
              eq: vi.fn().mockResolvedValue({ error: null }),
            })),
          }
        }
        if (table === "clinical_records") {
          return {
            insert: vi.fn((payload: Record<string, unknown>) => {
              captured.insertedClinicalRecord = payload
              return {
                select: vi.fn().mockReturnThis(),
                single: vi.fn().mockResolvedValue({
                  data: { id: CLINICAL_RECORD_ID },
                  error: null,
                }),
              }
            }),
          }
        }
        if (table === "odontogram_entries") {
          return {
            insert: vi.fn((rows: Record<string, unknown>[]) => {
              captured.insertedEntries = rows
              return Promise.resolve({ error: null })
            }),
          }
        }
        if (table === "financial_transactions") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            in: vi.fn().mockReturnThis(),
            is: vi.fn().mockReturnThis(),
            order: vi.fn().mockReturnThis(),
            limit: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
            insert: vi.fn((payload: Record<string, unknown>) => {
              captured.insertedFinancialTx = payload
              return {
                select: vi.fn().mockReturnThis(),
                single: vi.fn().mockResolvedValue({
                  data: { id: TX_ID },
                  error: null,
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

    vi.mocked(createClient).mockResolvedValue(mockSupabase as never)

    const result = await saveDentalSessionAction({
      dentalRecordId: DENTAL_RECORD_ID,
      patientId: PATIENT_ID,
      appointmentId: APPOINTMENT_ID,
      quoteId: QUOTE_ID,
      specialty: "DENTISTRY",
      dentitionType: "PERMANENT",
      diagnosisSummary: "Caries oclusal en pieza 16",
      sessionNotes: "Resina compuesta A2 y control de oclusión",
      entries: [
        {
          tooth_fdi: 16,
          surface: "O",
          condition_id: CONDITION_ID,
          status: "COMPLETED",
        },
        {
          // Duplicate tooth/surface/condition should be deduplicated
          tooth_fdi: 16,
          surface: "O",
          condition_id: CONDITION_ID,
          status: "COMPLETED",
        },
      ],
      billing: {
        appointmentBasePrice: 10,
        price: 85,
        currency: "USD",
        isPaid: true,
        paymentMethod: "BANK_TRANSFER",
        partnerId: PARTNER_ID,
        isCorporateBilling: true,
        partnerCoveragePct: 40,
        items: [
          {
            source: "TARIFF",
            code: "D2391",
            description: "Resina 1 superficie",
            toothFdi: 16,
            surface: "O",
            quantity: 1,
            unitPrice: 60,
          },
          {
            source: "MATERIAL",
            code: "MAT-01",
            description: "Kit de aislamiento absoluto",
            quantity: 1,
            unitPrice: 15,
          },
        ],
      },
    })

    expect(result.success).toBe(true)
    expect(result.data?.sessionId).toBe(SESSION_ID)
    expect(result.data?.transactionId).toBe(TX_ID)
    expect(result.data?.billingSummary?.gross_total).toBe(85)
    expect(result.data?.billingSummary?.partner_coverage_amount).toBe(34)
    expect(result.data?.billingSummary?.patient_copay_amount).toBe(51)

    // Clinical record PHI must be AES-256-GCM encrypted
    expect(captured.insertedClinicalRecord).not.toBeNull()
    expect(
      isEncryptedClinicalPayload(
        String(captured.insertedClinicalRecord?.diagnosis_summary)
      )
    ).toBe(true)
    expect(
      isEncryptedClinicalPayload(
        String(captured.insertedClinicalRecord?.clinical_notes)
      )
    ).toBe(true)
    expect(captured.insertedClinicalRecord?.price).toBe(85)
    expect(captured.insertedClinicalRecord?.is_paid).toBe(true)
    expect(captured.insertedClinicalRecord?.partner_id).toBe(PARTNER_ID)

    // Duplicate odontogram entries deduplicated to 1
    expect(captured.insertedEntries).toHaveLength(1)

    // Session snapshot linked to quote, partner & itemized summary
    expect(captured.insertedSession?.quote_id).toBe(QUOTE_ID)
    expect(captured.insertedSession?.partner_id).toBe(PARTNER_ID)

    // Linked appointment synced with total price, currency, paid flag & dental record
    expect(captured.updatedAppointment).toMatchObject({
      dental_record_id: DENTAL_RECORD_ID,
      price: 85,
      currency: "USD",
      is_paid: true,
      partner_id: PARTNER_ID,
      focus_teeth: [16],
    })
    expect(typeof captured.updatedAppointment?.paid_at).toBe("string")

    // Single unified financial_transactions row uses CONFIRMED + PAID + line_items
    expect(captured.insertedFinancialTx).toMatchObject({
      reference_id: APPOINTMENT_ID,
      service_type: "APPOINTMENT",
      amount: 85,
      currency: "USD",
      status: "CONFIRMED",
      payment_status: "PAID",
      billed_to_partner_id: PARTNER_ID,
    })
    const txMeta = captured.insertedFinancialTx?.metadata as {
      line_items?: Array<{ description: string; line_total: number }>
    }
    expect(txMeta.line_items).toHaveLength(3) // 1 base appointment fee + 2 items
  })

  it("updateDentalSessionBillingAction updates existing session, clinical record, appointment, and financial transaction cleanly", async () => {
    const { createClient } = await import("@/lib/supabase/server")

    const captured: {
      updatedSession: Record<string, unknown> | null
      updatedClinical: Record<string, unknown> | null
      updatedAppointment: Record<string, unknown> | null
      updatedFinancialTx: Record<string, unknown> | null
    } = {
      updatedSession: null,
      updatedClinical: null,
      updatedAppointment: null,
      updatedFinancialTx: null,
    }

    const mockSupabase = {
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: {
            user: { id: DENTIST_ACTOR.id, email: DENTIST_ACTOR.email },
          },
          error: null,
        }),
      },
      rpc: vi.fn().mockResolvedValue({ data: null, error: null }),
      from: vi.fn((table: string) => {
        if (table === "profiles") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({
              data: {
                ...DENTIST_ACTOR,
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
            maybeSingle: vi
              .fn()
              .mockResolvedValue({ data: { id: "assign-1" }, error: null }),
          }
        }
        if (table === "odontogram_sessions") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({
              data: {
                id: SESSION_ID,
                dental_record_id: DENTAL_RECORD_ID,
                clinical_record_id: CLINICAL_RECORD_ID,
                appointment_id: APPOINTMENT_ID,
                quote_id: null,
                patient_id: PATIENT_ID,
                practitioner_id: DENTIST_ID,
              },
              error: null,
            }),
            update: vi.fn((payload: Record<string, unknown>) => {
              captured.updatedSession = payload
              return { eq: vi.fn().mockResolvedValue({ error: null }) }
            }),
          }
        }
        if (table === "clinical_records") {
          return {
            update: vi.fn((payload: Record<string, unknown>) => {
              captured.updatedClinical = payload
              return { eq: vi.fn().mockResolvedValue({ error: null }) }
            }),
          }
        }
        if (table === "appointments") {
          return {
            update: vi.fn((payload: Record<string, unknown>) => {
              captured.updatedAppointment = payload
              return {
                eq: vi.fn().mockReturnValue({
                  is: vi.fn().mockResolvedValue({ error: null }),
                }),
              }
            }),
          }
        }
        if (table === "financial_transactions") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            in: vi.fn().mockReturnThis(),
            is: vi.fn().mockReturnThis(),
            order: vi.fn().mockReturnThis(),
            limit: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({
              data: { id: TX_ID, paid_at: null, invoice_id: null },
              error: null,
            }),
            update: vi.fn((payload: Record<string, unknown>) => {
              captured.updatedFinancialTx = payload
              return {
                eq: vi.fn().mockReturnValue({
                  select: vi.fn().mockReturnValue({
                    single: vi.fn().mockResolvedValue({
                      data: { id: TX_ID },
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
    }

    vi.mocked(createClient).mockResolvedValue(mockSupabase as never)

    const result = await updateDentalSessionBillingAction({
      sessionId: SESSION_ID,
      patientId: PATIENT_ID,
      appointmentId: APPOINTMENT_ID,
      appointmentBasePrice: 20,
      currency: "USD",
      isPaid: true,
      paymentMethod: "CASH",
      partnerId: null,
      isCorporateBilling: false,
      partnerCoveragePct: 0,
      items: [
        {
          source: "MATERIAL",
          code: "MAT-02",
          description: "Radiografía periapical",
          quantity: 1,
          unitPrice: 12,
        },
      ],
    })

    expect(result.success).toBe(true)
    expect(result.data?.billingSummary.gross_total).toBe(32)
    expect(captured.updatedSession?.billing_summary).toMatchObject({
      gross_total: 32,
      is_paid: true,
    })
    expect(captured.updatedClinical).toMatchObject({
      price: 32,
      currency: "USD",
      is_paid: true,
    })
    expect(captured.updatedAppointment).toMatchObject({
      price: 32,
      currency: "USD",
      is_paid: true,
    })
    expect(captured.updatedFinancialTx).toMatchObject({
      amount: 32,
      status: "CONFIRMED",
      payment_status: "PAID",
    })
  })

  it("updateDentalQuoteStatusAction allows the owning PATIENT to approve a PROPOSED quote", async () => {
    const { createClient } = await import("@/lib/supabase/server")
    let updatedStatus: string | null = null

    const mockSupabase = {
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: {
            user: { id: PATIENT_ACTOR.id, email: PATIENT_ACTOR.email },
          },
          error: null,
        }),
      },
      rpc: vi.fn().mockResolvedValue({ data: null, error: null }),
      from: vi.fn((table: string) => {
        if (table === "profiles") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({
              data: {
                ...PATIENT_ACTOR,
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
        if (table === "dental_treatment_quotes") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({
              data: {
                id: QUOTE_ID,
                patient_id: PATIENT_ID,
                practitioner_id: DENTIST_ID,
                status: "PROPOSED",
              },
              error: null,
            }),
            update: vi.fn((payload: { status: string }) => {
              updatedStatus = payload.status
              return {
                eq: vi.fn().mockReturnValue({
                  select: vi.fn().mockReturnValue({
                    single: vi.fn().mockResolvedValue({
                      data: { id: QUOTE_ID, status: payload.status },
                      error: null,
                    }),
                  }),
                }),
              }
            }),
          }
        }
        if (table === "patients") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            is: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({
              data: { id: PATIENT_ID },
              error: null,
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

    vi.mocked(createClient).mockResolvedValue(mockSupabase as never)

    const result = await updateDentalQuoteStatusAction({
      quoteId: QUOTE_ID,
      status: "APPROVED",
    })

    expect(result.success).toBe(true)
    expect(updatedStatus).toBe("APPROVED")
  })

  it("settleQuoteItemAction blocks double-settlement when quote item is already INVOICED", async () => {
    const { createClient } = await import("@/lib/supabase/server")

    const mockSupabase = {
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: {
            user: { id: DENTIST_ACTOR.id, email: DENTIST_ACTOR.email },
          },
          error: null,
        }),
      },
      from: vi.fn((table: string) => {
        if (table === "profiles") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({
              data: {
                ...DENTIST_ACTOR,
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
        if (table === "dental_treatment_quote_items") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            single: vi.fn().mockResolvedValue({
              data: {
                id: QUOTE_ITEM_ID,
                status: "INVOICED",
                settled_transaction_id: TX_ID,
                dental_treatment_quotes: {
                  id: QUOTE_ID,
                  patient_id: PATIENT_ID,
                  practitioner_id: DENTIST_ID,
                  currency: "USD",
                  is_corporate_billing: false,
                  partner_id: null,
                },
              },
              error: null,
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

    vi.mocked(createClient).mockResolvedValue(mockSupabase as never)

    const result = await settleQuoteItemAction(QUOTE_ITEM_ID, PATIENT_ID)
    expect(result.success).toBe(false)
    expect(result.error).toContain("already been settled")
  })

  it("saveDentalSessionAction deducts practice inventory stock, logs SESSION_CONSUMPTION, and emits $0 non-monetary donation metadata", async () => {
    const { createClient } = await import("@/lib/supabase/server")
    const PRACTICE_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd"
    const INV_ITEM_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee"

    const captured: {
      updatedStock: number | null
      movementRow: Record<string, unknown> | null
      redemptionRows: Record<string, unknown>[]
      txPayload: Record<string, unknown> | null
    } = {
      updatedStock: null,
      movementRow: null,
      redemptionRows: [],
      txPayload: null,
    }

    const mockSupabase = {
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: {
            user: { id: DENTIST_ACTOR.id, email: DENTIST_ACTOR.email },
          },
          error: null,
        }),
      },
      rpc: vi.fn().mockResolvedValue({ data: null, error: null }),
      from: vi.fn((table: string) => {
        if (table === "profiles") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({
              data: {
                ...DENTIST_ACTOR,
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
            maybeSingle: vi
              .fn()
              .mockResolvedValue({ data: { id: "assign-1" }, error: null }),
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
                patient_id: PATIENT_ID,
                practitioner_id: DENTIST_ID,
              },
              error: null,
            }),
          }
        }
        if (table === "practices") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({
              data: { id: PRACTICE_ID, name: "Clínica Odontológica Central" },
              error: null,
            }),
          }
        }
        if (table === "odontogram_sessions") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            order: vi.fn().mockReturnThis(),
            limit: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
            insert: vi.fn(() => ({
              select: vi.fn().mockReturnThis(),
              single: vi.fn().mockResolvedValue({
                data: { id: SESSION_ID },
                error: null,
              }),
            })),
            update: vi.fn(() => ({
              eq: vi.fn().mockResolvedValue({ error: null }),
            })),
          }
        }
        if (table === "clinical_records") {
          return {
            insert: vi.fn(() => ({
              select: vi.fn().mockReturnThis(),
              single: vi.fn().mockResolvedValue({
                data: { id: CLINICAL_RECORD_ID },
                error: null,
              }),
            })),
          }
        }
        if (table === "financial_transactions") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
            insert: vi.fn((payload: Record<string, unknown>) => {
              captured.txPayload = payload
              return {
                select: vi.fn().mockReturnThis(),
                single: vi.fn().mockResolvedValue({
                  data: { id: TX_ID },
                  error: null,
                }),
              }
            }),
          }
        }
        if (table === "practice_inventory_items") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({
              data: {
                id: INV_ITEM_ID,
                stock_quantity: 20,
                track_inventory: true,
                unit_cost: 42,
              },
              error: null,
            }),
            update: vi.fn((payload: { stock_quantity: number }) => {
              captured.updatedStock = payload.stock_quantity
              return { eq: vi.fn().mockResolvedValue({ error: null }) }
            }),
          }
        }
        if (table === "inventory_movements") {
          return {
            insert: vi.fn((payload: Record<string, unknown>) => {
              captured.movementRow = payload
              return Promise.resolve({ error: null })
            }),
          }
        }
        if (table === "billing_adjustment_redemptions") {
          return {
            insert: vi.fn((rows: Record<string, unknown>[]) => {
              captured.redemptionRows = rows
              return Promise.resolve({ error: null })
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

    vi.mocked(createClient).mockResolvedValue(mockSupabase as never)

    const result = await saveDentalSessionAction({
      dentalRecordId: DENTAL_RECORD_ID,
      patientId: PATIENT_ID,
      practiceId: PRACTICE_ID,
      specialty: "ORTHODONTICS",
      dentitionType: "PERMANENT",
      diagnosisSummary: "Colocación de brackets solidaria",
      sessionNotes: "Programa de donación comunitaria",
      entries: [],
      billing: {
        appointmentBasePrice: 15,
        price: 90.33,
        currency: "USD",
        isPaid: false,
        items: [
          {
            source: "INVENTORY",
            inventoryItemId: INV_ITEM_ID,
            itemType: "MATERIAL",
            code: "ORTHO-BRK-MET",
            description: "Kit de Brackets Metálicos",
            quantity: 2,
            unitPrice: 63,
            unitCost: 42,
          },
          {
            source: "SOFTWARE_FEE",
            itemType: "SOFTWARE_FEE",
            code: "SW-IOS-SCAN",
            description: "Uso de Escáner Intraoral 3D",
            quantity: 1,
            unitPrice: 12.33,
            unitCost: 8.5,
          },
        ],
        adjustments: [
          {
            code: "PRO-BONO",
            voucherReference: "DON-2026-99",
            label: "Community Pro-Bono Donation",
            adjustmentType: "DONATION_PRO_BONO",
            discountMode: "FULL_WAIVER",
            discountValue: 100,
            reason: "No monetary payment collected",
          },
        ],
      },
    })

    expect(result.success).toBe(true)
    expect(result.data?.billingSummary?.gross_total).toBe(153.33)
    expect(result.data?.billingSummary?.donation_waiver_total).toBe(153.33)
    expect(result.data?.billingSummary?.net_billable_total).toBe(0)
    expect(result.data?.billingSummary?.is_non_monetary).toBe(true)
    expect(result.data?.billingSummary?.software_fee_total).toBe(12.33)

    // Inventory deducted by 2 (20 -> 18) and movement logged
    expect(captured.updatedStock).toBe(18)
    expect(captured.movementRow).toMatchObject({
      practice_id: PRACTICE_ID,
      inventory_item_id: INV_ITEM_ID,
      movement_type: "SESSION_CONSUMPTION",
      quantity_delta: -2,
      reference_id: SESSION_ID,
    })

    // Non-monetary $0 transaction emitted so invoice trigger records the donation & voucher details
    expect(captured.txPayload).toMatchObject({
      amount: 0,
      status: "CONFIRMED",
      payment_status: "PAID",
    })
    const txMeta = captured.txPayload?.metadata as {
      is_non_monetary?: boolean
      donation_waiver_total?: number
      adjustments?: Array<{ code?: string }>
    }
    expect(txMeta.is_non_monetary).toBe(true)
    expect(txMeta.donation_waiver_total).toBe(153.33)
    expect(txMeta.adjustments?.[0]?.code).toBe("PRO-BONO")
    expect(captured.redemptionRows).toHaveLength(1)
  })

  it("recalculates low-stock suggested price, warns on insufficient stock, and reverses delta stock when editing a saved session", async () => {
    const { createClient } = await import("@/lib/supabase/server")
    const PRACTICE_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd"
    const INV_ITEM_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee"

    const captured: {
      stockUpdates: Array<{ stock_quantity: number; suggested_unit_price: number }>
      movements: Record<string, unknown>[]
    } = {
      stockUpdates: [],
      movements: [],
    }

    const mockSupabase = {
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: {
            user: { id: DENTIST_ACTOR.id, email: DENTIST_ACTOR.email },
          },
          error: null,
        }),
      },
      rpc: vi.fn().mockResolvedValue({ data: null, error: null }),
      from: vi.fn((table: string) => {
        if (table === "profiles") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({
              data: {
                ...DENTIST_ACTOR,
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
            maybeSingle: vi
              .fn()
              .mockResolvedValue({ data: { id: "assign-1" }, error: null }),
          }
        }
        if (table === "odontogram_sessions") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({
              data: {
                id: SESSION_ID,
                dental_record_id: DENTAL_RECORD_ID,
                clinical_record_id: CLINICAL_RECORD_ID,
                appointment_id: APPOINTMENT_ID,
                practice_id: PRACTICE_ID,
                patient_id: PATIENT_ID,
                practitioner_id: DENTIST_ID,
                session_number: 1,
                session_notes: "Control",
                billing_summary: {
                  practice_id: PRACTICE_ID,
                  line_items: [
                    {
                      source: "INVENTORY",
                      inventory_item_id: INV_ITEM_ID,
                      code: "ORTHO-BRK-MET",
                      description: "Brackets",
                      quantity: 4,
                      unit_price: 60,
                      unit_cost: 40,
                      line_total: 240,
                    },
                  ],
                },
              },
              error: null,
            }),
            update: vi.fn(() => ({
              eq: vi.fn().mockResolvedValue({ error: null }),
            })),
          }
        }
        if (table === "practices") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({
              data: { id: PRACTICE_ID, name: "Clínica Central" },
              error: null,
            }),
          }
        }
        if (table === "appointments") {
          return {
            update: vi.fn(() => ({
              eq: vi.fn().mockReturnValue({
                is: vi.fn().mockResolvedValue({ error: null }),
              }),
            })),
          }
        }
        if (table === "clinical_records") {
          return {
            update: vi.fn(() => ({
              eq: vi.fn().mockResolvedValue({ error: null }),
            })),
          }
        }
        if (table === "financial_transactions") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({
              data: { id: TX_ID },
              error: null,
            }),
            update: vi.fn(() => ({
              eq: vi.fn().mockReturnValue({
                select: vi.fn().mockReturnValue({
                  single: vi.fn().mockResolvedValue({
                    data: { id: TX_ID },
                    error: null,
                  }),
                }),
              }),
            })),
          }
        }
        if (table === "practice_inventory_items") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({
              data: {
                id: INV_ITEM_ID,
                sku: "ORTHO-BRK-MET",
                item_type: "MATERIAL",
                stock_quantity: 2,
                min_stock_threshold: 5,
                track_inventory: true,
                unit_cost: 40,
                markup_pct: 50,
                low_stock_price_multiplier: 1.1,
                monthly_license_cost: null,
                estimated_monthly_uses: null,
              },
              error: null,
            }),
            update: vi.fn(
              (payload: {
                stock_quantity: number
                suggested_unit_price: number
              }) => {
                captured.stockUpdates.push(payload)
                return { eq: vi.fn().mockResolvedValue({ error: null }) }
              }
            ),
          }
        }
        if (table === "inventory_movements") {
          return {
            insert: vi.fn((payload: Record<string, unknown>) => {
              captured.movements.push(payload)
              return Promise.resolve({ error: null })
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

    vi.mocked(createClient).mockResolvedValue(mockSupabase as never)

    // Reduce session quantity from 4 -> 2 (should reverse +2 back to stock: 2 -> 4, still <= min 5 so price = 40 * 1.5 * 1.1 = 66)
    const res = await updateDentalSessionBillingAction({
      sessionId: SESSION_ID,
      patientId: PATIENT_ID,
      practiceId: PRACTICE_ID,
      appointmentId: APPOINTMENT_ID,
      appointmentBasePrice: 10,
      currency: "USD",
      isPaid: true,
      items: [
        {
          source: "INVENTORY",
          inventoryItemId: INV_ITEM_ID,
          itemType: "MATERIAL",
          code: "ORTHO-BRK-MET",
          description: "Brackets",
          quantity: 2,
          unitPrice: 60,
          unitCost: 40,
        },
      ],
    })

    expect(res.success).toBe(true)
    expect(res.data?.inventoryWarnings).toHaveLength(0)
    expect(captured.stockUpdates[0]).toMatchObject({
      stock_quantity: 4,
      suggested_unit_price: 66,
    })
    expect(captured.movements[0]).toMatchObject({
      movement_type: "SESSION_REVERSAL",
      quantity_delta: 2,
      reference_id: SESSION_ID,
    })
  })

  it("allows an ODONTOLOGIST to create a TreatmentQuote even without a pre-existing patient_assignments row", async () => {
    const { createClient } = await import("@/lib/supabase/server")
    let upsertedAssignment: Record<string, unknown> | null = null

    const mockSupabase = {
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: {
            user: { id: DENTIST_ID, email: "odontologist@vitalis.test" },
          },
          error: null,
        }),
      },
      rpc: vi.fn().mockResolvedValue({ data: null, error: null }),
      from: vi.fn((table: string) => {
        if (table === "profiles") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({
              data: {
                id: DENTIST_ID,
                email: "odontologist@vitalis.test",
                full_name: "Dra. Odontóloga",
                role: "ODONTOLOGIST",
                specialty: "ODONTOLOGY",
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
            maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
            upsert: vi.fn((payload: Record<string, unknown>) => {
              upsertedAssignment = payload
              return Promise.resolve({ error: null })
            }),
          }
        }
        if (table === "dental_treatment_quotes") {
          return {
            insert: vi.fn((payload: Record<string, unknown>) => ({
              select: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: { id: QUOTE_ID, ...payload },
                  error: null,
                }),
              }),
            })),
          }
        }
        if (table === "dental_treatment_quote_items") {
          return {
            insert: vi.fn((items: unknown[]) => ({
              select: vi.fn().mockResolvedValue({
                data: items,
                error: null,
              }),
            })),
          }
        }
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          is: vi.fn().mockReturnThis(),
          maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
        }
      }),
    }

    vi.mocked(createClient).mockResolvedValue(mockSupabase as never)

    const result = await createDentalTreatmentQuoteAction({
      dentalRecordId: DENTAL_RECORD_ID,
      patientId: PATIENT_ID,
      currency: "USD",
      isCorporateBilling: false,
      adjustments: [],
      items: [
        {
          procedureCode: "D2391",
          description: "Resina compuesta 1 superficie",
          toothFdi: 16,
          surface: "O",
          quantity: 1,
          unitPrice: 85,
          unitCost: 20,
          coveragePct: 0,
        },
      ],
    })

    expect(result.success).toBe(true)
    expect(result.data?.id).toBe(QUOTE_ID)
    expect(upsertedAssignment).toMatchObject({
      patient_id: PATIENT_ID,
      practitioner_id: DENTIST_ID,
    })
  })
})
