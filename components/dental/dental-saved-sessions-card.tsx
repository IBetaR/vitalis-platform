"use client"

/**
 * @file dental-saved-sessions-card.tsx
 * @description Saved odontogram sessions and billing sync history table with
 * self-contained inline billing edit controls using shadcn/ui primitives and VitalisIcon.
 */

import React, { useMemo, useState, useTransition } from "react"
import { useTranslations } from "next-intl"
import { CheckCircle2, Pencil } from "lucide-react"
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { VitalisIcon } from "@/components/ui/vitalis-icon"
import { updateDentalSessionBillingAction } from "@/app/actions/dental-odontogram"
import {
  CURRENCIES,
  roundCurrency,
  toOdontologyCurrency,
  type EditableSessionLine,
} from "@/components/dental/dental-suite-shared"
import type {
  CurrencyCode,
  DentalBillingPartnerOption,
  OdontogramSessionRecord,
} from "@/lib/types/dental"
import type { PaymentMethodType } from "@/lib/types/financial"

export interface DentalSavedSessionsCardProps {
  patientId: string
  selectedPracticeId: string
  sessions: OdontogramSessionRecord[]
  partners: DentalBillingPartnerOption[]
  canMutate: boolean
  dateFormatter: Intl.DateTimeFormat
  onFeedback: (feedback: { type: "ok" | "err"; msg: string } | null) => void
  onUpdated: () => Promise<void> | void
}

export function DentalSavedSessionsCard({
  patientId,
  selectedPracticeId,
  sessions,
  partners,
  canMutate,
  dateFormatter,
  onFeedback,
  onUpdated,
}: DentalSavedSessionsCardProps) {
  const tForm = useTranslations("ClinicalRecordForm")
  const tDental = useTranslations("DentalSuite")
  const [isPending, startTransition] = useTransition()

  const [editingSessionId, setEditingSessionId] = useState<string | null>(null)
  const [editBasePrice, setEditBasePrice] = useState<number>(0)
  const [editCurrency, setEditCurrency] = useState<CurrencyCode>("USD")
  const [editPaid, setEditPaid] = useState<boolean>(false)
  const [editPartnerId, setEditPartnerId] = useState<string>("")
  const [editCoveragePct, setEditCoveragePct] = useState<number>(0)
  const [editPaymentMethod, setEditPaymentMethod] = useState<string>("")
  const [editItems, setEditItems] = useState<EditableSessionLine[]>([])

  const editTotals = useMemo(() => {
    const safeBase = Math.max(0, Number(editBasePrice) || 0)
    const itemsSubtotal = roundCurrency(
      editItems.reduce(
        (acc, item) =>
          acc + Math.max(1, item.quantity) * Math.max(0, item.unitPrice),
        0
      )
    )
    const grossTotal = roundCurrency(safeBase + itemsSubtotal)
    const effectiveCoverage = editPartnerId
      ? Math.min(100, Math.max(0, Number(editCoveragePct) || 0))
      : 0
    const partnerAmount = roundCurrency((grossTotal * effectiveCoverage) / 100)
    const patientCopay = roundCurrency(Math.max(0, grossTotal - partnerAmount))
    return { grossTotal, partnerAmount, patientCopay, effectiveCoverage }
  }, [editBasePrice, editItems, editPartnerId, editCoveragePct])

  const handleStartEditSavedSession = (sess: OdontogramSessionRecord) => {
    const summary = sess.billing_summary
    setEditingSessionId(sess.id)
    setEditBasePrice(Number(summary?.appointment_base_price ?? 0))
    setEditCurrency(toOdontologyCurrency(summary?.currency ?? "USD"))
    setEditPaid(Boolean(summary?.is_paid))
    setEditPartnerId(sess.partner_id ?? summary?.partner_id ?? "")
    setEditCoveragePct(Number(summary?.partner_coverage_pct ?? 0))
    setEditPaymentMethod(summary?.payment_method ?? "")
    setEditItems(
      (summary?.line_items ?? [])
        .filter((item) => item.source !== "APPOINTMENT_BASE")
        .map((item, idx) => ({
          localId: item.id ?? `edit-${sess.id}-${idx}`,
          source: item.source,
          quoteItemId: item.quote_item_id ?? null,
          tariffId: item.tariff_id ?? null,
          inventoryItemId: item.inventory_item_id ?? null,
          itemType: item.item_type ?? null,
          code: item.code,
          description: item.description,
          toothFdi: item.tooth_fdi ?? null,
          surface: item.surface ?? null,
          quantity: Math.max(1, Number(item.quantity ?? 1)),
          unitPrice: Math.max(0, Number(item.unit_price ?? 0)),
          unitCost: Math.max(0, Number(item.unit_cost ?? 0)),
        }))
    )
  }

  const handleSaveEditedSessionBilling = (sess: OdontogramSessionRecord) => {
    if (!patientId || !canMutate) return
    onFeedback(null)
    startTransition(async () => {
      const res = await updateDentalSessionBillingAction({
        sessionId: sess.id,
        patientId,
        practiceId:
          sess.practice_id ??
          sess.billing_summary?.practice_id ??
          (selectedPracticeId || null),
        appointmentId: sess.appointment_id ?? null,
        quoteId: sess.quote_id ?? null,
        appointmentBasePrice: Math.max(0, Number(editBasePrice) || 0),
        currency: editCurrency,
        isPaid: editPaid,
        paymentMethod: editPaymentMethod
          ? (editPaymentMethod as PaymentMethodType)
          : null,
        partnerId: editPartnerId || null,
        isCorporateBilling: Boolean(editPartnerId),
        partnerCoveragePct: editTotals.effectiveCoverage,
        items: editItems.map((item) => ({
          id: item.localId,
          source: item.source,
          quoteItemId: item.quoteItemId ?? null,
          tariffId: item.tariffId ?? null,
          inventoryItemId: item.inventoryItemId ?? null,
          itemType: item.itemType ?? null,
          code: item.code,
          description: item.description,
          toothFdi: item.toothFdi ?? null,
          surface: item.surface ?? null,
          quantity: Math.max(1, item.quantity),
          unitPrice: Math.max(0, item.unitPrice),
          unitCost: Math.max(0, item.unitCost ?? 0),
        })),
      })

      if (!res.success) {
        onFeedback({ type: "err", msg: res.error ?? tForm("toastError") })
        return
      }
      setEditingSessionId(null)
      const warnings = res.data?.inventoryWarnings ?? []
      if (warnings.length > 0) {
        const summaryList = warnings
          .map((w) => `${w.sku} (${w.requested}/${w.available})`)
          .join(", ")
        onFeedback({
          type: "err",
          msg: tDental("sessionSavedWithStockWarning", { items: summaryList }),
        })
      } else {
        onFeedback({ type: "ok", msg: tDental("billingUpdatedMessage") })
      }
      await onUpdated()
    })
  }

  return (
    <Card className="min-w-0 border-t-2 border-t-indigo-500/70 shadow-2xs">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2.5 text-xs font-semibold tracking-wide text-indigo-700 uppercase dark:text-indigo-300">
          <VitalisIcon name="ledger" size="md" />
          <span>
            {tDental("savedSessionsTitle", {
              count: sessions.length,
            })}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="overflow-x-auto p-0">
        {sessions.length === 0 ? (
          <p className="px-5 pb-5 text-xs text-muted-foreground">
            {tDental("noSavedSessionsYet")}
          </p>
        ) : (
          <Table className="text-xs">
            <TableHeader>
              <TableRow className="bg-indigo-500/5 hover:bg-indigo-500/5">
                <TableHead className="text-[11px] font-semibold uppercase">
                  {tDental("colSession")}
                </TableHead>
                <TableHead className="text-[11px] font-semibold uppercase">
                  {tDental("colDate")}
                </TableHead>
                <TableHead className="text-[11px] font-semibold uppercase">
                  {tDental("colBillingStatus")}
                </TableHead>
                <TableHead className="text-right text-[11px] font-semibold uppercase">
                  {tDental("colLineTotal")}
                </TableHead>
                <TableHead className="text-right text-[11px] font-semibold uppercase">
                  {tDental("colActions")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sessions.slice(0, 8).map((sess) => {
                const summary = sess.billing_summary
                const isEditing = editingSessionId === sess.id
                const parsedDate = Date.parse(sess.recorded_at)
                const formattedDate = Number.isNaN(parsedDate)
                  ? sess.recorded_at
                  : dateFormatter.format(new Date(parsedDate))
                const displayAmount =
                  summary?.net_billable_total ?? summary?.gross_total ?? 0

                return (
                  <React.Fragment key={sess.id}>
                    <TableRow>
                      <TableCell className="font-semibold text-foreground">
                        {tDental("sessionNumberLabel", {
                          number: sess.session_number,
                        })}
                        {sess.appointment_id && (
                          <Badge
                            variant="outline"
                            className="ml-2 border-sky-500/35 bg-sky-500/10 text-[10px] font-medium text-sky-700 dark:text-sky-300"
                          >
                            {tDental("linkedAppointmentBadge")}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {formattedDate}
                      </TableCell>
                      <TableCell>
                        {summary ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge
                              variant="outline"
                              className={
                                summary.is_paid
                                  ? "border-emerald-500/35 bg-emerald-500/12 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300"
                                  : "border-amber-500/35 bg-amber-500/12 text-[10px] font-semibold text-amber-700 dark:text-amber-300"
                              }
                            >
                              {summary.is_paid
                                ? tDental("paidShort")
                                : tDental("unpaidShort")}
                            </Badge>
                            {summary.is_non_monetary && (
                              <Badge
                                variant="outline"
                                className="border-violet-500/35 bg-violet-500/10 text-[10px] text-violet-700 dark:text-violet-300"
                              >
                                {tDental("nonMonetaryDonationBadge")}
                              </Badge>
                            )}
                          </div>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {summary
                          ? `${Number(displayAmount).toFixed(2)} ${summary.currency}`
                          : "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        {canMutate && !isEditing && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => handleStartEditSavedSession(sess)}
                            className="h-7 gap-1 px-2 text-[11px]"
                          >
                            <Pencil className="h-3 w-3" aria-hidden />
                            {tDental("editBillingButton")}
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>

                    {isEditing && (
                      <TableRow className="bg-indigo-500/4 hover:bg-indigo-500/4">
                        <TableCell colSpan={5} className="p-3.5">
                          <div className="space-y-3 rounded-lg border border-indigo-500/25 bg-card p-3">
                            <div className="grid gap-2.5 sm:grid-cols-6">
                              <div className="min-w-0 space-y-1">
                                <Label className="text-[10px] text-muted-foreground">
                                  {tDental("appointmentBaseFeeLabel")}
                                </Label>
                                <Input
                                  type="number"
                                  min={0}
                                  step="0.01"
                                  value={editBasePrice}
                                  onChange={(e) =>
                                    setEditBasePrice(Number(e.target.value))
                                  }
                                  className="h-8 text-xs tabular-nums"
                                />
                              </div>
                              <div className="min-w-0 space-y-1">
                                <Label className="text-[10px] text-muted-foreground">
                                  {tDental("currencyLabel")}
                                </Label>
                                <Select
                                  value={editCurrency}
                                  onValueChange={(v) =>
                                    setEditCurrency(v as CurrencyCode)
                                  }
                                >
                                  <SelectTrigger className="h-8 w-full min-w-0 font-mono text-xs">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent position="popper">
                                    <SelectGroup>
                                      {CURRENCIES.map((c) => (
                                        <SelectItem
                                          key={c}
                                          value={c}
                                          className="font-mono"
                                        >
                                          {c}
                                        </SelectItem>
                                      ))}
                                    </SelectGroup>
                                  </SelectContent>
                                </Select>
                              </div>
                              <div className="min-w-0 space-y-1 sm:col-span-2">
                                <Label className="text-[10px] text-muted-foreground">
                                  {tDental("billingPayerLabel")}
                                </Label>
                                <Select
                                  value={editPartnerId || "__PARTICULAR__"}
                                  onValueChange={(val) => {
                                    const next =
                                      val === "__PARTICULAR__" ? "" : val
                                    setEditPartnerId(next)
                                    if (!next) setEditCoveragePct(0)
                                  }}
                                >
                                  <SelectTrigger className="h-8 w-full min-w-0 text-xs">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent position="popper">
                                    <SelectGroup>
                                      <SelectItem value="__PARTICULAR__">
                                        {tDental("particularSelfPayOption")}
                                      </SelectItem>
                                      {partners.map((p) => (
                                        <SelectItem key={p.id} value={p.id}>
                                          {p.name}
                                        </SelectItem>
                                      ))}
                                    </SelectGroup>
                                  </SelectContent>
                                </Select>
                              </div>
                              <div className="min-w-0 space-y-1">
                                <Label className="text-[10px] text-muted-foreground">
                                  {tDental("coveragePercentPlaceholder")}
                                </Label>
                                <Input
                                  type="number"
                                  min={0}
                                  max={100}
                                  disabled={!editPartnerId}
                                  value={editPartnerId ? editCoveragePct : 0}
                                  onChange={(e) =>
                                    setEditCoveragePct(Number(e.target.value))
                                  }
                                  className="h-8 text-xs tabular-nums"
                                />
                              </div>
                              <div className="flex items-end">
                                <Label
                                  htmlFor={`edit-paid-${sess.id}`}
                                  className="flex h-8 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-input bg-background px-2 text-xs font-medium"
                                >
                                  <Checkbox
                                    id={`edit-paid-${sess.id}`}
                                    checked={editPaid}
                                    onCheckedChange={(checked) =>
                                      setEditPaid(Boolean(checked))
                                    }
                                  />
                                  <span>{tDental("paidShort")}</span>
                                </Label>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                              <span className="text-muted-foreground">
                                {tDental("grossTotalLabel")}:{" "}
                                <strong className="text-foreground">
                                  {editTotals.grossTotal.toFixed(2)}{" "}
                                  {editCurrency}
                                </strong>
                                {editPartnerId
                                  ? ` · ${tDental("partnerCoverageLabel")}: ${editTotals.partnerAmount.toFixed(2)} · ${tDental("patientCopayLabel")}: ${editTotals.patientCopay.toFixed(2)}`
                                  : ""}
                              </span>
                              <div className="flex items-center gap-2">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setEditingSessionId(null)}
                                  className="h-7 text-xs"
                                >
                                  {tDental("cancelAction")}
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={isPending}
                                  onClick={() =>
                                    handleSaveEditedSessionBilling(sess)
                                  }
                                  className="h-7 gap-1 text-xs"
                                >
                                  <CheckCircle2
                                    className="h-3.5 w-3.5"
                                    aria-hidden
                                  />
                                  {tDental("updateBillingButton")}
                                </Button>
                              </div>
                            </div>
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </React.Fragment>
                )
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}
