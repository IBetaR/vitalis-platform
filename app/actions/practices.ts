"use server"

/**
 * @file practices.ts
 * @description Server actions for managing Clinical Practices / Clinics,
 * practitioner-to-practice memberships, practice inventory & consumables
 * (materials, software/scanner fees, supplier price updates, stock movements),
 * and billing discounts, referrals, family/friends codes, courtesy vouchers,
 * and pro-bono donations.
 */

import { revalidatePath } from "next/cache"
import {
  AUDIT_ACTIONS,
  logAuditEvent,
  requireActiveActor,
} from "@/lib/auth/server-guard"
import { hasExecutiveClinicalAccess } from "@/lib/auth/permissions"
import { calculateSuggestedInventoryPrice } from "@/lib/financial/billing-adjustments"
import {
  isInventoryItemAllowedForAccess,
  isTemplateAllowedForClone,
  resolveActorInventoryAccess,
  resolveItemSpecialtyScopeForSave,
  type ActorInventoryAccess,
} from "@/lib/financial/practice-specialty-scope"
import {
  linkPracticePractitionerSchema,
  recordInventoryMovementSchema,
  upsertBillingDiscountCodeSchema,
  upsertPracticeInventoryItemSchema,
  upsertPracticeSchema,
  type LinkPracticePractitionerInput,
  type RecordInventoryMovementInput,
  type UpsertBillingDiscountCodeInput,
  type UpsertPracticeInput,
  type UpsertPracticeInventoryItemInput,
} from "@/lib/schemas/practice"
import type {
  BillingDiscountCode,
  InventoryCategory,
  InventoryMovementRecord,
  PracticeInventoryItem,
  PracticePractitionerLink,
  PracticeRecord,
} from "@/lib/types/practice"

export interface PracticeActionResult<T = unknown> {
  success: boolean
  data?: T
  error?: string
}

export interface PracticeWorkspacePayload {
  migrationPending?: boolean
  practices: PracticeRecord[]
  activePracticeId: string | null
  inventoryItems: PracticeInventoryItem[]
  templateCatalogCount: number
  recentMovements: InventoryMovementRecord[]
  discountCodes: BillingDiscountCode[]
  allowedCategories?: InventoryCategory[]
  allowedPracticeFocuses?: string[]
  defaultPracticeFocus?: string
  defaultCategory?: InventoryCategory
  defaultSpecialtyScope?: string
  availablePractitioners: Array<{
    id: string
    full_name: string
    role: string | null
    specialty: string | null
  }>
}

export interface DentalPracticeBillingContext {
  practices: Array<{
    id: string
    code: string
    name: string
    default_currency: string
    default_session_overhead_cost: number
  }>
  defaultPracticeId: string | null
  inventoryItems: PracticeInventoryItem[]
  discountCodes: BillingDiscountCode[]
}

function isMissingRelationError(err: { code?: string; message?: string } | null) {
  if (!err) return false
  const msg = String(err.message ?? "").toLowerCase()
  return (
    err.code === "42P01" ||
    err.code === "PGRST205" ||
    msg.includes("does not exist") ||
    msg.includes("could not find the table")
  )
}

function ensureNonPatient(role: string | null | undefined) {
  const normalized = String(role ?? "")
    .trim()
    .toUpperCase()
  if (normalized === "PATIENT" || normalized === "CLIENT_VIEWER") {
    throw new Error("Forbidden: Clinical or administrative role required.")
  }
}

async function resolveActorInventoryAccessWithSpecialties(
  supabase: Awaited<ReturnType<typeof requireActiveActor>>["supabase"],
  actor: Awaited<ReturnType<typeof requireActiveActor>>["actor"]
): Promise<ActorInventoryAccess> {
  const { data: specRows } = await supabase
    .from("practitioner_specialties")
    .select("specialty")
    .eq("practitioner_id", actor.id)

  const extraSpecialties = (specRows ?? [])
    .map((r) => String(r.specialty ?? "").trim())
    .filter(Boolean)

  return resolveActorInventoryAccess({
    ...actor,
    specialties: Array.from(
      new Set([...(actor.specialties ?? []), ...extraSpecialties])
    ),
  })
}

/**
 * Loads the full Practices, Inventory, Stock Movements, and Discount/Voucher workspace.
 */
export async function listPracticesWorkspaceAction(
  selectedPracticeId?: string | null
): Promise<PracticeActionResult<PracticeWorkspacePayload>> {
  try {
    const { supabase, actor } = await requireActiveActor()
    ensureNonPatient(actor.role)

    const isExec = hasExecutiveClinicalAccess(actor)
    const inventoryAccess = await resolveActorInventoryAccessWithSpecialties(
      supabase,
      actor
    )

    const [practicesRes, linksRes, templatesRes, practitionersRes] =
      await Promise.all([
        supabase
          .from("practices")
          .select("*")
          .is("deleted_at", null)
          .order("name", { ascending: true }),
        supabase
          .from("practice_practitioners")
          .select(
            "id, practice_id, practitioner_id, role_in_practice, is_primary, default_chair_label, revenue_share_pct, is_active, joined_at"
          )
          .eq("is_active", true),
        supabase
          .from("practice_inventory_items")
          .select("id, specialty_scope, category")
          .is("practice_id", null)
          .eq("is_active", true),
        supabase
          .from("profiles")
          .select("id, full_name, role, specialty")
          .eq("is_active", true)
          .neq("role", "PATIENT")
          .neq("role", "CLIENT_VIEWER")
          .order("full_name", { ascending: true }),
      ])

    if (isMissingRelationError(practicesRes.error)) {
      return {
        success: true,
        data: {
          migrationPending: true,
          practices: [],
          activePracticeId: null,
          inventoryItems: [],
          templateCatalogCount: 0,
          recentMovements: [],
          discountCodes: [],
          availablePractitioners: [],
        },
      }
    }

    if (practicesRes.error) {
      return { success: false, error: practicesRes.error.message }
    }

    const practitionerMap = new Map(
      (practitionersRes.data ?? []).map((p) => [p.id, p])
    )
    const linksByPractice = new Map<string, PracticePractitionerLink[]>()
    for (const row of linksRes.data ?? []) {
      const prof = practitionerMap.get(row.practitioner_id)
      const list = linksByPractice.get(row.practice_id) ?? []
      list.push({
        ...(row as PracticePractitionerLink),
        practitioner_name: prof?.full_name ?? null,
        practitioner_role: prof?.role ?? null,
        practitioner_specialty: prof?.specialty ?? null,
      })
      linksByPractice.set(row.practice_id, list)
    }

    const allPractices = ((practicesRes.data ?? []) as PracticeRecord[]).map(
      (p) => ({
        ...p,
        default_session_overhead_cost: Number(
          p.default_session_overhead_cost ?? 0
        ),
        practitioners: linksByPractice.get(p.id) ?? [],
      })
    )

    const visiblePractices = isExec
      ? allPractices
      : allPractices.filter(
          (p) =>
            p.created_by === actor.id ||
            (p.practitioners ?? []).some((m) => m.practitioner_id === actor.id)
        )

    const primaryForActor = visiblePractices.find((p) =>
      (p.practitioners ?? []).some(
        (m) => m.practitioner_id === actor.id && m.is_primary
      )
    )
    const activePracticeId =
      (selectedPracticeId &&
      visiblePractices.some((p) => p.id === selectedPracticeId)
        ? selectedPracticeId
        : primaryForActor?.id ?? visiblePractices[0]?.id) ?? null

    let inventoryItems: PracticeInventoryItem[] = []
    let recentMovements: InventoryMovementRecord[] = []
    let discountCodes: BillingDiscountCode[] = []

    const [invRes, movRes, codesRes] = await Promise.all([
      activePracticeId
        ? supabase
            .from("practice_inventory_items")
            .select("*")
            .eq("practice_id", activePracticeId)
            .eq("is_active", true)
            .order("category", { ascending: true })
            .order("name_en", { ascending: true })
        : supabase
            .from("practice_inventory_items")
            .select("*")
            .is("practice_id", null)
            .eq("is_active", true)
            .order("category", { ascending: true })
            .order("name_en", { ascending: true }),
      activePracticeId
        ? supabase
            .from("inventory_movements")
            .select("*")
            .eq("practice_id", activePracticeId)
            .order("created_at", { ascending: false })
            .limit(40)
        : Promise.resolve({ data: [], error: null }),
      activePracticeId
        ? supabase
            .from("billing_discount_codes")
            .select("*")
            .or(`practice_id.eq.${activePracticeId},practice_id.is.null`)
            .order("created_at", { ascending: false })
        : supabase
            .from("billing_discount_codes")
            .select("*")
            .is("practice_id", null)
            .order("created_at", { ascending: false }),
    ])

    const activePractice =
      visiblePractices.find((p) => p.id === activePracticeId) ?? null

    inventoryItems = ((invRes.data ?? []) as PracticeInventoryItem[])
      .filter((item) =>
        isInventoryItemAllowedForAccess(item, inventoryAccess)
      )
      .map((item) => ({
        ...item,
        unit_cost: Number(item.unit_cost ?? 0),
        markup_pct: Number(item.markup_pct ?? 0),
        suggested_unit_price: Number(item.suggested_unit_price ?? 0),
        stock_quantity: Number(item.stock_quantity ?? 0),
        min_stock_threshold: Number(item.min_stock_threshold ?? 0),
        reorder_quantity: Number(item.reorder_quantity ?? 0),
        low_stock_price_multiplier: Number(item.low_stock_price_multiplier ?? 1),
        monthly_license_cost:
          item.monthly_license_cost !== null &&
          item.monthly_license_cost !== undefined
            ? Number(item.monthly_license_cost)
            : null,
      }))

    const itemById = new Map(inventoryItems.map((i) => [i.id, i]))
    recentMovements = ((movRes.data ?? []) as InventoryMovementRecord[])
      .filter(
        (m) => inventoryAccess.isUnrestricted || itemById.has(m.inventory_item_id)
      )
      .map((m) => {
        const matched = itemById.get(m.inventory_item_id)
        return {
          ...m,
          quantity_delta: Number(m.quantity_delta ?? 0),
          unit_cost_snapshot: Number(m.unit_cost_snapshot ?? 0),
          item_sku: matched?.sku ?? null,
          item_name: matched?.name_es ?? matched?.name_en ?? null,
        }
      })

    const templateCatalogCount = (templatesRes.data ?? []).filter((tpl) =>
      isTemplateAllowedForClone(
        tpl as { specialty_scope?: string | null; category?: string | null },
        inventoryAccess,
        activePractice?.specialty_focus ?? null
      )
    ).length

    discountCodes = ((codesRes.data ?? []) as BillingDiscountCode[]).map(
      (c) => ({
        ...c,
        discount_value: Number(c.discount_value ?? 0),
        redemption_count: Number(c.redemption_count ?? 0),
      })
    )

    return {
      success: true,
      data: {
        practices: visiblePractices,
        activePracticeId,
        inventoryItems,
        templateCatalogCount,
        recentMovements,
        discountCodes,
        allowedCategories: inventoryAccess.allowedCategories,
        allowedPracticeFocuses: inventoryAccess.allowedPracticeFocuses,
        defaultPracticeFocus: inventoryAccess.defaultPracticeFocus,
        defaultCategory: inventoryAccess.defaultCategory,
        defaultSpecialtyScope: inventoryAccess.defaultSpecialtyScope,
        availablePractitioners: (practitionersRes.data ?? []) as Array<{
          id: string
          full_name: string
          role: string | null
          specialty: string | null
        }>,
      },
    }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to load practices.",
    }
  }
}

/**
 * Lightweight context loader for OdontologyView & DentalQuotesPanel so specialists
 * can select their practice, pick consumables/materials/software items with live
 * stock & suggested prices, and apply active discount/voucher/donation codes.
 */
export async function getDentalPracticeBillingContextAction(
  practiceId?: string | null
): Promise<PracticeActionResult<DentalPracticeBillingContext>> {
  try {
    const { supabase, actor } = await requireActiveActor()
    const isExec = hasExecutiveClinicalAccess(actor)

    const [practicesRes, linksRes] = await Promise.all([
      supabase
        .from("practices")
        .select("id, code, name, default_currency, default_session_overhead_cost, created_by")
        .is("deleted_at", null)
        .eq("is_active", true)
        .order("name", { ascending: true }),
      supabase
        .from("practice_practitioners")
        .select("practice_id, is_primary")
        .eq("practitioner_id", actor.id)
        .eq("is_active", true),
    ])

    if (isMissingRelationError(practicesRes.error)) {
      return {
        success: true,
        data: {
          practices: [],
          defaultPracticeId: null,
          inventoryItems: [],
          discountCodes: [],
        },
      }
    }

    const myLinkMap = new Map(
      (linksRes.data ?? []).map((l) => [l.practice_id, Boolean(l.is_primary)])
    )
    const accessiblePractices = (practicesRes.data ?? []).filter(
      (p) => isExec || p.created_by === actor.id || myLinkMap.has(p.id)
    )

    const primaryPractice = accessiblePractices.find((p) =>
      myLinkMap.get(p.id)
    )
    const resolvedPracticeId =
      (practiceId && accessiblePractices.some((p) => p.id === practiceId)
        ? practiceId
        : primaryPractice?.id ?? accessiblePractices[0]?.id) ?? null

    // Load practice-specific items first; fall back to global template catalog if none exist yet
    const [practiceInvRes, templateInvRes, codesRes] = await Promise.all([
      resolvedPracticeId
        ? supabase
            .from("practice_inventory_items")
            .select("*")
            .eq("practice_id", resolvedPracticeId)
            .eq("is_active", true)
            .order("category", { ascending: true })
            .order("name_en", { ascending: true })
        : Promise.resolve({ data: [], error: null }),
      supabase
        .from("practice_inventory_items")
        .select("*")
        .is("practice_id", null)
        .eq("is_active", true)
        .order("category", { ascending: true })
        .order("name_en", { ascending: true }),
      resolvedPracticeId
        ? supabase
            .from("billing_discount_codes")
            .select("*")
            .or(`practice_id.eq.${resolvedPracticeId},practice_id.is.null`)
            .eq("is_active", true)
            .order("code", { ascending: true })
        : supabase
            .from("billing_discount_codes")
            .select("*")
            .is("practice_id", null)
            .eq("is_active", true)
            .order("code", { ascending: true }),
    ])

    const rawItems =
      (practiceInvRes.data?.length ?? 0) > 0
        ? practiceInvRes.data!
        : (templateInvRes.data ?? [])

    const dentalAccess = resolveActorInventoryAccess({
      id: actor.id,
      role: "ODONTOLOGIST",
      specialty: "DENTISTRY",
      specialties: ["ORTHODONTICS"],
      is_active: true,
    })

    const inventoryItems = (rawItems as PracticeInventoryItem[])
      .filter((item) => isInventoryItemAllowedForAccess(item, dentalAccess))
      .map((item) => ({
      ...item,
      unit_cost: Number(item.unit_cost ?? 0),
      markup_pct: Number(item.markup_pct ?? 0),
      suggested_unit_price: Number(item.suggested_unit_price ?? 0),
      stock_quantity: Number(item.stock_quantity ?? 0),
      min_stock_threshold: Number(item.min_stock_threshold ?? 0),
      reorder_quantity: Number(item.reorder_quantity ?? 0),
      low_stock_price_multiplier: Number(item.low_stock_price_multiplier ?? 1),
      monthly_license_cost:
        item.monthly_license_cost !== null &&
        item.monthly_license_cost !== undefined
          ? Number(item.monthly_license_cost)
          : null,
    }))

    const discountCodes = ((codesRes.data ?? []) as BillingDiscountCode[]).map(
      (c) => ({
        ...c,
        discount_value: Number(c.discount_value ?? 0),
        redemption_count: Number(c.redemption_count ?? 0),
      })
    )

    return {
      success: true,
      data: {
        practices: accessiblePractices.map((p) => ({
          id: p.id,
          code: p.code,
          name: p.name,
          default_currency: p.default_currency,
          default_session_overhead_cost: Number(
            p.default_session_overhead_cost ?? 0
          ),
        })),
        defaultPracticeId: resolvedPracticeId,
        inventoryItems,
        discountCodes,
      },
    }
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to load practice billing context.",
    }
  }
}

/**
 * Creates or updates a clinical Practice / Clinic and links the creator as OWNER.
 */
export async function upsertPracticeAction(
  input: UpsertPracticeInput
): Promise<PracticeActionResult<PracticeRecord>> {
  const parsed = upsertPracticeSchema.safeParse(input)
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Invalid practice payload.",
    }
  }

  try {
    const { supabase, actor } = await requireActiveActor()
    ensureNonPatient(actor.role)

    const values = parsed.data
    const generatedCode =
      values.code?.trim().toUpperCase() ||
      `CLN-${Date.now().toString(36).toUpperCase().slice(-6)}`

    const payload = {
      code: generatedCode,
      name: values.name,
      legal_name: values.legalName || null,
      tax_id: values.taxId || null,
      specialty_focus: values.specialtyFocus,
      country_code: values.countryCode.toUpperCase(),
      city: values.city || null,
      address: values.address || null,
      phone: values.phone || null,
      email: values.email || null,
      default_currency: values.defaultCurrency,
      default_session_overhead_cost: values.defaultSessionOverheadCost,
      updated_at: new Date().toISOString(),
    }

    if (values.id) {
      const { data, error } = await supabase
        .from("practices")
        .update(payload)
        .eq("id", values.id)
        .select("*")
        .single()

      if (error || !data) {
        return {
          success: false,
          error: error?.message ?? "Failed to update practice.",
        }
      }

      revalidatePath("/dashboard/practices")
      return { success: true, data: data as PracticeRecord }
    }

    const { data: created, error } = await supabase
      .from("practices")
      .insert({
        ...payload,
        created_by: actor.id,
      })
      .select("*")
      .single()

    if (error || !created) {
      return {
        success: false,
        error: error?.message ?? "Failed to create practice.",
      }
    }

    // Automatically link creator as primary OWNER of the newly created clinic
    await supabase.from("practice_practitioners").upsert(
      {
        practice_id: created.id,
        practitioner_id: actor.id,
        role_in_practice: "OWNER",
        is_primary: true,
        revenue_share_pct: 100,
        is_active: true,
      },
      { onConflict: "practice_id,practitioner_id" }
    )

    await logAuditEvent(
      supabase,
      {
        actionType: AUDIT_ACTIONS.UPSERT_PRACTICE,
        targetTable: "practices",
        targetRecordId: created.id,
        metadata: { code: created.code, name: created.name },
      },
      actor.ip_address
    )

    revalidatePath("/dashboard/practices")
    return { success: true, data: created as PracticeRecord }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to save practice.",
    }
  }
}

/**
 * Links a specialist/practitioner to a clinical practice with role, chair, and revenue share.
 */
export async function linkPractitionerToPracticeAction(
  input: LinkPracticePractitionerInput
): Promise<PracticeActionResult<PracticePractitionerLink>> {
  const parsed = linkPracticePractitionerSchema.safeParse(input)
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Invalid specialist link.",
    }
  }

  try {
    const { supabase, actor } = await requireActiveActor()
    ensureNonPatient(actor.role)

    const v = parsed.data
    const { data, error } = await supabase
      .from("practice_practitioners")
      .upsert(
        {
          practice_id: v.practiceId,
          practitioner_id: v.practitionerId,
          role_in_practice: v.roleInPractice,
          is_primary: v.isPrimary,
          default_chair_label: v.defaultChairLabel || null,
          revenue_share_pct: v.revenueSharePct,
          is_active: true,
        },
        { onConflict: "practice_id,practitioner_id" }
      )
      .select("*")
      .single()

    if (error || !data) {
      return {
        success: false,
        error: error?.message ?? "Failed to link practitioner to practice.",
      }
    }

    revalidatePath("/dashboard/practices")
    return { success: true, data: data as PracticePractitionerLink }
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to link practitioner.",
    }
  }
}

/**
 * Clones the researched global clinical catalog (orthodontics, dental consumables,
 * PPE, and digital scanner/software fees) into a specific practice's live inventory.
 */
export async function cloneCatalogToPracticeAction(
  practiceId: string
): Promise<PracticeActionResult<{ clonedCount: number }>> {
  try {
    const { supabase, actor } = await requireActiveActor()
    ensureNonPatient(actor.role)

    const inventoryAccess = await resolveActorInventoryAccessWithSpecialties(
      supabase,
      actor
    )

    const [
      { data: practiceRow },
      { data: templates, error: tplErr },
      { data: existing },
    ] = await Promise.all([
      supabase
        .from("practices")
        .select("id, specialty_focus")
        .eq("id", practiceId)
        .maybeSingle(),
      supabase
        .from("practice_inventory_items")
        .select("*")
        .is("practice_id", null)
        .eq("is_active", true),
      supabase
        .from("practice_inventory_items")
        .select("sku")
        .eq("practice_id", practiceId),
    ])

    if (tplErr) {
      return { success: false, error: tplErr.message }
    }

    const existingSkus = new Set(
      (existing ?? []).map((r) => String(r.sku).toUpperCase())
    )

    const toInsert = (templates ?? [])
      .filter(
        (t) =>
          !existingSkus.has(String(t.sku).toUpperCase()) &&
          isTemplateAllowedForClone(
            t as { specialty_scope?: string | null; category?: string | null },
            inventoryAccess,
            practiceRow?.specialty_focus ?? null
          )
      )
      .map((t) => ({
        practice_id: practiceId,
        sku: t.sku,
        name_en: t.name_en,
        name_es: t.name_es,
        category: t.category,
        item_type: t.item_type,
        specialty_scope: t.specialty_scope,
        unit_of_measure: t.unit_of_measure,
        supplier_name: t.supplier_name,
        supplier_sku: t.supplier_sku,
        currency: t.currency,
        unit_cost: t.unit_cost,
        markup_pct: t.markup_pct,
        suggested_unit_price: t.suggested_unit_price,
        stock_quantity: t.stock_quantity,
        min_stock_threshold: t.min_stock_threshold,
        reorder_quantity: t.reorder_quantity,
        track_inventory: t.track_inventory,
        low_stock_price_multiplier: t.low_stock_price_multiplier,
        monthly_license_cost: t.monthly_license_cost,
        estimated_monthly_uses: t.estimated_monthly_uses,
        notes: t.notes,
        is_active: true,
      }))

    if (toInsert.length > 0) {
      const { error: insErr } = await supabase
        .from("practice_inventory_items")
        .insert(toInsert)

      if (insErr) {
        return { success: false, error: insErr.message }
      }
    }

    revalidatePath("/dashboard/practices")
    return { success: true, data: { clonedCount: toInsert.length } }
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to seed practice catalog.",
    }
  }
}

/**
 * Creates or updates an inventory consumable, material, or software/scanner fee item,
 * automatically recalculating suggested pricing and logging supplier cost history.
 */
export async function upsertPracticeInventoryItemAction(
  input: UpsertPracticeInventoryItemInput
): Promise<PracticeActionResult<PracticeInventoryItem>> {
  const parsed = upsertPracticeInventoryItemSchema.safeParse(input)
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Invalid inventory item.",
    }
  }

  try {
    const { supabase, actor } = await requireActiveActor()
    ensureNonPatient(actor.role)

    const inventoryAccess = await resolveActorInventoryAccessWithSpecialties(
      supabase,
      actor
    )
    const v = parsed.data

    if (
      !inventoryAccess.isUnrestricted &&
      !inventoryAccess.allowedCategories.includes(v.category)
    ) {
      return {
        success: false,
        error:
          "Forbidden: Selected inventory category is outside your clinical specialty.",
      }
    }

    const resolvedSpecialtyScope = resolveItemSpecialtyScopeForSave(
      v.category,
      inventoryAccess,
      v.specialtyScope
    )

    const computed = calculateSuggestedInventoryPrice({
      itemType: v.itemType,
      unitCost: v.unitCost,
      markupPct: v.markupPct,
      stockQuantity: v.stockQuantity,
      minStockThreshold: v.minStockThreshold,
      trackInventory: v.trackInventory,
      lowStockPriceMultiplier: v.lowStockPriceMultiplier,
      monthlyLicenseCost: v.monthlyLicenseCost,
      estimatedMonthlyUses: v.estimatedMonthlyUses,
    })

    const finalSuggestedPrice =
      v.suggestedUnitPrice !== undefined && v.suggestedUnitPrice > 0
        ? v.suggestedUnitPrice
        : computed.suggestedUnitPrice

    const nowIso = new Date().toISOString()
    const payload = {
      practice_id: v.practiceId,
      sku: v.sku.toUpperCase(),
      name_en: v.nameEn,
      name_es: v.nameEs,
      category: v.category,
      item_type: v.itemType,
      specialty_scope: resolvedSpecialtyScope,
      unit_of_measure: v.unitOfMeasure,
      supplier_name: v.supplierName || null,
      supplier_sku: v.supplierSku || null,
      currency: v.currency,
      unit_cost: computed.effectiveUnitCost,
      markup_pct: v.markupPct,
      suggested_unit_price: finalSuggestedPrice,
      stock_quantity: v.stockQuantity,
      min_stock_threshold: v.minStockThreshold,
      reorder_quantity: v.reorderQuantity,
      track_inventory: v.trackInventory,
      low_stock_price_multiplier: v.lowStockPriceMultiplier,
      monthly_license_cost: v.monthlyLicenseCost ?? null,
      estimated_monthly_uses: v.estimatedMonthlyUses ?? null,
      notes: v.notes || null,
      last_cost_updated_at: nowIso,
      updated_at: nowIso,
    }

    if (v.id) {
      const { data: prev } = await supabase
        .from("practice_inventory_items")
        .select("unit_cost, suggested_unit_price")
        .eq("id", v.id)
        .maybeSingle()

      const { data: updated, error } = await supabase
        .from("practice_inventory_items")
        .update(payload)
        .eq("id", v.id)
        .select("*")
        .single()

      if (error || !updated) {
        return {
          success: false,
          error: error?.message ?? "Failed to update inventory item.",
        }
      }

      if (
        prev &&
        (Number(prev.unit_cost) !== computed.effectiveUnitCost ||
          Number(prev.suggested_unit_price) !== finalSuggestedPrice)
      ) {
        await supabase.from("inventory_price_history").insert({
          inventory_item_id: updated.id,
          practice_id: v.practiceId,
          previous_unit_cost: Number(prev.unit_cost ?? 0),
          new_unit_cost: computed.effectiveUnitCost,
          previous_suggested_price: Number(prev.suggested_unit_price ?? 0),
          new_suggested_price: finalSuggestedPrice,
          supplier_name: v.supplierName || null,
          reason: v.priceChangeReason || "Supplier cost or stock pricing update",
          changed_by: actor.id,
        })
      }

      revalidatePath("/dashboard/practices")
      return { success: true, data: updated as PracticeInventoryItem }
    }

    const { data: created, error } = await supabase
      .from("practice_inventory_items")
      .insert(payload)
      .select("*")
      .single()

    if (error || !created) {
      return {
        success: false,
        error: error?.message ?? "Failed to create inventory item.",
      }
    }

    revalidatePath("/dashboard/practices")
    return { success: true, data: created as PracticeInventoryItem }
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to save inventory item.",
    }
  }
}

/**
 * Records a manual inventory receipt, stock adjustment, waste, or return and
 * recalculates suggested pricing if low-stock pressure changes.
 */
export async function recordInventoryMovementAction(
  input: RecordInventoryMovementInput
): Promise<PracticeActionResult<{ stockQuantity: number; suggestedUnitPrice: number }>> {
  const parsed = recordInventoryMovementSchema.safeParse(input)
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Invalid stock movement.",
    }
  }

  try {
    const { supabase, actor } = await requireActiveActor()
    ensureNonPatient(actor.role)

    const v = parsed.data
    const { data: item, error: itemErr } = await supabase
      .from("practice_inventory_items")
      .select("*")
      .eq("id", v.inventoryItemId)
      .eq("practice_id", v.practiceId)
      .single()

    if (itemErr || !item) {
      return { success: false, error: "Inventory item not found in practice." }
    }

    const signedDelta =
      v.movementType === "WASTE_EXPIRED" ||
      v.movementType === "SESSION_CONSUMPTION"
        ? -Math.abs(v.quantityDelta)
        : v.movementType === "PURCHASE_RECEIPT" ||
            v.movementType === "RETURN" ||
            v.movementType === "SESSION_REVERSAL"
          ? Math.abs(v.quantityDelta)
          : v.quantityDelta

    const nextStock = Math.max(
      0,
      Number((Number(item.stock_quantity ?? 0) + signedDelta).toFixed(3))
    )

    const effectiveCost =
      v.unitCostSnapshot !== undefined
        ? v.unitCostSnapshot
        : Number(item.unit_cost ?? 0)

    const pricing = calculateSuggestedInventoryPrice({
      itemType: item.item_type,
      unitCost: effectiveCost,
      markupPct: Number(item.markup_pct ?? 0),
      stockQuantity: nextStock,
      minStockThreshold: Number(item.min_stock_threshold ?? 0),
      trackInventory: Boolean(item.track_inventory),
      lowStockPriceMultiplier: Number(item.low_stock_price_multiplier ?? 1),
      monthlyLicenseCost: item.monthly_license_cost,
      estimatedMonthlyUses: item.estimated_monthly_uses,
    })

    const { error: updErr } = await supabase
      .from("practice_inventory_items")
      .update({
        stock_quantity: nextStock,
        unit_cost: pricing.effectiveUnitCost,
        suggested_unit_price: pricing.suggestedUnitPrice,
        updated_at: new Date().toISOString(),
      })
      .eq("id", item.id)

    if (updErr) {
      return { success: false, error: updErr.message }
    }

    await supabase.from("inventory_movements").insert({
      practice_id: v.practiceId,
      inventory_item_id: item.id,
      movement_type: v.movementType,
      quantity_delta: signedDelta,
      unit_cost_snapshot: effectiveCost,
      reference_type: "MANUAL",
      notes: v.notes || null,
      performed_by: actor.id,
    })

    revalidatePath("/dashboard/practices")
    return {
      success: true,
      data: {
        stockQuantity: nextStock,
        suggestedUnitPrice: pricing.suggestedUnitPrice,
      },
    }
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to record inventory movement.",
    }
  }
}

/**
 * Creates or updates a reusable Discount, Referral, Family Group, Friends,
 * Courtesy Voucher, or Pro-Bono Donation code.
 */
export async function upsertBillingDiscountCodeAction(
  input: UpsertBillingDiscountCodeInput
): Promise<PracticeActionResult<BillingDiscountCode>> {
  const parsed = upsertBillingDiscountCodeSchema.safeParse(input)
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Invalid discount/voucher code.",
    }
  }

  try {
    const { supabase, actor } = await requireActiveActor()
    ensureNonPatient(actor.role)

    const v = parsed.data
    const payload = {
      practice_id: v.practiceId ?? null,
      code: v.code,
      name: v.name,
      description: v.description || null,
      adjustment_type: v.adjustmentType,
      discount_mode: v.discountMode,
      discount_value:
        v.discountMode === "FULL_WAIVER" ? 100 : v.discountValue,
      currency: v.currency,
      max_redemptions: v.maxRedemptions ?? null,
      valid_until: v.validUntil || null,
      family_group_label: v.familyGroupLabel || null,
      is_active: v.isActive,
      updated_at: new Date().toISOString(),
    }

    if (v.id) {
      const { data, error } = await supabase
        .from("billing_discount_codes")
        .update(payload)
        .eq("id", v.id)
        .select("*")
        .single()
      if (error || !data) {
        return {
          success: false,
          error: error?.message ?? "Failed to update discount code.",
        }
      }
      revalidatePath("/dashboard/practices")
      return { success: true, data: data as BillingDiscountCode }
    }

    const { data, error } = await supabase
      .from("billing_discount_codes")
      .insert({
        ...payload,
        created_by: actor.id,
      })
      .select("*")
      .single()

    if (error || !data) {
      return {
        success: false,
        error: error?.message ?? "Failed to create discount code.",
      }
    }

    revalidatePath("/dashboard/practices")
    return { success: true, data: data as BillingDiscountCode }
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to save discount/voucher code.",
    }
  }
}

/**
 * Validates a discount/voucher/referral code against expiration and redemption limits.
 */
export async function validateBillingDiscountCodeAction(params: {
  code: string
  practiceId?: string | null
}): Promise<PracticeActionResult<BillingDiscountCode>> {
  try {
    const { supabase } = await requireActiveActor()
    const normalized = params.code.trim().toUpperCase()
    if (!normalized) {
      return { success: false, error: "Code is required." }
    }

    let query = supabase
      .from("billing_discount_codes")
      .select("*")
      .ilike("code", normalized)
      .eq("is_active", true)

    if (params.practiceId) {
      query = query.or(
        `practice_id.eq.${params.practiceId},practice_id.is.null`
      )
    }

    const { data, error } = await query.limit(1).maybeSingle()
    if (error || !data) {
      return { success: false, error: "Discount or voucher code not found." }
    }

    if (data.valid_until && Date.parse(data.valid_until) < Date.now()) {
      return { success: false, error: "This code or voucher has expired." }
    }

    if (
      data.max_redemptions !== null &&
      data.max_redemptions !== undefined &&
      Number(data.redemption_count ?? 0) >= Number(data.max_redemptions)
    ) {
      return {
        success: false,
        error: "This code or voucher has reached its maximum redemptions.",
      }
    }

    return {
      success: true,
      data: {
        ...(data as BillingDiscountCode),
        discount_value: Number(data.discount_value ?? 0),
        redemption_count: Number(data.redemption_count ?? 0),
      },
    }
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Failed to validate voucher code.",
    }
  }
}
