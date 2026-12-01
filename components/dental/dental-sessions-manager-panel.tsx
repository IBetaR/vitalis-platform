"use client"

/**
 * @file dental-sessions-manager-panel.tsx
 * @description Dedicated, clean clinical & financial management view for saved
 * dental/orthodontic sessions. Displays KPI summaries, filterable session history,
 * linked appointment status, clinical FDI findings, and a mobile-first Settlement
 * & Detail Dialog that synchronizes `odontogram_sessions`, `appointments`,
 * `clinical_records`, and `financial_transactions`.
 */

import React, { useMemo, useState, useTransition } from "react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import {
  ArrowUpRight,
  CalendarCheck2,
  CalendarPlus,
  CheckCircle2,
  CreditCard,
  Eye,
  FileText,
  Link2Off,
  RotateCcw,
  Search,
} from "lucide-react"
import { CurrencyIcon } from "@/components/common/currency-badge"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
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
import { VitalisIcon } from "@/components/ui/vitalis-icon"
import { updateDentalSessionBillingAction } from "@/app/actions/dental-odontogram"
import type { PatientOdontologyAppointmentOption } from "@/app/actions/appointments"
import {
  CURRENCIES,
  PAYMENT_METHODS,
  roundCurrency,
  toOdontologyCurrency,
  type EditableSessionLine,
} from "@/components/dental/dental-suite-shared"
import { cn } from "@/lib/utils"
import type {
  CurrencyCode,
  DentalBillingPartnerOption,
  DentalCondition,
  DentalTreatmentQuote,
  OdontogramSessionRecord,
} from "@/lib/types/dental"
import type { PaymentMethodType } from "@/lib/types/financial"

type SessionFilterMode = "all" | "unpaid" | "paid" | "unlinked"

export interface DentalSessionsManagerPanelProps {
  patientId: string
  selectedPracticeId: string
  sessions: OdontogramSessionRecord[]
  appointments: PatientOdontologyAppointmentOption[]
  quotes: DentalTreatmentQuote[]
  partners: DentalBillingPartnerOption[]
  conditions: DentalCondition[]
  canMutate: boolean
  locale: "en" | "es"
  dateFormatter: Intl.DateTimeFormat
  onFeedback: (feedback: { type: "ok" | "err"; msg: string } | null) => void
  onUpdated: () => Promise<void> | void
  onLoadSessionIntoChart?: (session: OdontogramSessionRecord) => void
  onCreateReportForSession?: (session: OdontogramSessionRecord) => void
  onCreateAppointmentForSession?: (
    session: OdontogramSessionRecord
  ) => Promise<string | null>
}

export function DentalSessionsManagerPanel({
  patientId,
  selectedPracticeId,
  sessions,
  appointments,
  quotes,
  partners,
  conditions,
  canMutate,
  locale,
  dateFormatter,
  onFeedback,
  onUpdated,
  onLoadSessionIntoChart,
  onCreateReportForSession,
  onCreateAppointmentForSession,
}: DentalSessionsManagerPanelProps) {
  const tDental = useTranslations("DentalSuite")
  const tForm = useTranslations("ClinicalRecordForm")
  const [isPending, startTransition] = useTransition()

  const [filterMode, setFilterMode] = useState<SessionFilterMode>("all")
  const [searchQuery, setSearchQuery] = useState("")

  // Active Session Detail & Payment Modal State
  const [activeSession, setActiveSession] =
    useState<OdontogramSessionRecord | null>(null)
  const [editAppointmentId, setEditAppointmentId] = useState<string>("")
  const [editQuoteId, setEditQuoteId] = useState<string>("")
  const [editBasePrice, setEditBasePrice] = useState<number>(0)
  const [editCurrency, setEditCurrency] = useState<CurrencyCode>("USD")
  const [editPaid, setEditPaid] = useState<boolean>(false)
  const [editPaymentMethod, setEditPaymentMethod] = useState<string>("")
  const [editPartnerId, setEditPartnerId] = useState<string>("")
  const [editCoveragePct, setEditCoveragePct] = useState<number>(0)
  const [editItems, setEditItems] = useState<EditableSessionLine[]>([])

  const appointmentMap = useMemo(
    () => new Map(appointments.map((a) => [a.id, a])),
    [appointments]
  )
  const quoteMap = useMemo(
    () => new Map(quotes.map((q) => [q.id, q])),
    [quotes]
  )
  const partnerMap = useMemo(
    () => new Map(partners.map((p) => [p.id, p])),
    [partners]
  )
  const conditionMap = useMemo(
    () => new Map(conditions.map((c) => [c.id, c])),
    [conditions]
  )

  // KPI aggregations
  const kpis = useMemo(() => {
    let linkedCount = 0
    let unpaidCount = 0
    let paidCount = 0
    let totalFindings = 0
    const paidByCurrency = new Map<CurrencyCode, number>()
    const pendingByCurrency = new Map<CurrencyCode, number>()

    for (const sess of sessions) {
      if (sess.appointment_id) linkedCount += 1
      totalFindings += sess.entries?.length ?? 0

      const summary = sess.billing_summary
      const currency = toOdontologyCurrency(summary?.currency ?? "USD")
      const net = roundCurrency(
        Number(summary?.net_billable_total ?? summary?.gross_total ?? 0)
      )
      const isPaid = Boolean(summary?.is_paid || summary?.is_non_monetary)

      if (isPaid) {
        paidCount += 1
        paidByCurrency.set(
          currency,
          roundCurrency((paidByCurrency.get(currency) ?? 0) + net)
        )
      } else {
        unpaidCount += 1
        pendingByCurrency.set(
          currency,
          roundCurrency((pendingByCurrency.get(currency) ?? 0) + net)
        )
      }
    }

    return {
      totalSessions: sessions.length,
      linkedCount,
      unpaidCount,
      paidCount,
      totalFindings,
      paidTotals: Array.from(paidByCurrency.entries()),
      pendingTotals: Array.from(pendingByCurrency.entries()),
    }
  }, [sessions])

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return sessions.filter((sess) => {
      const summary = sess.billing_summary
      const isPaid = Boolean(summary?.is_paid || summary?.is_non_monetary)

      if (filterMode === "unpaid" && isPaid) return false
      if (filterMode === "paid" && !isPaid) return false
      if (filterMode === "unlinked" && sess.appointment_id) return false

      if (!q) return true
      const teethMatch = (sess.entries ?? []).some((e) =>
        String(e.tooth_fdi).includes(q)
      )
      const notesMatch = (sess.session_notes ?? "").toLowerCase().includes(q)
      const itemsMatch = (summary?.line_items ?? []).some(
        (li) =>
          li.code.toLowerCase().includes(q) ||
          li.description.toLowerCase().includes(q)
      )
      const numMatch = `#${sess.session_number}`.includes(q)
      return teethMatch || notesMatch || itemsMatch || numMatch
    })
  }, [sessions, filterMode, searchQuery])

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
    return {
      safeBase,
      itemsSubtotal,
      grossTotal,
      partnerAmount,
      patientCopay,
      effectiveCoverage,
    }
  }, [editBasePrice, editItems, editPartnerId, editCoveragePct])

  const openSessionModal = (
    sess: OdontogramSessionRecord,
    presetSettlePaid = false
  ) => {
    const summary = sess.billing_summary
    const linkedAppt = sess.appointment_id
      ? appointmentMap.get(sess.appointment_id)
      : undefined

    setActiveSession(sess)
    setEditAppointmentId(sess.appointment_id ?? "")
    setEditQuoteId(sess.quote_id ?? summary?.quote_id ?? "")
    setEditBasePrice(
      Number(summary?.appointment_base_price ?? linkedAppt?.price ?? 0)
    )
    setEditCurrency(
      toOdontologyCurrency(summary?.currency ?? linkedAppt?.currency ?? "USD")
    )
    setEditPaid(presetSettlePaid ? true : Boolean(summary?.is_paid))
    setEditPaymentMethod(
      summary?.payment_method ?? (presetSettlePaid ? "CASH" : "")
    )
    setEditPartnerId(sess.partner_id ?? summary?.partner_id ?? "")
    setEditCoveragePct(Number(summary?.partner_coverage_pct ?? 0))
    setEditItems(
      (summary?.line_items ?? [])
        .filter((item) => item.source !== "APPOINTMENT_BASE")
        .map((item, idx) => ({
          localId: item.id ?? `sess-${sess.id}-${idx}`,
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

  const handlePersistSessionBilling = (forcePaid?: boolean) => {
    if (!activeSession || !patientId || !canMutate) return
    const nextPaid = forcePaid !== undefined ? forcePaid : editPaid
    const resolvedMethod =
      editPaymentMethod ||
      (nextPaid ? (editPartnerId ? "CORPORATE_AGREEMENT" : "CASH") : "")

    onFeedback(null)
    startTransition(async () => {
      const res = await updateDentalSessionBillingAction({
        sessionId: activeSession.id,
        patientId,
        practiceId:
          activeSession.practice_id ??
          activeSession.billing_summary?.practice_id ??
          (selectedPracticeId || null),
        appointmentId: editAppointmentId || null,
        quoteId: editQuoteId || null,
        appointmentBasePrice: editTotals.safeBase,
        currency: editCurrency,
        isPaid: nextPaid,
        paymentMethod: resolvedMethod
          ? (resolvedMethod as PaymentMethodType)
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

      setActiveSession(null)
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

  const formatDateSafe = (iso: string) => {
    const ms = Date.parse(iso)
    return Number.isNaN(ms) ? iso : dateFormatter.format(new Date(ms))
  }

  return (
    <div className="min-w-0 space-y-4">
      {/* Executive KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="border-t-2 border-t-indigo-500/70 shadow-2xs">
          <CardContent className="space-y-1 p-3.5 sm:p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                {tDental("sessionsManager.kpiTotalSessions")}
              </span>
              <VitalisIcon name="records" size="xs" />
            </div>
            <div className="text-xl font-bold tabular-nums sm:text-2xl">
              {kpis.totalSessions}
            </div>
            <p className="text-xs text-muted-foreground">
              {tDental("sessionsManager.kpiLinkedCount", {
                count: kpis.linkedCount,
              })}
            </p>
          </CardContent>
        </Card>

        <Card className="border-t-2 border-t-emerald-500/70 shadow-2xs">
          <CardContent className="space-y-1 p-3.5 sm:p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                {tDental("sessionsManager.kpiCollected")}
              </span>
              <VitalisIcon name="ledger" size="xs" active />
            </div>
            <div className="flex flex-wrap items-center gap-2 text-lg font-bold text-emerald-700 tabular-nums sm:text-xl dark:text-emerald-400">
              {kpis.paidTotals.length === 0 ? (
                <span>0.00 USD</span>
              ) : (
                kpis.paidTotals.map(([curr, amt]) => (
                  <span key={curr} className="inline-flex items-center gap-1">
                    <CurrencyIcon code={curr} />
                    <span>
                      {amt.toFixed(2)} {curr}
                    </span>
                  </span>
                ))
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {tDental("sessionsManager.kpiPaidSessions", {
                count: kpis.paidCount,
              })}
            </p>
          </CardContent>
        </Card>

        <Card className="border-t-2 border-t-amber-500/70 shadow-2xs">
          <CardContent className="space-y-1 p-3.5 sm:p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                {tDental("sessionsManager.kpiPending")}
              </span>
              <CreditCard className="size-4 text-amber-600 dark:text-amber-400" />
            </div>
            <div className="flex flex-wrap items-center gap-2 text-lg font-bold text-amber-700 tabular-nums sm:text-xl dark:text-amber-400">
              {kpis.pendingTotals.length === 0 ? (
                <span>0.00 USD</span>
              ) : (
                kpis.pendingTotals.map(([curr, amt]) => (
                  <span key={curr} className="inline-flex items-center gap-1">
                    <CurrencyIcon code={curr} />
                    <span>
                      {amt.toFixed(2)} {curr}
                    </span>
                  </span>
                ))
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {tDental("sessionsManager.kpiUnpaidSessions", {
                count: kpis.unpaidCount,
              })}
            </p>
          </CardContent>
        </Card>

        <Card className="border-t-2 border-t-teal-500/70 shadow-2xs">
          <CardContent className="space-y-1 p-3.5 sm:p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                {tDental("sessionsManager.kpiFindings")}
              </span>
              <VitalisIcon name="odontology" size="xs" />
            </div>
            <div className="text-xl font-bold tabular-nums sm:text-2xl">
              {kpis.totalFindings}
            </div>
            <p className="text-xs text-muted-foreground">
              {tDental("sessionsManager.kpiFindingsHint")}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filter Bar & Full Sessions Ledger Table */}
      <Card className="min-w-0 border-border/80 shadow-2xs">
        <CardHeader className="space-y-3 pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold sm:text-base">
              <VitalisIcon name="ledger" size="sm" />
              <span>
                {tDental("sessionsManager.tableTitle", {
                  count: filteredSessions.length,
                })}
              </span>
            </CardTitle>

            <Button asChild variant="outline" size="sm" className="h-8 text-xs">
              <Link href="/dashboard/appointments">
                <CalendarCheck2 className="size-3.5" />
                <span>{tDental("sessionsManager.openAgendaLink")}</span>
                <ArrowUpRight className="size-3.5" />
              </Link>
            </Button>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  {
                    id: "all",
                    label: tDental("sessionsManager.filterAll"),
                    count: sessions.length,
                  },
                  {
                    id: "unpaid",
                    label: tDental("sessionsManager.filterUnpaid"),
                    count: kpis.unpaidCount,
                  },
                  {
                    id: "paid",
                    label: tDental("sessionsManager.filterPaid"),
                    count: kpis.paidCount,
                  },
                  {
                    id: "unlinked",
                    label: tDental("sessionsManager.filterUnlinked"),
                    count: sessions.length - kpis.linkedCount,
                  },
                ] as const
              ).map((pill) => {
                const active = filterMode === pill.id
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setFilterMode(pill.id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors",
                      active
                        ? "border-primary/45 bg-primary/10 text-primary"
                        : "border-border/70 bg-muted/30 text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                    )}
                  >
                    <span>{pill.label}</span>
                    <span className="rounded bg-background/80 px-1.5 py-0.5 font-mono text-xs tabular-nums">
                      {pill.count}
                    </span>
                  </button>
                )
              })}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={tDental("sessionsManager.searchPlaceholder")}
                className="h-8 pl-8 text-xs"
              />
            </div>
          </div>
        </CardHeader>

        <CardContent className="overflow-x-auto p-0">
          {filteredSessions.length === 0 ? (
            <div className="p-6 text-center text-xs text-muted-foreground sm:text-sm">
              {sessions.length === 0
                ? tDental("noSavedSessionsYet")
                : tDental("sessionsManager.noMatchingSessions")}
            </div>
          ) : (
            <Table className="text-xs">
              <TableHeader>
                <TableRow className="bg-muted/35 hover:bg-muted/35">
                  <TableHead className="font-semibold">
                    {tDental("colSession")}
                  </TableHead>
                  <TableHead className="font-semibold">
                    {tDental("linkedAppointmentLabel")}
                  </TableHead>
                  <TableHead className="font-semibold">
                    {tDental("billingPayerLabel")}
                  </TableHead>
                  <TableHead className="font-semibold">
                    {tDental("colBillingStatus")}
                  </TableHead>
                  <TableHead className="text-right font-semibold">
                    {tDental("netCollectibleLabel")}
                  </TableHead>
                  <TableHead className="text-right font-semibold">
                    {tDental("colActions")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredSessions.map((sess) => {
                  const summary = sess.billing_summary
                  const linkedAppt = sess.appointment_id
                    ? appointmentMap.get(sess.appointment_id)
                    : undefined
                  const linkedQuote = sess.quote_id
                    ? quoteMap.get(sess.quote_id)
                    : undefined
                  const partnerId =
                    sess.partner_id ?? summary?.partner_id ?? null
                  const partnerName =
                    summary?.partner_name ??
                    (partnerId ? partnerMap.get(partnerId)?.name : null)

                  const currency = toOdontologyCurrency(
                    summary?.currency ?? linkedAppt?.currency ?? "USD"
                  )
                  const netAmount = Number(
                    summary?.net_billable_total ??
                      summary?.gross_total ??
                      linkedAppt?.price ??
                      0
                  )
                  const isPaid = Boolean(summary?.is_paid)
                  const isNonMonetary = Boolean(summary?.is_non_monetary)
                  const paymentMethod = summary?.payment_method ?? null
                  const findings = sess.entries ?? []
                  const distinctTeeth = Array.from(
                    new Set(findings.map((f) => f.tooth_fdi))
                  ).slice(0, 4)

                  return (
                    <TableRow key={sess.id} className="align-top">
                      {/* 1. Session # + Date + Clinical Findings Preview */}
                      <TableCell className="space-y-1 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-foreground">
                            {tDental("sessionNumberLabel", {
                              number: sess.session_number,
                            })}
                          </span>
                          <Badge
                            variant="secondary"
                            className="font-mono text-xs tabular-nums"
                          >
                            {findings.length}{" "}
                            {tDental("sessionsManager.findingsShort")}
                          </Badge>
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {formatDateSafe(sess.recorded_at)}
                        </div>
                        {distinctTeeth.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1 pt-0.5 font-mono text-xs text-muted-foreground">
                            <span>FDI:</span>
                            {distinctTeeth.map((fdi) => (
                              <span
                                key={fdi}
                                className="rounded bg-muted px-1.5 py-0.5 text-foreground"
                              >
                                {fdi}
                              </span>
                            ))}
                            {findings.length > distinctTeeth.length && (
                              <span>+{findings.length - distinctTeeth.length}</span>
                            )}
                          </div>
                        )}
                      </TableCell>

                      {/* 2. Linked Appointment */}
                      <TableCell className="py-3">
                        {sess.appointment_id ? (
                          <div className="space-y-1">
                            <Badge
                              variant="outline"
                              className="gap-1 border-sky-500/35 bg-sky-500/10 text-xs font-medium text-sky-700 dark:text-sky-300"
                            >
                              <CalendarCheck2 className="size-3" />
                              <span>
                                {linkedAppt
                                  ? formatDateSafe(linkedAppt.scheduledAt)
                                  : tDental("linkedAppointmentBadge")}
                              </span>
                            </Badge>
                            {linkedAppt && (
                              <div className="font-mono text-xs text-muted-foreground">
                                {linkedAppt.status} · {linkedAppt.serviceType}
                              </div>
                            )}
                          </div>
                        ) : (
                          <Badge
                            variant="outline"
                            className="gap-1 border-amber-500/35 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300"
                          >
                            <Link2Off className="size-3" />
                            <span>
                              {tDental("sessionsManager.unlinkedWalkInBadge")}
                            </span>
                          </Badge>
                        )}
                      </TableCell>

                      {/* 3. Payer & Linked Quote */}
                      <TableCell className="space-y-1 py-3">
                        <div className="font-medium text-foreground">
                          {partnerName || tDental("particularSelfPayOption")}
                        </div>
                        {summary?.partner_coverage_pct ? (
                          <div className="text-xs text-muted-foreground">
                            {tDental("partnerCoverageLabel")}:{" "}
                            {summary.partner_coverage_pct}%
                          </div>
                        ) : null}
                        {(linkedQuote || summary?.quote_number) && (
                          <Badge
                            variant="outline"
                            className="font-mono text-xs"
                          >
                            {linkedQuote?.quote_number ?? summary?.quote_number}
                          </Badge>
                        )}
                      </TableCell>

                      {/* 4. Payment Status & Method */}
                      <TableCell className="space-y-1 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge
                            variant="outline"
                            className={
                              isPaid
                                ? "border-emerald-500/35 bg-emerald-500/12 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
                                : isNonMonetary
                                  ? "border-violet-500/35 bg-violet-500/12 text-xs font-semibold text-violet-700 dark:text-violet-300"
                                  : "border-amber-500/35 bg-amber-500/12 text-xs font-semibold text-amber-700 dark:text-amber-300"
                            }
                          >
                            {isNonMonetary
                              ? tDental("nonMonetaryDonationBadge")
                              : isPaid
                                ? tDental("paidShort")
                                : tDental("unpaidShort")}
                          </Badge>
                        </div>
                        {paymentMethod && (
                          <div className="text-xs text-muted-foreground">
                            {tDental(`paymentMethods.${paymentMethod}`)}
                          </div>
                        )}
                      </TableCell>

                      {/* 5. Net Total */}
                      <TableCell className="py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5 font-mono text-xs font-bold tabular-nums sm:text-sm">
                          <CurrencyIcon code={currency} />
                          <span>
                            {netAmount.toFixed(2)} {currency}
                          </span>
                        </div>
                        {summary &&
                          summary.partner_coverage_amount > 0 && (
                            <div className="text-xs text-muted-foreground tabular-nums">
                              {tDental("patientCopayLabel")}:{" "}
                              {summary.patient_copay_amount.toFixed(2)}
                            </div>
                          )}
                      </TableCell>

                      {/* 6. Clean Row Actions */}
                      <TableCell className="py-3 text-right">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          {canMutate && !isPaid && !isNonMonetary && (
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => openSessionModal(sess, true)}
                              className="h-8 gap-1 bg-emerald-600 px-2.5 text-xs font-semibold text-white hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                            >
                              <CreditCard className="size-3.5" />
                              <span>
                                {tDental("sessionsManager.settleNowCta")}
                              </span>
                            </Button>
                          )}

                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => openSessionModal(sess, false)}
                            className="h-8 gap-1 px-2.5 text-xs"
                          >
                            <Eye className="size-3.5" />
                            <span>
                              {canMutate
                                ? tDental("sessionsManager.manageCta")
                                : tDental("sessionsManager.inspectCta")}
                            </span>
                          </Button>

                          {canMutate && onCreateReportForSession && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => onCreateReportForSession(sess)}
                              title={tDental("sessionsManager.reportFromSession")}
                              aria-label={tDental(
                                "sessionsManager.reportFromSession"
                              )}
                              className="size-8"
                            >
                              <FileText className="size-3.5" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Dedicated Session Detail, Appointment Link & Payment Settlement Dialog */}
      <Dialog
        open={Boolean(activeSession)}
        onOpenChange={(open) => {
          if (!open) setActiveSession(null)
        }}
      >
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
          {activeSession && (
            <>
              <DialogHeader>
                <DialogTitle className="flex flex-wrap items-center gap-2">
                  <span>
                    {tDental("sessionNumberLabel", {
                      number: activeSession.session_number,
                    })}
                  </span>
                  <Badge variant="outline" className="font-mono text-xs">
                    {formatDateSafe(activeSession.recorded_at)}
                  </Badge>
                </DialogTitle>
                <DialogDescription>
                  {tDental("sessionsManager.modalDescription")}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 text-xs sm:text-sm">
                {/* A. Clinical Snapshot */}
                <div className="space-y-2.5 rounded-xl border border-border/70 bg-muted/25 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                      {tDental("sessionsManager.clinicalSnapshotHeading")}
                    </span>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {onLoadSessionIntoChart && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            onLoadSessionIntoChart(activeSession)
                            setActiveSession(null)
                          }}
                          className="h-7 gap-1 px-2.5 text-xs"
                        >
                          <RotateCcw className="size-3" />
                          <span>
                            {tDental("sessionsManager.loadIntoOdontogramCta")}
                          </span>
                        </Button>
                      )}
                      {canMutate && onCreateReportForSession && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            const target = activeSession
                            setActiveSession(null)
                            onCreateReportForSession(target)
                          }}
                          className="h-7 gap-1 px-2.5 text-xs"
                        >
                          <FileText className="size-3" />
                          <span>
                            {tDental("sessionsManager.reportFromSession")}
                          </span>
                        </Button>
                      )}
                    </div>
                  </div>

                  {activeSession.session_notes && (
                    <p className="rounded-lg bg-background/80 p-2.5 text-xs leading-relaxed text-foreground">
                      {activeSession.session_notes}
                    </p>
                  )}

                  {(activeSession.entries ?? []).length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {activeSession.entries.map((entry, idx) => {
                        const cond = conditionMap.get(entry.condition_id)
                        return (
                          <Badge
                            key={`${entry.tooth_fdi}-${entry.surface}-${idx}`}
                            variant="outline"
                            className="gap-1.5 bg-background text-xs font-normal"
                          >
                            <span
                              className="size-2 rounded-full"
                              style={{
                                backgroundColor: cond?.color_hex ?? "#0d9488",
                              }}
                            />
                            <strong className="font-mono tabular-nums">
                              {entry.tooth_fdi}
                            </strong>
                            <span className="text-muted-foreground">
                              [{entry.surface}]
                            </span>
                            <span>
                              {cond
                                ? locale === "es"
                                  ? cond.name_es
                                  : cond.name_en
                                : entry.condition_id}
                            </span>
                          </Badge>
                        )
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      {tDental("noFindingsYet")}
                    </p>
                  )}
                </div>

                {/* B. Appointment & Quote Linkage */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <Label className="text-xs">
                        {tDental("linkedAppointmentLabel")}
                      </Label>
                      {canMutate &&
                        !editAppointmentId &&
                        onCreateAppointmentForSession && (
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => {
                              startTransition(async () => {
                                const newId =
                                  await onCreateAppointmentForSession(
                                    activeSession
                                  )
                                if (newId) setEditAppointmentId(newId)
                              })
                            }}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                          >
                            <CalendarPlus className="size-3" />
                            <span>{tDental("createAppointmentForSession")}</span>
                          </button>
                        )}
                    </div>
                    <Select
                      disabled={!canMutate}
                      value={editAppointmentId || "__NONE__"}
                      onValueChange={(v) =>
                        setEditAppointmentId(v === "__NONE__" ? "" : v)
                      }
                    >
                      <SelectTrigger className="h-9 w-full text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent position="popper">
                        <SelectGroup>
                          <SelectItem value="__NONE__">
                            {tDental("noAppointmentEmergency")}
                          </SelectItem>
                          {appointments.map((appt) => (
                            <SelectItem key={appt.id} value={appt.id}>
                              {formatDateSafe(appt.scheduledAt)} · {appt.status}{" "}
                              ({appt.price} {appt.currency})
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs">
                      {tDental("baseBudgetLabel")}
                    </Label>
                    <Select
                      disabled={!canMutate}
                      value={editQuoteId || "__NONE__"}
                      onValueChange={(v) =>
                        setEditQuoteId(v === "__NONE__" ? "" : v)
                      }
                    >
                      <SelectTrigger className="h-9 w-full text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent position="popper">
                        <SelectGroup>
                          <SelectItem value="__NONE__">
                            {tDental("noBaseBudgetOption")}
                          </SelectItem>
                          {quotes.map((q) => (
                            <SelectItem key={q.id} value={q.id}>
                              {q.quote_number} · {q.status} ({q.gross_amount}{" "}
                              {q.currency})
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <Separator />

                {/* C. Itemized Billing & Payment Method Controls */}
                <div className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1">
                      <Label className="text-xs">
                        {tDental("appointmentBaseFeeLabel")}
                      </Label>
                      <Input
                        type="number"
                        min={0}
                        step="0.01"
                        disabled={!canMutate}
                        value={editBasePrice}
                        onChange={(e) =>
                          setEditBasePrice(Number(e.target.value))
                        }
                        className="h-9 text-xs tabular-nums"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs">
                        {tDental("currencyLabel")}
                      </Label>
                      <Select
                        disabled={!canMutate}
                        value={editCurrency}
                        onValueChange={(v) =>
                          setEditCurrency(v as CurrencyCode)
                        }
                      >
                        <SelectTrigger className="h-9 w-full font-mono text-xs">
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

                    <div className="space-y-1">
                      <Label className="text-xs">
                        {tDental("paymentMethodLabel")}
                      </Label>
                      <Select
                        disabled={!canMutate}
                        value={editPaymentMethod || "__UNSPECIFIED__"}
                        onValueChange={(v) =>
                          setEditPaymentMethod(v === "__UNSPECIFIED__" ? "" : v)
                        }
                      >
                        <SelectTrigger className="h-9 w-full text-xs">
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
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1 sm:col-span-2">
                      <Label className="text-xs">
                        {tDental("billingPayerLabel")}
                      </Label>
                      <Select
                        disabled={!canMutate}
                        value={editPartnerId || "__PARTICULAR__"}
                        onValueChange={(val) => {
                          const next = val === "__PARTICULAR__" ? "" : val
                          setEditPartnerId(next)
                          if (!next) setEditCoveragePct(0)
                        }}
                      >
                        <SelectTrigger className="h-9 w-full text-xs">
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

                    <div className="space-y-1">
                      <Label className="text-xs">
                        {tDental("coveragePercentPlaceholder")}
                      </Label>
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        disabled={!canMutate || !editPartnerId}
                        value={editPartnerId ? editCoveragePct : 0}
                        onChange={(e) =>
                          setEditCoveragePct(Number(e.target.value))
                        }
                        className="h-9 text-xs tabular-nums"
                      />
                    </div>
                  </div>

                  {/* Itemized Session Lines */}
                  {editItems.length > 0 && (
                    <div className="space-y-1.5 rounded-lg border border-border/70 p-2.5">
                      <div className="text-xs font-semibold text-muted-foreground">
                        {tDental("sessionItemsTitle", {
                          count: editItems.length,
                        })}
                      </div>
                      <div className="space-y-1.5">
                        {editItems.map((item) => (
                          <div
                            key={item.localId}
                            className="grid grid-cols-12 items-center gap-2 text-xs"
                          >
                            <div className="col-span-6 truncate font-medium">
                              <span className="font-mono text-muted-foreground">
                                {item.code}
                              </span>{" "}
                              {item.description}
                            </div>
                            <div className="col-span-2">
                              <Input
                                type="number"
                                min={1}
                                disabled={!canMutate}
                                value={item.quantity}
                                onChange={(e) => {
                                  const qty = Math.max(
                                    1,
                                    Number(e.target.value) || 1
                                  )
                                  setEditItems((prev) =>
                                    prev.map((r) =>
                                      r.localId === item.localId
                                        ? { ...r, quantity: qty }
                                        : r
                                    )
                                  )
                                }}
                                className="h-8 text-xs tabular-nums"
                              />
                            </div>
                            <div className="col-span-4">
                              <Input
                                type="number"
                                min={0}
                                step="0.01"
                                disabled={!canMutate}
                                value={item.unitPrice}
                                onChange={(e) => {
                                  const price = Math.max(
                                    0,
                                    Number(e.target.value) || 0
                                  )
                                  setEditItems((prev) =>
                                    prev.map((r) =>
                                      r.localId === item.localId
                                        ? { ...r, unitPrice: price }
                                        : r
                                    )
                                  )
                                }}
                                className="h-8 text-right text-xs tabular-nums"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Totals & Paid Checkbox */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/25 bg-primary/5 p-3">
                    <div className="space-y-0.5 text-xs tabular-nums">
                      <div>
                        <span className="text-muted-foreground">
                          {tDental("grossTotalLabel")}:
                        </span>{" "}
                        <strong className="font-mono text-sm text-foreground">
                          {editTotals.grossTotal.toFixed(2)} {editCurrency}
                        </strong>
                      </div>
                      {editPartnerId && (
                        <div className="text-muted-foreground">
                          {tDental("partnerCoverageLabel")}:{" "}
                          {editTotals.partnerAmount.toFixed(2)} ·{" "}
                          {tDental("patientCopayLabel")}:{" "}
                          <strong className="text-foreground">
                            {editTotals.patientCopay.toFixed(2)} {editCurrency}
                          </strong>
                        </div>
                      )}
                    </div>

                    {canMutate && (
                      <Label
                        htmlFor="modal-session-paid"
                        className="flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-xs font-semibold"
                      >
                        <Checkbox
                          id="modal-session-paid"
                          checked={editPaid}
                          onCheckedChange={(checked) =>
                            setEditPaid(Boolean(checked))
                          }
                        />
                        <span>{tDental("paidShort")}</span>
                      </Label>
                    )}
                  </div>
                </div>
              </div>

              <DialogFooter className="gap-2 sm:justify-between">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setActiveSession(null)}
                >
                  {tDental("cancelAction")}
                </Button>

                {canMutate && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isPending}
                      onClick={() => handlePersistSessionBilling()}
                    >
                      {tDental("updateBillingButton")}
                    </Button>

                    {!activeSession.billing_summary?.is_paid && (
                      <Button
                        type="button"
                        disabled={isPending}
                        onClick={() => handlePersistSessionBilling(true)}
                        className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                      >
                        <CheckCircle2 className="size-4" />
                        <span>
                          {tDental("sessionsManager.confirmSettleButton")}
                        </span>
                      </Button>
                    )}
                  </div>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
