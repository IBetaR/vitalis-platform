/**
 * @file financial.ts
 * @description Server actions handling clinical payment settlement, pricing,
 * multi-currency support, persisted transaction audit metadata, external
 * transaction references, corporate invoicing, and Binance Pay gateway integration.
 */

"use server"

import {
  createClient as createSupabaseAdminClient,
  type SupabaseClient,
} from "@supabase/supabase-js"
import { createClient } from "@/lib/supabase/server"
import type { CurrencyCode, ServiceType } from "@/lib/types/clinical"
import type { PaymentMethodType } from "@/lib/types/financial"

export interface TransactionAuditMetadata {
  practitioner_name?: string | null
  partner_name?: string | null
  reference_label?: string | null
  patient_name?: string | null
  session_number?: number | null
  recorded_by_user_id?: string | null
  updated_at_iso?: string
}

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
  metadata?: Partial<TransactionAuditMetadata>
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
  metadata?: Partial<TransactionAuditMetadata>
}

const PRIVILEGED_ROLES = new Set([
  "SYSTEM_ADMIN",
  "CLINICAL_DIRECTOR",
  "FINANCE_ADMIN",
])

function createServiceRoleClient(): SupabaseClient<any> | null {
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

  const writeClient: SupabaseClient<any> =
    createServiceRoleClient() ?? (supabase as unknown as SupabaseClient<any>)

  return {
    userId: user.id,
    role,
    isPrivileged,
    writeClient,
  }
}

function normalizePrice(value: unknown): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0
}

async function buildPersistedTxMetadata(
  dbClient: SupabaseClient<any>,
  input: CompleteServiceInput,
  existingMeta: TransactionAuditMetadata | undefined,
  actorUserId: string
): Promise<TransactionAuditMetadata> {
  let practitionerName =
    input.metadata?.practitioner_name ?? existingMeta?.practitioner_name ?? null
  let partnerName =
    input.metadata?.partner_name ?? existingMeta?.partner_name ?? null
  let patientName =
    input.metadata?.patient_name ?? existingMeta?.patient_name ?? null
  let sessionNumber =
    input.metadata?.session_number ?? existingMeta?.session_number ?? null
  let referenceLabel =
    input.metadata?.reference_label ?? existingMeta?.reference_label ?? null

  if (!practitionerName && input.practitionerId) {
    const { data: practitioner } = await dbClient
      .from("profiles")
      .select("full_name")
      .eq("id", input.practitionerId)
      .maybeSingle()

    practitionerName = practitioner?.full_name ?? null
  }

  if (input.partnerId && !partnerName) {
    const { data: partner } = await dbClient
      .from("partner_organizations")
      .select("name")
      .eq("id", input.partnerId)
      .maybeSingle()

    partnerName = partner?.name ?? null
  } else if (!input.partnerId) {
    partnerName = null
  }

  if (!referenceLabel && input.referenceId) {
    if (
      input.serviceType === "CLINICAL_REPORT" ||
      input.serviceType === "THERAPIES"
    ) {
      const { data: record } = await dbClient
        .from("clinical_records")
        .select("session_number, patients(full_name)")
        .eq("id", input.referenceId)
        .maybeSingle()

      const patientObj = Array.isArray(record?.patients)
        ? record?.patients[0]
        : record?.patients

      patientName = patientObj?.full_name ?? patientName ?? null
      sessionNumber = record?.session_number ?? sessionNumber ?? null

      if (patientName && sessionNumber) {
        referenceLabel = `${patientName} · Session #${sessionNumber}`
      } else if (patientName) {
        referenceLabel = `${patientName} · Clinical Record`
      } else if (sessionNumber) {
        referenceLabel = `Clinical Record · Session #${sessionNumber}`
      }
    } else if (input.serviceType === "APPOINTMENT") {
      const { data: appointment } = await dbClient
        .from("appointments")
        .select("scheduled_at, patients(full_name)")
        .eq("id", input.referenceId)
        .maybeSingle()

      const patientObj = Array.isArray(appointment?.patients)
        ? appointment?.patients[0]
        : appointment?.patients

      patientName = patientObj?.full_name ?? patientName ?? null
      referenceLabel = patientName
        ? `${patientName} · Appointment`
        : "Appointment"
    }
  }

  return {
    ...(existingMeta ?? {}),
    practitioner_name: practitionerName,
    partner_name: partnerName,
    patient_name: patientName,
    session_number: sessionNumber,
    reference_label: referenceLabel || input.serviceType,
    recorded_by_user_id: existingMeta?.recorded_by_user_id ?? actorUserId,
    updated_at_iso: new Date().toISOString(),
  }
}

export async function processServiceCompletionAction(
  input: CompleteServiceInput
) {
  const { userId, writeClient } = await authorizeLedgerWrite({
    targetPractitionerId: input.practitionerId,
  })

  const { data: existingTx } = await writeClient
    .from("financial_transactions")
    .select(
      "paid_at, invoice_id, currency, payment_reference, external_gateway_id, metadata"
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

  const persistedMetadata = await buildPersistedTxMetadata(
    writeClient,
    input,
    existingTx?.metadata as TransactionAuditMetadata | undefined,
    userId
  )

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
        metadata: persistedMetadata,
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
    metadata: persistedMetadata,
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
    metadata: input.metadata,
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
    metadata: ledgerResult.metadata,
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
      "id, amount, currency, payment_method, payment_reference, external_gateway_id, payment_status, metadata"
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
    metadata: (tx.metadata ?? {}) as TransactionAuditMetadata,
    supportedExternalCheck:
      tx.payment_method === "BINANCE" || tx.payment_method === "BANK_TRANSFER",
  }
}

export async function generatePartnerInvoiceAction(
  partnerId: string,
  dueDate: string
) {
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

  const normalizedAmount = normalizePrice(amount)
  if (!Number.isFinite(normalizedAmount) || normalizedAmount <= 0) {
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

  const cleanPrepayId = binancePrepayId.trim()
  if (!cleanPrepayId) {
    throw new Error("Missing Binance prepay ID.")
  }

  const { data: existingTx } = await writeClient
    .from("financial_transactions")
    .select("metadata")
    .eq("id", transactionId)
    .maybeSingle()

  const mergedMetadata: TransactionAuditMetadata = {
    ...((existingTx?.metadata as TransactionAuditMetadata | undefined) ?? {}),
    updated_at_iso: new Date().toISOString(),
  }

  const updatePayload: {
    payment_status: "PAID"
    payment_method: "BINANCE"
    payment_reference: string
    external_gateway_id: string
    paid_at: string
    currency?: CurrencyCode
    metadata: TransactionAuditMetadata
  } = {
    payment_status: "PAID",
    payment_method: "BINANCE",
    payment_reference: cleanPrepayId,
    external_gateway_id: cleanPrepayId,
    paid_at: new Date().toISOString(),
    metadata: mergedMetadata,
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
