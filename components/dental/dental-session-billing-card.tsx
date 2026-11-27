"use client"

/**
 * @file dental-session-billing-card.tsx
 * @description Session Summary, Practice/Appointment link, Base Budget selector,
 * Pricing/Partner/Payment controls, Itemized Procedures/Materials/Inventory/Software
 * table, BillingAdjustmentsEditor, live breakdown readout, and Save Session CTA.
 */

import React from "react"
import { useTranslations } from "next-intl"
import {
  AlertTriangle,
  Building2,
  CalendarPlus,
  Package,
  Plus,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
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
import { VitalisIcon } from "@/components/ui/vitalis-icon"
import {
  BillingAdjustmentsEditor,
  type DraftBillingAdjustment,
} from "@/components/dental/billing-adjustments-editor"
import {
  CURRENCIES,
  PAYMENT_METHODS,
  roundCurrency,
  type EditableSessionLine,
  type SessionBillingTotals,
} from "@/components/dental/dental-suite-shared"
import type { DentalPracticeBillingContext } from "@/app/actions/practices"
import type { PatientOdontologyAppointmentOption } from "@/app/actions/appointments"
import type {
  CurrencyCode,
  DentalBillingPartnerOption,
  DentalProcedureTariff,
  DentalTreatmentQuote,
} from "@/lib/types/dental"

export interface DentalSessionBillingCardProps {
  locale: "en" | "es"
  dateFormatter: Intl.DateTimeFormat
  practiceContext: DentalPracticeBillingContext
  selectedPracticeId: string
  onPracticeChange: (nextPracticeId: string) => void
  patientAppointments: PatientOdontologyAppointmentOption[]
  selectedAppointmentId: string
  onAppointmentChange: (nextAppointmentId: string) => void
  creatingAppointment: boolean
  onCreateAndLinkAppointment: () => void
  diagnosisSummary: string
  onDiagnosisSummaryChange: (value: string) => void
  sessionNotes: string
  onSessionNotesChange: (value: string) => void
  quotes: DentalTreatmentQuote[]
  selectedQuoteId: string
  onSelectBaseQuote: (nextQuoteId: string) => void
  appointmentBasePrice: number
  onAppointmentBasePriceChange: (value: number) => void
  sessionCurrency: CurrencyCode
  onSessionCurrencyChange: (value: CurrencyCode) => void
  partners: DentalBillingPartnerOption[]
  sessionPartnerId: string
  onSessionPartnerChange: (nextPartnerId: string) => void
  sessionCoveragePct: number
  onSessionCoveragePctChange: (value: number) => void
  sessionPaymentMethod: string
  onSessionPaymentMethodChange: (value: string) => void
  sessionPaid: boolean
  onSessionPaidChange: (checked: boolean) => void
  tariffs: DentalProcedureTariff[]
  selectedSessionTariffId: string
  onSelectedSessionTariffIdChange: (value: string) => void
  onAddSessionTariffItem: () => void
  onSuggestItemsFromOdontogram: () => void
  selectedInventoryItemId: string
  onSelectedInventoryItemIdChange: (value: string) => void
  onAddSessionInventoryItem: () => void
  customItemCode: string
  onCustomItemCodeChange: (value: string) => void
  customItemDesc: string
  onCustomItemDescChange: (value: string) => void
  customItemQty: number
  onCustomItemQtyChange: (value: number) => void
  customItemUnitPrice: number
  onCustomItemUnitPriceChange: (value: number) => void
  onAddCustomSessionItem: () => void
  sessionItems: EditableSessionLine[]
  onUpdateSessionItemQty: (localId: string, qty: number) => void
  onUpdateSessionItemPrice: (localId: string, price: number) => void
  onRemoveSessionItem: (localId: string) => void
  sessionAdjustments: DraftBillingAdjustment[]
  onSessionAdjustmentsChange: (next: DraftBillingAdjustment[]) => void
  billingTotals: SessionBillingTotals
  feedback: { type: "ok" | "err"; msg: string } | null
  isPending: boolean
  onSaveSession: () => void
}

export function DentalSessionBillingCard({
  locale,
  dateFormatter,
  practiceContext,
  selectedPracticeId,
  onPracticeChange,
  patientAppointments,
  selectedAppointmentId,
  onAppointmentChange,
  creatingAppointment,
  onCreateAndLinkAppointment,
  diagnosisSummary,
  onDiagnosisSummaryChange,
  sessionNotes,
  onSessionNotesChange,
  quotes,
  selectedQuoteId,
  onSelectBaseQuote,
  appointmentBasePrice,
  onAppointmentBasePriceChange,
  sessionCurrency,
  onSessionCurrencyChange,
  partners,
  sessionPartnerId,
  onSessionPartnerChange,
  sessionCoveragePct,
  onSessionCoveragePctChange,
  sessionPaymentMethod,
  onSessionPaymentMethodChange,
  sessionPaid,
  onSessionPaidChange,
  tariffs,
  selectedSessionTariffId,
  onSelectedSessionTariffIdChange,
  onAddSessionTariffItem,
  onSuggestItemsFromOdontogram,
  selectedInventoryItemId,
  onSelectedInventoryItemIdChange,
  onAddSessionInventoryItem,
  customItemCode,
  onCustomItemCodeChange,
  customItemDesc,
  onCustomItemDescChange,
  customItemQty,
  onCustomItemQtyChange,
  customItemUnitPrice,
  onCustomItemUnitPriceChange,
  onAddCustomSessionItem,
  sessionItems,
  onUpdateSessionItemQty,
  onUpdateSessionItemPrice,
  onRemoveSessionItem,
  sessionAdjustments,
  onSessionAdjustmentsChange,
  billingTotals,
  feedback,
  isPending,
  onSaveSession,
}: DentalSessionBillingCardProps) {
  const tCommon = useTranslations("Common")
  const tForm = useTranslations("ClinicalRecordForm")
  const tDental = useTranslations("DentalSuite")

  return (
    <Card className="min-w-0 border-t-2 border-t-sky-500/70 shadow-2xs">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2.5 pb-3">
        <CardTitle className="flex items-center gap-2.5 text-xs font-semibold tracking-wide text-sky-700 uppercase dark:text-sky-300">
          <VitalisIcon name="inventory" size="md" />
          <span>{tDental("sessionSummaryTitle")}</span>
        </CardTitle>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          {practiceContext.practices.length > 0 && (
            <Select
              value={selectedPracticeId || "__NONE__"}
              onValueChange={(val) =>
                onPracticeChange(val === "__NONE__" ? "" : val)
              }
            >
              <SelectTrigger
                aria-label={tDental("practiceSelectorLabel")}
                className="h-8 w-full min-w-0 bg-background text-xs sm:w-48"
              >
                <Building2 className="mr-1.5 h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectGroup>
                  <SelectItem value="__NONE__">
                    {tDental("noPracticeOption")}
                  </SelectItem>
                  {practiceContext.practices.map((pr) => (
                    <SelectItem key={pr.id} value={pr.id}>
                      {pr.code} · {pr.name}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          )}

          <Select
            value={selectedAppointmentId || "__WALKIN__"}
            onValueChange={(val) =>
              onAppointmentChange(val === "__WALKIN__" ? "" : val)
            }
          >
            <SelectTrigger
              aria-label={tDental("linkedAppointmentLabel")}
              className="h-8 w-full min-w-0 bg-background text-xs sm:w-60"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              <SelectGroup>
                <SelectItem value="__WALKIN__">
                  {tDental("noAppointmentEmergency")}
                </SelectItem>
                {patientAppointments.map((apt) => {
                  const parsed = Date.parse(apt.scheduledAt)
                  const formatted = Number.isNaN(parsed)
                    ? apt.scheduledAt
                    : dateFormatter.format(new Date(parsed))
                  return (
                    <SelectItem key={apt.id} value={apt.id}>
                      {formatted} · {apt.serviceType} ({apt.status})
                      {apt.price > 0 ? ` · ${apt.price} ${apt.currency}` : ""}
                    </SelectItem>
                  )
                })}
              </SelectGroup>
            </SelectContent>
          </Select>

          {!selectedAppointmentId && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={creatingAppointment || isPending}
              onClick={onCreateAndLinkAppointment}
              className="h-8 w-full gap-1.5 border-teal-500/35 text-xs text-teal-700 hover:bg-teal-500/10 sm:w-auto dark:text-teal-300"
            >
              <CalendarPlus className="h-3.5 w-3.5" aria-hidden />
              <span>
                {creatingAppointment
                  ? tCommon("loading")
                  : tDental("createAppointmentForSession")}
              </span>
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="min-w-0 space-y-4">
        {/* Clinical Notes + Base Budget */}
        <div className="grid gap-3 md:grid-cols-3">
          <div className="min-w-0 space-y-1">
            <Label className="text-[11px] text-muted-foreground">
              {tDental("diagnosisLabel")}
            </Label>
            <Input
              value={diagnosisSummary}
              onChange={(e) => onDiagnosisSummaryChange(e.target.value)}
              placeholder={tForm("diagnosisPlaceholder")}
              className="h-9 text-xs"
            />
          </div>

          <div className="min-w-0 space-y-1">
            <Label className="text-[11px] text-muted-foreground">
              {tDental("clinicalNotesLabel")}
            </Label>
            <Input
              value={sessionNotes}
              onChange={(e) => onSessionNotesChange(e.target.value)}
              placeholder={tForm("clinicalNotesPlaceholder")}
              className="h-9 text-xs"
            />
          </div>

          <div className="min-w-0 space-y-1">
            <Label className="text-[11px] text-muted-foreground">
              {tDental("baseBudgetLabel")}
            </Label>
            <Select
              value={selectedQuoteId || "__NONE__"}
              onValueChange={(v) =>
                onSelectBaseQuote(v === "__NONE__" ? "" : v)
              }
            >
              <SelectTrigger className="h-9 w-full min-w-0 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectGroup>
                  <SelectItem value="__NONE__">
                    {tDental("noBaseBudgetOption")}
                  </SelectItem>
                  {quotes.map((q) => (
                    <SelectItem key={q.id} value={q.id}>
                      {q.quote_number} · {q.status} ·{" "}
                      {Number(q.gross_amount).toFixed(2)} {q.currency}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Pricing, Partner / Particular & Payment Row (Soft Sky Surface) */}
        <div className="grid gap-3 rounded-xl border border-sky-500/20 bg-sky-500/4 p-3.5 md:grid-cols-12">
          <div className="min-w-0 space-y-1 md:col-span-2">
            <Label className="text-[11px] text-muted-foreground">
              {tDental("appointmentBaseFeeLabel")}
            </Label>
            <Input
              type="number"
              min={0}
              step="0.01"
              value={appointmentBasePrice}
              onChange={(e) =>
                onAppointmentBasePriceChange(Number(e.target.value))
              }
              className="h-9 bg-background text-xs tabular-nums"
            />
          </div>

          <div className="min-w-0 space-y-1 md:col-span-2">
            <Label className="text-[11px] text-muted-foreground">
              {tDental("currencyLabel")}
            </Label>
            <Select
              value={sessionCurrency}
              onValueChange={(v) => onSessionCurrencyChange(v as CurrencyCode)}
            >
              <SelectTrigger className="h-9 w-full min-w-0 bg-background font-mono text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectGroup>
                  {CURRENCIES.map((c) => (
                    <SelectItem key={c} value={c} className="font-mono">
                      {c}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>

          <div className="min-w-0 space-y-1 md:col-span-3">
            <Label className="text-[11px] text-muted-foreground">
              {tDental("billingPayerLabel")}
            </Label>
            <Select
              value={sessionPartnerId || "__PARTICULAR__"}
              onValueChange={(val) =>
                onSessionPartnerChange(val === "__PARTICULAR__" ? "" : val)
              }
            >
              <SelectTrigger className="h-9 w-full min-w-0 bg-background text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectGroup>
                  <SelectItem value="__PARTICULAR__">
                    {tDental("particularSelfPayOption")}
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

          <div className="min-w-0 space-y-1 md:col-span-1">
            <Label className="text-[11px] text-muted-foreground">
              {tDental("coveragePercentPlaceholder")}
            </Label>
            <Input
              type="number"
              min={0}
              max={100}
              disabled={!sessionPartnerId}
              value={sessionPartnerId ? sessionCoveragePct : 0}
              onChange={(e) =>
                onSessionCoveragePctChange(Number(e.target.value))
              }
              className="h-9 bg-background text-xs tabular-nums"
            />
          </div>

          <div className="min-w-0 space-y-1 md:col-span-2">
            <Label className="text-[11px] text-muted-foreground">
              {tDental("paymentMethodLabel")}
            </Label>
            <Select
              value={sessionPaymentMethod || "__UNSPECIFIED__"}
              onValueChange={(v) =>
                onSessionPaymentMethodChange(v === "__UNSPECIFIED__" ? "" : v)
              }
            >
              <SelectTrigger className="h-9 w-full min-w-0 bg-background text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectGroup>
                  <SelectItem value="__UNSPECIFIED__">
                    {tDental("paymentMethodUnspecified")}
                  </SelectItem>
                  {PAYMENT_METHODS.map((pm) => (
                    <SelectItem key={pm} value={pm}>
                      {tDental(`paymentMethods.${pm}`)}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-end md:col-span-2">
            <Label
              htmlFor="session-paid-checkbox"
              className="flex h-9 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-input bg-background px-2.5 text-xs font-medium text-foreground shadow-2xs transition-colors hover:bg-muted/40"
            >
              <Checkbox
                id="session-paid-checkbox"
                checked={sessionPaid}
                onCheckedChange={(checked) =>
                  onSessionPaidChange(Boolean(checked))
                }
              />
              <span>{tDental("paidShort")}</span>
            </Label>
          </div>
        </div>

        {/* Procedures, Materials & Software Itemized Section (Soft Emerald Border) */}
        <div className="min-w-0 space-y-3 rounded-xl border border-emerald-500/25 bg-emerald-500/3 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-emerald-700 uppercase dark:text-emerald-300">
              <Package className="h-3.5 w-3.5" aria-hidden />
              {tDental("sessionItemsTitle", {
                count: sessionItems.length,
              })}
            </span>

            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              {tariffs.length > 0 && (
                <div className="flex w-full flex-wrap items-center gap-1.5 sm:w-auto">
                  <Select
                    value={selectedSessionTariffId}
                    onValueChange={onSelectedSessionTariffIdChange}
                  >
                    <SelectTrigger className="h-8 w-full min-w-0 flex-1 bg-background text-xs sm:w-56 sm:flex-none">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      <SelectGroup>
                        {tariffs.map((tr) => (
                          <SelectItem key={tr.id} value={tr.id}>
                            {tr.internal_code} ·{" "}
                            {locale === "es" ? tr.name_es : tr.name_en} (
                            {tr.unit_price} {tr.currency})
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onAddSessionTariffItem}
                    className="h-8 gap-1 bg-background text-xs"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden />
                    {tDental("addFromTariffButton")}
                  </Button>
                </div>
              )}

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onSuggestItemsFromOdontogram}
                className="h-8 gap-1.5 border-amber-500/35 bg-amber-500/10 text-xs font-medium text-amber-800 hover:bg-amber-500/20 dark:text-amber-300"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden />
                {tDental("suggestFromOdontogramButton")}
              </Button>
            </div>
          </div>

          {/* Practice Inventory / Materials / Software Picker */}
          {practiceContext.inventoryItems.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={
                  selectedInventoryItemId ||
                  practiceContext.inventoryItems[0]?.id ||
                  ""
                }
                onValueChange={onSelectedInventoryItemIdChange}
              >
                <SelectTrigger className="h-8 w-full min-w-0 flex-1 bg-background text-xs sm:min-w-60">
                  <SelectValue
                    placeholder={tDental("inventoryPickerPlaceholder")}
                  />
                </SelectTrigger>
                <SelectContent position="popper">
                  <SelectGroup>
                    {practiceContext.inventoryItems.map((inv) => (
                      <SelectItem key={inv.id} value={inv.id}>
                        {inv.sku} ·{" "}
                        {locale === "es" ? inv.name_es : inv.name_en} (
                        {inv.suggested_unit_price.toFixed(2)} {inv.currency}
                        {inv.track_inventory
                          ? ` · ${tDental("stockCountInline", { count: inv.stock_quantity })}`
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
                size="sm"
                onClick={onAddSessionInventoryItem}
                className="h-8 gap-1 border-emerald-500/35 bg-background text-xs font-medium text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-300"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden />
                {tDental("addInventoryItemButton")}
              </Button>
            </div>
          )}

          {/* Custom material / procedure line */}
          <div className="grid gap-2 sm:grid-cols-12">
            <Input
              value={customItemCode}
              onChange={(e) => onCustomItemCodeChange(e.target.value)}
              placeholder={tDental("itemCodePlaceholder")}
              className="h-8 bg-background font-mono text-xs uppercase sm:col-span-2"
            />
            <Input
              value={customItemDesc}
              onChange={(e) => onCustomItemDescChange(e.target.value)}
              placeholder={tDental("customMaterialPlaceholder")}
              className="h-8 bg-background text-xs sm:col-span-5"
            />
            <Input
              type="number"
              min={1}
              value={customItemQty}
              onChange={(e) => onCustomItemQtyChange(Number(e.target.value))}
              className="h-8 bg-background text-xs tabular-nums sm:col-span-1"
            />
            <Input
              type="number"
              min={0}
              step="0.01"
              value={customItemUnitPrice}
              onChange={(e) =>
                onCustomItemUnitPriceChange(Number(e.target.value))
              }
              placeholder={tDental("unitPricePlaceholder")}
              className="h-8 bg-background text-xs tabular-nums sm:col-span-2"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!customItemDesc.trim()}
              onClick={onAddCustomSessionItem}
              className="h-8 gap-1 bg-background text-xs sm:col-span-2"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden />
              {tDental("addMaterialButton")}
            </Button>
          </div>

          {sessionItems.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-border/70 bg-background">
              <Table className="text-xs">
                <TableHeader>
                  <TableRow className="bg-emerald-500/6 hover:bg-emerald-500/6">
                    <TableHead className="text-[11px] font-semibold uppercase">
                      {tDental("colDescription")}
                    </TableHead>
                    <TableHead className="w-20 text-center text-[11px] font-semibold uppercase">
                      {tDental("colQty")}
                    </TableHead>
                    <TableHead className="w-28 text-right text-[11px] font-semibold uppercase">
                      {tDental("unitPricePlaceholder")}
                    </TableHead>
                    <TableHead className="w-28 text-right text-[11px] font-semibold uppercase">
                      {tDental("colLineTotal")}
                    </TableHead>
                    <TableHead className="w-10" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sessionItems.map((item) => {
                    const matchedInv = item.inventoryItemId
                      ? practiceContext.inventoryItems.find(
                          (inv) => inv.id === item.inventoryItemId
                        )
                      : null
                    const exceedsStock = Boolean(
                      matchedInv &&
                        matchedInv.track_inventory &&
                        item.quantity > matchedInv.stock_quantity
                    )
                    return (
                      <TableRow key={item.localId}>
                        <TableCell>
                          <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                            {item.code}
                          </span>{" "}
                          <span className="text-foreground">
                            {item.description}
                          </span>
                          {exceedsStock && matchedInv && (
                            <Badge
                              variant="outline"
                              className="ml-2 gap-1 border-amber-500/40 bg-amber-500/15 text-[10px] font-semibold text-amber-700 dark:text-amber-300"
                            >
                              <AlertTriangle className="h-3 w-3" aria-hidden />
                              {tDental("insufficientStockBadge", {
                                available: matchedInv.stock_quantity,
                              })}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-center">
                          <Input
                            type="number"
                            min={1}
                            value={item.quantity}
                            onChange={(e) =>
                              onUpdateSessionItemQty(
                                item.localId,
                                Math.max(1, Number(e.target.value) || 1)
                              )
                            }
                            className="mx-auto h-7 w-14 text-center text-xs tabular-nums"
                          />
                        </TableCell>
                        <TableCell className="text-right">
                          <Input
                            type="number"
                            min={0}
                            step="0.01"
                            value={item.unitPrice}
                            onChange={(e) =>
                              onUpdateSessionItemPrice(
                                item.localId,
                                Math.max(0, Number(e.target.value) || 0)
                              )
                            }
                            className="ml-auto h-7 w-24 text-right text-xs tabular-nums"
                          />
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums">
                          {roundCurrency(
                            item.quantity * item.unitPrice
                          ).toFixed(2)}{" "}
                          {sessionCurrency}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={tDental("removeItemAriaLabel")}
                            onClick={() => onRemoveSessionItem(item.localId)}
                            className="h-7 w-7 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden />
                          </Button>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </div>

        {/* Discounts, Referrals, Family/Friends, Vouchers & Pro-Bono Donations (Soft Violet Accent) */}
        <BillingAdjustmentsEditor
          currency={sessionCurrency}
          discountCodes={practiceContext.discountCodes}
          adjustments={sessionAdjustments}
          appliedPreview={billingTotals.appliedAdjustments}
          onChange={onSessionAdjustmentsChange}
        />

        {/* Live Detailed Session Billing Totals Readout */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/6 px-4 py-3 text-xs tabular-nums">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-300">
              <VitalisIcon name="benefits" size="xs" />
              {tDental("sessionBreakdownTitle")}:
            </span>
            <span className="text-muted-foreground">
              {tDental("appointmentBaseFeeLabel")}:{" "}
              <strong className="text-foreground">
                {billingTotals.appointmentBase.toFixed(2)} {sessionCurrency}
              </strong>
            </span>
            <span className="text-muted-foreground">
              {tDental("itemsSubtotalLabel")}:{" "}
              <strong className="text-foreground">
                {billingTotals.itemsSubtotal.toFixed(2)} {sessionCurrency}
              </strong>
            </span>
            <span className="text-muted-foreground">
              {tDental("grossTotalLabel")}:{" "}
              <strong className="text-foreground">
                {billingTotals.grossTotal.toFixed(2)} {sessionCurrency}
              </strong>
            </span>
            {billingTotals.totalAdjustments > 0 && (
              <span className="text-violet-700 dark:text-violet-300">
                {tDental("adjustmentsTotalLabel")}:{" "}
                <strong>
                  -{billingTotals.totalAdjustments.toFixed(2)} {sessionCurrency}
                </strong>
              </span>
            )}
            <span className="text-foreground">
              {tDental("netCollectibleLabel")}:{" "}
              <strong className="text-sm text-emerald-700 dark:text-emerald-300">
                {billingTotals.netBillableTotal.toFixed(2)} {sessionCurrency}
              </strong>
              {billingTotals.isNonMonetary && (
                <Badge
                  variant="outline"
                  className="ml-1.5 border-emerald-500/40 bg-emerald-500/15 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300"
                >
                  {tDental("nonMonetaryDonationBadge")}
                </Badge>
              )}
            </span>
            {sessionPartnerId && (
              <>
                <span className="text-sky-700 dark:text-sky-300">
                  {tDental("partnerCoverageLabel")} (
                  {billingTotals.effectiveCoverage}%):{" "}
                  <strong>
                    {billingTotals.partnerAmount.toFixed(2)} {sessionCurrency}
                  </strong>
                </span>
                <span className="text-foreground">
                  {tDental("patientCopayLabel")}:{" "}
                  <strong>
                    {billingTotals.patientCopay.toFixed(2)} {sessionCurrency}
                  </strong>
                </span>
              </>
            )}
          </div>
        </div>

        <Separator />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1" role="status" aria-live="polite">
            {feedback && (
              <Alert
                className={`py-2 ${
                  feedback.type === "ok"
                    ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                    : "border-destructive/40 bg-destructive/10 text-destructive"
                }`}
              >
                <AlertDescription className="text-xs font-medium">
                  {feedback.msg}
                </AlertDescription>
              </Alert>
            )}
          </div>
          <Button
            type="button"
            disabled={isPending}
            onClick={onSaveSession}
            className="h-9 w-full gap-1.5 text-xs font-semibold shadow-2xs sm:w-auto"
          >
            <Save className="h-3.5 w-3.5" aria-hidden />
            {isPending ? tCommon("loading") : tDental("saveSession")}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
