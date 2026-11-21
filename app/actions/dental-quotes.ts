/**
 * @file dental-quotes.ts
 * @description Server actions for creating dental treatment quotes with B2B partner
 * coverage splits and settling line items into Vitalis `financial_transactions`.
 */

"use server"

import { revalidatePath } from "next/cache"
import { createDentalQuoteSchema } from "@/lib/schemas/dental"
import {
  requireActiveActor,
  requireDomainOperation,
} from "@/lib/auth/server-guard"
import {
  resolveCrudScope,
  hasExecutiveClinicalAccess,
} from "@/lib/auth/permissions"
import type { DentalTreatmentQuote } from "@/lib/types/dental"
import type { DentalActionResult } from "@/app/actions/dental-records"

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
  let supabase: Awaited<ReturnType<typeof requireActiveActor>>["supabase"]
  let actor: Awaited<ReturnType<typeof requireActiveActor>>["actor"]

  try {
    const auth = await requireActiveActor()
    supabase = auth.supabase
    actor = auth.actor

    const isExecutive = hasExecutiveClinicalAccess(actor)
    let isAssignedToPatient = isExecutive
    if (!isExecutive) {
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
        error:
          "Forbidden: Insufficient permissions to view dental treatment quotes.",
      }
    }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Unauthorized",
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

    if (!hasExecutiveClinicalAccess(actor)) {
      const { data: assignment } = await supabase
        .from("patient_assignments")
        .select("id")
        .eq("patient_id", values.patientId)
        .eq("practitioner_id", actor.id)
        .maybeSingle()

      if (!assignment) {
        return {
          success: false,
          error:
            "Forbidden: You must be assigned to this patient or have dental/executive access to create quotes.",
        }
      }
    }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Unauthorized",
    }
  }

  const isCorporate = Boolean(values.isCorporateBilling && values.partnerId)

  let grossAmount = 0
  let partnerCoverageAmount = 0
  let patientCopayAmount = 0
  let estimatedCostAmount = 0

  const computedItems = values.items.map((item) => {
    const lineTotal = round2(item.unitPrice * item.quantity)
    const effectiveCoveragePct = isCorporate ? item.coveragePct : 0
    const linePartnerShare = round2((lineTotal * effectiveCoveragePct) / 100)
    const linePatientShare = round2(lineTotal - linePartnerShare)
    const lineCost = round2(item.unitCost * item.quantity)

    grossAmount = round2(grossAmount + lineTotal)
    partnerCoverageAmount = round2(partnerCoverageAmount + linePartnerShare)
    patientCopayAmount = round2(patientCopayAmount + linePatientShare)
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

  const quoteNumber = `QTE-${Date.now().toString(36).toUpperCase()}`

  const { data: quoteRow, error: qError } = await supabase
    .from("dental_treatment_quotes")
    .insert({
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
    })
    .select("*")
    .single()

  if (qError || !quoteRow) {
    return {
      success: false,
      error: qError?.message ?? "Failed to create dental treatment quote",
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
  let supabase: Awaited<ReturnType<typeof requireActiveActor>>["supabase"]
  let actor: Awaited<ReturnType<typeof requireActiveActor>>["actor"]

  try {
    const auth = await requireActiveActor()
    supabase = auth.supabase
    actor = auth.actor
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Unauthorized",
    }
  }

  const { data: item, error: itemError } = await supabase
    .from("dental_treatment_quote_items")
    .select("*, dental_treatment_quotes!inner(*)")
    .eq("id", quoteItemId)
    .single()

  if (itemError || !item) {
    return { success: false, error: "Quote line item not found" }
  }

  const quote = item.dental_treatment_quotes as {
    id: string
    practitioner_id: string
    currency: string
    is_corporate_billing: boolean
    partner_id: string | null
  }

  const isExecutive = hasExecutiveClinicalAccess(actor)
  let isAssignedToPatient = isExecutive
  if (!isExecutive) {
    const { data: assignment } = await supabase
      .from("patient_assignments")
      .select("id")
      .eq("patient_id", patientId)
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
      error:
        "Forbidden: Insufficient permissions to settle dental quote items.",
    }
  }

  const amountToSettle = Number(item.line_total)

  const { data: txRow, error: txError } = await supabase
    .from("financial_transactions")
    .insert({
      practitioner_id: quote.practitioner_id || actor.id,
      service_type: "DENTAL_PROCEDURE",
      reference_id: item.id,
      amount: amountToSettle,
      currency: quote.currency,
      status: "PAID",
      payment_status: "PAID",
      is_corporate_billing: quote.is_corporate_billing,
      billed_to_partner_id: quote.is_corporate_billing
        ? quote.partner_id
        : null,
      paid_at: new Date().toISOString(),
    })
    .select("id")
    .single()

  if (txError || !txRow) {
    return {
      success: false,
      error: txError?.message ?? "Failed to settle transaction",
    }
  }

  await supabase
    .from("dental_treatment_quote_items")
    .update({
      status: "INVOICED",
      settled_transaction_id: txRow.id,
    })
    .eq("id", quoteItemId)

  revalidatePath(`/dashboard/patients/${patientId}`)
  revalidatePath("/dashboard/invoices")

  return { success: true, data: { transactionId: txRow.id } }
}
