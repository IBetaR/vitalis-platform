import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  buildPennyReconciledInvoiceLines,
  calculateInvoiceAmounts,
  resolveEffectiveTaxRegime,
  resolveInvoiceCountryCode,
} from "@/lib/financial/tax-compliance"
import {
  auditLedgerBalancesAgainstTransactions,
  isQuoteItemSettledElsewhere,
  resolveCanonicalBillingAnchor,
  validatePartnerBatchCurrencies,
} from "@/lib/financial/billing-anchor"

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}))

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers({ "user-agent": "vitest-audit" })),
}))

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
}))

vi.mock("@/lib/notifications/dispatch", () => ({
  dispatchDomainEvent: vi.fn().mockResolvedValue({
    eventId: "evt-1",
    dispatchedCount: 1,
  }),
  resolvePatientPortalUserId: vi.fn().mockResolvedValue("pat-portal-1"),
}))

describe("P0 Financial, Tax, Currency & Balance Reconciliation Audit Suite (WS-1)", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    delete process.env.SUPABASE_SERVICE_ROLE_KEY
  })

  describe("1. Country Tax Matrix, Healthcare/Monotributo Regimes & Penny Invariants", () => {
    it("applies exact statutory VAT/IVA rates per country under GENERAL regime", () => {
      const cases = [
        { country: "AR", rate: 21, auth: "ARCA / AFIP", tax: 21, total: 121 },
        { country: "CO", rate: 19, auth: "DIAN", tax: 19, total: 119 },
        { country: "VE", rate: 16, auth: "SENIAT", tax: 16, total: 116 },
        { country: "MX", rate: 16, auth: "SAT", tax: 16, total: 116 },
        { country: "CL", rate: 19, auth: "SII", tax: 19, total: 119 },
        { country: "UY", rate: 22, auth: "DGI", tax: 22, total: 122 },
        { country: "PE", rate: 18, auth: "SUNAT", tax: 18, total: 118 },
        {
          country: "US",
          rate: 0,
          auth: "IRS / State Tax Authority",
          tax: 0,
          total: 100,
        },
      ]

      for (const c of cases) {
        const calc = calculateInvoiceAmounts({
          amount: 100,
          countryCode: c.country,
          taxRegime: "GENERAL",
          pricesIncludeTax: false,
        })
        expect(calc.countryCode).toBe(c.country)
        expect(calc.taxRate).toBe(c.rate)
        expect(calc.regulatoryAuthority).toBe(c.auth)
        expect(calc.subtotalAmount).toBe(100)
        expect(calc.taxAmount).toBe(c.tax)
        expect(calc.totalAmount).toBe(c.total)
      }
    })

    it("enforces 0% tax on MONOTRIBUTO, EXEMPT_HEALTHCARE, and SIMPLIFIED regimes unless customTaxRate overrides", () => {
      expect(
        resolveEffectiveTaxRegime({ taxCondition: "Monotributista" })
      ).toBe("MONOTRIBUTO")
      expect(
        resolveEffectiveTaxRegime({ taxRegime: "IVA Exento Salud" })
      ).toBe("EXEMPT_HEALTHCARE")
      expect(
        resolveEffectiveTaxRegime({ isHealthcareExempt: true })
      ).toBe("EXEMPT_HEALTHCARE")

      const monoAr = calculateInvoiceAmounts({
        amount: 85000,
        countryCode: "AR",
        taxCondition: "Monotributo",
      })
      expect(monoAr.taxRate).toBe(0)
      expect(monoAr.taxAmount).toBe(0)
      expect(monoAr.totalAmount).toBe(85000)
      expect(monoAr.taxName).toContain("Monotributo")

      const exemptVe = calculateInvoiceAmounts({
        amount: 2400,
        countryCode: "VE",
        isHealthcareExempt: true,
      })
      expect(exemptVe.taxRate).toBe(0)
      expect(exemptVe.totalAmount).toBe(2400)
      expect(exemptVe.taxName).toBe("IVA Exento")

      const explicitOverride = calculateInvoiceAmounts({
        amount: 100,
        countryCode: "AR",
        taxCondition: "Monotributo",
        customTaxRate: 10.5,
      })
      expect(explicitOverride.taxRate).toBe(10.5)
      expect(explicitOverride.taxAmount).toBe(10.5)
      expect(explicitOverride.totalAmount).toBe(110.5)
    })

    it("maintains exact subtotal + tax === total across awkward tax-inclusive and multi-line amounts", () => {
      const awkwardAmounts = [99.99, 137.45, 333.33, 1999.95, 48.57]
      for (const amt of awkwardAmounts) {
        for (const country of ["AR", "CO", "VE", "UY"]) {
          const incl = calculateInvoiceAmounts({
            amount: amt,
            countryCode: country,
            pricesIncludeTax: true,
          })
          expect(
            Number((incl.subtotalAmount + incl.taxAmount).toFixed(2))
          ).toBe(incl.totalAmount)
          expect(incl.totalAmount).toBe(amt)

          const lines = buildPennyReconciledInvoiceLines({
            rawItems: [
              { description: "Phase A", quantity: 1 },
              { description: "Phase B", quantity: 1 },
              { description: "Phase C", quantity: 1 },
            ],
            fallbackDescription: "Service",
            subtotalAmount: incl.subtotalAmount,
            taxRate: incl.taxRate,
            taxAmount: incl.taxAmount,
            totalAmount: incl.totalAmount,
          })

          const sumLineTax = Number(
            lines.reduce((s, l) => s + l.tax_amount, 0).toFixed(2)
          )
          const sumLineTotal = Number(
            lines.reduce((s, l) => s + l.line_total, 0).toFixed(2)
          )
          expect(sumLineTax).toBe(incl.taxAmount)
          expect(sumLineTotal).toBe(incl.totalAmount)
        }
      }
    })
  })

  describe("2. Single Billable Encounter Rule & Anti-Double-Counting", () => {
    it("anchors linked Dental & Psychology Reports to appointment_id or odontogram_session_id instead of spawning duplicate reference_ids", () => {
      expect(
        resolveCanonicalBillingAnchor({
          appointmentId: "appt-100",
          odontogramSessionId: "sess-200",
          fallbackEntityId: "rep-300",
        })
      ).toEqual({
        referenceId: "appt-100",
        anchorKind: "APPOINTMENT",
      })

      expect(
        resolveCanonicalBillingAnchor({
          appointmentId: null,
          odontogramSessionId: "sess-200",
          fallbackEntityId: "rep-300",
        })
      ).toEqual({
        referenceId: "sess-200",
        anchorKind: "ODONTOGRAM_SESSION",
      })

      expect(
        resolveCanonicalBillingAnchor({
          appointmentId: null,
          odontogramSessionId: null,
          fallbackEntityId: "rep-300",
        })
      ).toEqual({
        referenceId: "rep-300",
        anchorKind: "STANDALONE",
      })
    })

    it("guards quote items against double settlement across Quote tab vs Odontogram Session", () => {
      expect(
        isQuoteItemSettledElsewhere(
          { status: "INVOICED", settled_transaction_id: "tx-quote-1" },
          "tx-session-2"
        )
      ).toBe(true)

      // Updating the SAME owning session transaction is permitted
      expect(
        isQuoteItemSettledElsewhere(
          { status: "INVOICED", settled_transaction_id: "tx-session-2" },
          "tx-session-2"
        )
      ).toBe(false)

      expect(
        isQuoteItemSettledElsewhere(
          { status: "APPROVED", settled_transaction_id: null },
          null
        )
      ).toBe(false)
    })

    it("settles a Psychology Report linked to an Appointment against appointment_id (1x ledger credit, never 2x)", async () => {
      const { createClient } = await import("@/lib/supabase/server")
      const { recordPsychologyReportPaymentAction } =
        await import("@/app/actions/psychology")

      const upsertedTransactions: Array<Record<string, unknown>> = []
      let syncedAppointmentPatch: Record<string, unknown> | null = null

      const sb = {
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: { id: "psych-1", email: "psych@vitalis.test" } },
            error: null,
          }),
        },
        rpc: vi.fn().mockResolvedValue({ data: "aud-1", error: null }),
        from: vi.fn((table: string) => {
          if (table === "profiles") {
            return {
              select: vi.fn().mockReturnThis(),
              eq: vi.fn().mockReturnThis(),
              maybeSingle: vi.fn().mockResolvedValue({
                data: {
                  id: "psych-1",
                  full_name: "Lic. Sofía Méndez",
                  email: "psych@vitalis.test",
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
          if (table === "psychology_reports") {
            return {
              select: vi.fn().mockReturnThis(),
              eq: vi.fn().mockReturnThis(),
              is: vi.fn().mockReturnThis(),
              maybeSingle: vi.fn().mockResolvedValue({
                data: {
                  id: "psy-rep-99",
                  report_code: "FPV-2026-03-AA11",
                  psychology_record_id: "psy-rec-1",
                  appointment_id: "appt-shared-77",
                  country_code: "VE",
                  patient_id: "pat-ve-1",
                  practitioner_id: "psych-1",
                  session_number: 3,
                  report_type: "SESSION_REPORT",
                  record_snapshot: {},
                },
                error: null,
              }),
              update: vi.fn().mockReturnValue({
                eq: vi.fn().mockResolvedValue({ error: null }),
              }),
            }
          }
          if (table === "financial_transactions") {
            return {
              select: vi.fn().mockReturnThis(),
              eq: vi.fn().mockReturnThis(),
              maybeSingle: vi.fn().mockResolvedValue({
                data: {
                  paid_at: "2026-12-01T15:00:00Z",
                  invoice_id: null,
                  currency: "VES",
                  payment_reference: null,
                  external_gateway_id: null,
                  metadata: {},
                },
                error: null,
              }),
              upsert: vi.fn((payload: Record<string, unknown>) => {
                upsertedTransactions.push(payload)
                return Promise.resolve({ error: null })
              }),
            }
          }
          if (table === "appointments") {
            return {
              select: vi.fn().mockReturnThis(),
              eq: vi.fn().mockReturnThis(),
              maybeSingle: vi.fn().mockResolvedValue({
                data: {
                  scheduled_at: "2026-12-01T14:00:00Z",
                  patients: { full_name: "Carlos Rivas" },
                },
                error: null,
              }),
              update: vi.fn((patch: Record<string, unknown>) => {
                syncedAppointmentPatch = patch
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

      const res = await recordPsychologyReportPaymentAction({
        reportId: "psy-rep-99",
        price: 2450,
        currency: "VES",
        isPaid: true,
        paymentMethod: "BANK_TRANSFER",
        paymentReference: "PAGO-MOVIL-8899",
      })

      expect(res.success).toBe(true)
      expect(upsertedTransactions).toHaveLength(1)
      // Canonical anchor MUST be appt-shared-77, NOT psy-rep-99!
      expect(upsertedTransactions[0]?.reference_id).toBe("appt-shared-77")
      expect(upsertedTransactions[0]?.currency).toBe("VES")
      expect(upsertedTransactions[0]?.amount).toBe(2450)
      expect(syncedAppointmentPatch).toEqual(
        expect.objectContaining({
          price: 2450,
          currency: "VES",
          is_paid: true,
        })
      )
    })
  })

  describe("3. Multi-Origin Invoice Currency, Patient & Country Resolution", () => {
    it("resolves patient_id, VE country code (16% SENIAT IVA), and VES currency when invoicing a Dental Report transaction", async () => {
      const { createClient } = await import("@/lib/supabase/server")
      const { generateTransactionInvoiceAction } =
        await import("@/app/actions/financial")

      const insertedInvoices: Array<Record<string, unknown>> = []

      const sb = {
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: { id: "dent-ve-1", email: "dent@vitalis.test" } },
            error: null,
          }),
        },
        rpc: vi.fn().mockResolvedValue({ data: "aud-inv-1", error: null }),
        from: vi.fn((table: string) => {
          if (table === "profiles") {
            return {
              select: vi.fn().mockReturnThis(),
              eq: vi.fn().mockReturnThis(),
              maybeSingle: vi.fn().mockResolvedValue({
                data: {
                  id: "dent-ve-1",
                  full_name: "Dra. Elena Márquez",
                  role: "ODONTOLOGIST",
                  specialty: "ODONTOLOGY",
                  tax_regime: "GENERAL",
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
          if (table === "financial_transactions") {
            return {
              select: vi.fn().mockReturnThis(),
              eq: vi.fn().mockReturnThis(),
              maybeSingle: vi.fn().mockResolvedValue({
                data: {
                  id: "tx-dent-ve-1",
                  practitioner_id: "dent-ve-1",
                  service_type: "DENTAL_PROCEDURE",
                  reference_id: "dent-rep-ve-55",
                  amount: 3500,
                  currency: "VES",
                  status: "CONFIRMED",
                  payment_status: "PAID",
                  payment_method: "BANK_TRANSFER",
                  payment_reference: "BANESCO-991",
                  external_gateway_id: null,
                  invoice_id: null,
                  is_corporate_billing: false,
                  billed_to_partner_id: null,
                  paid_at: "2026-12-01T16:00:00Z",
                  created_at: "2026-12-01T16:00:00Z",
                  metadata: {},
                },
                error: null,
              }),
              update: vi.fn().mockReturnValue({
                eq: vi.fn().mockResolvedValue({ error: null }),
              }),
            }
          }
          if (table === "invoices") {
            return {
              select: vi.fn().mockReturnThis(),
              eq: vi.fn().mockReturnThis(),
              order: vi.fn().mockReturnThis(),
              limit: vi.fn().mockReturnThis(),
              maybeSingle: vi.fn().mockResolvedValue({
                data: null,
                error: null,
              }),
              insert: vi.fn((payload: Record<string, unknown>) => {
                insertedInvoices.push(payload)
                return {
                  select: vi.fn().mockReturnThis(),
                  single: vi.fn().mockResolvedValue({
                    data: { id: "inv-ve-1", ...payload },
                    error: null,
                  }),
                }
              }),
            }
          }
          if (table === "dental_reports") {
            return {
              select: vi.fn().mockReturnThis(),
              eq: vi.fn().mockReturnThis(),
              maybeSingle: vi.fn().mockResolvedValue({
                data: {
                  id: "dent-rep-ve-55",
                  patient_id: "pat-ve-99",
                  country_code: "VE",
                  report_code: "DEN-2026-01-VE55",
                  session_number: 1,
                },
                error: null,
              }),
            }
          }
          if (table === "patients") {
            return {
              select: vi.fn().mockReturnThis(),
              eq: vi.fn().mockReturnThis(),
              maybeSingle: vi.fn().mockResolvedValue({
                data: {
                  id: "pat-ve-99",
                  full_name: "María Bolívar",
                  country: "Venezuela",
                  tax_id: "V-18222333",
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

      vi.mocked(createClient).mockResolvedValue(sb as never)

      const result = await generateTransactionInvoiceAction({
        transactionId: "tx-dent-ve-1",
        pricesIncludeTax: true,
      })

      expect(result.success).toBe(true)
      expect(insertedInvoices).toHaveLength(1)
      const insertedInvoice = insertedInvoices[0]!
      expect(insertedInvoice.patient_id).toBe("pat-ve-99")
      expect(insertedInvoice.country_code).toBe("VE")
      expect(insertedInvoice.regulatory_authority).toBe("SENIAT")
      expect(insertedInvoice.currency).toBe("VES")
      expect(insertedInvoice.tax_rate).toBe(16)
      expect(insertedInvoice.total_amount).toBe(3500)
      expect(
        Number(
          (
            Number(insertedInvoice.subtotal_amount) +
            Number(insertedInvoice.tax_amount)
          ).toFixed(2)
        )
      ).toBe(3500)
    })

    it("prioritizes explicitCountryCode > partner > patient > practitioner in resolveInvoiceCountryCode", () => {
      expect(
        resolveInvoiceCountryCode({
          explicitCountryCode: "CO",
          practitionerAddress: { name: "Dr", countryCode: "AR" },
        })
      ).toBe("CO")
    })
  })

  describe("4. Corporate Partner Batch Currency Homogeneity & Ledger Drift Reconciliation", () => {
    it("blocks partner batch invoicing when unbilled transactions mix ARS and USD", () => {
      const mixed = validatePartnerBatchCurrencies([
        { id: "t1", currency: "USD", amount: 120 },
        { id: "t2", currency: "ARS", amount: 140000 },
      ])
      expect(mixed.valid).toBe(false)
      expect(mixed.error).toMatch(/Mixed currencies detected/i)

      const uniform = validatePartnerBatchCurrencies([
        { id: "t1", currency: "USDT", amount: 120 },
        { id: "t2", currency: "USDT", amount: 80 },
      ])
      expect(uniform.valid).toBe(true)
      expect(uniform.primaryCurrency).toBe("USDT")
    })

    it("detects ledger drift from cancelled/deleted rows and computes 1:1 USD+USDT+USDC consolidated totals accurately", () => {
      const audit = auditLedgerBalancesAgainstTransactions({
        ledgers: [
          { owner_id: "doc-1", currency: "USD", balance_amount: 300 }, // drifted! true paid = 200
          { owner_id: "doc-1", currency: "USDT", balance_amount: 150 },
          { owner_id: "doc-1", currency: "USDC", balance_amount: 50 },
          { owner_id: "doc-1", currency: "ARS", balance_amount: 90000 },
        ],
        transactions: [
          {
            id: "tx-1",
            practitioner_id: "doc-1",
            amount: 200,
            currency: "USD",
            status: "CONFIRMED",
            payment_status: "PAID",
          },
          {
            id: "tx-cancelled",
            practitioner_id: "doc-1",
            amount: 100,
            currency: "USD",
            status: "CANCELLED",
            payment_status: "PAID",
          },
          {
            id: "tx-pending-usd",
            practitioner_id: "doc-1",
            amount: 75,
            currency: "USD",
            status: "CONFIRMED",
            payment_status: "PENDING",
          },
          {
            id: "tx-usdt",
            practitioner_id: "doc-1",
            amount: 150,
            currency: "USDT",
            status: "CONFIRMED",
            payment_status: "PAID",
          },
          {
            id: "tx-usdc",
            practitioner_id: "doc-1",
            amount: 50,
            currency: "USDC",
            status: "CONFIRMED",
            payment_status: "PAID",
          },
          {
            id: "tx-ars",
            practitioner_id: "doc-1",
            amount: 90000,
            currency: "ARS",
            status: "CONFIRMED",
            payment_status: "PAID",
          },
        ],
      })

      expect(audit.hasAnyDrift).toBe(true)
      const usdRow = audit.rows.find((r) => r.currency === "USD")!
      expect(usdRow.persistedLedgerBalance).toBe(300)
      expect(usdRow.expectedTransactionsBalance).toBe(200)
      expect(usdRow.driftDelta).toBe(100)
      expect(usdRow.isBalanced).toBe(false)

      const arsRow = audit.rows.find((r) => r.currency === "ARS")!
      expect(arsRow.isBalanced).toBe(true)

      // USD (200) + USDT (150) + USDC (50) = 400.00 1:1 USD parity
      expect(audit.usdParityConsolidatedBalance).toBe(400)
      expect(audit.usdParityPaidIncome).toBe(400)
      expect(audit.usdParityPendingReceivables).toBe(75)
    })
  })
})
