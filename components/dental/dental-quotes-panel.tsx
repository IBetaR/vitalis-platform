"use client"

/**
 * @file dental-quotes-panel.tsx
 * @description Responsive two-column Multi-Item Dental Treatment Quotes & Coverage panel.
 * Left column builds budgets from regional tariffs, specialty inventory/3D scanner fees,
 * custom materials, partner coverage %, and discounts/vouchers/pro-bono adjustments.
 * Right column renders `DentalQuotesListCard` with bounded scrolling and zero horizontal overflow.
 */

import React, { useMemo, useState, useTransition } from "react"
import { useLocale, useTranslations } from "next-intl"
import { Plus, Trash2 } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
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
import {
  createDentalTreatmentQuoteAction,
  settleQuoteItemAction,
  updateDentalQuoteStatusAction,
} from "@/app/actions/dental-quotes"
import { calculateBillingWithAdjustments } from "@/lib/financial/billing-adjustments"
import {
  BillingAdjustmentsEditor,
  type DraftBillingAdjustment,
} from "@/components/dental/billing-adjustments-editor"
import { DentalQuotesListCard } from "@/components/dental/dental-quotes-list-card"
import type {
  CurrencyCode,
  DentalBillingPartnerOption,
  DentalProcedureTariff,
  DentalTreatmentQuote,
} from "@/lib/types/dental"
import type {
  BillingDiscountCode,
  PracticeInventoryItem,
} from "@/lib/types/practice"

interface DraftQuoteLine {
  localId: string
  tariffId: string | null
  inventoryItemId?: string | null
  procedureCode: string
  description: string
  toothFdi?: number | null
  quantity: number
  unitPrice: number
  unitCost: number
}

const CURRENCIES: CurrencyCode[] = ["USD", "USDT", "USDC", "ARS", "VES", "COP"]

const FALLBACK_TARIFFS: Array<{
  id: string
  tariffId: string | null
  internal_code: string
  name_en: string
  name_es: string
  unit_price: number
  unit_cost: number
  currency: CurrencyCode
}> = [
  {
    id: "fallback-d0150",
    tariffId: null,
    internal_code: "D0150",
    name_en: "Comprehensive Oral Evaluation",
    name_es: "Evaluación Odontológica Integral",
    unit_price: 45,
    unit_cost: 10,
    currency: "USD",
  },
  {
    id: "fallback-d1110",
    tariffId: null,
    internal_code: "D1110",
    name_en: "Ultrasonic Prophylaxis & Polishing",
    name_es: "Profilaxis Ultrasónica y Pulido",
    unit_price: 55,
    unit_cost: 12,
    currency: "USD",
  },
  {
    id: "fallback-d2391",
    tariffId: null,
    internal_code: "D2391",
    name_en: "Composite Restoration (1 Surface)",
    name_es: "Restauración en Resina (1 Superficie)",
    unit_price: 70,
    unit_cost: 18,
    currency: "USD",
  },
  {
    id: "fallback-d3310",
    tariffId: null,
    internal_code: "D3310",
    name_en: "Root Canal Therapy",
    name_es: "Tratamiento de Conducto / Endodoncia",
    unit_price: 140,
    unit_cost: 38,
    currency: "USD",
  },
  {
    id: "fallback-d8080",
    tariffId: null,
    internal_code: "D8080",
    name_en: "Orthodontic Treatment Plan",
    name_es: "Plan de Tratamiento Ortodóncico",
    unit_price: 1800,
    unit_cost: 550,
    currency: "USD",
  },
]

export interface DentalQuotesPanelProps {
  dentalRecordId: string
  patientId: string
  practiceId?: string | null
  quotes: DentalTreatmentQuote[]
  tariffs: DentalProcedureTariff[]
  inventoryItems?: PracticeInventoryItem[]
  discountCodes?: BillingDiscountCode[]
  partners?: DentalBillingPartnerOption[]
  defaultPartnerId?: string | null
  activeSessionQuoteId?: string | null
  onApplyQuoteToSession?: (quote: DentalTreatmentQuote) => void
  onUpdated?: () => void
}

export function DentalQuotesPanel({
  dentalRecordId,
  patientId,
  practiceId = null,
  quotes,
  tariffs,
  inventoryItems = [],
  discountCodes = [],
  partners = [],
  defaultPartnerId = null,
  activeSessionQuoteId = null,
  onApplyQuoteToSession,
  onUpdated,
}: DentalQuotesPanelProps) {
  const t = useTranslations("DentalSuite")
  const locale = useLocale()
  const [isPending, startTransition] = useTransition()
  const [statusMessage, setStatusMessage] = useState<{
    type: "info" | "err"
    text: string
  } | null>(null)

  const selectableTariffs = useMemo(() => {
    if (tariffs.length > 0) {
      return tariffs.map((item) => ({
        id: item.id,
        tariffId: item.id,
        internal_code: item.internal_code,
        name_en: item.name_en,
        name_es: item.name_es,
        unit_price: Number(item.unit_price),
        unit_cost: Number(item.unit_cost),
        currency: (item.currency as CurrencyCode) || "USD",
      }))
    }
    return FALLBACK_TARIFFS
  }, [tariffs])

  const [selectedTariffId, setSelectedTariffId] = useState(
    selectableTariffs[0]?.id ?? ""
  )
  const [currency, setCurrency] = useState<CurrencyCode>(
    selectableTariffs[0]?.currency ?? "USD"
  )
  const [partnerId, setPartnerId] = useState<string>(defaultPartnerId ?? "")
  const [coveragePct, setCoveragePct] = useState<number>(
    defaultPartnerId ? 50 : 0
  )

  // Custom item / material quick inputs
  const [customCode, setCustomCode] = useState("MAT-01")
  const [customDescription, setCustomDescription] = useState("")
  const [customQty, setCustomQty] = useState(1)
  const [customUnitPrice, setCustomUnitPrice] = useState(0)

  const [draftLines, setDraftLines] = useState<DraftQuoteLine[]>([])
  const [selectedInventoryId, setSelectedInventoryId] = useState<string>(
    inventoryItems[0]?.id ?? ""
  )
  const [draftAdjustments, setDraftAdjustments] = useState<
    DraftBillingAdjustment[]
  >([])

  const handleAddInventoryLine = () => {
    const matched =
      inventoryItems.find((i) => i.id === selectedInventoryId) ??
      inventoryItems[0]
    if (!matched) return
    setDraftLines((prev) => [
      ...prev,
      {
        localId: `inv-${matched.id}-${Date.now()}`,
        tariffId: null,
        inventoryItemId: matched.id,
        procedureCode: matched.sku,
        description: locale === "es" ? matched.name_es : matched.name_en,
        quantity: 1,
        unitPrice: matched.suggested_unit_price,
        unitCost: matched.unit_cost,
      },
    ])
  }

  const isCorporateBilling = Boolean(partnerId)
  const clampedCoveragePct = isCorporateBilling
    ? Math.min(100, Math.max(0, Number(coveragePct) || 0))
    : 0

  const selectedTariff = useMemo(
    () =>
      selectableTariffs.find((item) => item.id === selectedTariffId) ??
      selectableTariffs[0] ??
      null,
    [selectableTariffs, selectedTariffId]
  )

  const handleAddTariffLine = () => {
    if (!selectedTariff) return
    const desc =
      locale === "es" ? selectedTariff.name_es : selectedTariff.name_en
    setDraftLines((prev) => [
      ...prev,
      {
        localId: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tariffId: selectedTariff.tariffId,
        procedureCode: selectedTariff.internal_code,
        description: desc,
        quantity: 1,
        unitPrice: selectedTariff.unit_price,
        unitCost: selectedTariff.unit_cost,
      },
    ])
  }

  const handleAddCustomLine = () => {
    if (!customDescription.trim()) return
    setDraftLines((prev) => [
      ...prev,
      {
        localId: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tariffId: null,
        procedureCode: customCode.trim().toUpperCase() || "CUSTOM",
        description: customDescription.trim(),
        quantity: Math.max(1, Number(customQty) || 1),
        unitPrice: Math.max(0, Number(customUnitPrice) || 0),
        unitCost: 0,
      },
    ])
    setCustomDescription("")
    setCustomQty(1)
    setCustomUnitPrice(0)
  }

  const handleRemoveDraftLine = (localId: string) => {
    setDraftLines((prev) => prev.filter((item) => item.localId !== localId))
  }

  const previewLines = useMemo(() => {
    if (draftLines.length > 0) return draftLines
    if (!selectedTariff) return []
    return [
      {
        localId: "default-preview",
        tariffId: selectedTariff.tariffId,
        procedureCode: selectedTariff.internal_code,
        description:
          locale === "es" ? selectedTariff.name_es : selectedTariff.name_en,
        quantity: 1,
        unitPrice: selectedTariff.unit_price,
        unitCost: selectedTariff.unit_cost,
      },
    ]
  }, [draftLines, selectedTariff, locale])

  const grossPreview = useMemo(
    () =>
      previewLines.reduce(
        (acc, line) => acc + line.unitPrice * line.quantity,
        0
      ),
    [previewLines]
  )
  const adjustedPreview = useMemo(
    () =>
      calculateBillingWithAdjustments({
        grossTotal: grossPreview,
        adjustments: draftAdjustments.map((a) => ({
          id: a.localId,
          discountCodeId: a.discountCodeId ?? null,
          code: a.code ?? null,
          voucherReference: a.voucherReference ?? null,
          label: a.label,
          adjustmentType: a.adjustmentType,
          discountMode: a.discountMode,
          discountValue: a.discountValue,
          reason: a.reason ?? null,
        })),
        isCorporateBilling,
        partnerCoveragePct: clampedCoveragePct,
      }),
    [grossPreview, draftAdjustments, isCorporateBilling, clampedCoveragePct]
  )
  const partnerPreview = adjustedPreview.partnerCoverageAmount
  const copayPreview = adjustedPreview.patientCopayAmount

  const partnerMap = useMemo(
    () => new Map(partners.map((p) => [p.id, p])),
    [partners]
  )

  const handleCreateQuote = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (previewLines.length === 0 || isPending) return
    setStatusMessage(null)

    startTransition(async () => {
      const res = await createDentalTreatmentQuoteAction({
        dentalRecordId,
        patientId,
        practiceId,
        partnerId: partnerId || null,
        isCorporateBilling,
        currency,
        adjustments: draftAdjustments.map((a) => ({
          id: a.localId,
          discountCodeId: a.discountCodeId ?? null,
          code: a.code ?? null,
          voucherReference: a.voucherReference ?? null,
          label: a.label,
          adjustmentType: a.adjustmentType,
          discountMode: a.discountMode,
          discountValue: a.discountValue,
          reason: a.reason ?? null,
        })),
        items: previewLines.map((line) => ({
          tariffId: line.tariffId,
          inventoryItemId:
            "inventoryItemId" in line ? (line.inventoryItemId ?? null) : null,
          procedureCode: line.procedureCode,
          description: line.description,
          toothFdi: line.toothFdi ?? null,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          unitCost: line.unitCost,
          coveragePct: clampedCoveragePct,
        })),
      })

      if (!res.success) {
        setStatusMessage({
          type: "err",
          text: t("actionErrorMessage", { error: res.error ?? "" }),
        })
      } else {
        setDraftLines([])
        setDraftAdjustments([])
        setStatusMessage({
          type: "info",
          text: t("quoteCreatedMessage", {
            quoteNumber: res.data?.quote_number ?? "",
          }),
        })
        onUpdated?.()
      }
    })
  }

  const handleSettleItem = (itemId: string) => {
    setStatusMessage(null)
    startTransition(async () => {
      const res = await settleQuoteItemAction(itemId, patientId)
      if (!res.success) {
        setStatusMessage({
          type: "err",
          text: t("actionErrorMessage", { error: res.error ?? "" }),
        })
      } else {
        setStatusMessage({
          type: "info",
          text: t("itemSettledMessage", {
            transactionId: res.data?.transactionId ?? "",
          }),
        })
        onUpdated?.()
      }
    })
  }

  const handleApproveQuote = (quoteId: string) => {
    setStatusMessage(null)
    startTransition(async () => {
      const res = await updateDentalQuoteStatusAction({
        quoteId,
        status: "APPROVED",
      })
      if (!res.success) {
        setStatusMessage({
          type: "err",
          text: t("actionErrorMessage", { error: res.error ?? "" }),
        })
      } else {
        setStatusMessage({
          type: "info",
          text: t("quoteApprovedMessage"),
        })
        onUpdated?.()
      }
    })
  }

  return (
    <div className="grid min-w-0 w-full gap-4 xl:grid-cols-12">
      {/* Left Column: Quote Builder */}
      <Card className="min-w-0 overflow-hidden border-t-2 border-t-emerald-500/70 bg-card shadow-2xs xl:col-span-7">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
          <CardTitle className="flex items-center gap-2.5 text-sm font-semibold text-foreground">
            <img
              src="/icons/module-benefits.svg"
              alt=""
              width={28}
              height={28}
              aria-hidden="true"
              className="h-7 w-7 shrink-0"
            />
            <span>{t("quotesCoverageTitle")}</span>
          </CardTitle>
          {tariffs.length === 0 && (
            <Badge
              variant="outline"
              className="border-amber-500/30 bg-amber-500/10 text-[11px] font-medium text-amber-700 dark:text-amber-300"
            >
              {t("defaultTariffsBadge")}
            </Badge>
          )}
        </CardHeader>

        <CardContent className="min-w-0 space-y-4">
          {statusMessage && (
            <Alert
              role="status"
              className={
                statusMessage.type === "info"
                  ? "border-emerald-500/30 bg-emerald-500/10 py-2.5 text-emerald-700 dark:text-emerald-300"
                  : "border-destructive/30 bg-destructive/10 py-2.5 text-destructive dark:text-rose-400"
              }
            >
              <AlertDescription className="text-xs font-medium">
                {statusMessage.text}
              </AlertDescription>
            </Alert>
          )}

          <form
            onSubmit={handleCreateQuote}
            className="min-w-0 space-y-3 text-sm"
          >
            {/* Tariff Picker + Add to Budget */}
            <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
              <div className="min-w-0 flex-1">
                <Select
                  value={selectedTariffId}
                  onValueChange={(nextId) => {
                    setSelectedTariffId(nextId)
                    const chosen = selectableTariffs.find(
                      (i) => i.id === nextId
                    )
                    if (chosen?.currency) setCurrency(chosen.currency)
                  }}
                >
                  <SelectTrigger className="h-9 w-full min-w-0 overflow-hidden bg-background text-xs [&>span]:truncate">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    className="max-w-[min(92vw,36rem)]"
                  >
                    <SelectGroup>
                      {selectableTariffs.map((item) => (
                        <SelectItem key={item.id} value={item.id}>
                          {item.internal_code} -{" "}
                          {locale === "es" ? item.name_es : item.name_en} (
                          {item.unit_price} {item.currency})
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={handleAddTariffLine}
                className="h-9 shrink-0 gap-1.5 text-xs"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden />
                <span>{t("addProcedureLineButton")}</span>
              </Button>
            </div>

            {/* Inventory Materials, Consumables & Software Fee Picker */}
            {inventoryItems.length > 0 && (
              <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
                <div className="min-w-0 flex-1">
                  <Select
                    value={selectedInventoryId || inventoryItems[0]?.id || ""}
                    onValueChange={setSelectedInventoryId}
                  >
                    <SelectTrigger className="h-9 w-full min-w-0 overflow-hidden bg-background text-xs [&>span]:truncate">
                      <SelectValue
                        placeholder={t("inventoryPickerPlaceholder")}
                      />
                    </SelectTrigger>
                    <SelectContent
                      position="popper"
                      className="max-w-[min(92vw,36rem)]"
                    >
                      <SelectGroup>
                        {inventoryItems.map((item) => (
                          <SelectItem key={item.id} value={item.id}>
                            {item.sku} ·{" "}
                            {locale === "es" ? item.name_es : item.name_en} (
                            {item.suggested_unit_price.toFixed(2)}{" "}
                            {item.currency}
                            {item.track_inventory
                              ? ` · stock ${item.stock_quantity}`
                              : ""}
                            )
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleAddInventoryLine}
                  className="h-9 shrink-0 gap-1.5 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden />
                  <span>{t("addInventoryItemButton")}</span>
                </Button>
              </div>
            )}

            {/* Custom Material / Procedure Adder */}
            <div className="grid min-w-0 grid-cols-1 gap-2 rounded-lg border border-border/70 bg-muted/25 p-3 sm:grid-cols-12">
              <Input
                value={customCode}
                onChange={(e) => setCustomCode(e.target.value)}
                placeholder={t("itemCodePlaceholder")}
                className="h-8 min-w-0 bg-background text-xs sm:col-span-2"
              />
              <Input
                value={customDescription}
                onChange={(e) => setCustomDescription(e.target.value)}
                placeholder={t("customMaterialPlaceholder")}
                className="h-8 min-w-0 bg-background text-xs sm:col-span-5"
              />
              <Input
                type="number"
                min={1}
                value={customQty}
                onChange={(e) => setCustomQty(Number(e.target.value) || 1)}
                className="h-8 min-w-0 bg-background text-xs tabular-nums sm:col-span-1"
              />
              <Input
                type="number"
                min={0}
                step="0.01"
                value={customUnitPrice}
                onChange={(e) =>
                  setCustomUnitPrice(Number(e.target.value) || 0)
                }
                placeholder={t("unitPricePlaceholder")}
                className="h-8 min-w-0 bg-background text-xs tabular-nums sm:col-span-2"
              />
              <Button
                type="button"
                variant="secondary"
                disabled={!customDescription.trim()}
                onClick={handleAddCustomLine}
                className="h-8 gap-1 text-xs sm:col-span-2"
              >
                <Plus className="h-3 w-3" aria-hidden />
                <span className="truncate">{t("addMaterialButton")}</span>
              </Button>
            </div>

            {/* Draft Items List */}
            {draftLines.length > 0 && (
              <div className="min-w-0 space-y-1.5 rounded-lg border border-border/70 bg-background p-3 text-xs">
                <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                  {t("quoteDraftItemsTitle", { count: draftLines.length })}
                </p>
                {draftLines.map((line) => (
                  <div
                    key={line.localId}
                    className="flex min-w-0 items-center justify-between gap-2 border-t border-border/50 pt-1.5 first:border-t-0 first:pt-0"
                  >
                    <span className="min-w-0 truncate">
                      <strong className="font-mono">
                        {line.procedureCode}
                      </strong>{" "}
                      — {line.description} × {line.quantity}
                    </span>
                    <div className="flex shrink-0 items-center gap-2 tabular-nums">
                      <span className="font-semibold">
                        {(line.unitPrice * line.quantity).toFixed(2)} {currency}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveDraftLine(line.localId)}
                        className="text-muted-foreground hover:text-destructive"
                        aria-label={t("removeItemAriaLabel")}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Currency, Partner / Insurance vs Particular & Coverage % */}
            <div className="grid min-w-0 grid-cols-1 gap-2.5 sm:grid-cols-12">
              <div className="min-w-0 space-y-1 sm:col-span-3">
                <Label className="text-[11px] text-muted-foreground">
                  {t("currencyLabel")}
                </Label>
                <Select
                  value={currency}
                  onValueChange={(val) => setCurrency(val as CurrencyCode)}
                >
                  <SelectTrigger className="h-9 w-full min-w-0 bg-background text-xs">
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

              <div className="min-w-0 space-y-1 sm:col-span-6">
                <Label className="text-[11px] text-muted-foreground">
                  {t("billingPayerLabel")}
                </Label>
                <Select
                  value={partnerId || "__PARTICULAR__"}
                  onValueChange={(val) => {
                    if (val === "__PARTICULAR__") {
                      setPartnerId("")
                      setCoveragePct(0)
                    } else {
                      setPartnerId(val)
                      if (coveragePct === 0) setCoveragePct(50)
                    }
                  }}
                >
                  <SelectTrigger className="h-9 w-full min-w-0 overflow-hidden bg-background text-xs [&>span]:truncate">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    className="max-w-[min(92vw,30rem)]"
                  >
                    <SelectGroup>
                      <SelectItem value="__PARTICULAR__">
                        {t("particularSelfPayOption")}
                      </SelectItem>
                      {partners.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name} ({p.entity_type})
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>

              <div className="min-w-0 space-y-1 sm:col-span-3">
                <Label className="text-[11px] text-muted-foreground">
                  {t("coveragePercentPlaceholder")}
                </Label>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  disabled={!isCorporateBilling}
                  value={coveragePct}
                  onChange={(e) => setCoveragePct(Number(e.target.value) || 0)}
                  className="h-9 w-full bg-background text-xs tabular-nums"
                />
              </div>
            </div>

            {/* Discounts, Vouchers, Referrals & Pro-Bono Donations */}
            <BillingAdjustmentsEditor
              currency={currency}
              discountCodes={discountCodes}
              adjustments={draftAdjustments}
              appliedPreview={adjustedPreview.appliedAdjustments}
              onChange={setDraftAdjustments}
            />

            {/* Live Totals Preview */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-3 py-2 text-xs tabular-nums">
              <span>
                {t("grossTotalLabel")}:{" "}
                <strong>
                  {grossPreview.toFixed(2)} {currency}
                </strong>
              </span>
              {adjustedPreview.totalAdjustments > 0 && (
                <span className="text-emerald-700 dark:text-emerald-400">
                  {t("adjustmentsTotalLabel")}:{" "}
                  <strong>
                    -{adjustedPreview.totalAdjustments.toFixed(2)} {currency}
                  </strong>
                </span>
              )}
              <span>
                {t("partnerCoverageLabel")} ({clampedCoveragePct}%):{" "}
                <strong>
                  {partnerPreview.toFixed(2)} {currency}
                </strong>
              </span>
              <span>
                {t("patientCopayLabel")}:{" "}
                <strong className="text-emerald-700 dark:text-emerald-300">
                  {copayPreview.toFixed(2)} {currency}
                </strong>
                {adjustedPreview.isNonMonetary && (
                  <span className="ml-1.5 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold">
                    {t("nonMonetaryDonationBadge")}
                  </span>
                )}
              </span>
            </div>

            <Button
              type="submit"
              disabled={isPending || previewLines.length === 0}
              className="rounded-lg bg-emerald-600 text-xs font-semibold text-white shadow-2xs hover:bg-emerald-700"
            >
              {t("createQuoteButton")}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Right Column: Recorded Quotes & Per-Item Settlement */}
      <div className="min-w-0 xl:col-span-5">
        <DentalQuotesListCard
          quotes={quotes}
          partnerMap={partnerMap}
          activeSessionQuoteId={activeSessionQuoteId}
          isPending={isPending}
          onApplyQuoteToSession={onApplyQuoteToSession}
          onApproveQuote={handleApproveQuote}
          onSettleItem={handleSettleItem}
        />
      </div>
    </div>
  )
}
