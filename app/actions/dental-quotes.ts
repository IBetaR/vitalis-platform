/**
 * @file dental-quotes.ts
 * @description Server actions for creating dental treatment quotes with B2B partner
 * coverage splits and settling line items into Vitalis `financial_transactions`.
 */

"use server"

import { revalidatePath } from "next/cache"
import { getTranslations } from "next-intl/server"
import enMessages from "@/messages/en.json"
import {
  createDentalQuoteSchema,
  updateDentalQuoteStatusSchema,
} from "@/lib/schemas/dental"
import {
  AUDIT_ACTIONS,
  logAuditEvent,
  requireActiveActor,
  requireDomainOperation,
} from "@/lib/auth/server-guard"
import {
  resolveCrudScope,
  hasExecutiveClinicalAccess,
  isDentalSpecialist,
} from "@/lib/auth/permissions"
import { calculateBillingWithAdjustments } from "@/lib/financial/billing-adjustments"
import {
  dispatchDomainEvent,
  resolvePatientPortalUserId,
} from "@/lib/notifications/dispatch"
import type { DentalTreatmentQuote } from "@/lib/types/dental"
import type { DentalActionResult } from "@/app/actions/dental-records"

type DentalQuoteErrorKey = keyof typeof enMessages.DentalQuotes.errors

async function getDentalQuotesTranslator(): Promise<
  (key: `errors.${DentalQuoteErrorKey}`) => string
> {
  try {
    const t = await getTranslations("DentalQuotes")
    return (key) => t(key)
  } catch {
    // Fallback to EN messages when executed in unit tests outside Next.js request scope
    return (key) => {
      const errorKey = key.replace("errors.", "") as DentalQuoteErrorKey
      return enMessages.DentalQuotes.errors[errorKey]
    }
  }
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

/**
 * Lists treatment quotes and their line items for a patient.
 *
 * @param patientId - Patient UUID.
 */
export async function listDentalQuotesByPatientAction(
  patientId: string
): Promise<DentalActionResult<DentalTreatmentQuote[]>> {
  const t = await getDentalQuotesTranslator()

  let supabase: Awaited<ReturnType<typeof requireActiveActor>>["supabase"]
  let actor: Awaited<ReturnType<typeof requireActiveActor>>["actor"]

  try {
    const auth = await requireActiveActor()
    supabase = auth.supabase
    actor = auth.actor

    const isExecutive = hasExecutiveClinicalAccess(actor)
    let isAssignedToPatient = isExecutive || isDentalSpecialist(actor)
    if (!isAssignedToPatient) {
      const { data: assignment } = await supabase
        .from("patient_assignments")
        .select("id")
        .eq("patient_id", patientId)
        .eq("practitioner_id", actor.id)
        .maybeSingle()
      isAssignedToPatient = Boolean(assignment)
    }

    const scope = resolveCrudScope(actor, "DENTAL_SUITE", {
      isAssignedToPatient,
      recordSpecialty: "DENTISTRY",
    })

    if (!scope.canView) {
      return {
        success: false,
        error: t("errors.forbiddenView"),
      }
    }
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error && err.message !== "Unauthorized"
          ? err.message
          : t("errors.unauthorized"),
    }
  }

  const { data, error } = await supabase
    .from("dental_treatment_quotes")
    .select(
      `
      *,
      dental_treatment_quote_items (*)
    `
    )
    .eq("patient_id", patientId)
    .order("created_at", { ascending: false })

  if (error) {
    return { success: false, error: error.message }
  }

  const quotes: DentalTreatmentQuote[] = (data ?? []).map((q) => ({
    id: q.id,
    quote_number: q.quote_number,
    dental_record_id: q.dental_record_id,
    patient_id: q.patient_id,
    practitioner_id: q.practitioner_id,
    partner_id: q.partner_id,
    is_corporate_billing: q.is_corporate_billing,
    currency: q.currency,
    status: q.status,
    gross_amount: Number(q.gross_amount),
    partner_coverage_amount: Number(q.partner_coverage_amount),
    patient_copay_amount: Number(q.patient_copay_amount),
    estimated_cost_amount: Number(q.estimated_cost_amount),
    valid_until: q.valid_until,
    created_at: q.created_at,
    items: Array.isArray(q.dental_treatment_quote_items)
      ? q.dental_treatment_quote_items
      : [],
  }))

  return { success: true, data: quotes }
}

/**
 * Creates a multi-item dental treatment quote with server-computed partner coverage
 * and patient copay splits.
 *
 * @param input - Quote payload matching `createDentalQuoteSchema`.
 */
export async function createDentalTreatmentQuoteAction(
  input: unknown
): Promise<DentalActionResult<DentalTreatmentQuote>> {
  const t = await getDentalQuotesTranslator()

  const parsed = createDentalQuoteSchema.safeParse(input)
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues.map((i) => i.message).join("; "),
    }
  }

  const values = parsed.data

  let supabase: Awaited<ReturnType<typeof requireDomainOperation>>["supabase"]
  let actor: Awaited<ReturnType<typeof requireDomainOperation>>["actor"]

  try {
    const auth = await requireDomainOperation("DENTAL_SUITE", "create", {
      ownerPractitionerId: null,
      isAssignedToPatient: true,
      recordSpecialty: "DENTISTRY",
    })
    supabase = auth.supabase
    actor = auth.actor

    if (!hasExecutiveClinicalAccess(actor) && !isDentalSpecialist(actor)) {
      const { data: assignment } = await supabase
        .from("patient_assignments")
        .select("id")
        .eq("patient_id", values.patientId)
        .eq("practitioner_id", actor.id)
        .maybeSingle()

      if (!assignment) {
        return {
          success: false,
          error: t("errors.forbiddenCreate"),
        }
      }
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : ""
    return {
      success: false,
      error: message.startsWith("Forbidden")
        ? t("errors.forbiddenCreate")
        : message && message !== "Unauthorized"
          ? message
          : t("errors.unauthorized"),
    }
  }

  const isCorporate = Boolean(values.isCorporateBilling && values.partnerId)

  let grossAmount = 0
  let rawPartnerCoverageAmount = 0
  let estimatedCostAmount = 0

  const computedItems = values.items.map((item) => {
    const lineTotal = round2(item.unitPrice * item.quantity)
    const effectiveCoveragePct = isCorporate ? item.coveragePct : 0
    const linePartnerShare = round2((lineTotal * effectiveCoveragePct) / 100)
    const linePatientShare = round2(lineTotal - linePartnerShare)
    const lineCost = round2(item.unitCost * item.quantity)

    grossAmount = round2(grossAmount + lineTotal)
    rawPartnerCoverageAmount = round2(
      rawPartnerCoverageAmount + linePartnerShare
    )
    estimatedCostAmount = round2(estimatedCostAmount + lineCost)

    return {
      tariff_id: item.tariffId ?? null,
      odontogram_entry_id: item.odontogramEntryId ?? null,
      procedure_code: item.procedureCode,
      description: item.description,
      tooth_fdi: item.toothFdi ?? null,
      surface: item.surface ?? null,
      quantity: item.quantity,
      unit_price: item.unitPrice,
      unit_cost: item.unitCost,
      coverage_pct: effectiveCoveragePct,
      line_total: lineTotal,
      line_partner_share: linePartnerShare,
      line_patient_share: linePatientShare,
      status: "PLANNED" as const,
    }
  })

  const effectiveAvgCoveragePct =
    isCorporate && grossAmount > 0
      ? round2((rawPartnerCoverageAmount / grossAmount) * 100)
      : 0

  const adjTotals = calculateBillingWithAdjustments({
    grossTotal: grossAmount,
    adjustments: values.adjustments ?? [],
    isCorporateBilling: isCorporate,
    partnerCoveragePct: effectiveAvgCoveragePct,
  })

  const partnerCoverageAmount = adjTotals.partnerCoverageAmount
  const patientCopayAmount = adjTotals.patientCopayAmount
  const quoteNumber = `QTE-${Date.now().toString(36).toUpperCase()}`

  const baseQuoteInsert = {
    quote_number: quoteNumber,
    dental_record_id: values.dentalRecordId,
    patient_id: values.patientId,
    practitioner_id: actor.id,
    partner_id: isCorporate ? values.partnerId : null,
    is_corporate_billing: isCorporate,
    currency: values.currency,
    status: "PROPOSED",
    gross_amount: grossAmount,
    partner_coverage_amount: partnerCoverageAmount,
    patient_copay_amount: patientCopayAmount,
    estimated_cost_amount: estimatedCostAmount,
    valid_until: values.validUntil ?? null,
  }

  let { data: quoteRow, error: qError } = await supabase
    .from("dental_treatment_quotes")
    .insert({
      ...baseQuoteInsert,
      practice_id: values.practiceId ?? null,
      discount_total: adjTotals.discountTotal,
      donation_waiver_total: adjTotals.donationWaiverTotal,
      net_amount: adjTotals.netBillableTotal,
      adjustments: adjTotals.appliedAdjustments,
    })
    .select("*")
    .single()

  if (
    qError &&
    /practice_id|discount_total|donation_waiver_total|net_amount|adjustments/i.test(
      qError.message
    )
  ) {
    const fallback = await supabase
      .from("dental_treatment_quotes")
      .insert(baseQuoteInsert)
      .select("*")
      .single()
    quoteRow = fallback.data
    qError = fallback.error
  }

  if (qError || !quoteRow) {
    return {
      success: false,
      error: qError?.message ?? t("errors.createFailed"),
    }
  }

  const itemsToInsert = computedItems.map((item) => ({
    ...item,
    quote_id: quoteRow.id,
  }))

  const { data: insertedItems, error: itemsError } = await supabase
    .from("dental_treatment_quote_items")
    .insert(itemsToInsert)
    .select("*")

  if (itemsError) {
    await supabase
      .from("dental_treatment_quotes")
      .delete()
      .eq("id", quoteRow.id)
    return { success: false, error: itemsError.message }
  }

  // Best-effort sync of patient_assignments so walk-in dental expedients stay linked to the practitioner
  try {
    await supabase.from("patient_assignments").upsert(
      {
        patient_id: values.patientId,
        practitioner_id: actor.id,
        specialty: actor.specialty || "DENTISTRY",
      },
      { onConflict: "patient_id,practitioner_id,specialty" }
    )
  } catch {
    // Non-fatal if environment RLS restricts direct assignment upserts
  }

  const patientUserId = await resolvePatientPortalUserId(
    supabase,
    values.patientId
  )
  await dispatchDomainEvent({
    supabase,
    eventType: "QUOTE_PROPOSED",
    recipientUserIds: [patientUserId],
    actorUserId: actor.id,
    params: {
      quoteNumber,
      amountLabel: `${values.currency} ${adjTotals.netBillableTotal.toFixed(2)}`,
    },
    actionUrl: "/dashboard#portal-quotes",
    referenceTable: "dental_treatment_quotes",
    referenceId: quoteRow.id,
    dedupeKey: `quote:proposed:${quoteRow.id}`,
  })

  revalidatePath(`/dashboard/patients/${values.patientId}`)
  return {
    success: true,
    data: {
      ...(quoteRow as DentalTreatmentQuote),
      items: insertedItems ?? [],
    },
  }
}

/**
 * Marks a quote line item as performed/invoiced and records a corresponding entry
 * in `financial_transactions`.
 *
 * @param quoteItemId - Quote line item UUID.
 * @param patientId - Patient UUID for path revalidation.
 */
export async function settleQuoteItemAction(
  quoteItemId: string,
  patientId: string
): Promise<DentalActionResult<{ transactionId: string }>> {
  const t = await getDentalQuotesTranslator()

  let supabase: Awaited<ReturnType<typeof requireActiveActor>>["supabase"]
  let actor: Awaited<ReturnType<typeof requireActiveActor>>["actor"]

  try {
    const auth = await requireActiveActor()
    supabase = auth.supabase
    actor = auth.actor
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error && err.message !== "Unauthorized"
          ? err.message
          : t("errors.unauthorized"),
    }
  }

  const { data: item, error: itemError } = await supabase
    .from("dental_treatment_quote_items")
    .select("*, dental_treatment_quotes!inner(*)")
    .eq("id", quoteItemId)
    .single()

  if (itemError || !item) {
    return { success: false, error: t("errors.quoteItemNotFound") }
  }

  const quote = item.dental_treatment_quotes as {
    id: string
    patient_id: string
    practitioner_id: string
    currency: string
    is_corporate_billing: boolean
    partner_id: string | null
  }

  if (item.status === "INVOICED" || item.settled_transaction_id) {
    return {
      success: false,
      error: t("errors.quoteItemAlreadySettled"),
    }
  }

  const isExecutive = hasExecutiveClinicalAccess(actor)
  let isAssignedToPatient = isExecutive || isDentalSpecialist(actor)
  if (!isAssignedToPatient) {
    const { data: assignment } = await supabase
      .from("patient_assignments")
      .select("id")
      .eq("patient_id", quote.patient_id)
      .eq("practitioner_id", actor.id)
      .maybeSingle()
    isAssignedToPatient = Boolean(assignment)
  }

  const billingScope = resolveCrudScope(actor, "BILLING", {
    ownerPractitionerId: quote.practitioner_id,
    isAssignedToPatient,
    recordSpecialty: "DENTISTRY",
  })

  if (!billingScope.canCreate && !billingScope.canUpdate) {
    return {
      success: false,
      error: t("errors.forbiddenSettle"),
    }
  }

  const amountToSettle = Number(item.line_total)
  const nowIso = new Date().toISOString()

  const { data: txRow, error: txError } = await supabase
    .from("financial_transactions")
    .insert({
      practitioner_id: quote.practitioner_id || actor.id,
      service_type: "DENTAL_PROCEDURE",
      reference_id: item.id,
      amount: amountToSettle,
      currency: quote.currency,
      status: "CONFIRMED",
      payment_status: "PAID",
      payment_method: quote.is_corporate_billing ? "CORPORATE_AGREEMENT" : null,
      is_corporate_billing: quote.is_corporate_billing,
      billed_to_partner_id: quote.is_corporate_billing
        ? quote.partner_id
        : null,
      paid_at: nowIso,
      metadata: {
        patient_id: quote.patient_id,
        concept: `${item.procedure_code} - ${item.description}`,
        quote_id: quote.id,
        quote_item_id: item.id,
        line_items: [
          {
            description: `${item.procedure_code} - ${item.description}`,
            quantity: Number(item.quantity ?? 1),
            unit_subtotal: Number(item.unit_price ?? amountToSettle),
            tax_rate: 0,
            tax_amount: 0,
            line_total: amountToSettle,
          },
        ],
      },
    })
    .select("id")
    .single()

  if (txError || !txRow) {
    return {
      success: false,
      error: txError?.message ?? t("errors.settleFailed"),
    }
  }

  await supabase
    .from("dental_treatment_quote_items")
    .update({
      status: "INVOICED",
      settled_transaction_id: txRow.id,
    })
    .eq("id", quoteItemId)

  // Recompute parent quote status (PARTIALLY_SETTLED vs COMPLETED)
  const { data: siblingItems } = await supabase
    .from("dental_treatment_quote_items")
    .select("status")
    .eq("quote_id", quote.id)

  if (siblingItems && siblingItems.length > 0) {
    const activeItems = siblingItems.filter((s) => s.status !== "CANCELLED")
    const allInvoiced =
      activeItems.length > 0 &&
      activeItems.every((s) => s.status === "INVOICED")
    await supabase
      .from("dental_treatment_quotes")
      .update({
        status: allInvoiced ? "COMPLETED" : "PARTIALLY_SETTLED",
        updated_at: nowIso,
      })
      .eq("id", quote.id)
  }

  const settledPatientUserId = await resolvePatientPortalUserId(
    supabase,
    quote.patient_id
  )
  await dispatchDomainEvent({
    supabase,
    eventType: "QUOTE_ITEM_SETTLED",
    recipientUserIds: [settledPatientUserId, quote.practitioner_id],
    actorUserId: actor.id,
    params: {
      itemCode: item.procedure_code,
      amountLabel: `${quote.currency} ${amountToSettle.toFixed(2)}`,
    },
    actionUrl: "/dashboard/invoices",
    referenceTable: "financial_transactions",
    referenceId: txRow.id,
    dedupeKey: `quote-item:settled:${item.id}`,
  })

  revalidatePath(`/dashboard/patients/${quote.patient_id}`)
  revalidatePath("/dashboard/invoices")
  revalidatePath("/dashboard")

  return { success: true, data: { transactionId: txRow.id } }
}

/**
 * Updates a treatment quote status (`PROPOSED -> APPROVED / CANCELLED`) from either
 * the authenticated Patient Portal owner or the assigned dental practitioner/executive.
 */
export async function updateDentalQuoteStatusAction(
  input: unknown
): Promise<DentalActionResult<{ id: string; status: string }>> {
  const t = await getDentalQuotesTranslator()

  const parsed = updateDentalQuoteStatusSchema.safeParse(input)
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues.map((i) => i.message).join("; "),
    }
  }

  const values = parsed.data
  let supabase: Awaited<ReturnType<typeof requireActiveActor>>["supabase"]
  let actor: Awaited<ReturnType<typeof requireActiveActor>>["actor"]

  try {
    const auth = await requireActiveActor()
    supabase = auth.supabase
    actor = auth.actor
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error && err.message !== "Unauthorized"
          ? err.message
          : t("errors.unauthorized"),
    }
  }

  const { data: quote, error: fetchError } = await supabase
    .from("dental_treatment_quotes")
    .select("id, patient_id, practitioner_id, status")
    .eq("id", values.quoteId)
    .maybeSingle()

  if (fetchError || !quote) {
    return {
      success: false,
      error: fetchError?.message ?? t("errors.quoteNotFound"),
    }
  }

  const role = String(actor.role ?? "")
    .trim()
    .toUpperCase()
  const isPatientRole = role === "PATIENT" || role === "CLIENT_VIEWER"

  if (isPatientRole) {
    const { data: ownPatient } = await supabase
      .from("patients")
      .select("id")
      .eq("id", quote.patient_id)
      .eq("user_id", actor.id)
      .is("deleted_at", null)
      .maybeSingle()

    if (!ownPatient) {
      return {
        success: false,
        error: t("errors.forbiddenPatientOwnOnly"),
      }
    }
    if (quote.status !== "PROPOSED") {
      return {
        success: false,
        error: t("errors.onlyProposedAllowed"),
      }
    }
    if (values.status !== "APPROVED" && values.status !== "CANCELLED") {
      return {
        success: false,
        error: t("errors.patientActionOnlyApproveOrDecline"),
      }
    }
  } else {
    const isExecutive = hasExecutiveClinicalAccess(actor)
    let isAssignedToPatient = isExecutive || isDentalSpecialist(actor)
    if (!isAssignedToPatient) {
      const { data: assignment } = await supabase
        .from("patient_assignments")
        .select("id")
        .eq("patient_id", quote.patient_id)
        .eq("practitioner_id", actor.id)
        .maybeSingle()
      isAssignedToPatient = Boolean(assignment)
    }

    const scope = resolveCrudScope(actor, "DENTAL_SUITE", {
      ownerPractitionerId: quote.practitioner_id,
      isAssignedToPatient,
      recordSpecialty: "DENTISTRY",
    })
    if (!scope.canUpdate) {
      return {
        success: false,
        error: t("errors.forbiddenUpdateStatus"),
      }
    }
  }

  const { data: updated, error: updateErr } = await supabase
    .from("dental_treatment_quotes")
    .update({
      status: values.status,
      updated_at: new Date().toISOString(),
    })
    .eq("id", values.quoteId)
    .select("id, status")
    .single()

  if (updateErr || !updated) {
    return {
      success: false,
      error: updateErr?.message ?? t("errors.updateStatusFailed"),
    }
  }

  await logAuditEvent(
    supabase,
    {
      actionType: AUDIT_ACTIONS.SETTLE_PAYMENT,
      targetTable: "dental_treatment_quotes",
      targetRecordId: updated.id,
      ipAddress: actor.ip_address,
      metadata: {
        patientId: quote.patient_id,
        previousStatus: quote.status,
        newStatus: updated.status,
        actorRole: actor.role,
      },
    },
    actor.ip_address
  )

  if (updated.status === "APPROVED" || updated.status === "CANCELLED") {
    const quotePatientUserId = isPatientRole
      ? null
      : await resolvePatientPortalUserId(supabase, quote.patient_id)
    await dispatchDomainEvent({
      supabase,
      eventType:
        updated.status === "APPROVED" ? "QUOTE_APPROVED" : "QUOTE_DECLINED",
      recipientUserIds: isPatientRole
        ? [quote.practitioner_id]
        : [quotePatientUserId],
      actorUserId: actor.id,
      params: {
        quoteNumber: updated.id.slice(0, 8).toUpperCase(),
        actorName: actor.full_name,
      },
      actionUrl: isPatientRole
        ? `/dashboard/patients/${quote.patient_id}`
        : "/dashboard#portal-quotes",
      referenceTable: "dental_treatment_quotes",
      referenceId: updated.id,
      dedupeKey: `quote:status:${updated.id}:${updated.status}`,
    })
  }

  revalidatePath("/dashboard")
  revalidatePath(`/dashboard/patients/${quote.patient_id}`)
  return { success: true, data: updated }
}
