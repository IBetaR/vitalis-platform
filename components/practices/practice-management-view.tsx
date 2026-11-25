"use client"

/**
 * @file practice-management-view.tsx
 * @description Unified management workspace for:
 * 1) Clinical Practices / Clinics & Linked Specialist Practitioners
 * 2) Practice Inventory (Orthodontic, Dental, PPE, Software/Scanner fees),
 *    dynamic suggested pricing based on supplier costs & stock levels, and stock movements
 * 3) Discounts, Courtesy Vouchers, Pro-Bono Donations, and Referral/Family/Friends codes
 */

import React, { useMemo, useState, useTransition } from "react"
import { useLocale, useTranslations } from "next-intl"
import {
  AlertTriangle,
  Building2,
  Gift,
  Package,
  Plus,
  RefreshCw,
  Sparkles,
  Tag,
  UserPlus,
} from "lucide-react"
import {
  cloneCatalogToPracticeAction,
  linkPractitionerToPracticeAction,
  listPracticesWorkspaceAction,
  recordInventoryMovementAction,
  upsertBillingDiscountCodeAction,
  upsertPracticeAction,
  upsertPracticeInventoryItemAction,
  type PracticeWorkspacePayload,
} from "@/app/actions/practices"
import { calculateSuggestedInventoryPrice } from "@/lib/financial/billing-adjustments"
import type { CurrencyCode } from "@/lib/types/financial"
import type {
  BillingAdjustmentType,
  DiscountMode,
  InventoryCategory,
  InventoryItemType,
  PracticeRole,
} from "@/lib/types/practice"

type WorkspaceTab = "practices" | "inventory" | "discounts"

const CATEGORIES: InventoryCategory[] = [
  "ORTHODONTICS",
  "RESTORATIVE",
  "ENDODONTICS",
  "SURGERY_IMPLANTOLOGY",
  "PROSTHODONTICS",
  "PREVENTIVE_HYGIENE",
  "PPE_STERILIZATION",
  "DIAGNOSTICS_IMAGING",
  "SOFTWARE_DIGITAL",
  "GENERAL_CLINICAL",
]

const ITEM_TYPES: InventoryItemType[] = [
  "CONSUMABLE",
  "MATERIAL",
  "SOFTWARE_FEE",
  "EQUIPMENT_USAGE",
  "SESSION_OVERHEAD",
]

const ADJUSTMENT_TYPES: BillingAdjustmentType[] = [
  "REFERRAL",
  "FAMILY_GROUP",
  "FRIENDS",
  "COURTESY_VOUCHER",
  "DONATION_PRO_BONO",
  "PROMOTIONAL",
  "PARTNER_BENEFIT",
]

const CURRENCIES: CurrencyCode[] = ["USD", "USDT", "USDC", "ARS", "VES", "COP"]

const CONTROL_CLASS =
  "rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"

interface PracticeManagementViewProps {
  initialData: PracticeWorkspacePayload
}

export function PracticeManagementView({
  initialData,
}: PracticeManagementViewProps) {
  const t = useTranslations("Practices")
  const locale = useLocale()
  const [data, setData] = useState<PracticeWorkspacePayload>(initialData)
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("practices")
  const [isPending, startTransition] = useTransition()
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err"
    msg: string
  } | null>(null)

  // Practice form state
  const [practiceName, setPracticeName] = useState("")
  const [practiceCode, setPracticeCode] = useState("")
  const [practiceTaxId, setPracticeTaxId] = useState("")
  const [practiceCity, setPracticeCity] = useState("")
  const [practiceCountry, setPracticeCountry] = useState("AR")
  const [practiceSpecialty, setPracticeSpecialty] = useState("ODONTOLOGY")
  const [practiceCurrency, setPracticeCurrency] = useState<CurrencyCode>("USD")
  const [practiceOverhead, setPracticeOverhead] = useState<number>(6)

  // Link practitioner form state
  const [linkPractitionerId, setLinkPractitionerId] = useState(
    initialData.availablePractitioners[0]?.id ?? ""
  )
  const [linkRole, setLinkRole] = useState<PracticeRole>("SPECIALIST")
  const [linkChair, setLinkChair] = useState("")
  const [linkSharePct, setLinkSharePct] = useState<number>(100)

  // Inventory filter + creation/update form
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL")
  const [invSearch, setInvSearch] = useState("")
  const [invSku, setInvSku] = useState("")
  const [invNameEn, setInvNameEn] = useState("")
  const [invNameEs, setInvNameEs] = useState("")
  const [invCategory, setInvCategory] =
    useState<InventoryCategory>("ORTHODONTICS")
  const [invItemType, setInvItemType] =
    useState<InventoryItemType>("CONSUMABLE")
  const [invUnitMeasure, setInvUnitMeasure] = useState("UNIT")
  const [invSupplier, setInvSupplier] = useState("")
  const [invCurrency, setInvCurrency] = useState<CurrencyCode>("USD")
  const [invUnitCost, setInvUnitCost] = useState<number>(10)
  const [invMarkupPct, setInvMarkupPct] = useState<number>(50)
  const [invStockQty, setInvStockQty] = useState<number>(20)
  const [invMinThreshold, setInvMinThreshold] = useState<number>(5)
  const [invLowStockMult, setInvLowStockMult] = useState<number>(1.05)
  const [invMonthlyLicense, setInvMonthlyLicense] = useState<string>("")
  const [invMonthlyUses, setInvMonthlyUses] = useState<string>("")
  const [invTrackStock, setInvTrackStock] = useState<boolean>(true)
  const [restockQuantities, setRestockQuantities] = useState<
    Record<string, number>
  >({})

  // Discount / Voucher / Donation form state
  const [discCode, setDiscCode] = useState("")
  const [discName, setDiscName] = useState("")
  const [discType, setDiscType] = useState<BillingAdjustmentType>("REFERRAL")
  const [discMode, setDiscMode] = useState<DiscountMode>("PERCENTAGE")
  const [discValue, setDiscValue] = useState<number>(15)
  const [discCurrency, setDiscCurrency] = useState<CurrencyCode>("USD")
  const [discMaxRedemptions, setDiscMaxRedemptions] = useState<string>("")
  const [discValidUntil, setDiscValidUntil] = useState<string>("")
  const [discFamilyLabel, setDiscFamilyLabel] = useState<string>("")
  const [discDescription, setDiscDescription] = useState<string>("")

  const activePractice = useMemo(
    () =>
      data.practices.find((p) => p.id === data.activePracticeId) ??
      data.practices[0] ??
      null,
    [data.practices, data.activePracticeId]
  )

  const suggestedPricePreview = useMemo(
    () =>
      calculateSuggestedInventoryPrice({
        itemType: invItemType,
        unitCost: invUnitCost,
        markupPct: invMarkupPct,
        stockQuantity: invStockQty,
        minStockThreshold: invMinThreshold,
        trackInventory: invTrackStock,
        lowStockPriceMultiplier: invLowStockMult,
        monthlyLicenseCost: invMonthlyLicense
          ? Number(invMonthlyLicense)
          : null,
        estimatedMonthlyUses: invMonthlyUses ? Number(invMonthlyUses) : null,
      }),
    [
      invItemType,
      invUnitCost,
      invMarkupPct,
      invStockQty,
      invMinThreshold,
      invTrackStock,
      invLowStockMult,
      invMonthlyLicense,
      invMonthlyUses,
    ]
  )

  const filteredInventory = useMemo(() => {
    const q = invSearch.trim().toLowerCase()
    return data.inventoryItems.filter((item) => {
      if (categoryFilter !== "ALL" && item.category !== categoryFilter) {
        return false
      }
      if (!q) return true
      return (
        item.sku.toLowerCase().includes(q) ||
        item.name_en.toLowerCase().includes(q) ||
        item.name_es.toLowerCase().includes(q) ||
        (item.supplier_name ?? "").toLowerCase().includes(q)
      )
    })
  }, [data.inventoryItems, categoryFilter, invSearch])

  const lowStockCount = useMemo(
    () =>
      data.inventoryItems.filter(
        (i) => i.track_inventory && i.stock_quantity <= i.min_stock_threshold
      ).length,
    [data.inventoryItems]
  )

  const refreshWorkspace = (targetPracticeId?: string | null) => {
    startTransition(async () => {
      const res = await listPracticesWorkspaceAction(
        targetPracticeId ?? activePractice?.id ?? null
      )
      if (res.success && res.data) {
        setData(res.data)
      }
    })
  }

  const handleCreatePractice = (e: React.FormEvent) => {
    e.preventDefault()
    if (!practiceName.trim()) return
    setFeedback(null)
    startTransition(async () => {
      const res = await upsertPracticeAction({
        name: practiceName.trim(),
        code: practiceCode.trim() || undefined,
        taxId: practiceTaxId.trim() || null,
        city: practiceCity.trim() || null,
        countryCode: practiceCountry,
        specialtyFocus: practiceSpecialty,
        defaultCurrency: practiceCurrency,
        defaultSessionOverheadCost: practiceOverhead,
      })
      if (!res.success || !res.data) {
        setFeedback({ type: "err", msg: res.error ?? t("feedback.saveError") })
        return
      }
      setPracticeName("")
      setPracticeCode("")
      setPracticeTaxId("")
      setPracticeCity("")
      setFeedback({ type: "ok", msg: t("feedback.practiceSaved") })
      refreshWorkspace(res.data.id)
    })
  }

  const handleLinkPractitioner = (e: React.FormEvent) => {
    e.preventDefault()
    if (!activePractice || !linkPractitionerId) return
    setFeedback(null)
    startTransition(async () => {
      const res = await linkPractitionerToPracticeAction({
        practiceId: activePractice.id,
        practitionerId: linkPractitionerId,
        roleInPractice: linkRole,
        isPrimary: false,
        defaultChairLabel: linkChair.trim() || null,
        revenueSharePct: linkSharePct,
      })
      if (!res.success) {
        setFeedback({ type: "err", msg: res.error ?? t("feedback.saveError") })
        return
      }
      setLinkChair("")
      setFeedback({ type: "ok", msg: t("feedback.practitionerLinked") })
      refreshWorkspace(activePractice.id)
    })
  }

  const handleCloneCatalog = () => {
    if (!activePractice) return
    setFeedback(null)
    startTransition(async () => {
      const res = await cloneCatalogToPracticeAction(activePractice.id)
      if (!res.success) {
        setFeedback({ type: "err", msg: res.error ?? t("feedback.saveError") })
        return
      }
      setFeedback({
        type: "ok",
        msg: t("feedback.catalogSeeded", {
          count: res.data?.clonedCount ?? 0,
        }),
      })
      refreshWorkspace(activePractice.id)
    })
  }

  const handleSaveInventoryItem = (e: React.FormEvent) => {
    e.preventDefault()
    if (!activePractice || !invSku.trim() || !invNameEn.trim()) return
    setFeedback(null)
    startTransition(async () => {
      const res = await upsertPracticeInventoryItemAction({
        practiceId: activePractice.id,
        sku: invSku.trim(),
        nameEn: invNameEn.trim(),
        nameEs: invNameEs.trim() || invNameEn.trim(),
        category: invCategory,
        itemType: invItemType,
        specialtyScope:
          invCategory === "ORTHODONTICS" ? "ORTHODONTICS" : "DENTISTRY",
        unitOfMeasure: invUnitMeasure.trim() || "UNIT",
        supplierName: invSupplier.trim() || null,
        currency: invCurrency,
        unitCost: invUnitCost,
        markupPct: invMarkupPct,
        stockQuantity: invTrackStock ? invStockQty : 0,
        minStockThreshold: invTrackStock ? invMinThreshold : 0,
        reorderQuantity: invTrackStock ? Math.max(1, invMinThreshold * 2) : 0,
        trackInventory: invTrackStock,
        lowStockPriceMultiplier: invLowStockMult,
        monthlyLicenseCost: invMonthlyLicense
          ? Number(invMonthlyLicense)
          : null,
        estimatedMonthlyUses: invMonthlyUses ? Number(invMonthlyUses) : null,
      })
      if (!res.success) {
        setFeedback({ type: "err", msg: res.error ?? t("feedback.saveError") })
        return
      }
      setInvSku("")
      setInvNameEn("")
      setInvNameEs("")
      setFeedback({ type: "ok", msg: t("feedback.inventorySaved") })
      refreshWorkspace(activePractice.id)
    })
  }

  const handleQuickRestock = (itemId: string) => {
    if (!activePractice) return
    const qty = Number(restockQuantities[itemId] ?? 10)
    if (qty <= 0) return
    setFeedback(null)
    startTransition(async () => {
      const res = await recordInventoryMovementAction({
        practiceId: activePractice.id,
        inventoryItemId: itemId,
        movementType: "PURCHASE_RECEIPT",
        quantityDelta: qty,
        notes: "Restock purchase receipt",
      })
      if (!res.success) {
        setFeedback({ type: "err", msg: res.error ?? t("feedback.saveError") })
        return
      }
      setFeedback({ type: "ok", msg: t("feedback.stockUpdated") })
      refreshWorkspace(activePractice.id)
    })
  }

  const handleCreateDiscountCode = (e: React.FormEvent) => {
    e.preventDefault()
    if (!discCode.trim() || !discName.trim()) return
    setFeedback(null)
    startTransition(async () => {
      const res = await upsertBillingDiscountCodeAction({
        practiceId: activePractice?.id ?? null,
        code: discCode.trim(),
        name: discName.trim(),
        description: discDescription.trim() || null,
        adjustmentType: discType,
        discountMode:
          discType === "DONATION_PRO_BONO" && discMode === "PERCENTAGE" && discValue === 100
            ? "FULL_WAIVER"
            : discMode,
        discountValue: discMode === "FULL_WAIVER" ? 100 : discValue,
        currency: discCurrency,
        maxRedemptions: discMaxRedemptions
          ? Number(discMaxRedemptions)
          : null,
        validUntil: discValidUntil
          ? new Date(discValidUntil).toISOString()
          : null,
        familyGroupLabel: discFamilyLabel.trim() || null,
        isActive: true,
      })
      if (!res.success) {
        setFeedback({ type: "err", msg: res.error ?? t("feedback.saveError") })
        return
      }
      setDiscCode("")
      setDiscName("")
      setDiscDescription("")
      setDiscFamilyLabel("")
      setFeedback({ type: "ok", msg: t("feedback.discountSaved") })
      refreshWorkspace(activePractice?.id ?? null)
    })
  }

  return (
    <div className="space-y-5 text-sm">
      {data.migrationPending && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-800 dark:text-amber-300">
          <p className="font-semibold">{t("migrationNoticeTitle")}</p>
          <p className="mt-1 font-mono text-[11px]">
            pnpm db:migrate
            lib/supabase/migrations/20261125_practices_inventory_software_and_discounts.sql
          </p>
        </div>
      )}

      {/* Top Practice Switcher & Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3.5 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap gap-1 rounded-lg border border-border bg-muted/60 p-1">
            {(
              [
                ["practices", t("tabs.practices"), Building2],
                [
                  "inventory",
                  t("tabs.inventory", { count: data.inventoryItems.length }),
                  Package,
                ],
                [
                  "discounts",
                  t("tabs.discounts", { count: data.discountCodes.length }),
                  Gift,
                ],
              ] as const
            ).map(([key, label, Icon]) => {
              const active = activeTab === key
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveTab(key)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? "bg-background text-foreground shadow-2xs ring-1 ring-border"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {data.practices.length > 0 && (
            <select
              value={activePractice?.id ?? ""}
              onChange={(e) => refreshWorkspace(e.target.value)}
              aria-label={t("activePracticeLabel")}
              className={CONTROL_CLASS}
            >
              {data.practices.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} · {p.name}
                </option>
              ))}
            </select>
          )}
          {lowStockCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
              <AlertTriangle className="h-3 w-3" />
              {t("inventory.lowStockBadge", { count: lowStockCount })}
            </span>
          )}
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-lg border px-3.5 py-2 text-xs font-medium ${
            feedback.type === "ok"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "border-destructive/30 bg-destructive/10 text-destructive"
          }`}
        >
          {feedback.msg}
        </div>
      )}

      {/* TAB 1: PRACTICES & SPECIALISTS */}
      {activeTab === "practices" && (
        <div className="grid gap-5 lg:grid-cols-2">
          <form
            onSubmit={handleCreatePractice}
            className="space-y-3 rounded-xl border border-border bg-card p-5 shadow-2xs"
          >
            <h2 className="text-sm font-semibold text-foreground">
              {t("practiceForm.title")}
            </h2>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                required
                value={practiceName}
                onChange={(e) => setPracticeName(e.target.value)}
                placeholder={t("practiceForm.namePlaceholder")}
                className={CONTROL_CLASS}
              />
              <input
                type="text"
                value={practiceCode}
                onChange={(e) => setPracticeCode(e.target.value)}
                placeholder={t("practiceForm.codePlaceholder")}
                className={CONTROL_CLASS}
              />
              <input
                type="text"
                value={practiceTaxId}
                onChange={(e) => setPracticeTaxId(e.target.value)}
                placeholder={t("practiceForm.taxIdPlaceholder")}
                className={CONTROL_CLASS}
              />
              <input
                type="text"
                value={practiceCity}
                onChange={(e) => setPracticeCity(e.target.value)}
                placeholder={t("practiceForm.cityPlaceholder")}
                className={CONTROL_CLASS}
              />
              <select
                value={practiceSpecialty}
                onChange={(e) => setPracticeSpecialty(e.target.value)}
                className={CONTROL_CLASS}
              >
                <option value="ODONTOLOGY">Odontology & Orthodontics</option>
                <option value="MULTIDISCIPLINARY">Multidisciplinary</option>
                <option value="PSYCHOLOGY">Psychology & Neurodevelopment</option>
                <option value="GENERAL_MEDICINE">General Medicine</option>
              </select>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={2}
                  value={practiceCountry}
                  onChange={(e) =>
                    setPracticeCountry(e.target.value.toUpperCase())
                  }
                  placeholder="AR"
                  className={`${CONTROL_CLASS} w-16 text-center uppercase`}
                />
                <select
                  value={practiceCurrency}
                  onChange={(e) =>
                    setPracticeCurrency(e.target.value as CurrencyCode)
                  }
                  className={`${CONTROL_CLASS} flex-1`}
                >
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <label className="space-y-1 sm:col-span-2">
                <span className="text-[11px] text-muted-foreground">
                  {t("practiceForm.overheadLabel")}
                </span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={practiceOverhead}
                  onChange={(e) => setPracticeOverhead(Number(e.target.value))}
                  className={`${CONTROL_CLASS} w-full tabular-nums`}
                />
              </label>
            </div>
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              {t("practiceForm.submitButton")}
            </button>
          </form>

          {/* Linked Specialists & Active Practices */}
          <div className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-2xs">
            <h2 className="text-sm font-semibold text-foreground">
              {t("practitionersPanel.title")}
            </h2>

            {activePractice ? (
              <>
                <div className="rounded-lg border border-border/70 bg-muted/25 p-3 text-xs">
                  <p className="font-semibold text-foreground">
                    {activePractice.name}{" "}
                    <span className="font-mono text-[11px] text-muted-foreground">
                      ({activePractice.code})
                    </span>
                  </p>
                  <p className="mt-0.5 text-muted-foreground">
                    {activePractice.city || activePractice.country_code} ·{" "}
                    {activePractice.default_currency} ·{" "}
                    {t("practiceForm.overheadLabel")}:{" "}
                    {activePractice.default_session_overhead_cost.toFixed(2)}
                  </p>
                </div>

                <form
                  onSubmit={handleLinkPractitioner}
                  className="grid gap-2 sm:grid-cols-12"
                >
                  <select
                    value={linkPractitionerId}
                    onChange={(e) => setLinkPractitionerId(e.target.value)}
                    className={`${CONTROL_CLASS} sm:col-span-5`}
                  >
                    {data.availablePractitioners.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.full_name} ({p.role})
                      </option>
                    ))}
                  </select>
                  <select
                    value={linkRole}
                    onChange={(e) =>
                      setLinkRole(e.target.value as PracticeRole)
                    }
                    className={`${CONTROL_CLASS} sm:col-span-3`}
                  >
                    <option value="SPECIALIST">SPECIALIST</option>
                    <option value="OWNER">OWNER</option>
                    <option value="DIRECTOR">DIRECTOR</option>
                    <option value="ASSOCIATE">ASSOCIATE</option>
                    <option value="ASSISTANT">ASSISTANT</option>
                  </select>
                  <input
                    type="text"
                    value={linkChair}
                    onChange={(e) => setLinkChair(e.target.value)}
                    placeholder={t("practitionersPanel.chairPlaceholder")}
                    className={`${CONTROL_CLASS} sm:col-span-2`}
                  />
                  <button
                    type="submit"
                    disabled={isPending || !linkPractitionerId}
                    className="inline-flex items-center justify-center gap-1 rounded-lg bg-primary px-2.5 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50 sm:col-span-2"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    {t("practitionersPanel.linkButton")}
                  </button>
                </form>

                <div className="divide-y divide-border/70">
                  {(activePractice.practitioners ?? []).map((member) => (
                    <div
                      key={member.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-foreground">
                          {member.practitioner_name || member.practitioner_id}
                        </p>
                        <p className="text-muted-foreground">
                          {member.role_in_practice}
                          {member.default_chair_label
                            ? ` · ${member.default_chair_label}`
                            : ""}
                          {member.practitioner_specialty
                            ? ` · ${member.practitioner_specialty}`
                            : ""}
                        </p>
                      </div>
                      <span className="rounded bg-muted px-2 py-0.5 font-mono text-[11px] tabular-nums">
                        {member.revenue_share_pct}%
                      </span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">
                {t("practitionersPanel.empty")}
              </p>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: INVENTORY, CONSUMABLES & SOFTWARE FEES */}
      {activeTab === "inventory" && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card p-4 shadow-2xs">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={invSearch}
                onChange={(e) => setInvSearch(e.target.value)}
                placeholder={t("inventory.searchPlaceholder")}
                className={`${CONTROL_CLASS} w-56`}
              />
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className={CONTROL_CLASS}
              >
                <option value="ALL">{t("inventory.allCategories")}</option>
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {t(`categories.${cat}`)}
                  </option>
                ))}
              </select>
            </div>

            {activePractice && (
              <button
                type="button"
                disabled={isPending}
                onClick={handleCloneCatalog}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/20 disabled:opacity-50 dark:text-emerald-300"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {t("inventory.seedCatalogButton", {
                  count: data.templateCatalogCount,
                })}
              </button>
            )}
          </div>

          {/* Add / Update Material, Consumable or Software Fee */}
          {activePractice && (
            <form
              onSubmit={handleSaveInventoryItem}
              className="space-y-3 rounded-xl border border-border bg-card p-4 shadow-2xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  {t("inventory.formTitle")}
                </h2>
                <span className="rounded-md bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700 tabular-nums dark:text-emerald-300">
                  {t("inventory.suggestedPricePreview", {
                    price: suggestedPricePreview.suggestedUnitPrice.toFixed(2),
                    currency: invCurrency,
                  })}
                </span>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
                <input
                  type="text"
                  required
                  value={invSku}
                  onChange={(e) => setInvSku(e.target.value)}
                  placeholder={t("inventory.skuPlaceholder")}
                  className={CONTROL_CLASS}
                />
                <input
                  type="text"
                  required
                  value={invNameEn}
                  onChange={(e) => setInvNameEn(e.target.value)}
                  placeholder={t("inventory.nameEnPlaceholder")}
                  className={`${CONTROL_CLASS} lg:col-span-2`}
                />
                <input
                  type="text"
                  value={invNameEs}
                  onChange={(e) => setInvNameEs(e.target.value)}
                  placeholder={t("inventory.nameEsPlaceholder")}
                  className={`${CONTROL_CLASS} lg:col-span-2`}
                />
                <select
                  value={invCategory}
                  onChange={(e) =>
                    setInvCategory(e.target.value as InventoryCategory)
                  }
                  className={CONTROL_CLASS}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {t(`categories.${c}`)}
                    </option>
                  ))}
                </select>

                <select
                  value={invItemType}
                  onChange={(e) => {
                    const nextType = e.target.value as InventoryItemType
                    setInvItemType(nextType)
                    if (
                      nextType === "SOFTWARE_FEE" ||
                      nextType === "SESSION_OVERHEAD"
                    ) {
                      setInvTrackStock(false)
                    }
                  }}
                  className={CONTROL_CLASS}
                >
                  {ITEM_TYPES.map((tp) => (
                    <option key={tp} value={tp}>
                      {t(`itemTypes.${tp}`)}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={invSupplier}
                  onChange={(e) => setInvSupplier(e.target.value)}
                  placeholder={t("inventory.supplierPlaceholder")}
                  className={CONTROL_CLASS}
                />
                <label className="space-y-0.5">
                  <span className="text-[10px] text-muted-foreground">
                    {t("inventory.unitCostLabel")}
                  </span>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={invUnitCost}
                    onChange={(e) => setInvUnitCost(Number(e.target.value))}
                    className={`${CONTROL_CLASS} w-full tabular-nums`}
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] text-muted-foreground">
                    {t("inventory.markupLabel")}
                  </span>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    value={invMarkupPct}
                    onChange={(e) => setInvMarkupPct(Number(e.target.value))}
                    className={`${CONTROL_CLASS} w-full tabular-nums`}
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] text-muted-foreground">
                    {t("inventory.stockQtyLabel")}
                  </span>
                  <input
                    type="number"
                    min={0}
                    disabled={!invTrackStock}
                    value={invStockQty}
                    onChange={(e) => setInvStockQty(Number(e.target.value))}
                    className={`${CONTROL_CLASS} w-full tabular-nums`}
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] text-muted-foreground">
                    {t("inventory.minStockLabel")}
                  </span>
                  <input
                    type="number"
                    min={0}
                    disabled={!invTrackStock}
                    value={invMinThreshold}
                    onChange={(e) => setInvMinThreshold(Number(e.target.value))}
                    className={`${CONTROL_CLASS} w-full tabular-nums`}
                  />
                </label>

                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={invMonthlyLicense}
                  onChange={(e) => setInvMonthlyLicense(e.target.value)}
                  placeholder={t("inventory.monthlyLicensePlaceholder")}
                  className={`${CONTROL_CLASS} tabular-nums lg:col-span-2`}
                />
                <input
                  type="number"
                  min={1}
                  value={invMonthlyUses}
                  onChange={(e) => setInvMonthlyUses(e.target.value)}
                  placeholder={t("inventory.monthlyUsesPlaceholder")}
                  className={`${CONTROL_CLASS} tabular-nums`}
                />
                <input
                  type="text"
                  value={invUnitMeasure}
                  onChange={(e) => setInvUnitMeasure(e.target.value)}
                  placeholder="UNIT / KIT / SCAN"
                  className={CONTROL_CLASS}
                />
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={invTrackStock}
                    onChange={(e) => setInvTrackStock(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-primary"
                  />
                  <span>{t("inventory.trackStockLabel")}</span>
                </label>
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {t("inventory.saveItemButton")}
                </button>
              </div>
            </form>
          )}

          {/* Inventory Catalog List */}
          <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-2xs">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-muted/40 text-[11px] text-muted-foreground uppercase">
                <tr>
                  <th className="px-3 py-2.5">{t("inventory.colSkuItem")}</th>
                  <th className="px-3 py-2.5">{t("inventory.colCategory")}</th>
                  <th className="px-3 py-2.5">{t("inventory.colSupplier")}</th>
                  <th className="px-3 py-2.5 text-right">
                    {t("inventory.colCost")}
                  </th>
                  <th className="px-3 py-2.5 text-right">
                    {t("inventory.colSuggestedPrice")}
                  </th>
                  <th className="px-3 py-2.5 text-right">
                    {t("inventory.colStock")}
                  </th>
                  {activePractice && (
                    <th className="px-3 py-2.5 text-right">
                      {t("inventory.colActions")}
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {filteredInventory.map((item) => {
                  const isLow =
                    item.track_inventory &&
                    item.stock_quantity <= item.min_stock_threshold
                  return (
                    <tr key={item.id} className="hover:bg-muted/20">
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-foreground">
                          <span className="font-mono text-[11px] text-primary">
                            {item.sku}
                          </span>{" "}
                          · {locale === "es" ? item.name_es : item.name_en}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {t(`itemTypes.${item.item_type}`)} ·{" "}
                          {item.unit_of_measure}
                          {item.monthly_license_cost
                            ? ` · ${item.monthly_license_cost} ${item.currency}/mo`
                            : ""}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-muted-foreground">
                        {t(`categories.${item.category}`)}
                      </td>
                      <td className="px-3 py-2.5 text-muted-foreground">
                        {item.supplier_name || "—"}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {item.unit_cost.toFixed(2)} {item.currency}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-foreground tabular-nums">
                        {item.suggested_unit_price.toFixed(2)} {item.currency}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {item.track_inventory ? (
                          <span
                            className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                              isLow
                                ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                            }`}
                          >
                            {item.stock_quantity} / min{" "}
                            {item.min_stock_threshold}
                          </span>
                        ) : (
                          <span className="text-[11px] text-muted-foreground">
                            {t("inventory.digitalNoStock")}
                          </span>
                        )}
                      </td>
                      {activePractice && (
                        <td className="px-3 py-2.5 text-right">
                          {item.track_inventory && item.practice_id && (
                            <div className="inline-flex items-center gap-1">
                              <input
                                type="number"
                                min={1}
                                value={restockQuantities[item.id] ?? 10}
                                onChange={(e) =>
                                  setRestockQuantities((prev) => ({
                                    ...prev,
                                    [item.id]: Number(e.target.value),
                                  }))
                                }
                                className={`${CONTROL_CLASS} w-14 py-1 text-center tabular-nums`}
                              />
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => handleQuickRestock(item.id)}
                                className="inline-flex items-center gap-1 rounded-md border border-input bg-background px-2 py-1 text-[11px] font-medium hover:bg-muted"
                              >
                                <RefreshCw className="h-3 w-3" />
                                {t("inventory.restockButton")}
                              </button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: DISCOUNTS, VOUCHERS, DONATIONS & REFERRALS */}
      {activeTab === "discounts" && (
        <div className="grid gap-5 lg:grid-cols-12">
          <form
            onSubmit={handleCreateDiscountCode}
            className="space-y-3 rounded-xl border border-border bg-card p-5 shadow-2xs lg:col-span-5"
          >
            <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Tag className="h-4 w-4 text-primary" />
              {t("discounts.formTitle")}
            </h2>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                required
                value={discCode}
                onChange={(e) => setDiscCode(e.target.value.toUpperCase())}
                placeholder={t("discounts.codePlaceholder")}
                className={`${CONTROL_CLASS} font-mono uppercase`}
              />
              <input
                type="text"
                required
                value={discName}
                onChange={(e) => setDiscName(e.target.value)}
                placeholder={t("discounts.namePlaceholder")}
                className={CONTROL_CLASS}
              />
              <select
                value={discType}
                onChange={(e) => {
                  const next = e.target.value as BillingAdjustmentType
                  setDiscType(next)
                  if (next === "DONATION_PRO_BONO") {
                    setDiscMode("FULL_WAIVER")
                    setDiscValue(100)
                  }
                }}
                className={CONTROL_CLASS}
              >
                {ADJUSTMENT_TYPES.map((tp) => (
                  <option key={tp} value={tp}>
                    {t(`adjustmentTypes.${tp}`)}
                  </option>
                ))}
              </select>
              <select
                value={discMode}
                onChange={(e) => setDiscMode(e.target.value as DiscountMode)}
                className={CONTROL_CLASS}
              >
                <option value="PERCENTAGE">
                  {t("discounts.modePercentage")}
                </option>
                <option value="FIXED_AMOUNT">
                  {t("discounts.modeFixedAmount")}
                </option>
                <option value="FULL_WAIVER">
                  {t("discounts.modeFullWaiver")}
                </option>
              </select>
              <input
                type="number"
                min={0}
                step="0.01"
                disabled={discMode === "FULL_WAIVER"}
                value={discMode === "FULL_WAIVER" ? 100 : discValue}
                onChange={(e) => setDiscValue(Number(e.target.value))}
                placeholder={t("discounts.valuePlaceholder")}
                className={`${CONTROL_CLASS} tabular-nums`}
              />
              <select
                value={discCurrency}
                onChange={(e) =>
                  setDiscCurrency(e.target.value as CurrencyCode)
                }
                className={CONTROL_CLASS}
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                value={discMaxRedemptions}
                onChange={(e) => setDiscMaxRedemptions(e.target.value)}
                placeholder={t("discounts.maxRedemptionsPlaceholder")}
                className={`${CONTROL_CLASS} tabular-nums`}
              />
              <input
                type="date"
                value={discValidUntil}
                onChange={(e) => setDiscValidUntil(e.target.value)}
                className={CONTROL_CLASS}
              />
              <input
                type="text"
                value={discFamilyLabel}
                onChange={(e) => setDiscFamilyLabel(e.target.value)}
                placeholder={t("discounts.familyGroupPlaceholder")}
                className={`${CONTROL_CLASS} sm:col-span-2`}
              />
              <input
                type="text"
                value={discDescription}
                onChange={(e) => setDiscDescription(e.target.value)}
                placeholder={t("discounts.descriptionPlaceholder")}
                className={`${CONTROL_CLASS} sm:col-span-2`}
              />
            </div>

            <button
              type="submit"
              disabled={isPending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              {t("discounts.submitButton")}
            </button>
          </form>

          <div className="space-y-3 rounded-xl border border-border bg-card p-5 shadow-2xs lg:col-span-7">
            <h2 className="text-sm font-semibold text-foreground">
              {t("discounts.listTitle", { count: data.discountCodes.length })}
            </h2>
            {data.discountCodes.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                {t("discounts.empty")}
              </p>
            ) : (
              <div className="divide-y divide-border/70">
                {data.discountCodes.map((code) => (
                  <div
                    key={code.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-foreground">
                        <span className="rounded bg-primary/10 px-1.5 py-0.5 font-mono text-[11px] text-primary">
                          {code.code}
                        </span>{" "}
                        {code.name}
                      </p>
                      <p className="mt-0.5 text-muted-foreground">
                        {t(`adjustmentTypes.${code.adjustment_type}`)}
                        {code.family_group_label
                          ? ` · ${code.family_group_label}`
                          : ""}
                        {code.description ? ` · ${code.description}` : ""}
                      </p>
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                        {code.discount_mode === "FULL_WAIVER"
                          ? t("discounts.fullWaiverBadge")
                          : code.discount_mode === "PERCENTAGE"
                            ? `-${code.discount_value}%`
                            : `-${code.discount_value} ${code.currency}`}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {t("discounts.redemptionsCount", {
                          used: code.redemption_count,
                          max: code.max_redemptions ?? "∞",
                        })}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
