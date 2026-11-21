/**
 * @file invoices-ledger.ts
 * @description Server action for loading invoices and financial transactions for
 * the invoices/transactions ledger view, enforcing admin vs. specialist scoping.
 */

"use server"

import {
  AUDIT_ACTIONS,
  logAuditEvent,
  requireActiveActor,
} from "@/lib/auth/server-guard"
import { hasExecutiveClinicalAccess } from "@/lib/auth/permissions"
import type {
  GeneratedInvoiceRecord,
  PersistedTransactionMetadata,
  ProfileTransactionItem,
} from "@/lib/types/financial-analytics"

export interface LedgerRowItem {
  key: string
  transaction: ProfileTransactionItem
  invoice: GeneratedInvoiceRecord | null
  invoiceId: string | null
  invoiceNumber: string | null
  invoiceStatus: string | null
  concept: string
  practitionerId: string
  practitionerName: string
  partnerName: string | null
  patientName: string | null
  countryCode: string | null
  taxName: string | null
  taxRate: number | null
  subtotalAmount: number
  taxAmount: number
  totalAmount: number
  currency: ProfileTransactionItem["currency"]
  createdAt: string
}

export interface PractitionerOption {
  id: string
  fullName: string
  role: string | null
}

export async function getInvoicesAndTransactionsLedgerAction(options?: {
  practitionerId?: string
}): Promise<{
  rows: LedgerRowItem[]
  practitioners: PractitionerOption[]
  isAdminView: boolean
  viewerId: string
  viewerRole: string
}> {
  const { supabase, actor } = await requireActiveActor()

  const role = String(actor.role ?? "PSYCHOLOGIST")
    .trim()
    .toUpperCase()
  const isAdminView =
    hasExecutiveClinicalAccess(actor) ||
    role === "FINANCE_ADMIN" ||
    role === "AUDITOR"

  const requestedOtherPractitioner =
    !isAdminView &&
    Boolean(options?.practitionerId) &&
    options?.practitionerId !== "ALL" &&
    options?.practitionerId !== actor.id

  if (requestedOtherPractitioner) {
    await logAuditEvent(
      supabase,
      {
        actionType: AUDIT_ACTIONS.FORBIDDEN_ACCESS,
        targetTable: "invoices",
        targetRecordId: options?.practitionerId ?? null,
        ipAddress: actor.ip_address,
        metadata: {
          deniedOperation: "view_other_practitioner_ledger",
          domain: "BILLING",
          requestedPractitionerId: options?.practitionerId ?? null,
          actorRole: actor.role,
        },
      },
      actor.ip_address
    )
  }

  // Non-privileged specialists can ONLY ever see their own records
  const effectivePractitionerFilter = isAdminView
    ? options?.practitionerId && options.practitionerId !== "ALL"
      ? options.practitionerId
      : null
    : actor.id

  let txQuery = supabase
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
      metadata,
      paid_at,
      created_at
    `
    )
    .order("created_at", { ascending: false })
    .limit(500)

  let invQuery = supabase
    .from("invoices")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(500)

  if (effectivePractitionerFilter) {
    txQuery = txQuery.eq("practitioner_id", effectivePractitionerFilter)
    invQuery = invQuery.eq("practitioner_id", effectivePractitionerFilter)
  }

  const [
    { data: txRows, error: txError },
    { data: invRows, error: invError },
    practitionersRes,
  ] = await Promise.all([
    txQuery,
    invQuery,
    isAdminView
      ? supabase
          .from("profiles")
          .select("id, full_name, role")
          .order("full_name", { ascending: true })
      : Promise.resolve({ data: [], error: null }),
  ])

  if (txError) {
    throw new Error(`Failed to load financial transactions: ${txError.message}`)
  }
  if (invError) {
    throw new Error(`Failed to load invoices: ${invError.message}`)
  }

  const invoices = (invRows ?? []) as GeneratedInvoiceRecord[]
  const invoiceById = new Map<string, GeneratedInvoiceRecord>()
  const invoiceBySourceTxId = new Map<string, GeneratedInvoiceRecord>()

  for (const inv of invoices) {
    invoiceById.set(inv.id, inv)
    if (inv.source_transaction_id) {
      invoiceBySourceTxId.set(inv.source_transaction_id, inv)
    }
  }

  const practitioners: PractitionerOption[] = isAdminView
    ? (
        (practitionersRes.data ?? []) as Array<{
          id: string
          full_name: string | null
          role: string | null
        }>
      ).map((p) => ({
        id: p.id,
        fullName: p.full_name || p.id.slice(0, 8),
        role: p.role,
      }))
    : [
        {
          id: actor.id,
          fullName: actor.full_name || "My Profile",
          role,
        },
      ]

  const practitionerNameMap = new Map<string, string>(
    practitioners.map((p) => [p.id, p.fullName])
  )

  const rows: LedgerRowItem[] = (txRows ?? []).map((rawTx) => {
    const meta = (rawTx.metadata ?? {}) as PersistedTransactionMetadata
    const linkedInvoice =
      (rawTx.invoice_id ? invoiceById.get(rawTx.invoice_id) : null) ??
      invoiceBySourceTxId.get(rawTx.id) ??
      null

    const txAmount = Number(rawTx.amount) || 0
    const subtotalAmount = linkedInvoice
      ? Number(linkedInvoice.subtotal_amount) || txAmount
      : txAmount
    const taxAmount = linkedInvoice ? Number(linkedInvoice.tax_amount) || 0 : 0
    const totalAmount = linkedInvoice
      ? Number(linkedInvoice.total_amount) || txAmount
      : txAmount

    const practitionerName =
      meta.practitioner_name ||
      practitionerNameMap.get(rawTx.practitioner_id) ||
      (rawTx.practitioner_id === actor.id && actor.full_name
        ? actor.full_name
        : rawTx.practitioner_id.slice(0, 8))

    const concept =
      linkedInvoice?.concept ||
      meta.concept ||
      meta.reference_label ||
      rawTx.service_type

    const transaction: ProfileTransactionItem = {
      ...rawTx,
      invoice_id: linkedInvoice?.id ?? rawTx.invoice_id ?? null,
      amount: txAmount,
      practitioner_name: practitionerName,
      partner_name: meta.partner_name ?? null,
      reference_label: meta.reference_label ?? null,
      metadata: meta,
    }

    return {
      key: rawTx.id,
      transaction,
      invoice: linkedInvoice,
      invoiceId: linkedInvoice?.id ?? rawTx.invoice_id ?? null,
      invoiceNumber:
        linkedInvoice?.invoice_number ?? meta.invoice_number ?? null,
      invoiceStatus: linkedInvoice?.status ?? null,
      concept,
      practitionerId: rawTx.practitioner_id,
      practitionerName,
      partnerName: meta.partner_name ?? null,
      patientName: meta.patient_name ?? null,
      countryCode: linkedInvoice?.country_code ?? null,
      taxName: linkedInvoice?.tax_name ?? null,
      taxRate:
        linkedInvoice?.tax_rate != null ? Number(linkedInvoice.tax_rate) : null,
      subtotalAmount,
      taxAmount,
      totalAmount,
      currency: transaction.currency,
      createdAt: rawTx.created_at,
    }
  })

  return {
    rows,
    practitioners,
    isAdminView,
    viewerId: actor.id,
    viewerRole: role,
  }
}
