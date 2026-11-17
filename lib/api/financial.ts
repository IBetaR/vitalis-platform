/**
 * @file financial.ts
 * @description Server actions handling specialized service completion, 
 * pricing, corporate invoicing, and Binance Pay gateway integration.
 */

"use server"

import { createClient } from "@/lib/supabase/server"

interface CompleteServiceInput {
  serviceType:
    | "ADVISORY"
    | "MENTORSHIP"
    | "THERAPIES"
    | "RECRUITMENT_HR"
    | "APPOINTMENT"
    | "CLINICAL_REPORT"
  referenceId: string
  practitionerId: string
  price: number
  isPaid: boolean
  paymentMethod?:
    "CASH" | "BANK_TRANSFER" | "BINANCE" | "INSURANCE" | "CORPORATE_AGREEMENT"
  partnerId?: string | null
}

export async function processServiceCompletionAction(
  input: CompleteServiceInput
) {
  const supabase = await createClient()

  const paymentStatus = input.isPaid ? "PAID" : "PENDING"
  const paidAt = input.isPaid ? new Date().toISOString() : null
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
        status: "CONFIRMED",
        payment_status: paymentStatus,
        payment_method:
          input.paymentMethod || (isCorporate ? "CORPORATE_AGREEMENT" : "CASH"),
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

  return { success: true }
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
  currency?: string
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
}: {
  transactionId: string
  binancePrepayId: string
}) {
  const supabase = await createClient()

  const { error } = await supabase
    .from("financial_transactions")
    .update({
      payment_status: "PAID",
      payment_method: "BINANCE",
      external_gateway_id: binancePrepayId,
      paid_at: new Date().toISOString(),
    })
    .eq("id", transactionId)

  if (error) {
    throw new Error(`Binance webhook reconciliation failed: ${error.message}`)
  }

  return { reconciled: true }
}
