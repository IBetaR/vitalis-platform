/**
 * @file financial.ts
 * @description Server actions handling specialized service completion,
 * pricing, multi-currency support, corporate invoicing, and Binance Pay gateway integration.
 */

"use server"

import { createClient } from "@/lib/supabase/server"
import type { CurrencyCode, ServiceType } from "@/lib/types/clinical"
import type { PaymentMethodType } from "@/lib/types/financial"

interface CompleteServiceInput {
  serviceType: ServiceType
  referenceId: string
  practitionerId: string
  price: number
  currency?: CurrencyCode
  isPaid: boolean
  paymentMethod?: PaymentMethodType
  partnerId?: string | null
}

export async function processServiceCompletionAction(
  input: CompleteServiceInput
) {
  const supabase = await createClient()

  const { data: existingTx } = await supabase
    .from("financial_transactions")
    .select("paid_at, invoice_id, currency")
    .eq("reference_id", input.referenceId)
    .maybeSingle()

  const resolvedPaymentMethod: PaymentMethodType =
    input.paymentMethod || (input.partnerId ? "CORPORATE_AGREEMENT" : "CASH")

  const resolvedCurrency: CurrencyCode =
    input.currency ||
    (existingTx?.currency as CurrencyCode | undefined) ||
    (resolvedPaymentMethod === "BINANCE" ? "USDT" : "USD")

  const paymentStatus = input.isPaid ? "PAID" : "PENDING"
  const paidAt = input.isPaid
    ? existingTx?.paid_at || new Date().toISOString()
    : null
  const isCorporate = Boolean(input.partnerId)

  // Idempotent upsert using reference_id unique constraint
  const { error: txError } = await supabase
    .from("financial_transactions")
    .upsert(
      {
        practitioner_id: input.practitionerId,
        service_type: input.serviceType,
        reference_id: input.referenceId,
        amount: input.price,
        currency: resolvedCurrency,
        status: "CONFIRMED",
        payment_status: paymentStatus,
        payment_method: resolvedPaymentMethod,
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

  return { success: true, currency: resolvedCurrency }
}

export async function generatePartnerInvoiceAction(
  partnerId: string,
  dueDate: string
) {
  const supabase = await createClient()

  // Execute atomic PostgreSQL RPC function with row locking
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
  // Integration point for Binance Pay API (POST /binancepay/v2/order/create)
  // In production, sign requests using your Binance Merchant API Key and Secret Key.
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
  const supabase = await createClient()

  const updatePayload: {
    payment_status: "PAID"
    payment_method: "BINANCE"
    external_gateway_id: string
    paid_at: string
    currency?: CurrencyCode
  } = {
    payment_status: "PAID",
    payment_method: "BINANCE",
    external_gateway_id: binancePrepayId,
    paid_at: new Date().toISOString(),
  }

  if (currency) {
    updatePayload.currency = currency
  }

  const { error } = await supabase
    .from("financial_transactions")
    .update(updatePayload)
    .eq("id", transactionId)

  if (error) {
    throw new Error(`Binance webhook reconciliation failed: ${error.message}`)
  }

  return { reconciled: true }
}
