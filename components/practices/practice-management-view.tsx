"use client"

/**
 * @file practice-management-view.tsx
 * @description Unified shadcn/ui management workspace for:
 * 1) Clinical Practices / Clinics & Linked Specialist Practitioners (Sky theme accent)
 * 2) Practice Inventory (Orthodontic, Dental, PPE, Software/Scanner fees),
 *    dynamic suggested pricing based on supplier costs & stock levels, inline cost/price
 *    editor dialog, stock movement dialog (restock/adjustment/waste/return), and
 *    recent stock movements audit table (Emerald theme accent)
 * 3) Discounts, Courtesy Vouchers, Pro-Bono Donations, and Referral/Family/Friends
 *    codes (Violet theme accent)
 */

import React, { useMemo, useState, useTransition } from "react"
import { useLocale, useTranslations } from "next-intl"
import {
  AlertTriangle,
  ArrowDownUp,
  Building2,
  Cpu,
  Gift,
  History,
  Package,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Tag,
  UserPlus,
  Wallet,
} from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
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
  InventoryMovementType,
  PracticeInventoryItem,
  PracticeRole,
} from "@/lib/types/practice"

type WorkspaceTab = "practices" | "inventory" | "discounts"

const SPECIALTY_FOCUSES = [
  "ODONTOLOGY",
  "MULTIDISCIPLINARY",
  "PSYCHOLOGY",
  "GENERAL_MEDICINE",
] as const

const PRACTICE_ROLES: PracticeRole[] = [
  "SPECIALIST",
  "OWNER",
  "DIRECTOR",
  "ASSOCIATE",
  "ASSISTANT",
]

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

const MANUAL_MOVEMENT_TYPES: InventoryMovementType[] = [
  "PURCHASE_RECEIPT",
  "ADJUSTMENT",
  "WASTE_EXPIRED",
  "RETURN",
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

interface PracticeManagementViewProps {
  initialData: PracticeWorkspacePayload
}

function getMovementBadgeClass(type: InventoryMovementType): string {
  switch (type) {
    case "PURCHASE_RECEIPT":
    case "RETURN":
    case "SESSION_REVERSAL":
      return "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
    case "SESSION_CONSUMPTION":
      return "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300"
    case "WASTE_EXPIRED":
      return "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
    default:
      return "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
  }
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

  const dateTimeFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale === "es" ? "es-AR" : "en-US", {
        dateStyle: "short",
        timeStyle: "short",
      }),
    [locale]
  )

  const visiblePracticeFocuses = useMemo(
    () =>
      data.allowedPracticeFocuses && data.allowedPracticeFocuses.length > 0
        ? data.allowedPracticeFocuses
        : [...SPECIALTY_FOCUSES],
    [data.allowedPracticeFocuses]
  )

  const visibleCategories = useMemo<InventoryCategory[]>(
    () =>
      data.allowedCategories && data.allowedCategories.length > 0
        ? data.allowedCategories
        : CATEGORIES,
    [data.allowedCategories]
  )

  // Practice form state
  const [practiceName, setPracticeName] = useState("")
  const [practiceCode, setPracticeCode] = useState("")
  const [practiceTaxId, setPracticeTaxId] = useState("")
  const [practiceCity, setPracticeCity] = useState("")
  const [practiceCountry, setPracticeCountry] = useState("AR")
  const [practiceSpecialty, setPracticeSpecialty] = useState<string>(
    initialData.defaultPracticeFocus ?? "ODONTOLOGY"
  )
  const [practiceCurrency, setPracticeCurrency] = useState<CurrencyCode>("USD")
  const [practiceOverhead, setPracticeOverhead] = useState<number>(6)

  // Link practitioner form state
  const [linkPractitionerId, setLinkPractitionerId] = useState(
    initialData.availablePractitioners[0]?.id ?? ""
  )
  const [linkRole, setLinkRole] = useState<PracticeRole>("SPECIALIST")
  const [linkChair, setLinkChair] = useState("")
  const [linkSharePct, setLinkSharePct] = useState<number>(100)

  // Inventory filter + new item form
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL")
  const [invSearch, setInvSearch] = useState("")
  const [invSku, setInvSku] = useState("")
  const [invNameEn, setInvNameEn] = useState("")
  const [invNameEs, setInvNameEs] = useState("")
  const [invCategory, setInvCategory] = useState<InventoryCategory>(
    initialData.defaultCategory ?? "ORTHODONTICS"
  )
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

  // Edit Cost / Price Dialog state
  const [editingItem, setEditingItem] = useState<PracticeInventoryItem | null>(
    null
  )
  const [editSupplier, setEditSupplier] = useState("")
  const [editUnitCost, setEditUnitCost] = useState<number>(0)
  const [editMarkupPct, setEditMarkupPct] = useState<number>(35)
  const [editMinStock, setEditMinStock] = useState<number>(5)
  const [editLowStockMult, setEditLowStockMult] = useState<number>(1)
  const [editMonthlyLicense, setEditMonthlyLicense] = useState<string>("")
  const [editMonthlyUses, setEditMonthlyUses] = useState<string>("")
  const [editPriceReason, setEditPriceReason] = useState("")

  // Stock Movement Dialog state
  const [movementItem, setMovementItem] =
    useState<PracticeInventoryItem | null>(null)
  const [movementType, setMovementType] =
    useState<InventoryMovementType>("PURCHASE_RECEIPT")
  const [movementQty, setMovementQty] = useState<number>(10)
  const [movementUnitCost, setMovementUnitCost] = useState<string>("")
  const [movementNotes, setMovementNotes] = useState("")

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

  const editSuggestedPreview = useMemo(() => {
    if (!editingItem) return null
    return calculateSuggestedInventoryPrice({
      itemType: editingItem.item_type,
      unitCost: editUnitCost,
      markupPct: editMarkupPct,
      stockQuantity: editingItem.stock_quantity,
      minStockThreshold: editMinStock,
      trackInventory: editingItem.track_inventory,
      lowStockPriceMultiplier: editLowStockMult,
      monthlyLicenseCost: editMonthlyLicense
        ? Number(editMonthlyLicense)
        : null,
      estimatedMonthlyUses: editMonthlyUses ? Number(editMonthlyUses) : null,
    })
  }, [
    editingItem,
    editUnitCost,
    editMarkupPct,
    editMinStock,
    editLowStockMult,
    editMonthlyLicense,
    editMonthlyUses,
  ])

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

  const inventoryStats = useMemo(() => {
    let lowStock = 0
    let softwareCount = 0
    let totalCostValue = 0
    for (const item of data.inventoryItems) {
      if (
        item.track_inventory &&
        item.stock_quantity <= item.min_stock_threshold
      ) {
        lowStock += 1
      }
      if (!item.track_inventory || item.category === "SOFTWARE_DIGITAL") {
        softwareCount += 1
      }
      if (item.track_inventory) {
        totalCostValue += item.stock_quantity * item.unit_cost
      }
    }
    return {
      totalItems: data.inventoryItems.length,
      lowStock,
      softwareCount,
      totalCostValue: Number(totalCostValue.toFixed(2)),
    }
  }, [data.inventoryItems])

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

  const openEditDialog = (item: PracticeInventoryItem) => {
    setEditingItem(item)
    setEditSupplier(item.supplier_name ?? "")
    setEditUnitCost(item.unit_cost)
    setEditMarkupPct(item.markup_pct)
    setEditMinStock(item.min_stock_threshold)
    setEditLowStockMult(item.low_stock_price_multiplier || 1)
    setEditMonthlyLicense(
      item.monthly_license_cost !== null &&
        item.monthly_license_cost !== undefined
        ? String(item.monthly_license_cost)
        : ""
    )
    setEditMonthlyUses(
      item.estimated_monthly_uses !== null &&
        item.estimated_monthly_uses !== undefined
        ? String(item.estimated_monthly_uses)
        : ""
    )
    setEditPriceReason("")
  }

  const openMovementDialog = (item: PracticeInventoryItem) => {
    setMovementItem(item)
    setMovementType("PURCHASE_RECEIPT")
    setMovementQty(Math.max(1, item.reorder_quantity || 10))
    setMovementUnitCost(String(item.unit_cost))
    setMovementNotes("")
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
          invCategory === "ORTHODONTICS"
            ? "ORTHODONTICS"
            : (data.defaultSpecialtyScope ?? "DENTISTRY"),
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

  const handleConfirmEditItem = (e: React.FormEvent) => {
    e.preventDefault()
    if (!activePractice || !editingItem) return
    setFeedback(null)
    startTransition(async () => {
      const res = await upsertPracticeInventoryItemAction({
        id: editingItem.id,
        practiceId: activePractice.id,
        sku: editingItem.sku,
        nameEn: editingItem.name_en,
        nameEs: editingItem.name_es,
        category: editingItem.category,
        itemType: editingItem.item_type,
        specialtyScope: editingItem.specialty_scope,
        unitOfMeasure: editingItem.unit_of_measure,
        supplierName: editSupplier.trim() || null,
        supplierSku: editingItem.supplier_sku ?? null,
        currency: editingItem.currency,
        unitCost: editUnitCost,
        markupPct: editMarkupPct,
        stockQuantity: editingItem.stock_quantity,
        minStockThreshold: editMinStock,
        reorderQuantity: editingItem.reorder_quantity,
        trackInventory: editingItem.track_inventory,
        lowStockPriceMultiplier: editLowStockMult,
        monthlyLicenseCost: editMonthlyLicense
          ? Number(editMonthlyLicense)
          : null,
        estimatedMonthlyUses: editMonthlyUses ? Number(editMonthlyUses) : null,
        notes: editingItem.notes ?? null,
        priceChangeReason:
          editPriceReason.trim() || t("editPriceDialog.defaultReason"),
      })
      if (!res.success) {
        setFeedback({ type: "err", msg: res.error ?? t("feedback.saveError") })
        return
      }
      setEditingItem(null)
      setFeedback({ type: "ok", msg: t("feedback.priceUpdated") })
      refreshWorkspace(activePractice.id)
    })
  }

  const handleConfirmStockMovement = (e: React.FormEvent) => {
    e.preventDefault()
    if (!activePractice || !movementItem || movementQty === 0) return
    setFeedback(null)
    startTransition(async () => {
      const res = await recordInventoryMovementAction({
        practiceId: activePractice.id,
        inventoryItemId: movementItem.id,
        movementType,
        quantityDelta: movementQty,
        unitCostSnapshot: movementUnitCost
          ? Number(movementUnitCost)
          : undefined,
        notes:
          movementNotes.trim() ||
          t(`movementTypes.${movementType}`),
      })
      if (!res.success) {
        setFeedback({ type: "err", msg: res.error ?? t("feedback.saveError") })
        return
      }
      setMovementItem(null)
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
          discType === "DONATION_PRO_BONO" &&
          discMode === "PERCENTAGE" &&
          discValue === 100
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
        <Alert className="border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>{t("migrationNoticeTitle")}</AlertTitle>
          <AlertDescription className="font-mono text-xs">
            pnpm db:migrate
            lib/supabase/migrations/20261125_practices_inventory_software_and_discounts.sql
          </AlertDescription>
        </Alert>
      )}

      {feedback && (
        <Alert
          role="status"
          className={
            feedback.type === "ok"
              ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
              : "border-destructive/40 bg-destructive/10 text-destructive"
          }
        >
          <AlertDescription className="text-xs font-medium">
            {feedback.msg}
          </AlertDescription>
        </Alert>
      )}

      <Tabs
        value={activeTab}
        onValueChange={(val) => setActiveTab(val as WorkspaceTab)}
        className="space-y-5"
      >
        {/* Soft Color-Coded Navigation Bar + Active Practice Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3 shadow-2xs">
          <TabsList className="h-auto flex-wrap gap-1.5 bg-muted/50 p-1">
            <TabsTrigger
              value="practices"
              className="gap-1.5 rounded-lg border border-transparent px-3 py-1.5 text-xs font-medium transition-all data-[state=active]:border-sky-500/30 data-[state=active]:bg-sky-500/12 data-[state=active]:text-sky-700 data-[state=active]:shadow-2xs dark:data-[state=active]:text-sky-300"
            >
              <Building2 className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
              <span>{t("tabs.practices")}</span>
            </TabsTrigger>
            <TabsTrigger
              value="inventory"
              className="gap-1.5 rounded-lg border border-transparent px-3 py-1.5 text-xs font-medium transition-all data-[state=active]:border-emerald-500/30 data-[state=active]:bg-emerald-500/12 data-[state=active]:text-emerald-700 data-[state=active]:shadow-2xs dark:data-[state=active]:text-emerald-300"
            >
              <Package className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>
                {t("tabs.inventory", { count: data.inventoryItems.length })}
              </span>
            </TabsTrigger>
            <TabsTrigger
              value="discounts"
              className="gap-1.5 rounded-lg border border-transparent px-3 py-1.5 text-xs font-medium transition-all data-[state=active]:border-violet-500/30 data-[state=active]:bg-violet-500/12 data-[state=active]:text-violet-700 data-[state=active]:shadow-2xs dark:data-[state=active]:text-violet-300"
            >
              <Gift className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
              <span>
                {t("tabs.discounts", { count: data.discountCodes.length })}
              </span>
            </TabsTrigger>
          </TabsList>

          <div className="flex flex-wrap items-center gap-2">
            {data.practices.length > 0 && (
              <Select
                value={activePractice?.id ?? ""}
                onValueChange={(val) => refreshWorkspace(val)}
              >
                <SelectTrigger
                  aria-label={t("activePracticeLabel")}
                  className="h-8 min-w-50 bg-background text-xs"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  <SelectGroup>
                    {data.practices.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.code} · {p.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            )}
            {inventoryStats.lowStock > 0 && (
              <Badge
                variant="outline"
                className="gap-1 border-amber-500/35 bg-amber-500/10 text-[11px] font-semibold text-amber-700 dark:text-amber-300"
              >
                <AlertTriangle className="h-3 w-3" />
                {t("inventory.lowStockBadge", {
                  count: inventoryStats.lowStock,
                })}
              </Badge>
            )}
          </div>
        </div>

        {/* TAB 1: PRACTICES & SPECIALISTS (Soft Sky Accent) */}
        <TabsContent value="practices" className="mt-0 space-y-5">
          <div className="grid gap-5 lg:grid-cols-2">
            <Card className="border-t-2 border-t-sky-500/70 shadow-2xs">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Building2 className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                  {t("practiceForm.title")}
                </CardTitle>
                <CardDescription className="text-xs">
                  {t("practiceForm.description")}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCreatePractice} className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label className="text-[11px] text-muted-foreground">
                        {t("practiceForm.nameLabel")}
                      </Label>
                      <Input
                        required
                        value={practiceName}
                        onChange={(e) => setPracticeName(e.target.value)}
                        placeholder={t("practiceForm.namePlaceholder")}
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] text-muted-foreground">
                        {t("practiceForm.codeLabel")}
                      </Label>
                      <Input
                        value={practiceCode}
                        onChange={(e) => setPracticeCode(e.target.value)}
                        placeholder={t("practiceForm.codePlaceholder")}
                        className="h-9 font-mono text-xs uppercase"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] text-muted-foreground">
                        {t("practiceForm.taxIdLabel")}
                      </Label>
                      <Input
                        value={practiceTaxId}
                        onChange={(e) => setPracticeTaxId(e.target.value)}
                        placeholder={t("practiceForm.taxIdPlaceholder")}
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] text-muted-foreground">
                        {t("practiceForm.cityLabel")}
                      </Label>
                      <Input
                        value={practiceCity}
                        onChange={(e) => setPracticeCity(e.target.value)}
                        placeholder={t("practiceForm.cityPlaceholder")}
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] text-muted-foreground">
                        {t("practiceForm.specialtyLabel")}
                      </Label>
                      <Select
                        value={practiceSpecialty}
                        onValueChange={setPracticeSpecialty}
                      >
                        <SelectTrigger className="h-9 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent position="popper">
                          <SelectGroup>
                            {visiblePracticeFocuses.map((sp) => (
                              <SelectItem key={sp} value={sp}>
                                {t(`specialtyFocus.${sp}`)}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div className="space-y-1">
                        <Label className="text-[11px] text-muted-foreground">
                          {t("practiceForm.countryLabel")}
                        </Label>
                        <Input
                          maxLength={2}
                          value={practiceCountry}
                          onChange={(e) =>
                            setPracticeCountry(e.target.value.toUpperCase())
                          }
                          className="h-9 text-center font-mono text-xs uppercase"
                        />
                      </div>
                      <div className="col-span-2 space-y-1">
                        <Label className="text-[11px] text-muted-foreground">
                          {t("practiceForm.currencyLabel")}
                        </Label>
                        <Select
                          value={practiceCurrency}
                          onValueChange={(v) =>
                            setPracticeCurrency(v as CurrencyCode)
                          }
                        >
                          <SelectTrigger className="h-9 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent position="popper">
                            <SelectGroup>
                              {CURRENCIES.map((c) => (
                                <SelectItem key={c} value={c}>
                                  {c}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <Label className="text-[11px] text-muted-foreground">
                        {t("practiceForm.overheadLabel")}
                      </Label>
                      <Input
                        type="number"
                        min={0}
                        step="0.01"
                        value={practiceOverhead}
                        onChange={(e) =>
                          setPracticeOverhead(Number(e.target.value))
                        }
                        className="h-9 text-xs tabular-nums"
                      />
                    </div>
                  </div>
                  <Button
                    type="submit"
                    disabled={isPending}
                    size="sm"
                    className="gap-1.5 text-xs"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {t("practiceForm.submitButton")}
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card className="border-t-2 border-t-sky-500/70 shadow-2xs">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <UserPlus className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                  {t("practitionersPanel.title")}
                </CardTitle>
                <CardDescription className="text-xs">
                  {t("practitionersPanel.description")}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {activePractice ? (
                  <>
                    <div className="rounded-lg border border-sky-500/20 bg-sky-500/5 p-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold text-foreground">
                          {activePractice.name}
                        </p>
                        <Badge
                          variant="outline"
                          className="border-sky-500/30 font-mono text-[10px]"
                        >
                          {activePractice.code}
                        </Badge>
                      </div>
                      <p className="mt-1 text-muted-foreground">
                        {activePractice.city || activePractice.country_code} ·{" "}
                        {activePractice.default_currency} ·{" "}
                        {t("practiceForm.overheadLabel")}:{" "}
                        {activePractice.default_session_overhead_cost.toFixed(
                          2
                        )}
                      </p>
                    </div>

                    <form
                      onSubmit={handleLinkPractitioner}
                      className="grid gap-2 sm:grid-cols-12"
                    >
                      <div className="sm:col-span-5">
                        <Select
                          value={linkPractitionerId}
                          onValueChange={setLinkPractitionerId}
                        >
                          <SelectTrigger className="h-9 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent position="popper">
                            <SelectGroup>
                              {data.availablePractitioners.map((p) => (
                                <SelectItem key={p.id} value={p.id}>
                                  {p.full_name} ({p.role})
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="sm:col-span-3">
                        <Select
                          value={linkRole}
                          onValueChange={(v) => setLinkRole(v as PracticeRole)}
                        >
                          <SelectTrigger className="h-9 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent position="popper">
                            <SelectGroup>
                              {PRACTICE_ROLES.map((r) => (
                                <SelectItem key={r} value={r}>
                                  {t(`practiceRoles.${r}`)}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </div>
                      <Input
                        value={linkChair}
                        onChange={(e) => setLinkChair(e.target.value)}
                        placeholder={t("practitionersPanel.chairPlaceholder")}
                        className="h-9 text-xs sm:col-span-2"
                      />
                      <Button
                        type="submit"
                        disabled={isPending || !linkPractitionerId}
                        size="sm"
                        className="h-9 gap-1 text-xs sm:col-span-2"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        {t("practitionersPanel.linkButton")}
                      </Button>
                    </form>

                    <div className="rounded-lg border border-border/70">
                      <Table className="text-xs">
                        <TableHeader>
                          <TableRow className="bg-muted/35">
                            <TableHead className="text-[11px]">
                              {t("practitionersPanel.colSpecialist")}
                            </TableHead>
                            <TableHead className="text-[11px]">
                              {t("practitionersPanel.colRole")}
                            </TableHead>
                            <TableHead className="text-right text-[11px]">
                              {t("practitionersPanel.colShare")}
                            </TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {(activePractice.practitioners ?? []).map(
                            (member) => (
                              <TableRow key={member.id}>
                                <TableCell>
                                  <p className="font-medium text-foreground">
                                    {member.practitioner_name ||
                                      member.practitioner_id}
                                  </p>
                                  <p className="text-[11px] text-muted-foreground">
                                    {member.default_chair_label ||
                                      member.practitioner_specialty ||
                                      "—"}
                                  </p>
                                </TableCell>
                                <TableCell>
                                  <Badge
                                    variant="secondary"
                                    className="text-[10px]"
                                  >
                                    {t(
                                      `practiceRoles.${member.role_in_practice}`
                                    )}
                                  </Badge>
                                </TableCell>
                                <TableCell className="text-right font-mono tabular-nums">
                                  {member.revenue_share_pct}%
                                </TableCell>
                              </TableRow>
                            )
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </>
                ) : (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    {t("practitionersPanel.empty")}
                  </p>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* TAB 2: INVENTORY, CONSUMABLES & SOFTWARE FEES (Soft Emerald Accent) */}
        <TabsContent value="inventory" className="mt-0 space-y-5">
          {/* KPI Summary Strip */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="border-emerald-500/20 bg-emerald-500/3 shadow-2xs">
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="text-[11px] font-medium text-muted-foreground">
                    {t("inventory.kpiTotalItems")}
                  </p>
                  <p className="mt-1 text-xl font-bold tabular-nums">
                    {inventoryStats.totalItems}
                  </p>
                </div>
                <Package className="h-5 w-5 text-emerald-600/80 dark:text-emerald-400" />
              </CardContent>
            </Card>
            <Card className="border-amber-500/25 bg-amber-500/4 shadow-2xs">
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="text-[11px] font-medium text-muted-foreground">
                    {t("inventory.kpiLowStock")}
                  </p>
                  <p className="mt-1 text-xl font-bold text-amber-700 tabular-nums dark:text-amber-300">
                    {inventoryStats.lowStock}
                  </p>
                </div>
                <AlertTriangle className="h-5 w-5 text-amber-600/80 dark:text-amber-400" />
              </CardContent>
            </Card>
            <Card className="border-sky-500/20 bg-sky-500/3 shadow-2xs">
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="text-[11px] font-medium text-muted-foreground">
                    {t("inventory.kpiSoftwareItems")}
                  </p>
                  <p className="mt-1 text-xl font-bold tabular-nums">
                    {inventoryStats.softwareCount}
                  </p>
                </div>
                <Cpu className="h-5 w-5 text-sky-600/80 dark:text-sky-400" />
              </CardContent>
            </Card>
            <Card className="border-emerald-500/20 bg-emerald-500/3 shadow-2xs">
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="text-[11px] font-medium text-muted-foreground">
                    {t("inventory.kpiStockValue")}
                  </p>
                  <p className="mt-1 text-xl font-bold tabular-nums">
                    {inventoryStats.totalCostValue.toFixed(2)}{" "}
                    <span className="text-xs font-normal text-muted-foreground">
                      {activePractice?.default_currency ?? "USD"}
                    </span>
                  </p>
                </div>
                <Wallet className="h-5 w-5 text-emerald-600/80 dark:text-emerald-400" />
              </CardContent>
            </Card>
          </div>

          {/* Search, Filter & Seed Catalog Toolbar */}
          <Card className="border-t-2 border-t-emerald-500/70 shadow-2xs">
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    type="search"
                    value={invSearch}
                    onChange={(e) => setInvSearch(e.target.value)}
                    placeholder={t("inventory.searchPlaceholder")}
                    className="h-9 w-60 pl-8 text-xs"
                  />
                </div>
                <Select
                  value={categoryFilter}
                  onValueChange={setCategoryFilter}
                >
                  <SelectTrigger className="h-9 w-52 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    <SelectGroup>
                      <SelectItem value="ALL">
                        {t("inventory.allCategories")}
                      </SelectItem>
                      {visibleCategories.map((cat) => (
                        <SelectItem key={cat} value={cat}>
                          {t(`categories.${cat}`)}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>

              {activePractice && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isPending}
                  onClick={handleCloneCatalog}
                  className="gap-1.5 border-emerald-500/40 bg-emerald-500/10 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {t("inventory.seedCatalogButton", {
                    count: data.templateCatalogCount,
                  })}
                </Button>
              )}
            </CardContent>
          </Card>

          {/* Add New Material / Consumable / Software Item Card */}
          {activePractice && (
            <Card className="shadow-2xs">
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
                <CardTitle className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  {t("inventory.formTitle")}
                </CardTitle>
                <Badge
                  variant="outline"
                  className="border-emerald-500/35 bg-emerald-500/10 text-xs font-semibold text-emerald-700 tabular-nums dark:text-emerald-300"
                >
                  {t("inventory.suggestedPricePreview", {
                    price: suggestedPricePreview.suggestedUnitPrice.toFixed(2),
                    currency: invCurrency,
                  })}
                </Badge>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={handleSaveInventoryItem}
                  className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6"
                >
                  <Input
                    required
                    value={invSku}
                    onChange={(e) => setInvSku(e.target.value)}
                    placeholder={t("inventory.skuPlaceholder")}
                    className="h-9 font-mono text-xs uppercase"
                  />
                  <Input
                    required
                    value={invNameEn}
                    onChange={(e) => setInvNameEn(e.target.value)}
                    placeholder={t("inventory.nameEnPlaceholder")}
                    className="h-9 text-xs lg:col-span-2"
                  />
                  <Input
                    value={invNameEs}
                    onChange={(e) => setInvNameEs(e.target.value)}
                    placeholder={t("inventory.nameEsPlaceholder")}
                    className="h-9 text-xs lg:col-span-2"
                  />
                  <Select
                    value={invCategory}
                    onValueChange={(v) =>
                      setInvCategory(v as InventoryCategory)
                    }
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      <SelectGroup>
                        {visibleCategories.map((c) => (
                          <SelectItem key={c} value={c}>
                            {t(`categories.${c}`)}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>

                  <Select
                    value={invItemType}
                    onValueChange={(v) => {
                      const nextType = v as InventoryItemType
                      setInvItemType(nextType)
                      if (
                        nextType === "SOFTWARE_FEE" ||
                        nextType === "SESSION_OVERHEAD"
                      ) {
                        setInvTrackStock(false)
                      }
                    }}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      <SelectGroup>
                        {ITEM_TYPES.map((tp) => (
                          <SelectItem key={tp} value={tp}>
                            {t(`itemTypes.${tp}`)}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                  <Input
                    value={invSupplier}
                    onChange={(e) => setInvSupplier(e.target.value)}
                    placeholder={t("inventory.supplierPlaceholder")}
                    className="h-9 text-xs"
                  />
                  <div className="space-y-1">
                    <Label className="text-[10px] text-muted-foreground">
                      {t("inventory.unitCostLabel")}
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      step="0.01"
                      value={invUnitCost}
                      onChange={(e) => setInvUnitCost(Number(e.target.value))}
                      className="h-9 text-xs tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[10px] text-muted-foreground">
                      {t("inventory.markupLabel")}
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      step="1"
                      value={invMarkupPct}
                      onChange={(e) => setInvMarkupPct(Number(e.target.value))}
                      className="h-9 text-xs tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[10px] text-muted-foreground">
                      {t("inventory.stockQtyLabel")}
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      disabled={!invTrackStock}
                      value={invStockQty}
                      onChange={(e) => setInvStockQty(Number(e.target.value))}
                      className="h-9 text-xs tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[10px] text-muted-foreground">
                      {t("inventory.minStockLabel")}
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      disabled={!invTrackStock}
                      value={invMinThreshold}
                      onChange={(e) =>
                        setInvMinThreshold(Number(e.target.value))
                      }
                      className="h-9 text-xs tabular-nums"
                    />
                  </div>

                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    value={invMonthlyLicense}
                    onChange={(e) => setInvMonthlyLicense(e.target.value)}
                    placeholder={t("inventory.monthlyLicensePlaceholder")}
                    className="h-9 text-xs tabular-nums lg:col-span-2"
                  />
                  <Input
                    type="number"
                    min={1}
                    value={invMonthlyUses}
                    onChange={(e) => setInvMonthlyUses(e.target.value)}
                    placeholder={t("inventory.monthlyUsesPlaceholder")}
                    className="h-9 text-xs tabular-nums"
                  />
                  <Input
                    value={invUnitMeasure}
                    onChange={(e) => setInvUnitMeasure(e.target.value)}
                    placeholder={t("inventory.unitMeasurePlaceholder")}
                    className="h-9 text-xs uppercase"
                  />
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="inv-track-stock"
                      checked={invTrackStock}
                      onCheckedChange={(checked) =>
                        setInvTrackStock(Boolean(checked))
                      }
                    />
                    <Label
                      htmlFor="inv-track-stock"
                      className="cursor-pointer text-xs font-normal"
                    >
                      {t("inventory.trackStockLabel")}
                    </Label>
                  </div>
                  <Button
                    type="submit"
                    disabled={isPending}
                    size="sm"
                    className="h-9 gap-1.5 text-xs"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {t("inventory.saveItemButton")}
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          {/* Inventory Catalog Table */}
          <Card className="overflow-hidden shadow-2xs">
            <Table className="text-xs">
              <TableHeader>
                <TableRow className="bg-emerald-500/6 hover:bg-emerald-500/6">
                  <TableHead className="text-[11px] font-semibold uppercase">
                    {t("inventory.colSkuItem")}
                  </TableHead>
                  <TableHead className="text-[11px] font-semibold uppercase">
                    {t("inventory.colCategory")}
                  </TableHead>
                  <TableHead className="text-[11px] font-semibold uppercase">
                    {t("inventory.colSupplier")}
                  </TableHead>
                  <TableHead className="text-right text-[11px] font-semibold uppercase">
                    {t("inventory.colCost")}
                  </TableHead>
                  <TableHead className="text-right text-[11px] font-semibold uppercase">
                    {t("inventory.colSuggestedPrice")}
                  </TableHead>
                  <TableHead className="text-right text-[11px] font-semibold uppercase">
                    {t("inventory.colStock")}
                  </TableHead>
                  {activePractice && (
                    <TableHead className="text-right text-[11px] font-semibold uppercase">
                      {t("inventory.colActions")}
                    </TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredInventory.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={activePractice ? 7 : 6}
                      className="py-8 text-center text-xs text-muted-foreground"
                    >
                      {t("inventory.emptyFiltered")}
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredInventory.map((item) => {
                    const isLow =
                      item.track_inventory &&
                      item.stock_quantity <= item.min_stock_threshold
                    const isOut =
                      item.track_inventory && item.stock_quantity <= 0
                    return (
                      <TableRow key={item.id}>
                        <TableCell>
                          <p className="font-semibold text-foreground">
                            <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                              {item.sku}
                            </span>{" "}
                            · {locale === "es" ? item.name_es : item.name_en}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {t(`itemTypes.${item.item_type}`)} ·{" "}
                            {item.unit_of_measure}
                            {item.monthly_license_cost
                              ? ` · ${t("inventory.monthlyCostTag", {
                                  amount: item.monthly_license_cost.toFixed(2),
                                  currency: item.currency,
                                })}`
                              : ""}
                          </p>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className="text-[10px] font-normal"
                          >
                            {t(`categories.${item.category}`)}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {item.supplier_name || "—"}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {item.unit_cost.toFixed(2)} {item.currency}
                        </TableCell>
                        <TableCell className="text-right font-semibold text-foreground tabular-nums">
                          {item.suggested_unit_price.toFixed(2)} {item.currency}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {item.track_inventory ? (
                            <Badge
                              variant="outline"
                              className={
                                isOut
                                  ? "border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300"
                                  : isLow
                                    ? "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                    : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                              }
                            >
                              {t("inventory.stockFraction", {
                                qty: item.stock_quantity,
                                min: item.min_stock_threshold,
                              })}
                            </Badge>
                          ) : (
                            <Badge
                              variant="secondary"
                              className="text-[10px] font-normal"
                            >
                              {t("inventory.digitalNoStock")}
                            </Badge>
                          )}
                        </TableCell>
                        {activePractice && (
                          <TableCell className="text-right">
                            {item.practice_id ? (
                              <div className="inline-flex items-center gap-1.5">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={isPending}
                                  onClick={() => openEditDialog(item)}
                                  className="h-7 gap-1 px-2 text-[11px]"
                                >
                                  <Pencil className="h-3 w-3" />
                                  {t("inventory.editPriceButton")}
                                </Button>
                                {item.track_inventory && (
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={isPending}
                                    onClick={() => openMovementDialog(item)}
                                    className="h-7 gap-1 border-emerald-500/35 px-2 text-[11px] text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-300"
                                  >
                                    <ArrowDownUp className="h-3 w-3" />
                                    {t("inventory.moveStockButton")}
                                  </Button>
                                )}
                              </div>
                            ) : (
                              <Badge
                                variant="outline"
                                className="text-[10px] text-muted-foreground"
                              >
                                {t("inventory.templateBadge")}
                              </Badge>
                            )}
                          </TableCell>
                        )}
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </Card>

          {/* Recent Stock Movements Audit Table */}
          <Card className="shadow-2xs">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm">
                <History className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                {t("movements.title", { count: data.recentMovements.length })}
              </CardTitle>
              <CardDescription className="text-xs">
                {t("movements.description")}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {data.recentMovements.length === 0 ? (
                <p className="px-5 pb-5 text-xs text-muted-foreground">
                  {t("movements.empty")}
                </p>
              ) : (
                <Table className="text-xs">
                  <TableHeader>
                    <TableRow className="bg-muted/35">
                      <TableHead className="text-[11px]">
                        {t("movements.colDate")}
                      </TableHead>
                      <TableHead className="text-[11px]">
                        {t("movements.colItem")}
                      </TableHead>
                      <TableHead className="text-[11px]">
                        {t("movements.colType")}
                      </TableHead>
                      <TableHead className="text-right text-[11px]">
                        {t("movements.colDelta")}
                      </TableHead>
                      <TableHead className="text-right text-[11px]">
                        {t("movements.colUnitCost")}
                      </TableHead>
                      <TableHead className="text-[11px]">
                        {t("movements.colNotes")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.recentMovements.map((mov) => {
                      const parsed = Date.parse(mov.created_at)
                      const formatted = Number.isNaN(parsed)
                        ? mov.created_at
                        : dateTimeFormatter.format(new Date(parsed))
                      const deltaPrefix = mov.quantity_delta > 0 ? "+" : ""
                      return (
                        <TableRow key={mov.id}>
                          <TableCell className="whitespace-nowrap text-muted-foreground tabular-nums">
                            {formatted}
                          </TableCell>
                          <TableCell className="font-medium text-foreground">
                            {mov.item_sku ? (
                              <span className="mr-1 font-mono text-[11px] text-primary">
                                {mov.item_sku}
                              </span>
                            ) : null}
                            {mov.item_name || mov.inventory_item_id}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className={`text-[10px] ${getMovementBadgeClass(mov.movement_type)}`}
                            >
                              {t(`movementTypes.${mov.movement_type}`)}
                            </Badge>
                          </TableCell>
                          <TableCell
                            className={`text-right font-mono font-semibold tabular-nums ${
                              mov.quantity_delta >= 0
                                ? "text-emerald-700 dark:text-emerald-400"
                                : "text-rose-700 dark:text-rose-400"
                            }`}
                          >
                            {deltaPrefix}
                            {mov.quantity_delta}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {mov.unit_cost_snapshot.toFixed(2)}
                          </TableCell>
                          <TableCell className="max-w-55 truncate text-muted-foreground">
                            {mov.notes || mov.reference_type || "—"}
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: DISCOUNTS, VOUCHERS, DONATIONS & REFERRALS (Soft Violet Accent) */}
        <TabsContent value="discounts" className="mt-0 space-y-5">
          <div className="grid gap-5 lg:grid-cols-12">
            <Card className="border-t-2 border-t-violet-500/70 shadow-2xs lg:col-span-5">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Tag className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                  {t("discounts.formTitle")}
                </CardTitle>
                <CardDescription className="text-xs">
                  {t("discounts.formDescription")}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCreateDiscountCode} className="space-y-3">
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <Input
                      required
                      value={discCode}
                      onChange={(e) =>
                        setDiscCode(e.target.value.toUpperCase())
                      }
                      placeholder={t("discounts.codePlaceholder")}
                      className="h-9 font-mono text-xs uppercase"
                    />
                    <Input
                      required
                      value={discName}
                      onChange={(e) => setDiscName(e.target.value)}
                      placeholder={t("discounts.namePlaceholder")}
                      className="h-9 text-xs"
                    />
                    <Select
                      value={discType}
                      onValueChange={(v) => {
                        const next = v as BillingAdjustmentType
                        setDiscType(next)
                        if (next === "DONATION_PRO_BONO") {
                          setDiscMode("FULL_WAIVER")
                          setDiscValue(100)
                        }
                      }}
                    >
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent position="popper">
                        <SelectGroup>
                          {ADJUSTMENT_TYPES.map((tp) => (
                            <SelectItem key={tp} value={tp}>
                              {t(`adjustmentTypes.${tp}`)}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                    <Select
                      value={discMode}
                      onValueChange={(v) => setDiscMode(v as DiscountMode)}
                    >
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent position="popper">
                        <SelectGroup>
                          <SelectItem value="PERCENTAGE">
                            {t("discounts.modePercentage")}
                          </SelectItem>
                          <SelectItem value="FIXED_AMOUNT">
                            {t("discounts.modeFixedAmount")}
                          </SelectItem>
                          <SelectItem value="FULL_WAIVER">
                            {t("discounts.modeFullWaiver")}
                          </SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                    <Input
                      type="number"
                      min={0}
                      step="0.01"
                      disabled={discMode === "FULL_WAIVER"}
                      value={discMode === "FULL_WAIVER" ? 100 : discValue}
                      onChange={(e) => setDiscValue(Number(e.target.value))}
                      placeholder={t("discounts.valuePlaceholder")}
                      className="h-9 text-xs tabular-nums"
                    />
                    <Select
                      value={discCurrency}
                      onValueChange={(v) => setDiscCurrency(v as CurrencyCode)}
                    >
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent position="popper">
                        <SelectGroup>
                          {CURRENCIES.map((c) => (
                            <SelectItem key={c} value={c}>
                              {c}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                    <Input
                      type="number"
                      min={1}
                      value={discMaxRedemptions}
                      onChange={(e) => setDiscMaxRedemptions(e.target.value)}
                      placeholder={t("discounts.maxRedemptionsPlaceholder")}
                      className="h-9 text-xs tabular-nums"
                    />
                    <Input
                      type="date"
                      value={discValidUntil}
                      onChange={(e) => setDiscValidUntil(e.target.value)}
                      className="h-9 text-xs"
                    />
                    <Input
                      value={discFamilyLabel}
                      onChange={(e) => setDiscFamilyLabel(e.target.value)}
                      placeholder={t("discounts.familyGroupPlaceholder")}
                      className="h-9 text-xs sm:col-span-2"
                    />
                    <Input
                      value={discDescription}
                      onChange={(e) => setDiscDescription(e.target.value)}
                      placeholder={t("discounts.descriptionPlaceholder")}
                      className="h-9 text-xs sm:col-span-2"
                    />
                  </div>
                  <Button
                    type="submit"
                    disabled={isPending}
                    size="sm"
                    className="gap-1.5 text-xs"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {t("discounts.submitButton")}
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card className="border-t-2 border-t-violet-500/70 shadow-2xs lg:col-span-7">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Gift className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                  {t("discounts.listTitle", {
                    count: data.discountCodes.length,
                  })}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                {data.discountCodes.length === 0 ? (
                  <p className="px-5 pb-6 text-center text-xs text-muted-foreground">
                    {t("discounts.empty")}
                  </p>
                ) : (
                  <Table className="text-xs">
                    <TableHeader>
                      <TableRow className="bg-violet-500/6 hover:bg-violet-500/6">
                        <TableHead className="text-[11px] font-semibold uppercase">
                          {t("discounts.colCodeCampaign")}
                        </TableHead>
                        <TableHead className="text-[11px] font-semibold uppercase">
                          {t("discounts.colType")}
                        </TableHead>
                        <TableHead className="text-right text-[11px] font-semibold uppercase">
                          {t("discounts.colBenefit")}
                        </TableHead>
                        <TableHead className="text-right text-[11px] font-semibold uppercase">
                          {t("discounts.colUsage")}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.discountCodes.map((code) => (
                        <TableRow key={code.id}>
                          <TableCell>
                            <p className="font-semibold text-foreground">
                              <Badge
                                variant="outline"
                                className="mr-1.5 border-violet-500/35 bg-violet-500/10 font-mono text-[10px] text-violet-700 dark:text-violet-300"
                              >
                                {code.code}
                              </Badge>
                              {code.name}
                            </p>
                            {(code.family_group_label || code.description) && (
                              <p className="mt-0.5 text-[11px] text-muted-foreground">
                                {[code.family_group_label, code.description]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge variant="secondary" className="text-[10px]">
                              {t(`adjustmentTypes.${code.adjustment_type}`)}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                            {code.discount_mode === "FULL_WAIVER"
                              ? t("discounts.fullWaiverBadge")
                              : code.discount_mode === "PERCENTAGE"
                                ? `-${code.discount_value}%`
                                : `-${code.discount_value} ${code.currency}`}
                          </TableCell>
                          <TableCell className="text-right text-muted-foreground tabular-nums">
                            {t("discounts.redemptionsCount", {
                              used: code.redemption_count,
                              max: code.max_redemptions ?? "∞",
                            })}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      {/* DIALOG 1: Edit Supplier Cost, Markup & Suggested Price */}
      <Dialog
        open={Boolean(editingItem)}
        onOpenChange={(open) => {
          if (!open) setEditingItem(null)
        }}
      >
        <DialogContent className="text-xs sm:max-w-lg">
          {editingItem && (
            <form onSubmit={handleConfirmEditItem} className="space-y-4">
              <DialogHeader>
                <DialogTitle className="text-sm">
                  {t("editPriceDialog.title", { sku: editingItem.sku })}
                </DialogTitle>
                <DialogDescription className="text-xs">
                  {locale === "es" ? editingItem.name_es : editingItem.name_en}
                </DialogDescription>
              </DialogHeader>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1 sm:col-span-2">
                  <Label className="text-[11px]">
                    {t("inventory.supplierPlaceholder")}
                  </Label>
                  <Input
                    value={editSupplier}
                    onChange={(e) => setEditSupplier(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">
                    {t("inventory.unitCostLabel")} ({editingItem.currency})
                  </Label>
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    value={editUnitCost}
                    onChange={(e) => setEditUnitCost(Number(e.target.value))}
                    className="h-9 text-xs tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">
                    {t("inventory.markupLabel")}
                  </Label>
                  <Input
                    type="number"
                    min={0}
                    step="1"
                    value={editMarkupPct}
                    onChange={(e) => setEditMarkupPct(Number(e.target.value))}
                    className="h-9 text-xs tabular-nums"
                  />
                </div>
                {editingItem.track_inventory && (
                  <>
                    <div className="space-y-1">
                      <Label className="text-[11px]">
                        {t("inventory.minStockLabel")}
                      </Label>
                      <Input
                        type="number"
                        min={0}
                        value={editMinStock}
                        onChange={(e) =>
                          setEditMinStock(Number(e.target.value))
                        }
                        className="h-9 text-xs tabular-nums"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">
                        {t("editPriceDialog.lowStockMultiplierLabel")}
                      </Label>
                      <Input
                        type="number"
                        min={0.5}
                        max={5}
                        step="0.01"
                        value={editLowStockMult}
                        onChange={(e) =>
                          setEditLowStockMult(Number(e.target.value))
                        }
                        className="h-9 text-xs tabular-nums"
                      />
                    </div>
                  </>
                )}
                {!editingItem.track_inventory && (
                  <>
                    <div className="space-y-1">
                      <Label className="text-[11px]">
                        {t("inventory.monthlyLicensePlaceholder")}
                      </Label>
                      <Input
                        type="number"
                        min={0}
                        step="0.01"
                        value={editMonthlyLicense}
                        onChange={(e) => setEditMonthlyLicense(e.target.value)}
                        className="h-9 text-xs tabular-nums"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">
                        {t("inventory.monthlyUsesPlaceholder")}
                      </Label>
                      <Input
                        type="number"
                        min={1}
                        value={editMonthlyUses}
                        onChange={(e) => setEditMonthlyUses(e.target.value)}
                        className="h-9 text-xs tabular-nums"
                      />
                    </div>
                  </>
                )}
                <div className="space-y-1 sm:col-span-2">
                  <Label className="text-[11px]">
                    {t("editPriceDialog.reasonLabel")}
                  </Label>
                  <Input
                    value={editPriceReason}
                    onChange={(e) => setEditPriceReason(e.target.value)}
                    placeholder={t("editPriceDialog.reasonPlaceholder")}
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              {editSuggestedPreview && (
                <div className="flex items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-700 tabular-nums dark:text-emerald-300">
                  <span>{t("editPriceDialog.recalculatedLabel")}</span>
                  <span>
                    {editSuggestedPreview.suggestedUnitPrice.toFixed(2)}{" "}
                    {editingItem.currency}
                  </span>
                </div>
              )}

              <Separator />
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setEditingItem(null)}
                >
                  {t("common.cancel")}
                </Button>
                <Button type="submit" size="sm" disabled={isPending}>
                  {t("editPriceDialog.saveButton")}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* DIALOG 2: Stock Movement (Restock / Adjustment / Waste / Return) */}
      <Dialog
        open={Boolean(movementItem)}
        onOpenChange={(open) => {
          if (!open) setMovementItem(null)
        }}
      >
        <DialogContent className="text-xs sm:max-w-md">
          {movementItem && (
            <form onSubmit={handleConfirmStockMovement} className="space-y-4">
              <DialogHeader>
                <DialogTitle className="text-sm">
                  {t("movementDialog.title", { sku: movementItem.sku })}
                </DialogTitle>
                <DialogDescription className="text-xs">
                  {t("movementDialog.currentStock", {
                    qty: movementItem.stock_quantity,
                    unit: movementItem.unit_of_measure,
                  })}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3">
                <div className="space-y-1">
                  <Label className="text-[11px]">
                    {t("movementDialog.typeLabel")}
                  </Label>
                  <Select
                    value={movementType}
                    onValueChange={(v) =>
                      setMovementType(v as InventoryMovementType)
                    }
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      <SelectGroup>
                        {MANUAL_MOVEMENT_TYPES.map((mt) => (
                          <SelectItem key={mt} value={mt}>
                            {t(`movementTypes.${mt}`)}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-[11px]">
                      {t("movementDialog.quantityLabel")}
                    </Label>
                    <Input
                      type="number"
                      step="1"
                      required
                      value={movementQty}
                      onChange={(e) => setMovementQty(Number(e.target.value))}
                      className="h-9 text-xs tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">
                      {t("movementDialog.unitCostLabel")} (
                      {movementItem.currency})
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      step="0.01"
                      value={movementUnitCost}
                      onChange={(e) => setMovementUnitCost(e.target.value)}
                      className="h-9 text-xs tabular-nums"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px]">
                    {t("movementDialog.notesLabel")}
                  </Label>
                  <Input
                    value={movementNotes}
                    onChange={(e) => setMovementNotes(e.target.value)}
                    placeholder={t("movementDialog.notesPlaceholder")}
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <Separator />
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setMovementItem(null)}
                >
                  {t("common.cancel")}
                </Button>
                <Button type="submit" size="sm" disabled={isPending}>
                  {t("movementDialog.confirmButton")}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
