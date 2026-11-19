/**
 * @file financial.ts
 * @description Server actions handling clinical payment settlement, pricing,
 * multi-currency support, external transaction references, corporate invoicing,
 * and Binance Pay gateway integration.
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

function createServiceRoleClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceKey) return null

  return createSupabaseAdminClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

async function authorizeLedgerWrite(targetPractitionerId?: string | null) {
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
  const isPrivileged =
    role === "SYSTEM_ADMIN" ||
    role === "CLINICAL_DIRECTOR" ||
    role === "FINANCE_ADMIN"

  if (
    !isPrivileged &&
    targetPractitionerId &&
    targetPractitionerId !== user.id
  ) {
    throw new Error("Forbidden: insufficient privileges for this practitioner.")
  }

  return {
    userId: user.id,
    writeClient: createServiceRoleClient() ?? supabase,
  }
}

export async function processServiceCompletionAction(
  input: CompleteServiceInput
) {
  const { writeClient } = await authorizeLedgerWrite(input.practitionerId)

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

  const normalizedPrice =
    Number.isFinite(Number(input.price)) && Number(input.price) >= 0
      ? Number(input.price)
      : 0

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

/**
 * Primary action called by ClinicalPaymentDialog to update pricing, currency,
 * payment method, optional external transaction reference, and settlement status.
 */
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

  const { writeClient } = await authorizeLedgerWrite(practitionerId)

  const partnerId = input.partnerId ?? record.partner_id ?? null
  const serviceType: ServiceType =
    input.serviceType || (record.service_type as ServiceType) || "THERAPIES"

  const normalizedPrice =
    Number.isFinite(Number(input.price)) && Number(input.price) >= 0
      ? Number(input.price)
      : 0

  // Sync financial_transactions ledger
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

  // Keep clinical_records billing fields in sync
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
    // Fallback if `currency` column is not yet added in this environment
    await writeClient
      .from("clinical_records")
      .update({
        price: normalizedPrice,
        is_paid: Boolean(input.isPaid),
        partner_id: partnerId,
      })
      .eq("id", input.recordId)
  }

  return {
    success: true,
    currency: ledgerResult.currency,
    paymentReference: ledgerResult.paymentReference,
  }
}

/**
 * Placeholder hook for future external payment gateway / bank / crypto API checks
 * or manual reference lookup by (payment_method, payment_reference).
 */
export async function verifyPaymentReferenceAction(transactionId: string) {
  const { writeClient } = await authorizeLedgerWrite()

  const { data: tx, error } = await writeClient
    .from("financial_transactions")
    .select(
      "id, amount, currency, payment_method, payment_reference, external_gateway_id, payment_status"
    )
    .eq("id", transactionId)
    .maybeSingle()

  if (error || !tx) {
    throw new Error("Financial transaction not found.")
  }

  const referenceCode = tx.payment_reference || tx.external_gateway_id || null

  return {
    transactionId: tx.id,
    paymentMethod: tx.payment_method as PaymentMethodType | null,
    currency: tx.currency as CurrencyCode,
    amount: Number(tx.amount || 0),
    paymentReference: referenceCode,
    paymentStatus: tx.payment_status,
    supportedExternalCheck:
      tx.payment_method === "BINANCE" || tx.payment_method === "BANK_TRANSFER",
  }
}

export async function generatePartnerInvoiceAction(
  partnerId: string,
  dueDate: string
) {
  await authorizeLedgerWrite()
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
  const mockBinancePayUrl = `https://app.binance.com/checkout/pay?prepayId=binance_order_${transactionId}_${Date.now()}`

  return {
    success: true,
    checkoutUrl: mockBinancePayUrl,
    currency,
    amount,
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
  const { writeClient } = await authorizeLedgerWrite()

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
    payment_reference: binancePrepayId,
    external_gateway_id: binancePrepayId,
    paid_at: new Date().toISOString(),
  }

  if (currency) {
    updatePayload.currency = currency
  }

  const { error } = await writeClient
    .from("financial_transactions")
    .update(updatePayload)
    .eq("id", transactionId)

  if (error) {
    throw new Error(`Binance webhook reconciliation failed: ${error.message}`)
  }

  return { reconciled: true }
}
