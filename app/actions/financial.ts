/**
 * @file financial.ts
 * @description Server actions handling clinical payment settlement, pricing,
 * multi-currency support, persisted transaction audit metadata, external
 * transaction references, reusable invoice generation with country-aware IVA/tax
 * and custom concepts, corporate invoicing, and Binance Pay gateway integration.
 */

"use server"

import {
  createClient as createSupabaseAdminClient,
  type SupabaseClient,
} from "@supabase/supabase-js"
import { createClient } from "@/lib/supabase/server"
import {
  dispatchDomainEvent,
  resolvePatientPortalUserId,
} from "@/lib/notifications/dispatch"
import {
  AUDIT_ACTIONS,
  logAuditEvent,
  requireActiveActor,
} from "@/lib/auth/server-guard"
import {
  resolveCrudScope,
  hasExecutiveClinicalAccess,
} from "@/lib/auth/permissions"
import {
  buildPennyReconciledInvoiceLines,
  calculateInvoiceAmounts,
  normalizeCountryCode,
  resolveInvoiceCountryCode,
  type PartyAddressInfo,
} from "@/lib/financial/tax-compliance"
import {
  auditLedgerBalancesAgainstTransactions,
  validatePartnerBatchCurrencies,
  type CurrencyLedgerAuditRow,
} from "@/lib/financial/billing-anchor"
import type { CurrencyCode, ServiceType } from "@/lib/types/clinical"
import type { PaymentMethodType } from "@/lib/types/financial"
import type {
  GeneratedInvoiceRecord,
  InvoiceLineItemRecord,
  PersistedTransactionMetadata,
} from "@/lib/types/financial-analytics"

export type TransactionAuditMetadata = PersistedTransactionMetadata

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

export interface GenerateTransactionInvoiceInput {
  transactionId: string
  /** Invoice concept (e.g., "Atención prehospitalaria", "Asesoría por ..."). */
  concept?: string | null
  /** Optional detailed line items; defaults to a single item using the resolved concept. */
  lineItems?: {
    description: string
    quantity?: number
    unitSubtotal?: number
  }[]
  /** Optional override for IVA/VAT percentage (e.g., 21). Defaults to country rule. */
  taxRateOverride?: number | null
  /** Whether transaction amount already includes tax. Defaults to false. */
  pricesIncludeTax?: boolean
  dueDate?: string | null
}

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
  targetRecordId?: string | null
}) {
  const { supabase, actor } = await requireActiveActor()
  const normalizedRole = String(actor.role ?? "")
    .trim()
    .toUpperCase()

  const isExecutiveOrFinance =
    hasExecutiveClinicalAccess(actor) || normalizedRole === "FINANCE_ADMIN"

  if (options?.requirePrivilegedRole && !isExecutiveOrFinance) {
    await logAuditEvent(
      supabase,
      {
        actionType: AUDIT_ACTIONS.FORBIDDEN_ACCESS,
        targetTable: "financial_transactions",
        targetRecordId: options.targetRecordId ?? null,
        ipAddress: actor.ip_address,
        metadata: {
          deniedOperation: "privileged_billing_action",
          domain: "BILLING",
          actorRole: actor.role,
        },
      },
      actor.ip_address
    )
    throw new Error("Forbidden: finance or admin privileges required.")
  }

  const billingScope = resolveCrudScope(actor, "BILLING", {
    ownerPractitionerId: options?.targetPractitionerId ?? null,
    isAssignedToPatient: true,
  })

  if (
    !isExecutiveOrFinance &&
    options?.targetPractitionerId &&
    options.targetPractitionerId !== actor.id &&
    !billingScope.canUpdate
  ) {
    await logAuditEvent(
      supabase,
      {
        actionType: AUDIT_ACTIONS.FORBIDDEN_ACCESS,
        targetTable: "financial_transactions",
        targetRecordId: options.targetRecordId ?? null,
        ipAddress: actor.ip_address,
        metadata: {
          deniedOperation: "practitioner_billing_write",
          domain: "BILLING",
          targetPractitionerId: options.targetPractitionerId,
          actorRole: actor.role,
        },
      },
      actor.ip_address
    )
    throw new Error("Forbidden: insufficient privileges for this practitioner.")
  }

  const writeClient: SupabaseClient<any> =
    createServiceRoleClient() ?? (supabase as unknown as SupabaseClient<any>)

  return {
    userId: actor.id,
    role: actor.role,
    isPrivileged: isExecutiveOrFinance,
    ipAddress: actor.ip_address,
    writeClient,
  }
}

function normalizePrice(value: unknown): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0
}

function resolveCountryWithTextFallback(
  rawCountry?: string | null,
  addressLine?: string | null,
  city?: string | null,
  stateOrProvince?: string | null,
  taxId?: string | null
): string | null {
  if (rawCountry && String(rawCountry).trim()) {
    return normalizeCountryCode(String(rawCountry))
  }

  const haystack =
    `${addressLine ?? ""} ${city ?? ""} ${stateOrProvince ?? ""} ${taxId ?? ""}`.toUpperCase()
  if (haystack.includes("VENEZUELA") || haystack.includes("RIF-")) return "VE"
  if (haystack.includes("ARGENTINA") || haystack.includes("CUIT")) return "AR"
  if (haystack.includes("COLOMBIA") || haystack.includes("NIT")) return "CO"
  if (haystack.includes("MEXICO") || haystack.includes("MÉXICO")) return "MX"
  if (haystack.includes("CHILE") || haystack.includes("RUT")) return "CL"
  if (haystack.includes("URUGUAY")) return "UY"
  if (haystack.includes("PERU") || haystack.includes("PERÚ")) return "PE"
  if (haystack.includes("BRAZIL") || haystack.includes("BRASIL")) return "BR"
  if (haystack.includes("SPAIN") || haystack.includes("ESPAÑA")) return "ES"
  if (haystack.includes("UNITED STATES") || haystack.includes("USA"))
    return "US"

  return null
}

async function findExistingInvoiceForTransaction(
  writeClient: SupabaseClient<any>,
  transactionId: string,
  linkedInvoiceId?: string | null
): Promise<GeneratedInvoiceRecord | null> {
  if (linkedInvoiceId) {
    const { data: byId } = await writeClient
      .from("invoices")
      .select("*")
      .eq("id", linkedInvoiceId)
      .maybeSingle()

    if (byId) {
      return byId as GeneratedInvoiceRecord
    }
  }

  const { data: bySourceTx } = await writeClient
    .from("invoices")
    .select("*")
    .eq("source_transaction_id", transactionId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle()

  return (bySourceTx as GeneratedInvoiceRecord | null) ?? null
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
  const concept =
    input.metadata?.concept ?? existingMeta?.concept ?? referenceLabel ?? null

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
    concept: concept || referenceLabel || input.serviceType,
    recorded_by_user_id: existingMeta?.recorded_by_user_id ?? actorUserId,
    updated_at_iso: new Date().toISOString(),
  }
}

export async function processServiceCompletionAction(
  input: CompleteServiceInput
) {
  const { userId, writeClient } = await authorizeLedgerWrite({
    targetPractitionerId: input.practitionerId,
    targetRecordId: input.referenceId,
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

  const { writeClient, ipAddress, userId } = await authorizeLedgerWrite({
    targetPractitionerId: practitionerId,
    targetRecordId: input.recordId,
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

  if (input.isPaid) {
    await logAuditEvent(
      supabase,
      {
        actionType: AUDIT_ACTIONS.SETTLE_PAYMENT,
        targetTable: "financial_transactions",
        targetRecordId: input.recordId,
        ipAddress,
        metadata: {
          recordId: input.recordId,
          patientId: input.patientId ?? null,
          practitionerId,
          serviceType,
          amount: normalizedPrice,
          currency: ledgerResult.currency,
          paymentMethod: input.paymentMethod,
          paymentReference: ledgerResult.paymentReference,
          partnerId,
        },
      },
      ipAddress
    )

    const paidPatientUserId = await resolvePatientPortalUserId(
      supabase,
      input.patientId
    )
    await dispatchDomainEvent({
      supabase,
      eventType: "PAYMENT_SETTLED",
      recipientUserIds: [paidPatientUserId, practitionerId],
      actorUserId: userId,
      params: {
        amountLabel: `${ledgerResult.currency} ${normalizedPrice.toFixed(2)}`,
        paymentMethod: input.paymentMethod,
      },
      actionUrl: "/dashboard/invoices",
      referenceTable: "clinical_records",
      referenceId: input.recordId,
      dedupeKey: `payment:settled:${input.recordId}:${ledgerResult.currency}:${normalizedPrice.toFixed(2)}`,
    })
  }

  return {
    success: true,
    currency: ledgerResult.currency,
    paymentReference: ledgerResult.paymentReference,
    metadata: ledgerResult.metadata,
  }
}

/**
 * Retrieves an existing invoice linked to a financial transaction without creating
 * a duplicate.
 */
export async function getTransactionInvoiceAction(
  transactionId: string
): Promise<GeneratedInvoiceRecord | null> {
  const cleanTxId = transactionId?.trim()
  if (!cleanTxId) return null

  const { writeClient } = await authorizeLedgerWrite({
    targetRecordId: cleanTxId,
  })

  const { data: tx } = await writeClient
    .from("financial_transactions")
    .select("id, invoice_id, practitioner_id")
    .eq("id", cleanTxId)
    .maybeSingle()

  if (!tx) return null

  await authorizeLedgerWrite({
    targetPractitionerId: tx.practitioner_id,
    targetRecordId: cleanTxId,
  })

  return findExistingInvoiceForTransaction(
    writeClient,
    tx.id,
    tx.invoice_id as string | null
  )
}

/**
 * Generates (or reuses if already generated) a single unique tax/compliance invoice
 * for a valid financial transaction using practitioner, patient, and partner
 * address data to resolve country-specific IVA/tax rules and concept details.
 */
export async function generateTransactionInvoiceAction(
  input: GenerateTransactionInvoiceInput
): Promise<{
  success: boolean
  reused: boolean
  invoice: GeneratedInvoiceRecord
}> {
  const cleanTxId = input.transactionId?.trim()
  if (!cleanTxId) {
    throw new Error("Missing transactionId for invoice generation.")
  }

  const supabase = await createClient()
  const { userId, writeClient, ipAddress } = await authorizeLedgerWrite({
    targetRecordId: cleanTxId,
  })

  const { data: tx, error: txError } = await writeClient
    .from("financial_transactions")
    .select(
      `
      id,
      practitioner_id,
      service_type,
      reference_id,
      amount,
      currency,
      status,
      payment_status,
      payment_method,
      payment_reference,
      external_gateway_id,
      invoice_id,
      is_corporate_billing,
      billed_to_partner_id,
      paid_at,
      created_at,
      metadata
    `
    )
    .eq("id", cleanTxId)
    .maybeSingle()

  if (txError || !tx) {
    throw new Error("Financial transaction not found.")
  }

  await authorizeLedgerWrite({
    targetPractitionerId: tx.practitioner_id,
    targetRecordId: cleanTxId,
  })

  const isValidPayment =
    tx.status === "CONFIRMED" &&
    (tx.payment_status === "PAID" ||
      tx.payment_method === "CORPORATE_AGREEMENT")

  if (!isValidPayment) {
    throw new Error(
      "Invoice can only be generated for confirmed and paid (or corporate-agreed) transactions."
    )
  }

  const existingInvoice = await findExistingInvoiceForTransaction(
    writeClient,
    tx.id,
    tx.invoice_id as string | null
  )

  const txMeta = (tx.metadata ?? {}) as PersistedTransactionMetadata
  const hasExplicitOverrides =
    input.taxRateOverride !== undefined ||
    input.pricesIncludeTax !== undefined ||
    Boolean(input.concept?.trim()) ||
    Boolean(input.lineItems && input.lineItems.length > 0)

  const isTriggerStubInvoice =
    Boolean(existingInvoice) &&
    (!existingInvoice?.compliance_snapshot ||
      Object.keys(existingInvoice.compliance_snapshot).length === 0)

  const needsInvoiceEnrichment =
    Boolean(existingInvoice) &&
    (!existingInvoice?.patient_id ||
      (isTriggerStubInvoice && hasExplicitOverrides))

  if (existingInvoice && !needsInvoiceEnrichment) {
    if (tx.invoice_id !== existingInvoice.id) {
      await writeClient
        .from("financial_transactions")
        .update({ invoice_id: existingInvoice.id })
        .eq("id", tx.id)
    }

    return {
      success: true,
      reused: true,
      invoice: existingInvoice,
    }
  }

  const { data: practitionerRow } = await writeClient
    .from("profiles")
    .select("*")
    .eq("id", tx.practitioner_id)
    .maybeSingle()

  let partnerRow: Record<string, unknown> | null = null
  if (tx.billed_to_partner_id) {
    const { data: pRow } = await writeClient
      .from("partner_organizations")
      .select("*")
      .eq("id", tx.billed_to_partner_id)
      .maybeSingle()
    partnerRow = (pRow as Record<string, unknown> | null) ?? null
  }

  let recordRow: Record<string, unknown> | null = null
  let appointmentRow: Record<string, unknown> | null = null
  let explicitCountryCode: string | null =
    typeof txMeta.country_code === "string" && txMeta.country_code.trim()
      ? txMeta.country_code.trim()
      : null
  let originFallbackConcept: string | null = null
  let patientId: string | null =
    typeof txMeta.patient_id === "string" && txMeta.patient_id.trim()
      ? txMeta.patient_id.trim()
      : null

  if (tx.reference_id) {
    if (tx.service_type === "APPOINTMENT") {
      const { data: appt } = await writeClient
        .from("appointments")
        .select("*")
        .eq("id", tx.reference_id)
        .maybeSingle()
      appointmentRow = (appt as Record<string, unknown> | null) ?? null
      patientId = patientId ?? ((appt?.patient_id as string | undefined) ?? null)
    } else {
      const { data: rec } = await writeClient
        .from("clinical_records")
        .select("*")
        .eq("id", tx.reference_id)
        .maybeSingle()
      if (rec) {
        recordRow = rec as Record<string, unknown>
        patientId =
          patientId ?? ((rec.patient_id as string | undefined) ?? null)
      }
    }

    // Resolve across Dental Sessions, Dental Reports, Psychology Reports & Quote Items when reference_id is not in clinical_records
    if (!patientId || !explicitCountryCode) {
      if (
        tx.service_type === "DENTAL_PROCEDURE" ||
        tx.service_type === "ORTHODONTIC_TREATMENT"
      ) {
        const [{ data: odoSess }, { data: dentRep }, { data: quoteItem }] =
          await Promise.all([
            writeClient
              .from("odontogram_sessions")
              .select("id, patient_id, session_number, session_notes")
              .eq("id", tx.reference_id)
              .maybeSingle(),
            writeClient
              .from("dental_reports")
              .select("id, patient_id, country_code, report_code, session_number")
              .eq("id", tx.reference_id)
              .maybeSingle(),
            writeClient
              .from("dental_treatment_quote_items")
              .select(
                "id, procedure_code, description, dental_treatment_quotes(patient_id)"
              )
              .eq("id", tx.reference_id)
              .maybeSingle(),
          ])

        if (odoSess) {
          patientId = patientId ?? (odoSess.patient_id as string | null)
          originFallbackConcept =
            originFallbackConcept ??
            ((typeof odoSess.session_notes === "string" &&
              odoSess.session_notes.trim()) ||
              `Odontogram Session #${odoSess.session_number ?? 1}`)
        }
        if (dentRep) {
          patientId = patientId ?? (dentRep.patient_id as string | null)
          explicitCountryCode =
            explicitCountryCode ?? (dentRep.country_code as string | null)
          originFallbackConcept =
            originFallbackConcept ??
            `${dentRep.report_code ?? "Dental Report"} · Session #${dentRep.session_number ?? 1}`
        }
        if (quoteItem) {
          const parentQuote = Array.isArray(quoteItem.dental_treatment_quotes)
            ? quoteItem.dental_treatment_quotes[0]
            : quoteItem.dental_treatment_quotes
          patientId =
            patientId ??
            ((parentQuote as { patient_id?: string } | null)?.patient_id ?? null)
          originFallbackConcept =
            originFallbackConcept ??
            `${quoteItem.procedure_code ?? ""} ${quoteItem.description ?? ""}`.trim()
        }
      } else {
        const { data: psychRep } = await writeClient
          .from("psychology_reports")
          .select("id, patient_id, country_code, report_code, session_number")
          .eq("id", tx.reference_id)
          .maybeSingle()

        if (psychRep) {
          patientId = patientId ?? (psychRep.patient_id as string | null)
          explicitCountryCode =
            explicitCountryCode ?? (psychRep.country_code as string | null)
          originFallbackConcept =
            originFallbackConcept ??
            `${psychRep.report_code ?? "Psychology Report"} · Session #${psychRep.session_number ?? 1}`
        }
      }
    }
  }

  let patientRow: Record<string, unknown> | null = null
  if (patientId) {
    const { data: ptRow } = await writeClient
      .from("patients")
      .select("*")
      .eq("id", patientId)
      .maybeSingle()
    patientRow = (ptRow as Record<string, unknown> | null) ?? null
  }

  const practitionerAddressLine =
    (practitionerRow?.address as string | undefined) ??
    (practitionerRow?.address_line as string | undefined) ??
    null
  const practitionerCity = (practitionerRow?.city as string | undefined) ?? null
  const practitionerState =
    (practitionerRow?.state as string | undefined) ??
    (practitionerRow?.province as string | undefined) ??
    null
  const practitionerTaxId =
    (practitionerRow?.tax_id as string | undefined) ??
    (practitionerRow?.cuit as string | undefined) ??
    null

  const practitionerAddress: PartyAddressInfo = {
    name:
      (practitionerRow?.full_name as string | undefined) ??
      txMeta.practitioner_name ??
      "Specialist",
    taxId: practitionerTaxId,
    taxCondition:
      (practitionerRow?.tax_condition as string | undefined) ?? null,
    countryCode: resolveCountryWithTextFallback(
      (practitionerRow?.country_code as string | undefined) ??
        (practitionerRow?.country as string | undefined) ??
        null,
      practitionerAddressLine,
      practitionerCity,
      practitionerState,
      practitionerTaxId
    ),
    stateOrProvince: practitionerState,
    city: practitionerCity,
    postalCode: (practitionerRow?.postal_code as string | undefined) ?? null,
    addressLine: practitionerAddressLine,
  }

  const partnerAddress: PartyAddressInfo | null = partnerRow
    ? (() => {
        const pAddr =
          (partnerRow.address as string | undefined) ??
          (partnerRow.address_line as string | undefined) ??
          null
        const pCity = (partnerRow.city as string | undefined) ?? null
        const pState =
          (partnerRow.state as string | undefined) ??
          (partnerRow.province as string | undefined) ??
          null
        const pTaxId =
          (partnerRow.tax_id as string | undefined) ??
          (partnerRow.cuit as string | undefined) ??
          null

        return {
          name:
            (partnerRow.name as string | undefined) ?? "Partner Organization",
          taxId: pTaxId,
          taxCondition:
            (partnerRow.tax_condition as string | undefined) ?? null,
          countryCode: resolveCountryWithTextFallback(
            (partnerRow.country_code as string | undefined) ??
              (partnerRow.country as string | undefined) ??
              null,
            pAddr,
            pCity,
            pState,
            pTaxId
          ),
          stateOrProvince: pState,
          city: pCity,
          postalCode: (partnerRow.postal_code as string | undefined) ?? null,
          addressLine: pAddr,
        }
      })()
    : null

  const patientAddress: PartyAddressInfo | null = patientRow
    ? (() => {
        const ptAddr =
          (patientRow.address as string | undefined) ??
          (patientRow.address_line as string | undefined) ??
          null
        const ptCity = (patientRow.city as string | undefined) ?? null
        const ptState =
          (patientRow.state as string | undefined) ??
          (patientRow.province as string | undefined) ??
          null
        const ptTaxId =
          (patientRow.tax_id as string | undefined) ??
          (patientRow.dni as string | undefined) ??
          null

        return {
          name:
            (patientRow.full_name as string | undefined) ??
            txMeta.patient_name ??
            "Patient",
          taxId: ptTaxId,
          taxCondition:
            (patientRow.tax_condition as string | undefined) ?? null,
          countryCode: resolveCountryWithTextFallback(
            (patientRow.country_code as string | undefined) ??
              (patientRow.country as string | undefined) ??
              null,
            ptAddr,
            ptCity,
            ptState,
            ptTaxId
          ),
          stateOrProvince: ptState,
          city: ptCity,
          postalCode: (patientRow.postal_code as string | undefined) ?? null,
          addressLine: ptAddr,
        }
      })()
    : null

  const countryCode = resolveInvoiceCountryCode({
    explicitCountryCode,
    partnerAddress,
    patientAddress,
    practitionerAddress,
    fallbackCountry: "AR",
  })

  const rawPractitionerRegime =
    (practitionerRow?.tax_regime as string | undefined) ?? null
  const rawPractitionerCondition =
    (practitionerRow?.tax_condition as string | undefined) ?? null

  const taxCalc = calculateInvoiceAmounts({
    amount: Number(tx.amount) || 0,
    countryCode,
    taxRegime: rawPractitionerRegime,
    taxCondition: rawPractitionerCondition,
    customTaxRate: input.taxRateOverride,
    pricesIncludeTax: Boolean(input.pricesIncludeTax),
  })

  const serviceFallbackMap: Record<string, string> = {
    CLINICAL_REPORT: "Clinical report and evaluation service",
    THERAPIES: "Specialized therapy session",
    APPOINTMENT: "Medical / clinical consultation",
    DENTAL_PROCEDURE: "Dental clinical procedure",
    ORTHODONTIC_TREATMENT: "Orthodontic clinical session",
  }

  const resolvedConcept =
    input.concept?.trim() ||
    txMeta.concept?.trim() ||
    txMeta.reference_label?.trim() ||
    originFallbackConcept ||
    (typeof recordRow?.chief_complaint === "string" &&
      recordRow.chief_complaint.trim()) ||
    (typeof appointmentRow?.reason === "string" &&
      appointmentRow.reason.trim()) ||
    serviceFallbackMap[String(tx.service_type)] ||
    String(tx.service_type)

  const computedLineItems: InvoiceLineItemRecord[] =
    buildPennyReconciledInvoiceLines({
      rawItems: input.lineItems,
      fallbackDescription: resolvedConcept,
      subtotalAmount: taxCalc.subtotalAmount,
      taxRate: taxCalc.taxRate,
      taxAmount: taxCalc.taxAmount,
      totalAmount: taxCalc.totalAmount,
    })

  const recipientInfo: PartyAddressInfo = partnerAddress ??
    patientAddress ?? {
      name: txMeta.reference_label ?? "Client",
      countryCode,
    }

  const now = new Date()
  const invoiceNumber =
    existingInvoice?.invoice_number ??
    `INV-${taxCalc.countryCode}-${now.getFullYear()}${String(
      now.getMonth() + 1
    ).padStart(
      2,
      "0"
    )}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`

  const complianceSnapshot = {
    issued_by_user_id: userId,
    source_transaction_id: tx.id,
    reference_id: tx.reference_id,
    service_type: tx.service_type,
    concept: resolvedConcept,
    line_items: computedLineItems,
    payment_method: tx.payment_method,
    payment_reference: tx.payment_reference ?? tx.external_gateway_id ?? null,
    paid_at: tx.paid_at,
    issuer: practitionerAddress,
    recipient: recipientInfo,
    addresses: {
      practitioner: practitionerAddress,
      patient: patientAddress,
      partner: partnerAddress,
    },
    tax: {
      country_code: taxCalc.countryCode,
      tax_regime: taxCalc.taxRegime,
      tax_name: taxCalc.taxName,
      tax_rate: taxCalc.taxRate,
      subtotal_amount: taxCalc.subtotalAmount,
      tax_amount: taxCalc.taxAmount,
      total_amount: taxCalc.totalAmount,
      currency: tx.currency,
      regulatory_authority: taxCalc.regulatoryAuthority,
    },
    legal_notice: taxCalc.legalNotice,
    generated_at: now.toISOString(),
  }

  // Enrich an incomplete DB-trigger stub invoice in place if needed
  if (existingInvoice && needsInvoiceEnrichment) {
    const { data: enrichedInvoice, error: enrichErr } = await writeClient
      .from("invoices")
      .update({
        patient_id: existingInvoice.patient_id ?? patientId,
        partner_id:
          existingInvoice.partner_id ?? tx.billed_to_partner_id ?? null,
        concept: resolvedConcept,
        line_items: computedLineItems,
        country_code: taxCalc.countryCode,
        tax_regime: taxCalc.taxRegime,
        tax_name: taxCalc.taxName,
        tax_rate: taxCalc.taxRate,
        subtotal_amount: taxCalc.subtotalAmount,
        tax_amount: taxCalc.taxAmount,
        total_amount: taxCalc.totalAmount,
        currency: tx.currency,
        issuer_tax_id: practitionerAddress.taxId ?? null,
        recipient_tax_id: recipientInfo.taxId ?? null,
        regulatory_authority: taxCalc.regulatoryAuthority,
        compliance_snapshot: complianceSnapshot,
        due_date: input.dueDate ?? existingInvoice.due_date ?? null,
      })
      .eq("id", existingInvoice.id)
      .select("*")
      .single()

    const finalInvoice =
      !enrichErr && enrichedInvoice
        ? (enrichedInvoice as GeneratedInvoiceRecord)
        : existingInvoice

    if (tx.invoice_id !== finalInvoice.id) {
      await writeClient
        .from("financial_transactions")
        .update({ invoice_id: finalInvoice.id })
        .eq("id", tx.id)
    }

    return {
      success: true,
      reused: true,
      invoice: finalInvoice,
    }
  }

  const { data: createdInvoice, error: insertError } = await writeClient
    .from("invoices")
    .insert({
      invoice_number: invoiceNumber,
      scope: tx.is_corporate_billing ? "PARTNER_BATCH" : "SINGLE_TRANSACTION",
      status: tx.payment_status === "PAID" ? "PAID" : "ISSUED",
      source_transaction_id: tx.id,
      practitioner_id: tx.practitioner_id,
      patient_id: patientId,
      partner_id: tx.billed_to_partner_id ?? null,
      concept: resolvedConcept,
      line_items: computedLineItems,
      country_code: taxCalc.countryCode,
      tax_regime: taxCalc.taxRegime,
      tax_name: taxCalc.taxName,
      tax_rate: taxCalc.taxRate,
      subtotal_amount: taxCalc.subtotalAmount,
      tax_amount: taxCalc.taxAmount,
      total_amount: taxCalc.totalAmount,
      currency: tx.currency,
      issuer_tax_id: practitionerAddress.taxId ?? null,
      recipient_tax_id: recipientInfo.taxId ?? null,
      regulatory_authority: taxCalc.regulatoryAuthority,
      compliance_snapshot: complianceSnapshot,
      issued_at: now.toISOString(),
      due_date: input.dueDate ?? null,
    })
    .select("*")
    .single()

  if (insertError) {
    if (insertError.code === "23505") {
      const racedInvoice = await findExistingInvoiceForTransaction(
        writeClient,
        tx.id,
        null
      )
      if (racedInvoice) {
        await writeClient
          .from("financial_transactions")
          .update({ invoice_id: racedInvoice.id })
          .eq("id", tx.id)

        return {
          success: true,
          reused: true,
          invoice: racedInvoice,
        }
      }
    }

    throw new Error(`Failed to generate invoice: ${insertError.message}`)
  }

  if (!createdInvoice) {
    throw new Error("Failed to generate invoice: empty insert response.")
  }

  const mergedTxMetadata: TransactionAuditMetadata = {
    ...txMeta,
    concept: resolvedConcept,
    invoice_id: createdInvoice.id,
    invoice_number: createdInvoice.invoice_number,
    updated_at_iso: now.toISOString(),
  }

  await writeClient
    .from("financial_transactions")
    .update({
      invoice_id: createdInvoice.id,
      metadata: mergedTxMetadata,
    })
    .eq("id", tx.id)

  await logAuditEvent(
    supabase,
    {
      actionType: AUDIT_ACTIONS.SETTLE_PAYMENT,
      targetTable: "invoices",
      targetRecordId: createdInvoice.id,
      ipAddress,
      metadata: {
        event: "GENERATE_TRANSACTION_INVOICE",
        transactionId: tx.id,
        invoiceNumber: createdInvoice.invoice_number,
        totalAmount: taxCalc.totalAmount,
        currency: tx.currency,
        countryCode: taxCalc.countryCode,
      },
    },
    ipAddress
  )

  const invoicePatientUserId =
    typeof patientRow?.user_id === "string" && patientRow.user_id.length > 0
      ? patientRow.user_id
      : await resolvePatientPortalUserId(supabase, patientId)

  const isProBonoInvoice = taxCalc.totalAmount === 0
  await dispatchDomainEvent({
    supabase,
    eventType: isProBonoInvoice ? "PRO_BONO_INVOICE_ISSUED" : "INVOICE_GENERATED",
    recipientUserIds: [invoicePatientUserId, tx.practitioner_id],
    actorUserId: userId,
    params: isProBonoInvoice
      ? {
          invoiceNumber: createdInvoice.invoice_number,
        }
      : {
          invoiceNumber: createdInvoice.invoice_number,
          amountLabel: `${tx.currency} ${taxCalc.totalAmount.toFixed(2)}`,
        },
    actionUrl: "/dashboard/invoices",
    referenceTable: "invoices",
    referenceId: createdInvoice.id,
    dedupeKey: `invoice:generated:${createdInvoice.id}`,
  })

  return {
    success: true,
    reused: false,
    invoice: createdInvoice as GeneratedInvoiceRecord,
  }
}

export async function verifyPaymentReferenceAction(transactionId: string) {
  const { writeClient } = await authorizeLedgerWrite({
    targetRecordId: transactionId,
  })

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
  const { userId, writeClient, ipAddress } = await authorizeLedgerWrite({
    requirePrivilegedRole: true,
    targetRecordId: partnerId,
  })
  const supabase = await createClient()

  // Pre-flight currency homogeneity check on unbilled partner transactions
  const { data: unbilledPartnerTxs } = await writeClient
    .from("financial_transactions")
    .select("id, currency, amount")
    .eq("billed_to_partner_id", partnerId)
    .is("invoice_id", null)
    .neq("status", "CANCELLED")
    .limit(500)

  if (unbilledPartnerTxs && unbilledPartnerTxs.length > 0) {
    const currencyCheck = validatePartnerBatchCurrencies(
      unbilledPartnerTxs as Array<{
        id: string
        currency?: string | null
        amount?: number
      }>
    )
    if (!currencyCheck.valid) {
      throw new Error(currencyCheck.error)
    }
  }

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

  await logAuditEvent(
    supabase,
    {
      actionType: AUDIT_ACTIONS.SETTLE_PAYMENT,
      targetTable: "partner_invoices",
      targetRecordId: partnerId,
      ipAddress,
      metadata: {
        event: "GENERATE_PARTNER_INVOICE",
        partnerId,
        dueDate,
        invoiceNumber,
      },
    },
    ipAddress
  )

  const { data: partnerTxs } = await writeClient
    .from("financial_transactions")
    .select("practitioner_id")
    .eq("billed_to_partner_id", partnerId)
    .limit(100)
  const partnerPractitionerIds = (partnerTxs ?? []).map(
    (row: { practitioner_id?: string | null }) => row.practitioner_id
  )
  await dispatchDomainEvent({
    supabase,
    eventType: "INVOICE_GENERATED",
    recipientUserIds: partnerPractitionerIds,
    actorUserId: userId,
    params: {
      invoiceNumber: String(invoiceNumber ?? partnerId.slice(0, 8)),
      amountLabel: `Due ${dueDate}`,
    },
    actionUrl: "/dashboard/clients",
    referenceTable: "partner_invoices",
    referenceId: partnerId,
    dedupeKey: `partner:invoice:${partnerId}:${String(invoiceNumber ?? dueDate)}`,
  })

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
  await authorizeLedgerWrite({ targetRecordId: transactionId })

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
  const { writeClient, ipAddress } = await authorizeLedgerWrite({
    requirePrivilegedRole: true,
    targetRecordId: transactionId,
  })
  const supabase = await createClient()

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

  await logAuditEvent(
    supabase,
    {
      actionType: AUDIT_ACTIONS.SETTLE_PAYMENT,
      targetTable: "financial_transactions",
      targetRecordId: transactionId,
      ipAddress,
      metadata: {
        event: "BINANCE_WEBHOOK_RECONCILED",
        transactionId,
        binancePrepayId: cleanPrepayId,
        currency: currency ?? null,
      },
    },
    ipAddress
  )

  return { reconciled: true }
}

/**
 * Audits `financial_ledgers` balances against authoritative settled `financial_transactions`
 * per `(owner_id, currency)` and optionally repairs any balance drift.
 */
export async function auditAndReconcileLedgersAction(options?: {
  targetPractitionerId?: string
  applyFix?: boolean
}): Promise<{
  rows: CurrencyLedgerAuditRow[]
  hasAnyDrift: boolean
  repairedCount: number
  usdParityConsolidatedBalance: number
  usdParityPaidIncome: number
  usdParityPendingReceivables: number
}> {
  const { userId, isPrivileged, writeClient, ipAddress } =
    await authorizeLedgerWrite({
      targetPractitionerId: options?.targetPractitionerId ?? null,
      requirePrivilegedRole: Boolean(
        options?.targetPractitionerId && options.targetPractitionerId !== "SELF"
      ),
    })
  const supabase = await createClient()

  const effectivePractitionerId =
    options?.targetPractitionerId === "ALL" && isPrivileged
      ? null
      : options?.targetPractitionerId &&
          options.targetPractitionerId !== "SELF" &&
          isPrivileged
        ? options.targetPractitionerId
        : userId

  let ledgersQuery = writeClient
    .from("financial_ledgers")
    .select("owner_id, currency, balance_amount")

  let txQuery = writeClient
    .from("financial_transactions")
    .select("id, practitioner_id, amount, currency, status, payment_status")

  if (effectivePractitionerId) {
    ledgersQuery = ledgersQuery.eq("owner_id", effectivePractitionerId)
    txQuery = txQuery.eq("practitioner_id", effectivePractitionerId)
  }

  const [{ data: ledgers }, { data: transactions }] = await Promise.all([
    ledgersQuery,
    txQuery,
  ])

  const auditResult = auditLedgerBalancesAgainstTransactions({
    ledgers: (ledgers ?? []) as Array<{
      owner_id: string
      currency: string
      balance_amount: number | string | null
    }>,
    transactions: (transactions ?? []) as Array<{
      id: string
      practitioner_id: string
      amount: number | string | null
      currency: string | null
      status: string | null
      payment_status: string | null
    }>,
  })

  let repairedCount = 0
  if (options?.applyFix && auditResult.hasAnyDrift) {
    for (const row of auditResult.rows) {
      if (row.isBalanced) continue
      const { error } = await writeClient.from("financial_ledgers").upsert(
        {
          owner_id: row.ownerId,
          currency: row.currency,
          balance_amount: row.expectedTransactionsBalance,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "owner_id,currency" }
      )
      if (!error) {
        repairedCount += 1
      }
    }

    await logAuditEvent(
      supabase,
      {
        actionType: AUDIT_ACTIONS.SETTLE_PAYMENT,
        targetTable: "financial_ledgers",
        targetRecordId: effectivePractitionerId,
        ipAddress,
        metadata: {
          event: "RECONCILE_FINANCIAL_LEDGERS",
          repairedCount,
          scopedPractitionerId: effectivePractitionerId,
        },
      },
      ipAddress
    )
  }

  return {
    rows: auditResult.rows,
    hasAnyDrift: auditResult.hasAnyDrift,
    repairedCount,
    usdParityConsolidatedBalance: auditResult.usdParityConsolidatedBalance,
    usdParityPaidIncome: auditResult.usdParityPaidIncome,
    usdParityPendingReceivables: auditResult.usdParityPendingReceivables,
  }
}
