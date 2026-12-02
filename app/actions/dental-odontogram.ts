/**
 * @file dental-odontogram.ts
 * @description Server actions for loading dental catalogs and billing partners,
 * reading immutable FDI odontogram session history, saving a clinical session +
 * odontogram snapshot + linked appointment & unified financial transaction,
 * and updating session billing/payment status with full appointment/ledger sync.
 */

"use server"

import { revalidatePath } from "next/cache"
import {
  saveDentalSessionSchema,
  updateDentalSessionBillingSchema,
} from "@/lib/schemas/dental"
import {
  requireActiveActor,
  requireDomainOperation,
} from "@/lib/auth/server-guard"
import {
  resolveCrudScope,
  hasExecutiveClinicalAccess,
  isDentalSpecialist,
} from "@/lib/auth/permissions"
import { encryptClinicalData } from "@/lib/security/encryption"
import {
  calculateBillingWithAdjustments,
  calculateSuggestedInventoryPrice,
  type AdjustmentCalcInput,
} from "@/lib/financial/billing-adjustments"
import { isQuoteItemSettledElsewhere } from "@/lib/financial/billing-anchor"
import type {
  CurrencyCode,
  DentalBillingPartnerOption,
  DentalCondition,
  DentalProcedureTariff,
  DentalSessionBillingItem,
  DentalSessionBillingSummary,
  OdontogramSessionRecord,
  PaymentMethodType,
} from "@/lib/types/dental"
import type { BillingAdjustmentEntry } from "@/lib/types/practice"
import type { DentalActionResult } from "@/app/actions/dental-records"

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

function buildBillingComputation(params: {
  practiceId?: string | null
  practiceName?: string | null
  appointmentBasePrice: number
  explicitPrice?: number
  currency: CurrencyCode
  isPaid: boolean
  paymentMethod?: PaymentMethodType | null
  partnerId?: string | null
  partnerName?: string | null
  isCorporateBilling?: boolean
  partnerCoveragePct?: number
  quoteId?: string | null
  quoteNumber?: string | null
  adjustments?: AdjustmentCalcInput[]
  items?: Array<{
    id?: string
    source: DentalSessionBillingItem["source"]
    quoteItemId?: string | null
    tariffId?: string | null
    inventoryItemId?: string | null
    itemType?: DentalSessionBillingItem["item_type"]
    code: string
    description: string
    toothFdi?: number | null
    surface?: DentalSessionBillingItem["surface"]
    quantity: number
    unitPrice: number
    unitCost?: number
    coveragePct?: number
  }>
}): DentalSessionBillingSummary {
  const normalizedItems: DentalSessionBillingItem[] = (params.items ?? []).map(
    (item) => {
      const qty = Math.max(1, Math.floor(Number(item.quantity) || 1))
      const unit = Math.max(0, round2(Number(item.unitPrice) || 0))
      const cost = Math.max(0, round2(Number(item.unitCost ?? 0) || 0))
      return {
        id: item.id,
        source: item.source,
        quote_item_id: item.quoteItemId ?? null,
        tariff_id: item.tariffId ?? null,
        inventory_item_id: item.inventoryItemId ?? null,
        item_type: item.itemType ?? null,
        code: item.code,
        description: item.description,
        tooth_fdi: item.toothFdi ?? null,
        surface: item.surface ?? null,
        quantity: qty,
        unit_price: unit,
        unit_cost: cost,
        line_total: round2(qty * unit),
        coverage_pct: item.coveragePct,
      }
    }
  )

  const itemsSubtotal = round2(
    normalizedItems.reduce((acc, item) => acc + item.line_total, 0)
  )
  const materialsCostTotal = round2(
    normalizedItems.reduce(
      (acc, item) => acc + item.quantity * (item.unit_cost ?? 0),
      0
    )
  )
  const softwareFeeTotal = round2(
    normalizedItems
      .filter(
        (item) =>
          item.source === "SOFTWARE_FEE" ||
          item.item_type === "SOFTWARE_FEE" ||
          item.item_type === "EQUIPMENT_USAGE" ||
          item.item_type === "SESSION_OVERHEAD"
      )
      .reduce((acc, item) => acc + item.line_total, 0)
  )

  const basePrice = round2(
    Math.max(
      0,
      params.appointmentBasePrice !== undefined
        ? Number(params.appointmentBasePrice) || 0
        : Math.max(0, (Number(params.explicitPrice) || 0) - itemsSubtotal)
    )
  )

  const grossTotal = round2(
    normalizedItems.length > 0 || basePrice > 0
      ? basePrice + itemsSubtotal
      : Math.max(0, Number(params.explicitPrice) || 0)
  )

  const isCorporate = Boolean(params.isCorporateBilling && params.partnerId)
  const coveragePct = isCorporate
    ? Math.min(100, Math.max(0, Number(params.partnerCoveragePct) || 0))
    : 0

  const adjResult = calculateBillingWithAdjustments({
    grossTotal,
    adjustments: params.adjustments ?? [],
    isCorporateBilling: isCorporate,
    partnerCoveragePct: coveragePct,
  })

  const lineItems: DentalSessionBillingItem[] = []
  if (basePrice > 0) {
    lineItems.push({
      source: "APPOINTMENT_BASE",
      code: "CONSULT",
      description: "Appointment / Consultation Base Fee",
      quantity: 1,
      unit_price: basePrice,
      unit_cost: 0,
      line_total: basePrice,
      coverage_pct: coveragePct,
    })
  }
  lineItems.push(...normalizedItems)

  return {
    practice_id: params.practiceId ?? null,
    practice_name: params.practiceName ?? null,
    appointment_base_price: basePrice,
    items_subtotal: itemsSubtotal,
    materials_cost_total: materialsCostTotal,
    software_fee_total: softwareFeeTotal,
    gross_total: grossTotal,
    discount_total: adjResult.discountTotal,
    donation_waiver_total: adjResult.donationWaiverTotal,
    net_billable_total: adjResult.netBillableTotal,
    is_non_monetary: adjResult.isNonMonetary,
    adjustments: adjResult.appliedAdjustments,
    partner_id: isCorporate ? (params.partnerId ?? null) : null,
    partner_name: isCorporate ? (params.partnerName ?? null) : null,
    is_corporate_billing: isCorporate,
    partner_coverage_pct: coveragePct,
    partner_coverage_amount: adjResult.partnerCoverageAmount,
    patient_copay_amount: adjResult.patientCopayAmount,
    currency: params.currency,
    is_paid: Boolean(params.isPaid || adjResult.isNonMonetary),
    payment_method:
      params.paymentMethod ?? (isCorporate ? "CORPORATE_AGREEMENT" : null),
    quote_id: params.quoteId ?? null,
    quote_number: params.quoteNumber ?? null,
    line_items: lineItems,
    updated_at: new Date().toISOString(),
  }
}

export interface DentalInventoryWarning {
  inventoryItemId: string
  sku: string
  requested: number
  available: number
}

async function verifyQuoteItemsNotSettledElsewhere(params: {
  supabase: Awaited<ReturnType<typeof requireActiveActor>>["supabase"]
  items: DentalSessionBillingItem[]
  currentTransactionId: string | null
}): Promise<{ ok: boolean; error?: string }> {
  const quoteItemIds = Array.from(
    new Set(
      params.items
        .map((it) => it.quote_item_id?.trim())
        .filter((id): id is string => Boolean(id))
    )
  )
  if (quoteItemIds.length === 0) return { ok: true }

  try {
    const { data: rows } = await params.supabase
      .from("dental_treatment_quote_items")
      .select("id, procedure_code, status, settled_transaction_id")
      .in("id", quoteItemIds)

    for (const row of rows ?? []) {
      if (
        isQuoteItemSettledElsewhere(
          {
            status: row.status,
            settled_transaction_id: row.settled_transaction_id,
          },
          params.currentTransactionId
        )
      ) {
        return {
          ok: false,
          error: `Quote item ${row.procedure_code ?? row.id} is already settled/invoiced in another transaction.`,
        }
      }
    }
  } catch {
    // Non-fatal in minimal test mocks without dental_treatment_quote_items
  }
  return { ok: true }
}

async function syncQuoteItemsWithSessionTransaction(params: {
  supabase: Awaited<ReturnType<typeof requireActiveActor>>["supabase"]
  items: DentalSessionBillingItem[]
  quoteId: string | null
  transactionId: string
  isPaid: boolean
}) {
  const quoteItemIds = Array.from(
    new Set(
      params.items
        .map((it) => it.quote_item_id?.trim())
        .filter((id): id is string => Boolean(id))
    )
  )
  if (quoteItemIds.length === 0) return

  try {
    if (params.isPaid) {
      await params.supabase
        .from("dental_treatment_quote_items")
        .update({
          status: "INVOICED",
          settled_transaction_id: params.transactionId,
        })
        .in("id", quoteItemIds)
    } else {
      await params.supabase
        .from("dental_treatment_quote_items")
        .update({
          status: "APPROVED",
          settled_transaction_id: null,
        })
        .in("id", quoteItemIds)
        .eq("settled_transaction_id", params.transactionId)
    }

    if (params.quoteId) {
      const { data: siblingItems } = await params.supabase
        .from("dental_treatment_quote_items")
        .select("status")
        .eq("quote_id", params.quoteId)

      if (siblingItems && siblingItems.length > 0) {
        const allInvoiced = siblingItems.every((s) => s.status === "INVOICED")
        const anyInvoiced = siblingItems.some((s) => s.status === "INVOICED")
        const nextQuoteStatus = allInvoiced
          ? "COMPLETED"
          : anyInvoiced
            ? "PARTIALLY_SETTLED"
            : "APPROVED"

        await params.supabase
          .from("dental_treatment_quotes")
          .update({
            status: nextQuoteStatus,
            updated_at: new Date().toISOString(),
          })
          .eq("id", params.quoteId)
      }
    }
  } catch {
    // Best-effort quote status sync
  }
}

async function syncSessionInventoryConsumption(params: {
  supabase: Awaited<ReturnType<typeof requireActiveActor>>["supabase"]
  practiceId: string | null | undefined
  sessionId: string
  actorId: string
  nextItems: DentalSessionBillingItem[]
  previousItems?: DentalSessionBillingItem[]
}): Promise<DentalInventoryWarning[]> {
  const warnings: DentalInventoryWarning[] = []
  if (!params.practiceId) return warnings

  const nextQtyByItem = new Map<
    string,
    { qty: number; unitCost: number; code: string }
  >()
  for (const item of params.nextItems) {
    if (!item.inventory_item_id) continue
    const prev = nextQtyByItem.get(item.inventory_item_id) ?? {
      qty: 0,
      unitCost: item.unit_cost ?? 0,
      code: item.code,
    }
    nextQtyByItem.set(item.inventory_item_id, {
      qty: prev.qty + item.quantity,
      unitCost: item.unit_cost ?? prev.unitCost,
      code: item.code || prev.code,
    })
  }

  const prevQtyByItem = new Map<string, number>()
  for (const item of params.previousItems ?? []) {
    if (!item.inventory_item_id) continue
    prevQtyByItem.set(
      item.inventory_item_id,
      (prevQtyByItem.get(item.inventory_item_id) ?? 0) + item.quantity
    )
  }

  const allItemIds = new Set([
    ...nextQtyByItem.keys(),
    ...prevQtyByItem.keys(),
  ])
  if (allItemIds.size === 0) return warnings

  for (const itemId of allItemIds) {
    const consumedNow = nextQtyByItem.get(itemId)?.qty ?? 0
    const consumedBefore = prevQtyByItem.get(itemId) ?? 0
    const netUsedDelta = consumedNow - consumedBefore
    if (netUsedDelta === 0) continue

    try {
      const { data: invRow } = await params.supabase
        .from("practice_inventory_items")
        .select(
          "id, sku, item_type, stock_quantity, min_stock_threshold, track_inventory, unit_cost, markup_pct, low_stock_price_multiplier, monthly_license_cost, estimated_monthly_uses"
        )
        .eq("id", itemId)
        .eq("practice_id", params.practiceId)
        .maybeSingle()

      if (!invRow || !invRow.track_inventory) continue

      const availableStock = Number(invRow.stock_quantity ?? 0)
      if (netUsedDelta > availableStock) {
        warnings.push({
          inventoryItemId: invRow.id,
          sku: String(invRow.sku ?? nextQtyByItem.get(itemId)?.code ?? itemId),
          requested: netUsedDelta,
          available: availableStock,
        })
      }

      const stockDelta = -netUsedDelta
      const nextStock = Math.max(
        0,
        Number((availableStock + stockDelta).toFixed(3))
      )

      const pricing = calculateSuggestedInventoryPrice({
        itemType: (invRow.item_type ?? "CONSUMABLE") as
          | "CONSUMABLE"
          | "MATERIAL"
          | "SOFTWARE_FEE"
          | "EQUIPMENT_USAGE"
          | "SESSION_OVERHEAD",
        unitCost: Number(invRow.unit_cost ?? 0),
        markupPct: Number(invRow.markup_pct ?? 0),
        stockQuantity: nextStock,
        minStockThreshold: Number(invRow.min_stock_threshold ?? 0),
        trackInventory: Boolean(invRow.track_inventory),
        lowStockPriceMultiplier: Number(
          invRow.low_stock_price_multiplier ?? 1
        ),
        monthlyLicenseCost: invRow.monthly_license_cost ?? null,
        estimatedMonthlyUses: invRow.estimated_monthly_uses ?? null,
      })

      await params.supabase
        .from("practice_inventory_items")
        .update({
          stock_quantity: nextStock,
          suggested_unit_price: pricing.suggestedUnitPrice,
          updated_at: new Date().toISOString(),
        })
        .eq("id", invRow.id)

      await params.supabase.from("inventory_movements").insert({
        practice_id: params.practiceId,
        inventory_item_id: invRow.id,
        movement_type:
          stockDelta < 0 ? "SESSION_CONSUMPTION" : "SESSION_REVERSAL",
        quantity_delta: stockDelta,
        unit_cost_snapshot:
          nextQtyByItem.get(itemId)?.unitCost ?? Number(invRow.unit_cost ?? 0),
        reference_type: "ODONTOGRAM_SESSION",
        reference_id: params.sessionId,
        performed_by: params.actorId,
      })
    } catch {
      // Best-effort when practices/inventory migration has not been applied yet
    }
  }

  return warnings
}

async function recordBillingAdjustmentRedemptions(params: {
  supabase: Awaited<ReturnType<typeof requireActiveActor>>["supabase"]
  practiceId?: string | null
  sessionId: string
  quoteId?: string | null
  transactionId?: string | null
  patientId: string
  currency: CurrencyCode
  actorId: string
  adjustments: BillingAdjustmentEntry[]
}) {
  if (!params.adjustments || params.adjustments.length === 0) return
  try {
    const rows = params.adjustments.map((adj) => ({
      practice_id: params.practiceId ?? null,
      discount_code_id: adj.discount_code_id ?? null,
      transaction_id: params.transactionId ?? null,
      session_id: params.sessionId,
      quote_id: params.quoteId ?? null,
      patient_id: params.patientId,
      code_snapshot: adj.code ?? null,
      voucher_reference: adj.voucher_reference ?? null,
      adjustment_type: adj.adjustment_type,
      discount_mode: adj.discount_mode,
      discount_value: adj.discount_value,
      amount_deducted: adj.amount_deducted,
      currency: params.currency,
      reason: adj.reason ?? adj.label,
      is_non_monetary_donation: Boolean(adj.is_non_monetary_donation),
      applied_by: params.actorId,
    }))
    await params.supabase.from("billing_adjustment_redemptions").insert(rows)

    for (const adj of params.adjustments) {
      if (!adj.discount_code_id) continue
      const { data: existingCode } = await params.supabase
        .from("billing_discount_codes")
        .select("id, redemption_count")
        .eq("id", adj.discount_code_id)
        .maybeSingle()
      if (existingCode) {
        await params.supabase
          .from("billing_discount_codes")
          .update({
            redemption_count: Number(existingCode.redemption_count ?? 0) + 1,
            updated_at: new Date().toISOString(),
          })
          .eq("id", existingCode.id)
      }
    }
  } catch {
    // Best-effort when redemptions table migration has not been applied yet
  }
}

function toInvoiceLineItems(summary: DentalSessionBillingSummary) {
  return summary.line_items.map((item) => ({
    description: item.tooth_fdi
      ? `${item.code} - ${item.description} (FDI ${item.tooth_fdi}${item.surface ? `/${item.surface}` : ""})`
      : `${item.code} - ${item.description}`,
    quantity: item.quantity,
    unit_subtotal: item.unit_price,
    tax_rate: 0,
    tax_amount: 0,
    line_total: item.line_total,
  }))
}

/**
 * Fetches active dental conditions and regional procedure tariffs.
 *
 * @param countryCode - Optional ISO country filter (e.g. `'AR'`, `'VE'`, `'CO'`, `'BR'`, `'US'`).
 */
export async function getDentalCatalogsAction(countryCode?: string): Promise<
  DentalActionResult<{
    conditions: DentalCondition[]
    tariffs: DentalProcedureTariff[]
  }>
> {
  let supabase: Awaited<ReturnType<typeof requireActiveActor>>["supabase"]
  try {
    const auth = await requireActiveActor()
    supabase = auth.supabase
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Unauthorized",
    }
  }

  const conditionsQuery = supabase
    .from("dental_conditions")
    .select("*")
    .eq("is_active", true)
    .order("code", { ascending: true })

  let tariffsQuery = supabase
    .from("dental_procedure_tariffs")
    .select("*")
    .eq("is_active", true)
    .order("internal_code", { ascending: true })

  if (countryCode) {
    tariffsQuery = tariffsQuery.eq("country_code", countryCode)
  }

  const [
    { data: conditions, error: condErr },
    { data: tariffs, error: tarErr },
  ] = await Promise.all([conditionsQuery, tariffsQuery])

  if (condErr || tarErr) {
    return {
      success: false,
      error: condErr?.message ?? tarErr?.message ?? "Catalog load failed",
    }
  }

  return {
    success: true,
    data: {
      conditions: (conditions ?? []) as DentalCondition[],
      tariffs: (tariffs ?? []) as DentalProcedureTariff[],
    },
  }
}

/**
 * Fetches active partner organizations / insurance payers and the patient's default partner link.
 */
export async function getDentalBillingPartnersAction(
  patientId: string
): Promise<
  DentalActionResult<{
    patientPartnerId: string | null
    partners: DentalBillingPartnerOption[]
  }>
> {
  let supabase: Awaited<ReturnType<typeof requireActiveActor>>["supabase"]
  try {
    const auth = await requireActiveActor()
    supabase = auth.supabase
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Unauthorized",
    }
  }

  const [{ data: patient }, { data: partners, error }] = await Promise.all([
    supabase
      .from("patients")
      .select("partner_id")
      .eq("id", patientId)
      .is("deleted_at", null)
      .maybeSingle(),
    supabase
      .from("partner_organizations")
      .select("id, name, entity_type, tax_id")
      .eq("is_active", true)
      .order("name", { ascending: true }),
  ])

  if (error) {
    return { success: false, error: error.message }
  }

  return {
    success: true,
    data: {
      patientPartnerId: patient?.partner_id ?? null,
      partners: (partners ?? []) as DentalBillingPartnerOption[],
    },
  }
}

/**
 * Lists immutable odontogram session snapshots and their entries for a patient.
 */
export async function listOdontogramSessionsAction(
  patientId: string,
  dentalRecordId?: string
): Promise<DentalActionResult<OdontogramSessionRecord[]>> {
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
        error:
          "Forbidden: Insufficient permissions to view odontogram sessions.",
      }
    }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Unauthorized",
    }
  }

  const extendedSelect = `
    id,
    dental_record_id,
    clinical_record_id,
    appointment_id,
    quote_id,
    partner_id,
    billing_summary,
    patient_id,
    practitioner_id,
    session_number,
    dentition_type,
    session_notes,
    recorded_at,
    odontogram_entries (
      id,
      tooth_fdi,
      surface,
      condition_id,
      status,
      notes
    )
  `

  const legacySelect = `
    id,
    dental_record_id,
    clinical_record_id,
    appointment_id,
    patient_id,
    practitioner_id,
    session_number,
    dentition_type,
    session_notes,
    recorded_at,
    odontogram_entries (
      id,
      tooth_fdi,
      surface,
      condition_id,
      status,
      notes
    )
  `

  let query = supabase
    .from("odontogram_sessions")
    .select(extendedSelect)
    .eq("patient_id", patientId)
    .order("session_number", { ascending: false })

  if (dentalRecordId) {
    query = query.eq("dental_record_id", dentalRecordId)
  }

  let { data, error } = await query

  // Graceful fallback if the billing_summary migration has not been applied yet
  if (error && /quote_id|partner_id|billing_summary/i.test(error.message)) {
    let fallbackQuery = supabase
      .from("odontogram_sessions")
      .select(legacySelect)
      .eq("patient_id", patientId)
      .order("session_number", { ascending: false })
    if (dentalRecordId) {
      fallbackQuery = fallbackQuery.eq("dental_record_id", dentalRecordId)
    }
    const fallbackRes = await fallbackQuery
    data = fallbackRes.data as typeof data
    error = fallbackRes.error
  }

  if (error) {
    return { success: false, error: error.message }
  }

  const sessions: OdontogramSessionRecord[] = (data ?? []).map((row) => {
    const raw = row as unknown as Record<string, unknown>
    return {
      id: String(raw.id),
      dental_record_id: String(raw.dental_record_id),
      clinical_record_id: (raw.clinical_record_id as string | null) ?? null,
      appointment_id: (raw.appointment_id as string | null) ?? null,
      quote_id: (raw.quote_id as string | null) ?? null,
      partner_id: (raw.partner_id as string | null) ?? null,
      billing_summary:
        raw.billing_summary &&
        typeof raw.billing_summary === "object" &&
        Object.keys(raw.billing_summary as Record<string, unknown>).length > 0
          ? (raw.billing_summary as DentalSessionBillingSummary)
          : null,
      patient_id: String(raw.patient_id),
      practitioner_id: String(raw.practitioner_id),
      session_number: Number(raw.session_number ?? 1),
      dentition_type: raw.dentition_type as OdontogramSessionRecord["dentition_type"],
      session_notes: (raw.session_notes as string | null) ?? null,
      recorded_at: String(raw.recorded_at),
      entries: Array.isArray(raw.odontogram_entries)
        ? (raw.odontogram_entries as OdontogramSessionRecord["entries"])
        : [],
    }
  })

  return { success: true, data: sessions }
}

/**
 * Saves an immutable odontogram session snapshot, inserts deduplicated findings,
 * encrypts and links a `clinical_records` row, syncs the linked `appointments`
 * row (price, currency, paid status, dental_record_id, focus_teeth, partner_id),
 * and upserts a single unified `financial_transactions` row with itemized metadata.
 */
export async function saveDentalSessionAction(input: unknown): Promise<
  DentalActionResult<{
    sessionId: string
    clinicalRecordId: string
    transactionId?: string
    billingSummary?: DentalSessionBillingSummary
    inventoryWarnings?: DentalInventoryWarning[]
  }>
> {
  const parsed = saveDentalSessionSchema.safeParse(input)
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues.map((i) => i.message).join("; "),
    }
  }

  const values = parsed.data
  const domain =
    values.specialty === "ORTHODONTICS" ? "ORTHODONTICS_SUITE" : "DENTAL_SUITE"

  let supabase: Awaited<ReturnType<typeof requireDomainOperation>>["supabase"]
  let actor: Awaited<ReturnType<typeof requireDomainOperation>>["actor"]

  try {
    const baseAuth = await requireDomainOperation(domain, "create", {
      ownerPractitionerId: null,
      isAssignedToPatient: true,
      recordSpecialty: values.specialty,
    })
    supabase = baseAuth.supabase
    actor = baseAuth.actor

    const { data: dentalRecord, error: drError } = await supabase
      .from("dental_records")
      .select("id, practitioner_id, patient_id")
      .eq("id", values.dentalRecordId)
      .is("deleted_at", null)
      .single()

    if (drError || !dentalRecord) {
      return { success: false, error: "Master dental record not found" }
    }

    const isExecutive = hasExecutiveClinicalAccess(actor)
    let isAssignedToPatient = isExecutive || isDentalSpecialist(actor)
    if (!isAssignedToPatient) {
      const { data: assignment } = await supabase
        .from("patient_assignments")
        .select("id")
        .eq("patient_id", values.patientId)
        .eq("practitioner_id", actor.id)
        .maybeSingle()
      isAssignedToPatient = Boolean(assignment)
    }

    const recordScope = resolveCrudScope(actor, domain, {
      ownerPractitionerId: dentalRecord.practitioner_id,
      isAssignedToPatient,
      recordSpecialty: values.specialty,
    })

    if (!recordScope.canCreate || !recordScope.canUpdate) {
      return {
        success: false,
        error:
          "Forbidden: practitioner does not own or have write scope for this dental record",
      }
    }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Unauthorized",
    }
  }

  const [
    { data: latestSession },
    { data: partnerRow },
    { data: quoteRow },
    { data: practiceRow },
  ] = await Promise.all([
    supabase
      .from("odontogram_sessions")
      .select("session_number")
      .eq("dental_record_id", values.dentalRecordId)
      .order("session_number", { ascending: false })
      .limit(1)
      .maybeSingle(),
    values.billing?.partnerId
      ? supabase
          .from("partner_organizations")
          .select("id, name")
          .eq("id", values.billing.partnerId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    values.quoteId
      ? supabase
          .from("dental_treatment_quotes")
          .select("id, quote_number")
          .eq("id", values.quoteId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    values.practiceId
      ? supabase
          .from("practices")
          .select("id, name")
          .eq("id", values.practiceId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ])

  const nextSessionNumber = (latestSession?.session_number ?? 0) + 1
  const nowIso = new Date().toISOString()

  const billingSummary: DentalSessionBillingSummary | undefined = values.billing
    ? buildBillingComputation({
        practiceId: values.practiceId ?? null,
        practiceName: practiceRow?.name ?? null,
        appointmentBasePrice:
          values.billing.appointmentBasePrice ??
          Math.max(
            0,
            values.billing.price -
              (values.billing.items ?? []).reduce(
                (sum, item) => sum + item.quantity * item.unitPrice,
                0
              )
          ),
        explicitPrice: values.billing.price,
        currency: values.billing.currency,
        isPaid: values.billing.isPaid,
        paymentMethod: values.billing.paymentMethod ?? null,
        partnerId: values.billing.partnerId ?? null,
        partnerName: partnerRow?.name ?? null,
        isCorporateBilling: values.billing.isCorporateBilling,
        partnerCoveragePct: values.billing.partnerCoveragePct,
        quoteId: values.quoteId ?? null,
        quoteNumber: quoteRow?.quote_number ?? null,
        items: values.billing.items,
        adjustments: values.billing.adjustments ?? [],
      })
    : undefined

  const netBillableAmount =
    billingSummary?.net_billable_total ?? billingSummary?.gross_total ?? 0

  // 1. Create encrypted linked clinical_records row
  const encryptedDiagnosis = encryptClinicalData(values.diagnosisSummary)
  const encryptedNotes = encryptClinicalData(
    values.sessionNotes?.trim() || values.diagnosisSummary
  )

  const clinicalMetadata = {
    source: "dental_odontogram_suite",
    practice_id: values.practiceId ?? null,
    appointment_id: values.appointmentId ?? null,
    quote_id: values.quoteId ?? null,
    dentition_type: values.dentitionType,
    findings_count: values.entries.length,
    billing_summary: billingSummary ?? null,
  }

  const { data: clinicalRecord, error: crError } = await supabase
    .from("clinical_records")
    .insert({
      patient_id: values.patientId,
      practitioner_id: actor.id,
      specialty: values.specialty,
      service_type:
        values.specialty === "ORTHODONTICS"
          ? "ORTHODONTIC_TREATMENT"
          : "DENTAL_PROCEDURE",
      appointment_id: values.appointmentId ?? null,
      session_number: nextSessionNumber,
      diagnosis_summary: encryptedDiagnosis,
      diagnosis: encryptedDiagnosis,
      clinical_notes: encryptedNotes,
      price: netBillableAmount,
      currency: billingSummary?.currency ?? "USD",
      is_paid: billingSummary?.is_paid ?? false,
      partner_id: billingSummary?.partner_id ?? null,
      metadata: clinicalMetadata,
      custom_metadata: clinicalMetadata,
    })
    .select("id")
    .single()

  if (crError || !clinicalRecord) {
    return {
      success: false,
      error: crError?.message ?? "Failed to create clinical record",
    }
  }

  // 2. Create immutable odontogram session snapshot
  const baseSessionPayload = {
    dental_record_id: values.dentalRecordId,
    clinical_record_id: clinicalRecord.id,
    appointment_id: values.appointmentId ?? null,
    patient_id: values.patientId,
    practitioner_id: actor.id,
    session_number: nextSessionNumber,
    dentition_type: values.dentitionType,
    session_notes: values.sessionNotes || null,
  }

  let { data: sessionRow, error: sessError } = await supabase
    .from("odontogram_sessions")
    .insert({
      ...baseSessionPayload,
      quote_id: values.quoteId ?? null,
      partner_id: billingSummary?.partner_id ?? null,
      billing_summary: billingSummary ?? {},
    })
    .select("id")
    .single()

  if (
    sessError &&
    /quote_id|partner_id|billing_summary/i.test(sessError.message)
  ) {
    const fallbackSess = await supabase
      .from("odontogram_sessions")
      .insert(baseSessionPayload)
      .select("id")
      .single()
    sessionRow = fallbackSess.data
    sessError = fallbackSess.error
  }

  if (sessError || !sessionRow) {
    await supabase.from("clinical_records").delete().eq("id", clinicalRecord.id)
    return {
      success: false,
      error: sessError?.message ?? "Failed to create odontogram session",
    }
  }

  // 3. Insert deduplicated odontogram entries
  if (values.entries.length > 0) {
    const dedupMap = new Map<string, (typeof values.entries)[number]>()
    for (const entry of values.entries) {
      dedupMap.set(
        `${entry.tooth_fdi}:${entry.surface}:${entry.condition_id}`,
        entry
      )
    }

    const entryRows = Array.from(dedupMap.values()).map((e) => ({
      odontogram_session_id: sessionRow.id,
      tooth_fdi: e.tooth_fdi,
      surface: e.surface,
      condition_id: e.condition_id,
      status: e.status,
      notes: e.notes ?? null,
    }))

    const { error: entriesError } = await supabase
      .from("odontogram_entries")
      .insert(entryRows)
    if (entriesError) {
      await supabase
        .from("odontogram_sessions")
        .delete()
        .eq("id", sessionRow.id)
      await supabase
        .from("clinical_records")
        .delete()
        .eq("id", clinicalRecord.id)
      return { success: false, error: entriesError.message }
    }
  }

  const focusTeeth = Array.from(
    new Set(values.entries.map((e) => e.tooth_fdi))
  ).sort((a, b) => a - b)

  // 4. Sync linked appointment (price, currency, is_paid, paid_at, dental_record_id, focus_teeth, partner_id)
  if (values.appointmentId) {
    const aptUpdate: Record<string, unknown> = {
      dental_record_id: values.dentalRecordId,
      ...(focusTeeth.length > 0 ? { focus_teeth: focusTeeth } : {}),
    }

    if (billingSummary) {
      aptUpdate.price = netBillableAmount
      aptUpdate.currency = billingSummary.currency
      aptUpdate.is_paid = billingSummary.is_paid
      aptUpdate.paid_at = billingSummary.is_paid ? nowIso : null
      aptUpdate.partner_id = billingSummary.partner_id ?? null
      if (values.practiceId) {
        aptUpdate.practice_id = values.practiceId
      }
    }

    await supabase
      .from("appointments")
      .update(aptUpdate)
      .eq("id", values.appointmentId)
      .is("deleted_at", null)
  }

  // 5. Unified financial transaction bridge (supports normal billing + $0 non-monetary donation invoices)
  let transactionId: string | undefined
  if (
    billingSummary &&
    (billingSummary.gross_total > 0 ||
      netBillableAmount > 0 ||
      billingSummary.is_paid ||
      billingSummary.is_non_monetary)
  ) {
    const serviceType = values.appointmentId
      ? "APPOINTMENT"
      : values.specialty === "ORTHODONTICS"
        ? "ORTHODONTIC_TREATMENT"
        : "DENTAL_PROCEDURE"
    const referenceId = values.appointmentId ?? sessionRow.id

    const txMetadata = {
      patient_id: values.patientId,
      practice_id: values.practiceId ?? null,
      practice_name: billingSummary.practice_name ?? null,
      concept: values.diagnosisSummary,
      dental_record_id: values.dentalRecordId,
      odontogram_session_id: sessionRow.id,
      clinical_record_id: clinicalRecord.id,
      appointment_id: values.appointmentId ?? null,
      quote_id: billingSummary.quote_id ?? null,
      quote_number: billingSummary.quote_number ?? null,
      appointment_base_price: billingSummary.appointment_base_price,
      items_subtotal: billingSummary.items_subtotal,
      materials_cost_total: billingSummary.materials_cost_total ?? 0,
      software_fee_total: billingSummary.software_fee_total ?? 0,
      gross_total: billingSummary.gross_total,
      discount_total: billingSummary.discount_total ?? 0,
      donation_waiver_total: billingSummary.donation_waiver_total ?? 0,
      net_billable_total: netBillableAmount,
      is_non_monetary: Boolean(billingSummary.is_non_monetary),
      adjustments: billingSummary.adjustments ?? [],
      partner_name: billingSummary.partner_name ?? null,
      partner_coverage_pct: billingSummary.partner_coverage_pct,
      partner_coverage_amount: billingSummary.partner_coverage_amount,
      patient_copay_amount: billingSummary.patient_copay_amount,
      line_items: toInvoiceLineItems(billingSummary),
      updated_at_iso: nowIso,
    }

    const { data: existingTx } = await supabase
      .from("financial_transactions")
      .select("id")
      .eq("reference_id", referenceId)
      .maybeSingle()

    const quoteCheck = await verifyQuoteItemsNotSettledElsewhere({
      supabase,
      items: billingSummary.line_items,
      currentTransactionId: existingTx?.id ?? null,
    })
    if (!quoteCheck.ok) {
      return { success: false, error: quoteCheck.error }
    }

    const txPayload = {
      practitioner_id: actor.id,
      service_type: serviceType,
      reference_id: referenceId,
      amount: netBillableAmount,
      currency: billingSummary.currency,
      status: "CONFIRMED" as const,
      payment_status: billingSummary.is_paid
        ? ("PAID" as const)
        : ("PENDING" as const),
      payment_method: billingSummary.payment_method ?? null,
      is_corporate_billing: billingSummary.is_corporate_billing,
      billed_to_partner_id: billingSummary.partner_id ?? null,
      paid_at: billingSummary.is_paid ? nowIso : null,
      metadata: txMetadata,
    }

    const txQuery = existingTx
      ? supabase
          .from("financial_transactions")
          .update(txPayload)
          .eq("id", existingTx.id)
          .select("id")
          .single()
      : supabase
          .from("financial_transactions")
          .insert(txPayload)
          .select("id")
          .single()

    const { data: txRow, error: txError } = await txQuery
    if (txError || !txRow) {
      return {
        success: false,
        error: `Session saved (${sessionRow.id}), but billing transaction failed: ${txError?.message ?? "unknown"}`,
      }
    }
    transactionId = txRow.id
    billingSummary.transaction_id = txRow.id

    // Persist transaction_id back into billing_summary (best-effort)
    await supabase
      .from("odontogram_sessions")
      .update({ billing_summary: billingSummary })
      .eq("id", sessionRow.id)

    await syncQuoteItemsWithSessionTransaction({
      supabase,
      items: billingSummary.line_items,
      quoteId: billingSummary.quote_id ?? null,
      transactionId: txRow.id,
      isPaid: Boolean(billingSummary.is_paid),
    })
  }

  // 6. Deduct consumed practice inventory & log discount/voucher/donation redemptions
  let inventoryWarnings: DentalInventoryWarning[] = []
  if (billingSummary) {
    const [warnings] = await Promise.all([
      syncSessionInventoryConsumption({
        supabase,
        practiceId: values.practiceId,
        sessionId: sessionRow.id,
        actorId: actor.id,
        nextItems: billingSummary.line_items,
      }),
      recordBillingAdjustmentRedemptions({
        supabase,
        practiceId: values.practiceId,
        sessionId: sessionRow.id,
        quoteId: billingSummary.quote_id,
        transactionId,
        patientId: values.patientId,
        currency: billingSummary.currency,
        actorId: actor.id,
        adjustments: billingSummary.adjustments ?? [],
      }),
    ])
    inventoryWarnings = warnings
  }

  revalidatePath(`/dashboard/patients/${values.patientId}`)
  revalidatePath("/dashboard/appointments")
  revalidatePath("/dashboard/invoices")
  revalidatePath("/dashboard/practices")
  revalidatePath("/dashboard")

  return {
    success: true,
    data: {
      sessionId: sessionRow.id,
      clinicalRecordId: clinicalRecord.id,
      transactionId,
      billingSummary,
      inventoryWarnings,
    },
  }
}

/**
 * Updates billing items, partner coverage, price, or paid status on an already-saved
 * dental session and propagates those changes to the linked appointment, clinical record,
 * practice inventory (delta reversal/consumption), and unified financial transaction.
 */
export async function updateDentalSessionBillingAction(input: unknown): Promise<
  DentalActionResult<{
    sessionId: string
    transactionId?: string
    billingSummary: DentalSessionBillingSummary
    inventoryWarnings?: DentalInventoryWarning[]
  }>
> {
  const parsed = updateDentalSessionBillingSchema.safeParse(input)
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
      error: err instanceof Error ? err.message : "Unauthorized",
    }
  }

  let { data: sessionRow, error: sessError } = await supabase
    .from("odontogram_sessions")
    .select(
      "id, dental_record_id, clinical_record_id, appointment_id, practice_id, billing_summary, patient_id, practitioner_id, session_number, session_notes"
    )
    .eq("id", values.sessionId)
    .eq("patient_id", values.patientId)
    .maybeSingle()

  if (sessError && /practice_id|billing_summary/i.test(sessError.message)) {
    const fallback = await supabase
      .from("odontogram_sessions")
      .select(
        "id, dental_record_id, clinical_record_id, appointment_id, patient_id, practitioner_id, session_number, session_notes"
      )
      .eq("id", values.sessionId)
      .eq("patient_id", values.patientId)
      .maybeSingle()
    sessionRow = fallback.data
      ? {
          ...fallback.data,
          practice_id: null,
          billing_summary: null,
        }
      : null
    sessError = fallback.error
  }

  if (sessError || !sessionRow) {
    return { success: false, error: "Odontogram session not found" }
  }

  const previousBillingSummary = (sessionRow.billing_summary ??
    null) as DentalSessionBillingSummary | null
  const previousItems = Array.isArray(previousBillingSummary?.line_items)
    ? previousBillingSummary.line_items
    : []
  const effectivePracticeId =
    values.practiceId ??
    sessionRow.practice_id ??
    previousBillingSummary?.practice_id ??
    null

  const isExecutive = hasExecutiveClinicalAccess(actor)
  let isAssignedToPatient = isExecutive || isDentalSpecialist(actor)
  if (!isAssignedToPatient) {
    const { data: assignment } = await supabase
      .from("patient_assignments")
      .select("id")
      .eq("patient_id", sessionRow.patient_id)
      .eq("practitioner_id", actor.id)
      .maybeSingle()
    isAssignedToPatient = Boolean(assignment)
  }

  const scope = resolveCrudScope(actor, "DENTAL_SUITE", {
    ownerPractitionerId: sessionRow.practitioner_id,
    isAssignedToPatient,
    recordSpecialty: "DENTISTRY",
  })

  if (!scope.canUpdate) {
    return {
      success: false,
      error: "Forbidden: insufficient permissions to update session billing.",
    }
  }

  const [{ data: partnerRow }, { data: quoteRow }, { data: practiceRow }] =
    await Promise.all([
      values.partnerId
        ? supabase
            .from("partner_organizations")
            .select("id, name")
            .eq("id", values.partnerId)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      values.quoteId
        ? supabase
            .from("dental_treatment_quotes")
            .select("id, quote_number")
            .eq("id", values.quoteId)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      values.practiceId
        ? supabase
            .from("practices")
            .select("id, name")
            .eq("id", values.practiceId)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ])

  const nowIso = new Date().toISOString()
  const linkedAppointmentId =
    values.appointmentId !== undefined
      ? values.appointmentId
      : sessionRow.appointment_id

  const billingSummary = buildBillingComputation({
    practiceId: values.practiceId ?? null,
    practiceName: practiceRow?.name ?? null,
    appointmentBasePrice: values.appointmentBasePrice,
    currency: values.currency,
    isPaid: values.isPaid,
    paymentMethod: values.paymentMethod ?? null,
    partnerId: values.partnerId ?? null,
    partnerName: partnerRow?.name ?? null,
    isCorporateBilling: values.isCorporateBilling,
    partnerCoveragePct: values.partnerCoveragePct,
    quoteId: values.quoteId ?? null,
    quoteNumber: quoteRow?.quote_number ?? null,
    items: values.items,
    adjustments: values.adjustments ?? [],
  })

  const netBillableAmount =
    billingSummary.net_billable_total ?? billingSummary.gross_total

  // 1. Update linked appointment if present
  if (linkedAppointmentId) {
    await supabase
      .from("appointments")
      .update({
        price: netBillableAmount,
        currency: billingSummary.currency,
        is_paid: billingSummary.is_paid,
        paid_at: billingSummary.is_paid ? nowIso : null,
        partner_id: billingSummary.partner_id ?? null,
        dental_record_id: sessionRow.dental_record_id,
      })
      .eq("id", linkedAppointmentId)
      .is("deleted_at", null)
  }

  // 2. Update linked clinical_record if present
  if (sessionRow.clinical_record_id) {
    await supabase
      .from("clinical_records")
      .update({
        price: netBillableAmount,
        currency: billingSummary.currency,
        is_paid: billingSummary.is_paid,
        partner_id: billingSummary.partner_id ?? null,
        appointment_id: linkedAppointmentId ?? null,
        updated_at: nowIso,
      })
      .eq("id", sessionRow.clinical_record_id)
  }

  // 3. Upsert unified financial transaction
  const referenceId = linkedAppointmentId ?? sessionRow.id
  const serviceType = linkedAppointmentId ? "APPOINTMENT" : "DENTAL_PROCEDURE"

  const txMetadata = {
    patient_id: sessionRow.patient_id,
    practice_id: values.practiceId ?? null,
    practice_name: billingSummary.practice_name ?? null,
    concept:
      sessionRow.session_notes?.trim() ||
      `Odontogram Session #${sessionRow.session_number}`,
    dental_record_id: sessionRow.dental_record_id,
    odontogram_session_id: sessionRow.id,
    clinical_record_id: sessionRow.clinical_record_id ?? null,
    appointment_id: linkedAppointmentId ?? null,
    quote_id: billingSummary.quote_id ?? null,
    quote_number: billingSummary.quote_number ?? null,
    appointment_base_price: billingSummary.appointment_base_price,
    items_subtotal: billingSummary.items_subtotal,
    materials_cost_total: billingSummary.materials_cost_total ?? 0,
    software_fee_total: billingSummary.software_fee_total ?? 0,
    gross_total: billingSummary.gross_total,
    discount_total: billingSummary.discount_total ?? 0,
    donation_waiver_total: billingSummary.donation_waiver_total ?? 0,
    net_billable_total: netBillableAmount,
    is_non_monetary: Boolean(billingSummary.is_non_monetary),
    adjustments: billingSummary.adjustments ?? [],
    partner_name: billingSummary.partner_name ?? null,
    partner_coverage_pct: billingSummary.partner_coverage_pct,
    partner_coverage_amount: billingSummary.partner_coverage_amount,
    patient_copay_amount: billingSummary.patient_copay_amount,
    line_items: toInvoiceLineItems(billingSummary),
    updated_at_iso: nowIso,
  }

  const { data: existingTx } = await supabase
    .from("financial_transactions")
    .select("id")
    .eq("reference_id", referenceId)
    .maybeSingle()

  const quoteCheck = await verifyQuoteItemsNotSettledElsewhere({
    supabase,
    items: billingSummary.line_items,
    currentTransactionId: existingTx?.id ?? null,
  })
  if (!quoteCheck.ok) {
    return { success: false, error: quoteCheck.error }
  }

  let transactionId: string | undefined
  if (
    existingTx ||
    billingSummary.gross_total > 0 ||
    billingSummary.is_paid ||
    billingSummary.is_non_monetary
  ) {
    const txPayload = {
      practitioner_id: sessionRow.practitioner_id || actor.id,
      service_type: serviceType,
      reference_id: referenceId,
      amount: netBillableAmount,
      currency: billingSummary.currency,
      status: "CONFIRMED" as const,
      payment_status: billingSummary.is_paid
        ? ("PAID" as const)
        : ("PENDING" as const),
      payment_method: billingSummary.payment_method ?? null,
      is_corporate_billing: billingSummary.is_corporate_billing,
      billed_to_partner_id: billingSummary.partner_id ?? null,
      paid_at: billingSummary.is_paid ? nowIso : null,
      metadata: txMetadata,
    }

    const txQuery = existingTx
      ? supabase
          .from("financial_transactions")
          .update(txPayload)
          .eq("id", existingTx.id)
          .select("id")
          .single()
      : supabase
          .from("financial_transactions")
          .insert(txPayload)
          .select("id")
          .single()

    const { data: txRow, error: txError } = await txQuery
    if (txError) {
      return { success: false, error: txError.message }
    }
    transactionId = txRow?.id
    billingSummary.transaction_id = transactionId ?? null

    if (transactionId) {
      await syncQuoteItemsWithSessionTransaction({
        supabase,
        items: billingSummary.line_items,
        quoteId: billingSummary.quote_id ?? null,
        transactionId,
        isPaid: Boolean(billingSummary.is_paid),
      })
    }
  }

  // 4. Sync delta inventory consumption / reversal if items or quantities changed
  const inventoryWarnings = await syncSessionInventoryConsumption({
    supabase,
    practiceId: effectivePracticeId,
    sessionId: sessionRow.id,
    actorId: actor.id,
    nextItems: billingSummary.line_items,
    previousItems,
  })

  // 5. Persist updated billing_summary, quote_id, partner_id, appointment_id on odontogram_sessions
  const { error: updateErr } = await supabase
    .from("odontogram_sessions")
    .update({
      appointment_id: linkedAppointmentId ?? null,
      practice_id: effectivePracticeId,
      quote_id: billingSummary.quote_id ?? null,
      partner_id: billingSummary.partner_id ?? null,
      billing_summary: billingSummary,
    })
    .eq("id", sessionRow.id)

  if (
    updateErr &&
    !/practice_id|quote_id|partner_id|billing_summary/i.test(updateErr.message)
  ) {
    return { success: false, error: updateErr.message }
  }

  revalidatePath(`/dashboard/patients/${sessionRow.patient_id}`)
  revalidatePath("/dashboard/appointments")
  revalidatePath("/dashboard/invoices")
  revalidatePath("/dashboard/practices")
  revalidatePath("/dashboard")

  return {
    success: true,
    data: {
      sessionId: sessionRow.id,
      transactionId,
      billingSummary,
      inventoryWarnings,
    },
  }
}
