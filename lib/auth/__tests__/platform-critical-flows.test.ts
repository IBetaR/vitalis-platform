import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  resolveCrudScope,
  type ActorContext,
  type ClinicalDomain,
} from "@/lib/auth/permissions"
import {
  AUDIT_ACTIONS,
  isSystemAdminActor,
  logAuditEvent,
  requireDomainOperation,
} from "@/lib/auth/server-guard"
import { getClientIpAddress } from "@/lib/api/request-ip"
import {
  generateTransactionInvoiceAction,
  handleBinanceWebhookVerificationAction,
} from "@/app/actions/financial"
import { signDentalInformedConsentAction } from "@/app/actions/dental-consents"
import { getProfileFinancialDataAction } from "@/app/actions/financial-profile"
import { getInvoicesAndTransactionsLedgerAction } from "@/app/actions/invoices-ledger"
import {
  createPractitionerLicenseAction,
  deletePractitionerLicenseAction,
  softDeletePractitionerLicenseAction,
} from "@/app/actions/practitioner-licenses"
import {
  createAppointmentAction,
  updateAppointmentAction,
} from "@/app/actions/appointments"
import { NAV_SECTIONS, canViewNavItem } from "@/lib/constants/navigation"

vi.mock("next-intl/server", () => ({
  getTranslations: vi.fn(
    async (ns?: string) => (key: string) => (ns ? `${ns}.${key}` : key)
  ),
}))

vi.mock("@/lib/api/request-ip", () => ({
  getClientIpAddress: vi.fn(),
}))

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
}))

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}))

const ALL_DOMAINS: ClinicalDomain[] = [
  "USERS",
  "LICENSES",
  "PATIENTS",
  "APPOINTMENTS",
  "CLINICAL_RECORDS",
  "PSYCHOLOGY_SUITE",
  "DENTAL_SUITE",
  "ORTHODONTICS_SUITE",
  "BILLING",
  "AUDIT_LOGS",
]

const NON_APPOINTMENT_DOMAINS: ClinicalDomain[] = ALL_DOMAINS.filter(
  (d) => d !== "APPOINTMENTS"
)

function makeSupabaseMock(tableHandlers: Record<string, any> = {}) {
  const rpc = vi.fn().mockResolvedValue({ data: null, error: null })

  const from = vi.fn((table: string) => {
    const handler = tableHandlers[table] ?? {}

    const makeBuilder = () => {
      const builder: any = {
        select: vi.fn(() => builder),
        insert:
          handler.insert ??
          vi.fn(() => {
            const ins: any = {
              select: vi.fn(() => ({
                single:
                  handler.insertSingle ??
                  vi
                    .fn()
                    .mockResolvedValue({ data: { id: "rec-1" }, error: null }),
              })),
              then: (resolve: any, reject: any) =>
                Promise.resolve(
                  handler.insertResult ?? { data: null, error: null }
                ).then(resolve, reject),
            }
            return ins
          }),
        update:
          handler.update ??
          vi.fn(() => {
            const upd: any = {
              eq: vi.fn(() => upd),
              then: (resolve: any, reject: any) =>
                Promise.resolve(
                  handler.updateResult ?? { data: null, error: null }
                ).then(resolve, reject),
            }
            return upd
          }),
        upsert: vi.fn(() => ({
          then: (resolve: any, reject: any) =>
            Promise.resolve({ data: null, error: null }).then(resolve, reject),
        })),
        delete: vi.fn(() => builder),
        eq: vi.fn(() => builder),
        is: vi.fn(() => builder),
        in: vi.fn(() => builder),
        order: vi.fn(() => builder),
        limit: vi.fn(() => builder),
        maybeSingle:
          handler.maybeSingle ??
          vi.fn().mockResolvedValue({ data: null, error: null }),
        single:
          handler.single ??
          vi.fn().mockResolvedValue({ data: { id: "rec-1" }, error: null }),
        then: (resolve: any, reject: any) =>
          Promise.resolve(handler.listResult ?? { data: [], error: null }).then(
            resolve,
            reject
          ),
      }
      return builder
    }

    return makeBuilder()
  })

  return {
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: { user: { id: "actor-1", email: "actor@example.com" } },
        error: null,
      }),
    },
    from,
    rpc,
  }
}

describe("Critical Platform Edge Cases: Admin, Deletion, Licenses, Audit, Billing, Consents & Appointments", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getClientIpAddress).mockResolvedValue("203.0.113.42")
  })

  describe("1. Admin & Deletion Privilege Boundaries", () => {
    it("allows only active SYSTEM_ADMIN via isSystemAdminActor", () => {
      expect(
        isSystemAdminActor({ id: "a1", role: "SYSTEM_ADMIN", is_active: true })
      ).toBe(true)
      expect(
        isSystemAdminActor({
          id: "a2",
          role: " system_admin ",
          is_active: true,
        })
      ).toBe(true)
      expect(
        isSystemAdminActor({ id: "a3", role: "SYSTEM_ADMIN", is_active: false })
      ).toBe(false)
      expect(
        isSystemAdminActor({
          id: "a4",
          role: "CLINICAL_DIRECTOR",
          is_active: true,
          is_department_head: true,
        })
      ).toBe(false)
      expect(
        isSystemAdminActor({ id: "a5", role: "FINANCE_ADMIN", is_active: true })
      ).toBe(false)
    })

    it("blocks canDelete across non-appointment domains for non-executive roles and blocks APPOINTMENT delete for patients/auditors", () => {
      const nonExecutiveActors: ActorContext[] = [
        { id: "u-fin", role: "FINANCE_ADMIN", is_active: true },
        { id: "u-aud", role: "AUDITOR", is_active: true },
        {
          id: "u-psy",
          role: "PSYCHOLOGIST",
          specialty: "PSYCHOLOGY",
          is_active: true,
        },
        {
          id: "u-pat",
          role: "PATIENT",
          is_active: true,
        },
      ]

      for (const actor of nonExecutiveActors) {
        for (const domain of NON_APPOINTMENT_DOMAINS) {
          expect(resolveCrudScope(actor, domain).canDelete).toBe(false)
        }
      }

      expect(
        resolveCrudScope(
          { id: "u-pat", role: "PATIENT", is_active: true },
          "APPOINTMENTS",
          { isOwnPatientRecord: true }
        ).canDelete
      ).toBe(false)
      expect(
        resolveCrudScope(
          { id: "u-aud", role: "AUDITOR", is_active: true },
          "APPOINTMENTS"
        ).canDelete
      ).toBe(false)
    })

    it("logs FORBIDDEN_ACCESS with client IP when requireDomainOperation denies a restricted action", async () => {
      const { createClient } = await import("@/lib/supabase/server")
      const sb = makeSupabaseMock({
        profiles: {
          maybeSingle: vi.fn().mockResolvedValue({
            data: {
              id: "dir-1",
              full_name: "Clinical Director",
              email: "dir@example.com",
              role: "CLINICAL_DIRECTOR",
              specialty: null,
              is_active: true,
              is_department_head: true,
            },
            error: null,
          }),
        },
      })
      vi.mocked(createClient).mockResolvedValue(sb as never)

      await expect(
        requireDomainOperation("USERS", "delete", {
          targetRecordId: "target-user-99",
          auditDenied: true,
        })
      ).rejects.toThrow(/Forbidden/i)

      expect(sb.rpc).toHaveBeenCalledWith("set_audit_client_ip", {
        p_ip: "203.0.113.42",
      })
      expect(sb.rpc).toHaveBeenCalledWith(
        "record_security_audit_event",
        expect.objectContaining({
          p_action_type: AUDIT_ACTIONS.FORBIDDEN_ACCESS,
          p_target_table: "USERS",
          p_target_record_id: "target-user-99",
          p_ip_address: "203.0.113.42",
        })
      )
    })
  })

  describe("2. Practitioner Licenses: Creation Status Escalation, Soft Delete & Hard Delete", () => {
    it("forces PENDING_VERIFICATION when a non-executive practitioner passes VERIFIED", async () => {
      const { createClient } = await import("@/lib/supabase/server")
      const insertSpy = vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          single: vi
            .fn()
            .mockResolvedValue({ data: { id: "lic-1" }, error: null }),
        }),
      })

      const sb = makeSupabaseMock({
        practitioner_licenses: {
          insert: insertSpy,
        },
        profiles: {
          maybeSingle: vi.fn().mockResolvedValue({
            data: {
              id: "psy-1",
              full_name: "Dra. Psychology",
              email: "psy@example.com",
              role: "PSYCHOLOGIST",
              specialty: "PSYCHOLOGY",
              is_active: true,
              is_department_head: false,
            },
            error: null,
          }),
        },
      })
      vi.mocked(createClient).mockResolvedValue(sb as never)

      await createPractitionerLicenseAction({
        practitioner_id: "psy-1",
        credential_type: "FPV_LICENSE",
        credential_code: "7040",
        issuing_body: "FPV",
        jurisdiction: "Venezuela",
        scope: "Clinical Psychology",
        status: "VERIFIED",
      })

      expect(insertSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          status: "PENDING_VERIFICATION",
          verified_at: null,
          verified_by: null,
        })
      )
    })

    it("allows owner to soft-delete their license via soft_delete_record RPC", async () => {
      const { createClient } = await import("@/lib/supabase/server")
      const sb = makeSupabaseMock({
        profiles: {
          maybeSingle: vi.fn().mockResolvedValue({
            data: {
              id: "psy-1",
              full_name: "Dra. Psychology",
              email: "psy@example.com",
              role: "PSYCHOLOGIST",
              specialty: "PSYCHOLOGY",
              is_active: true,
              is_department_head: false,
            },
            error: null,
          }),
        },
      })
      vi.mocked(createClient).mockResolvedValue(sb as never)

      await softDeletePractitionerLicenseAction(
        "lic-1",
        "psy-1",
        "Replaced by renewed registration"
      )

      expect(sb.rpc).toHaveBeenCalledWith("soft_delete_record", {
        p_table: "practitioner_licenses",
        p_id: "lic-1",
        p_ip_address: "203.0.113.42",
        p_reason: "Replaced by renewed registration",
      })
    })

    it("blocks non-admin hard delete on practitioner_licenses and audits FORBIDDEN_ACCESS", async () => {
      const { createClient } = await import("@/lib/supabase/server")
      const sb = makeSupabaseMock({
        profiles: {
          maybeSingle: vi.fn().mockResolvedValue({
            data: {
              id: "dir-1",
              full_name: "Director",
              email: "dir@example.com",
              role: "CLINICAL_DIRECTOR",
              specialty: null,
              is_active: true,
              is_department_head: true,
            },
            error: null,
          }),
        },
      })
      vi.mocked(createClient).mockResolvedValue(sb as never)

      await expect(
        deletePractitionerLicenseAction("lic-1", "psy-1")
      ).rejects.toThrow(/PractitionerLicenses\.errors\.forbiddenOperation/i)

      expect(sb.rpc).toHaveBeenCalledWith(
        "record_security_audit_event",
        expect.objectContaining({
          p_action_type: AUDIT_ACTIONS.FORBIDDEN_ACCESS,
          p_target_table: "practitioner_licenses",
          p_target_record_id: "lic-1",
        })
      )
    })
  })

  describe("3. Audit Logging Resilience & IP Resolution", () => {
    it("does not throw if record_security_audit_event fails", async () => {
      const consoleErrorSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => {})
      const sb = makeSupabaseMock()
      sb.rpc.mockResolvedValueOnce({
        data: null,
        error: { message: "audit table write timeout" },
      })

      await expect(
        logAuditEvent(
          sb as never,
          {
            actionType: AUDIT_ACTIONS.VOID_INVOICE,
            targetTable: "invoices",
            targetRecordId: "inv-1",
          },
          "198.51.100.9"
        )
      ).resolves.toBeUndefined()

      expect(consoleErrorSpy).toHaveBeenCalled()
      consoleErrorSpy.mockRestore()
    })
  })

  describe("4. Financial Settlement, Invoices & Scoped Read Guardrails", () => {
    it("rejects invoice generation for UNPAID non-corporate transactions", async () => {
      const { createClient } = await import("@/lib/supabase/server")
      const sb = makeSupabaseMock({
        profiles: {
          maybeSingle: vi.fn().mockResolvedValue({
            data: {
              id: "fin-1",
              full_name: "Finance Admin",
              email: "fin@example.com",
              role: "FINANCE_ADMIN",
              specialty: null,
              is_active: true,
              is_department_head: false,
            },
            error: null,
          }),
        },
        financial_transactions: {
          maybeSingle: vi.fn().mockResolvedValue({
            data: {
              id: "tx-unpaid-1",
              practitioner_id: "fin-1",
              service_type: "APPOINTMENT",
              reference_id: "appt-1",
              amount: 100,
              currency: "USD",
              status: "CONFIRMED",
              payment_status: "PENDING",
              payment_method: "CASH",
              is_corporate_billing: false,
              billed_to_partner_id: null,
            },
            error: null,
          }),
        },
      })
      vi.mocked(createClient).mockResolvedValue(sb as never)

      await expect(
        generateTransactionInvoiceAction({ transactionId: "tx-unpaid-1" })
      ).rejects.toThrow(/confirmed and paid/i)
    })

    it("rejects empty Binance prepay IDs on webhook reconciliation", async () => {
      const { createClient } = await import("@/lib/supabase/server")
      const sb = makeSupabaseMock({
        profiles: {
          maybeSingle: vi.fn().mockResolvedValue({
            data: {
              id: "admin-1",
              full_name: "System Admin",
              email: "admin@example.com",
              role: "SYSTEM_ADMIN",
              specialty: null,
              is_active: true,
              is_department_head: false,
            },
            error: null,
          }),
        },
      })
      vi.mocked(createClient).mockResolvedValue(sb as never)

      await expect(
        handleBinanceWebhookVerificationAction({
          transactionId: "tx-1",
          binancePrepayId: "   ",
        })
      ).rejects.toThrow(/Missing Binance prepay ID/i)
    })

    it("audits FORBIDDEN_ACCESS when a specialist requests another profile or scopeAll in financial-profile", async () => {
      const { createClient } = await import("@/lib/supabase/server")
      const sb = makeSupabaseMock({
        profiles: {
          maybeSingle: vi.fn().mockResolvedValue({
            data: {
              id: "prac-1",
              full_name: "Practitioner One",
              email: "p1@example.com",
              role: "PSYCHOLOGIST",
              specialty: "PSYCHOLOGY",
              is_active: true,
              is_department_head: false,
            },
            error: null,
          }),
        },
      })
      vi.mocked(createClient).mockResolvedValue(sb as never)

      const res = await getProfileFinancialDataAction({
        targetProfileId: "prac-2",
        scopeAll: true,
      })

      expect(res.profileId).toBe("prac-1")
      expect(res.isGlobalView).toBe(false)
      expect(sb.rpc).toHaveBeenCalledWith(
        "record_security_audit_event",
        expect.objectContaining({
          p_action_type: AUDIT_ACTIONS.FORBIDDEN_ACCESS,
          p_target_table: "financial_ledgers",
        })
      )
    })

    it("audits FORBIDDEN_ACCESS when a non-admin specialist filters another practitioner in invoices-ledger", async () => {
      const { createClient } = await import("@/lib/supabase/server")
      const sb = makeSupabaseMock({
        profiles: {
          maybeSingle: vi.fn().mockResolvedValue({
            data: {
              id: "prac-1",
              full_name: "Practitioner One",
              email: "p1@example.com",
              role: "DENTIST",
              specialty: "DENTISTRY",
              is_active: true,
              is_department_head: false,
            },
            error: null,
          }),
        },
      })
      vi.mocked(createClient).mockResolvedValue(sb as never)

      const res = await getInvoicesAndTransactionsLedgerAction({
        practitionerId: "prac-other",
      })

      expect(res.isAdminView).toBe(false)
      expect(sb.rpc).toHaveBeenCalledWith(
        "record_security_audit_event",
        expect.objectContaining({
          p_action_type: AUDIT_ACTIONS.FORBIDDEN_ACCESS,
          p_target_table: "invoices",
        })
      )
    })
  })

  describe("5. Informed Consent Validation", () => {
    it("fails schema validation early when consent payload is malformed", async () => {
      const result = await signDentalInformedConsentAction({})
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error).toBeTruthy()
      }
    })
  })

  describe("6. Appointments: Shared Patient Overlap & Ownership Boundaries", () => {
    it("returns PATIENT_APPOINTMENT_OVERLAP when another specialist already booked the patient in that window", async () => {
      const { createClient } = await import("@/lib/supabase/server")
      const sb = makeSupabaseMock({
        profiles: {
          maybeSingle: vi.fn().mockResolvedValue({
            data: {
              id: "11111111-1111-4111-8111-111111111111",
              full_name: "Canela Betancourt",
              email: "canela@example.com",
              role: "ODONTOLOGIST",
              specialty: "ODONTOLOGY",
              is_active: true,
              is_department_head: false,
            },
            error: null,
          }),
        },
        patient_assignments: {
          maybeSingle: vi.fn().mockResolvedValue({
            data: { id: "44444444-4444-4444-8444-444444444444" },
            error: null,
          }),
        },
        patients: {
          single: vi.fn().mockResolvedValue({
            data: {
              id: "22222222-2222-4222-8222-222222222222",
              full_name: "Ilich Betancourt",
              document_number: "12345678",
              partner_id: null,
            },
            error: null,
          }),
        },
        appointments: {
          insertSingle: vi.fn().mockResolvedValue({
            data: null,
            error: {
              message:
                "ERROR: PATIENT_APPOINTMENT_OVERLAP: Patient already has an appointment scheduled during this time window.",
            },
          }),
        },
      })
      vi.mocked(createClient).mockResolvedValue(sb as never)

      const res = await createAppointmentAction({
        patientId: "22222222-2222-4222-8222-222222222222",
        serviceType: "APPOINTMENT",
        status: "SCHEDULED",
        price: 50,
        currency: "USD",
        isPaid: false,
        scheduledAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      })

      expect(res.success).toBe(false)
      expect(res.errorCode).toBe("PATIENT_APPOINTMENT_OVERLAP")
      expect(res.error).toBe("Appointments.errors.patientOverlap")
    })

    it("allows a PATIENT owner to update status to CONFIRMED on their own appointment", async () => {
      const { createClient } = await import("@/lib/supabase/server")
      const sb = makeSupabaseMock({
        profiles: {
          maybeSingle: vi.fn().mockResolvedValue({
            data: {
              id: "55555555-5555-4555-8555-555555555555",
              full_name: "Ilich Betancourt",
              email: "ilich@example.com",
              role: "PATIENT",
              specialty: null,
              is_active: true,
              is_department_head: false,
            },
            error: null,
          }),
        },
        patients: {
          maybeSingle: vi.fn().mockResolvedValue({
            data: { id: "22222222-2222-4222-8222-222222222222" },
            error: null,
          }),
        },
        appointments: {
          single: vi.fn().mockResolvedValue({
            data: {
              id: "33333333-3333-4333-8333-333333333333",
              patient_id: "22222222-2222-4222-8222-222222222222",
              practitioner_id: "66666666-6666-4666-8666-666666666666",
              service_type: "APPOINTMENT",
              price: 40,
              currency: "USD",
              is_paid: false,
              paid_at: null,
              partner_id: null,
            },
            error: null,
          }),
          updateResult: { data: null, error: null },
        },
      })
      vi.mocked(createClient).mockResolvedValue(sb as never)

      const res = await updateAppointmentAction({
        id: "33333333-3333-4333-8333-333333333333",
        status: "CONFIRMED",
      })

      expect(res.success).toBe(true)
    })
  })

  describe("7. Patient Portal Navigation & Scoped Invoices Ledger", () => {
    it("exposes only dashboard, notifications, appointments, clinicalReports (own reports), invoices, and settings in sidebar navigation for PATIENT and CLIENT_VIEWER", () => {
      const allNavItems = NAV_SECTIONS.flatMap((section) => section.items)

      for (const role of ["PATIENT", "CLIENT_VIEWER"] as const) {
        const visibleKeys = allNavItems
          .filter((item) =>
            canViewNavItem(item, {
              id: "pat-user-1",
              role,
              is_active: true,
            })
          )
          .map((item) => item.titleKey)

        expect(visibleKeys).toEqual([
          "dashboard",
          "notifications",
          "appointments",
          "clinicalReports",
          "invoices",
          "settings",
        ])
      }
    })

    it("scopes getInvoicesAndTransactionsLedgerAction strictly to the patient's own invoices", async () => {
      const { createClient } = await import("@/lib/supabase/server")
      const sb = makeSupabaseMock({
        profiles: {
          maybeSingle: vi.fn().mockResolvedValue({
            data: {
              id: "pat-user-1",
              full_name: "Patient User",
              email: "patient@example.com",
              role: "PATIENT",
              specialty: null,
              is_active: true,
              is_department_head: false,
            },
            error: null,
          }),
          listResult: {
            data: [
              {
                id: "prac-1",
                full_name: "Dr. Specialist",
                role: "DENTIST",
              },
            ],
            error: null,
          },
        },
        patients: {
          maybeSingle: vi.fn().mockResolvedValue({
            data: { id: "pat-row-1", full_name: "Patient User" },
            error: null,
          }),
        },
        invoices: {
          listResult: {
            data: [
              {
                id: "inv-pat-1",
                invoice_number: "INV-2026-001",
                status: "ISSUED",
                source_transaction_id: null,
                practitioner_id: "prac-1",
                patient_id: "pat-row-1",
                partner_id: null,
                concept: "Dental prophylaxis",
                line_items: [],
                adjustments: [],
                discount_total: 0,
                donation_waiver_total: 0,
                is_non_monetary: false,
                country_code: "AR",
                tax_name: "IVA",
                tax_rate: 0,
                subtotal_amount: 80,
                tax_amount: 0,
                total_amount: 80,
                currency: "USD",
                issued_at: "2026-11-25T10:00:00.000Z",
                created_at: "2026-11-25T10:00:00.000Z",
              },
            ],
            error: null,
          },
        },
      })
      vi.mocked(createClient).mockResolvedValue(sb as never)

      const res = await getInvoicesAndTransactionsLedgerAction()

      expect(res.isAdminView).toBe(false)
      expect(res.isPatientView).toBe(true)
      expect(res.rows).toHaveLength(1)
      expect(res.rows[0]?.invoiceNumber).toBe("INV-2026-001")
      expect(res.rows[0]?.practitionerName).toBe("Dr. Specialist")
      expect(res.rows[0]?.patientName).toBe("Patient User")
    })
  })
})
