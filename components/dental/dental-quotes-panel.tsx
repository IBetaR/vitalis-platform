"use client"

/**
 * @file dental-quotes-panel.tsx
 * @description Dedicated Multi-Item Dental Treatment Quotes & Coverage panel.
 * Supports building budgets from regional tariffs + custom procedures/materials,
 * selecting Particular vs Partner/Insurance billing with coverage %, approving quotes,
 * linking a quote as the active session base budget, and settling individual items.
 */

import React, { useMemo, useState, useTransition } from "react"
import { useLocale, useTranslations } from "next-intl"
import {
  ArrowRightCircle,
  CheckCircle2,
  Plus,
  ReceiptText,
  Trash2,
} from "lucide-react"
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
import { Separator } from "@/components/ui/separator"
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

  const handleCreateQuote = (e: React.SubmitEvent<HTMLFormElement>) => {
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
    <Card className="border-t-2 border-t-emerald-500 bg-card shadow-2xs">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <ReceiptText
            className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
            aria-hidden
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

      <CardContent className="space-y-4">
        {statusMessage && (
          <div
            role="status"
            className={`rounded-lg border px-3 py-2 text-xs font-medium ${
              statusMessage.type === "info"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-destructive/30 bg-destructive/10 text-destructive dark:text-rose-400"
            }`}
          >
            {statusMessage.text}
          </div>
        )}

        <form onSubmit={handleCreateQuote} className="space-y-3 text-sm">
          {/* Tariff Picker + Add to Budget */}
          <div className="flex flex-col gap-2 sm:flex-row">
            <Select
              value={selectedTariffId}
              onValueChange={(nextId) => {
                setSelectedTariffId(nextId)
                const chosen = selectableTariffs.find((i) => i.id === nextId)
                if (chosen?.currency) setCurrency(chosen.currency)
              }}
            >
              <SelectTrigger className="h-9 flex-1 bg-background text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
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
            <Button
              type="button"
              variant="outline"
              onClick={handleAddTariffLine}
              className="h-9 gap-1.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden />
              <span>{t("addProcedureLineButton")}</span>
            </Button>
          </div>

          {/* Inventory Materials, Consumables & Software Fee Picker */}
          {inventoryItems.length > 0 && (
            <div className="flex flex-col gap-2 sm:flex-row">
              <Select
                value={selectedInventoryId || inventoryItems[0]?.id || ""}
                onValueChange={setSelectedInventoryId}
              >
                <SelectTrigger className="h-9 flex-1 bg-background text-xs">
                  <SelectValue placeholder={t("inventoryPickerPlaceholder")} />
                </SelectTrigger>
                <SelectContent position="popper">
                  <SelectGroup>
                    {inventoryItems.map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.sku} ·{" "}
                        {locale === "es" ? item.name_es : item.name_en} (
                        {item.suggested_unit_price.toFixed(2)} {item.currency}
                        {item.track_inventory
                          ? ` · stock ${item.stock_quantity}`
                          : ""}
                        )
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              <Button
                type="button"
                variant="outline"
                onClick={handleAddInventoryLine}
                className="h-9 gap-1.5 text-xs"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden />
                <span>{t("addInventoryItemButton")}</span>
              </Button>
            </div>
          )}

          {/* Custom Material / Procedure Adder */}
          <div className="grid grid-cols-1 gap-2 rounded-lg border border-border/70 bg-muted/25 p-3 sm:grid-cols-12">
            <Input
              value={customCode}
              onChange={(e) => setCustomCode(e.target.value)}
              placeholder={t("itemCodePlaceholder")}
              className="h-8 bg-background text-xs sm:col-span-2"
            />
            <Input
              value={customDescription}
              onChange={(e) => setCustomDescription(e.target.value)}
              placeholder={t("customMaterialPlaceholder")}
              className="h-8 bg-background text-xs sm:col-span-5"
            />
            <Input
              type="number"
              min={1}
              value={customQty}
              onChange={(e) => setCustomQty(Number(e.target.value) || 1)}
              className="h-8 bg-background text-xs tabular-nums sm:col-span-1"
            />
            <Input
              type="number"
              min={0}
              step="0.01"
              value={customUnitPrice}
              onChange={(e) => setCustomUnitPrice(Number(e.target.value) || 0)}
              placeholder={t("unitPricePlaceholder")}
              className="h-8 bg-background text-xs tabular-nums sm:col-span-2"
            />
            <Button
              type="button"
              variant="secondary"
              disabled={!customDescription.trim()}
              onClick={handleAddCustomLine}
              className="h-8 gap-1 text-xs sm:col-span-2"
            >
              <Plus className="h-3 w-3" aria-hidden />
              <span>{t("addMaterialButton")}</span>
            </Button>
          </div>

          {/* Draft Items List */}
          {draftLines.length > 0 && (
            <div className="space-y-1.5 rounded-lg border border-border/70 bg-background p-3 text-xs">
              <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                {t("quoteDraftItemsTitle", { count: draftLines.length })}
              </p>
              {draftLines.map((line) => (
                <div
                  key={line.localId}
                  className="flex items-center justify-between gap-2 border-t border-border/50 pt-1.5 first:border-t-0 first:pt-0"
                >
                  <span className="truncate">
                    <strong className="font-mono">{line.procedureCode}</strong>{" "}
                    — {line.description} × {line.quantity}
                  </span>
                  <div className="flex items-center gap-2 tabular-nums">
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
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
            <div className="space-y-1 sm:col-span-3">
              <Label className="text-[11px] text-muted-foreground">
                {t("currencyLabel")}
              </Label>
              <Select
                value={currency}
                onValueChange={(val) => setCurrency(val as CurrencyCode)}
              >
                <SelectTrigger className="h-9 bg-background text-xs">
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

            <div className="space-y-1 sm:col-span-6">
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
                <SelectTrigger className="h-9 bg-background text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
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

            <div className="space-y-1 sm:col-span-3">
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
                className="h-9 bg-background text-xs tabular-nums"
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
            className="rounded-lg text-xs font-semibold shadow-2xs"
          >
            {t("createQuoteButton")}
          </Button>
        </form>

        {/* Recorded Treatment Quotes */}
        {quotes.length > 0 && (
          <div className="space-y-3 pt-1">
            <Separator />
            {quotes.map((q) => {
              const linkedPartner = q.partner_id
                ? partnerMap.get(q.partner_id)
                : null
              const isSelectedForSession = activeSessionQuoteId === q.id

              return (
                <div
                  key={q.id}
                  className={`space-y-2 rounded-lg border p-3 text-xs ${
                    isSelectedForSession
                      ? "border-teal-500/50 bg-teal-500/5"
                      : "border-border/70 bg-muted/40"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold text-foreground">
                        {q.quote_number}
                      </span>
                      <Badge variant="outline" className="text-[10px]">
                        {q.status}
                      </Badge>
                      {linkedPartner && (
                        <Badge
                          variant="secondary"
                          className="text-[10px] font-medium"
                        >
                          {linkedPartner.name}
                        </Badge>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {onApplyQuoteToSession && q.status !== "CANCELLED" && (
                        <Button
                          type="button"
                          size="sm"
                          variant={isSelectedForSession ? "default" : "outline"}
                          onClick={() => onApplyQuoteToSession(q)}
                          className="h-7 gap-1 text-[11px]"
                        >
                          <ArrowRightCircle className="h-3 w-3" aria-hidden />
                          <span>
                            {isSelectedForSession
                              ? t("activeSessionBudgetBadge")
                              : t("useAsSessionBudgetButton")}
                          </span>
                        </Button>
                      )}

                      {q.status === "PROPOSED" && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isPending}
                          onClick={() => handleApproveQuote(q.id)}
                          className="h-7 gap-1 border-emerald-500/40 text-[11px] text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-300"
                        >
                          <CheckCircle2 className="h-3 w-3" aria-hidden />
                          <span>{t("approveQuoteButton")}</span>
                        </Button>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-4 text-[11px] text-muted-foreground tabular-nums">
                    <span>
                      {t("grossTotalLabel")}:{" "}
                      <strong className="text-foreground">
                        {Number(q.gross_amount).toFixed(2)} {q.currency}
                      </strong>
                    </span>
                    <span>
                      {t("partnerCoverageLabel")}:{" "}
                      <strong className="text-foreground">
                        {Number(q.partner_coverage_amount).toFixed(2)}{" "}
                        {q.currency}
                      </strong>
                    </span>
                    <span>
                      {t("patientCopayLabel")}:{" "}
                      <strong className="text-emerald-700 dark:text-emerald-300">
                        {Number(q.patient_copay_amount).toFixed(2)} {q.currency}
                      </strong>
                    </span>
                  </div>

                  <div className="space-y-1 border-t border-border/60 pt-2">
                    {q.items.map((item) => {
                      const lineTotal =
                        item.line_total ??
                        Number(item.unit_price) * Number(item.quantity)
                      return (
                        <div
                          key={item.id ?? item.procedure_code}
                          className="flex flex-wrap items-center justify-between gap-2 text-[11px]"
                        >
                          <span>
                            <strong className="font-mono">
                              {item.procedure_code}
                            </strong>{" "}
                            - {item.description} × {item.quantity} (
                            {Number(lineTotal).toFixed(2)} {q.currency})
                          </span>
                          {item.id && item.status !== "INVOICED" ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={isPending}
                              onClick={() => handleSettleItem(item.id!)}
                              className="h-6 px-2 text-[10px]"
                            >
                              {t("settleItemButton")}
                            </Button>
                          ) : (
                            <Badge
                              variant="outline"
                              className="border-emerald-500/30 bg-emerald-500/10 text-[10px] text-emerald-700 dark:text-emerald-300"
                            >
                              {item.status ?? "INVOICED"}
                            </Badge>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
