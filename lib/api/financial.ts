/**
 * @file financial.ts
 * @description Server actions handling specialized service completion,
 * clinical payment settlement, pricing, multi-currency support, external
 * payment references, corporate invoicing, and Binance Pay gateway integration.
 */

"use server"

import { createClient as createSupabaseAdminClient } from "@supabase/supabase-js"
import { createClient } from "@/lib/supabase/server"
import type { CurrencyCode, ServiceType } from "@/lib/types/clinical"
import type { PaymentMethodType } from "@/lib/types/financial"

export interface CompleteServiceInput {
  serviceType: ServiceType
  referenceId: string
  practitionerId: string
  price: number
  currency?: CurrencyCode
  isPaid: boolean
  paymentMethod?: PaymentMethodType
  paymentReference?: string | null
  partnerId?: string | null
}

export interface RecordClinicalPaymentInput {
  recordId: string
  patientId?: string
  practitionerId?: string
  serviceType?: ServiceType
  price: number
  currency: CurrencyCode
  isPaid: boolean
  paymentMethod: PaymentMethodType
  paymentReference?: string | null
  partnerId?: string | null
}

const PRIVILEGED_ROLES = new Set([
  "SYSTEM_ADMIN",
  "CLINICAL_DIRECTOR",
  "FINANCE_ADMIN",
])

function createServiceRoleClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceKey) return null

  return createSupabaseAdminClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

async function authorizeLedgerWrite(options?: {
  targetPractitionerId?: string | null
  requirePrivilegedRole?: boolean
}) {
  const supabase = await createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    throw new Error("Unauthorized: active session required.")
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle()

  const role = profile?.role as string | undefined
  const isPrivileged = Boolean(role && PRIVILEGED_ROLES.has(role))

  if (options?.requirePrivilegedRole && !isPrivileged) {
    throw new Error("Forbidden: finance or admin privileges required.")
  }

  if (
    !isPrivileged &&
    options?.targetPractitionerId &&
    options.targetPractitionerId !== user.id
  ) {
    throw new Error("Forbidden: insufficient privileges for this practitioner.")
  }

  return {
    userId: user.id,
    role,
    isPrivileged,
    writeClient: createServiceRoleClient() ?? supabase,
  }
}

function normalizePrice(value: unknown): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0
}

export async function processServiceCompletionAction(
  input: CompleteServiceInput
) {
  if (!input.referenceId?.trim()) {
    throw new Error("Missing referenceId for financial transaction.")
  }
  if (!input.practitionerId?.trim()) {
    throw new Error("Missing practitionerId for financial transaction.")
  }

  const { writeClient } = await authorizeLedgerWrite({
    targetPractitionerId: input.practitionerId,
  })

  const { data: existingTx } = await writeClient
    .from("financial_transactions")
    .select(
      "paid_at, invoice_id, currency, payment_reference, external_gateway_id"
    )
    .eq("reference_id", input.referenceId)
    .maybeSingle()

  const isCorporate = Boolean(input.partnerId)
  const resolvedPaymentMethod: PaymentMethodType =
    input.paymentMethod || (isCorporate ? "CORPORATE_AGREEMENT" : "CASH")

  const resolvedCurrency: CurrencyCode =
    input.currency ||
    (existingTx?.currency as CurrencyCode | undefined) ||
    (resolvedPaymentMethod === "BINANCE" ? "USDT" : "USD")

  const trimmedRef = input.paymentReference?.trim() || ""
  const normalizedReference =
    resolvedPaymentMethod === "CASH"
      ? null
      : trimmedRef || existingTx?.payment_reference || null

  const normalizedPrice = normalizePrice(input.price)
  const paymentStatus = input.isPaid ? "PAID" : "PENDING"
  const paidAt = input.isPaid
    ? existingTx?.paid_at || new Date().toISOString()
    : null

  const { error: txError } = await writeClient
    .from("financial_transactions")
    .upsert(
      {
        practitioner_id: input.practitionerId,
        service_type: input.serviceType,
        reference_id: input.referenceId,
        amount: normalizedPrice,
        currency: resolvedCurrency,
        status: "CONFIRMED",
        payment_status: paymentStatus,
        payment_method: resolvedPaymentMethod,
        payment_reference: normalizedReference,
        external_gateway_id:
          resolvedPaymentMethod === "BINANCE"
            ? normalizedReference || existingTx?.external_gateway_id || null
            : (existingTx?.external_gateway_id ?? null),
        invoice_id: existingTx?.invoice_id ?? null,
        is_corporate_billing: isCorporate,
        billed_to_partner_id: input.partnerId || null,
        paid_at: paidAt,
      },
      { onConflict: "reference_id" }
    )

  if (txError) {
    throw new Error(
      `Idempotent financial ledger insertion failed: ${txError.message}`
    )
  }

  return {
    success: true,
    currency: resolvedCurrency,
    paymentReference: normalizedReference,
  }
}

export async function recordClinicalPaymentAction(
  input: RecordClinicalPaymentInput
) {
  const supabase = await createClient()

  const { data: record, error: recordError } = await supabase
    .from("clinical_records")
    .select("id, practitioner_id, partner_id, service_type")
    .eq("id", input.recordId)
    .maybeSingle()

  if (recordError || !record) {
    throw new Error("Clinical record not found.")
  }

  const practitionerId = input.practitionerId || record.practitioner_id
  if (!practitionerId) {
    throw new Error("Missing practitioner ID for clinical record.")
  }

  const { writeClient } = await authorizeLedgerWrite({
    targetPractitionerId: practitionerId,
  })

  const partnerId = input.partnerId ?? record.partner_id ?? null
  const serviceType: ServiceType =
    input.serviceType ||
    (record.service_type as ServiceType) ||
    "CLINICAL_REPORT"

  const normalizedPrice = normalizePrice(input.price)

  const ledgerResult = await processServiceCompletionAction({
    serviceType,
    referenceId: input.recordId,
    practitionerId,
    price: normalizedPrice,
    currency: input.currency,
    isPaid: input.isPaid,
    paymentMethod: input.paymentMethod,
    paymentReference: input.paymentReference,
    partnerId,
  })

  const { error: updateRecordError } = await writeClient
    .from("clinical_records")
    .update({
      price: normalizedPrice,
      currency: ledgerResult.currency,
      is_paid: Boolean(input.isPaid),
      partner_id: partnerId,
    })
    .eq("id", input.recordId)

  if (updateRecordError) {
    throw new Error(
      `Failed to sync clinical record payment status: ${updateRecordError.message}`
    )
  }

  return {
    success: true,
    currency: ledgerResult.currency,
    paymentReference: ledgerResult.paymentReference,
  }
}

export async function generatePartnerInvoiceAction(
  partnerId: string,
  dueDate: string
) {
  if (!partnerId?.trim()) {
    throw new Error("Missing partnerId for invoice generation.")
  }

  await authorizeLedgerWrite({ requirePrivilegedRole: true })
  const supabase = await createClient()

  const { data: invoiceNumber, error: rpcError } = await supabase.rpc(
    "generate_partner_invoice_atomic",
    {
      p_partner_id: partnerId,
      p_due_date: dueDate,
    }
  )

  if (rpcError) {
    throw new Error(`Atomic invoice generation failed: ${rpcError.message}`)
  }

  return { success: true, invoiceNumber }
}

/**
 * Binance Pay Integration Actions
 */
export async function createBinancePayOrderAction({
  transactionId,
  amount,
  currency = "USDT",
}: {
  transactionId: string
  amount: number
  currency?: CurrencyCode
}) {
  await authorizeLedgerWrite()

  if (!transactionId?.trim()) {
    throw new Error("Missing transactionId for Binance Pay order.")
  }

  const normalizedAmount = normalizePrice(amount)
  if (normalizedAmount <= 0) {
    throw new Error("Binance Pay order amount must be greater than zero.")
  }

  const mockBinancePayUrl = `https://app.binance.com/checkout/pay?prepayId=binance_order_${transactionId}_${Date.now()}`

  return {
    success: true,
    checkoutUrl: mockBinancePayUrl,
    currency,
    amount: normalizedAmount,
  }
}

export async function handleBinanceWebhookVerificationAction({
  transactionId,
  binancePrepayId,
  currency,
}: {
  transactionId: string
  binancePrepayId: string
  currency?: CurrencyCode
}) {
  const { writeClient } = await authorizeLedgerWrite({
    requirePrivilegedRole: true,
  })

  const cleanTxId = transactionId?.trim()
  const cleanPrepayId = binancePrepayId?.trim()

  if (!cleanTxId || !cleanPrepayId) {
    throw new Error("Missing transactionId or binancePrepayId.")
  }

  const updatePayload: {
    payment_status: "PAID"
    payment_method: "BINANCE"
    payment_reference: string
    external_gateway_id: string
    paid_at: string
    currency?: CurrencyCode
  } = {
    payment_status: "PAID",
    payment_method: "BINANCE",
    payment_reference: cleanPrepayId,
    external_gateway_id: cleanPrepayId,
    paid_at: new Date().toISOString(),
  }

  if (currency) {
    updatePayload.currency = currency
  }

  const { data: updatedTx, error } = await writeClient
    .from("financial_transactions")
    .update(updatePayload)
    .eq("id", cleanTxId)
    .select("id")
    .maybeSingle()

  if (error) {
    throw new Error(`Binance webhook reconciliation failed: ${error.message}`)
  }

  if (!updatedTx) {
    throw new Error("Financial transaction not found for reconciliation.")
  }

  return { reconciled: true }
}
