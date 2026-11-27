"use client"

/**
 * @file profile-financial-analytics.tsx
 * @description Profile financial ledger, period earnings analytics (day, week, month,
 * custom period), transaction detail inspection, and payment audit built with
 * shadcn/ui Card, Button, Select, Input, Badge, and Table primitives.
 */

import { Fragment, useMemo, useState } from "react"
import { useLocale, useTranslations } from "next-intl"
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  FileSearch,
  Search,
  Wallet,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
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
import { FiscalInvoicePanel } from "@/components/dashboard/fiscal-invoice-panel"
import { computeProfileFinancialAnalytics } from "@/lib/financial/analytics"
import { cn } from "@/lib/utils"
import type { CurrencyCode } from "@/lib/types/clinical"
import type { PaymentMethodType } from "@/lib/types/financial"
import type {
  AnalyticsPeriodPreset,
  GeneratedInvoiceRecord,
  LedgerBalanceItem,
  ProfileTransactionItem,
} from "@/lib/types/financial-analytics"

interface ProfileFinancialAnalyticsProps {
  ledgers: LedgerBalanceItem[]
  transactions: ProfileTransactionItem[]
  title?: string
  subtitle?: string
}

const PERIOD_PRESETS: AnalyticsPeriodPreset[] = [
  "day",
  "week",
  "month",
  "custom",
]

const PAYMENT_METHODS: PaymentMethodType[] = [
  "CASH",
  "BANK_TRANSFER",
  "BINANCE",
  "INSURANCE",
  "CORPORATE_AGREEMENT",
]

function formatMoney(amount: number, currency: CurrencyCode) {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency === "USDT" || currency === "USDC" ? "USD" : currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
      .format(amount)
      .replace("US$", `${currency} `)
  } catch {
    return `${currency} ${amount.toFixed(2)}`
  }
}

export function ProfileFinancialAnalytics({
  ledgers,
  transactions,
  title,
  subtitle,
}: ProfileFinancialAnalyticsProps) {
  const t = useTranslations("Dashboard.financialAnalytics")
  const locale = useLocale()

  const dateTimeFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale === "es" ? "es-AR" : "en-US", {
        dateStyle: "short",
        timeStyle: "short",
      }),
    [locale]
  )

  const formatTimestamp = (raw: string) => {
    const parsed = Date.parse(raw)
    return Number.isNaN(parsed)
      ? raw
      : dateTimeFormatter.format(new Date(parsed))
  }

  const resolvedTitle = title ?? t("defaultTitle")
  const resolvedSubtitle = subtitle ?? t("defaultSubtitle")

  const [preset, setPreset] = useState<AnalyticsPeriodPreset>("month")
  const [customStart, setCustomStart] = useState<string>("")
  const [customEnd, setCustomEnd] = useState<string>("")
  const [statusFilter, setStatusFilter] = useState<"ALL" | "PAID" | "PENDING">(
    "ALL"
  )
  const [methodFilter, setMethodFilter] = useState<"ALL" | PaymentMethodType>(
    "ALL"
  )
  const [search, setSearch] = useState<string>("")
  const [expandedTxId, setExpandedTxId] = useState<string | null>(null)
  const [invoicesByTxId, setInvoicesByTxId] = useState<
    Record<string, GeneratedInvoiceRecord>
  >({})

  const analytics = useMemo(
    () =>
      computeProfileFinancialAnalytics(transactions, {
        preset,
        customStart: customStart || undefined,
        customEnd: customEnd || undefined,
        paymentStatusFilter: statusFilter,
        paymentMethodFilter: methodFilter,
        searchQuery: search,
      }),
    [
      transactions,
      preset,
      customStart,
      customEnd,
      statusFilter,
      methodFilter,
      search,
    ]
  )

  const toggleTxDetails = (txId: string) => {
    setExpandedTxId((prev) => (prev === txId ? null : txId))
  }

  const handleInvoiceGenerated = (
    transactionId: string,
    invoice: GeneratedInvoiceRecord
  ) => {
    setInvoicesByTxId((prev) => ({ ...prev, [transactionId]: invoice }))
  }

  const handleExportCsv = () => {
    const headers = [
      "transaction_id",
      "reference_id",
      "practitioner_id",
      "practitioner_name",
      "service_type",
      "amount",
      "currency",
      "status",
      "payment_status",
      "payment_method",
      "payment_reference",
      "external_gateway_id",
      "is_corporate_billing",
      "billed_to_partner_id",
      "partner_name",
      "invoice_id",
      "paid_at",
      "created_at",
    ]

    const rows = analytics.filteredTransactions.map((tx) => {
      const meta = (tx.metadata ?? {}) as Record<string, unknown>
      const practitionerName =
        tx.practitioner_name ??
        (typeof meta.practitioner_name === "string"
          ? meta.practitioner_name
          : "")
      const partnerName =
        tx.partner_name ??
        (typeof meta.partner_name === "string" ? meta.partner_name : "")
      const metaInvoiceNumber =
        typeof meta.invoice_number === "string" ? meta.invoice_number : ""

      return [
        tx.id,
        tx.reference_id,
        tx.practitioner_id,
        practitionerName,
        tx.service_type,
        tx.amount.toFixed(2),
        tx.currency,
        tx.status,
        tx.payment_status,
        tx.payment_method ?? "",
        tx.payment_reference ?? "",
        tx.external_gateway_id ?? "",
        String(tx.is_corporate_billing),
        tx.billed_to_partner_id ?? "",
        partnerName,
        invoicesByTxId[tx.id]?.invoice_number ??
          metaInvoiceNumber ??
          tx.invoice_id ??
          "",
        tx.paid_at ?? "",
        tx.created_at,
      ]
        .map((val) => `"${String(val).replaceAll('"', '""')}"`)
        .join(",")
    })

    const csv = [headers.join(","), ...rows].join("\n")
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `financial-audit-${preset}-${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <Card className="border-t-2 border-t-emerald-500/70 shadow-2xs">
      <CardHeader className="flex flex-col gap-3 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <img
            src="/icons/module-ledger.svg"
            alt=""
            width={32}
            height={32}
            aria-hidden="true"
            className="h-8 w-8 shrink-0"
          />
          <div>
            <CardTitle className="text-base font-semibold text-foreground sm:text-lg">
              {resolvedTitle}
            </CardTitle>
            <CardDescription className="text-xs">
              {resolvedSubtitle}
            </CardDescription>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleExportCsv}
          className="h-8 gap-1.5 self-start border-emerald-500/35 text-xs font-medium sm:self-auto"
        >
          <Download className="h-3.5 w-3.5" aria-hidden />
          {t("exportCsv")}
        </Button>
      </CardHeader>

      <CardContent className="space-y-6 pt-0">
        {/* 1. Settled Ledger Balances */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-emerald-700 uppercase dark:text-emerald-300">
            <Wallet className="h-3.5 w-3.5" aria-hidden />
            <span>{t("currentLedgerBalances")}</span>
          </div>
          {ledgers.length === 0 ? (
            <div className="rounded-lg border border-dashed p-4 text-xs text-muted-foreground">
              {t("emptyLedgers")}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {ledgers.map((item) => (
                <Card
                  key={item.id}
                  className="border-emerald-500/25 bg-emerald-500/4 shadow-none"
                >
                  <CardContent className="p-3.5">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <Badge
                        variant="outline"
                        className="border-emerald-500/35 bg-background font-mono text-[11px] font-semibold text-foreground"
                      >
                        {item.currency}
                      </Badge>
                      <span className="text-[11px]">{t("ledgerBadge")}</span>
                    </div>
                    <p className="mt-2 text-xl font-bold text-foreground tabular-nums">
                      {formatMoney(item.balance_amount, item.currency)}
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {t("updatedAt", {
                        date: formatTimestamp(item.updated_at),
                      })}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>

        {/* 2. Period Selector & Filters */}
        <div className="flex flex-col gap-3 rounded-xl border border-border/70 bg-muted/25 p-3.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            <Calendar
              className="mr-1 h-4 w-4 text-muted-foreground"
              aria-hidden
            />
            {PERIOD_PRESETS.map((id) => (
              <Button
                key={id}
                type="button"
                size="sm"
                variant={preset === id ? "default" : "outline"}
                onClick={() => setPreset(id)}
                className={cn(
                  "h-7 px-2.5 text-xs font-medium",
                  preset === id
                    ? "bg-emerald-600 text-white hover:bg-emerald-700"
                    : "bg-background text-muted-foreground hover:text-foreground"
                )}
              >
                {t(`periods.${id}`)}
              </Button>
            ))}

            {preset === "custom" && (
              <div className="ml-1 flex flex-wrap items-center gap-2 text-xs">
                <Input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  aria-label={t("startDateAria")}
                  className="h-8 w-36 bg-background text-xs"
                />
                <span className="text-muted-foreground">
                  {t("dateRangeSeparator")}
                </span>
                <Input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  aria-label={t("endDateAria")}
                  className="h-8 w-36 bg-background text-xs"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={statusFilter}
              onValueChange={(v) =>
                setStatusFilter(v as "ALL" | "PAID" | "PENDING")
              }
            >
              <SelectTrigger
                aria-label={t("statusFilterAria")}
                className="h-8 w-36 bg-background text-xs"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectGroup>
                  <SelectItem value="ALL">{t("allStatuses")}</SelectItem>
                  <SelectItem value="PAID">{t("paidOnly")}</SelectItem>
                  <SelectItem value="PENDING">{t("pendingOnly")}</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>

            <Select
              value={methodFilter}
              onValueChange={(v) =>
                setMethodFilter(v as "ALL" | PaymentMethodType)
              }
            >
              <SelectTrigger
                aria-label={t("methodFilterAria")}
                className="h-8 w-44 bg-background text-xs"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectGroup>
                  <SelectItem value="ALL">{t("allMethods")}</SelectItem>
                  {PAYMENT_METHODS.map((m) => (
                    <SelectItem key={m} value={m}>
                      {m}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>

            <div className="relative">
              <Search
                className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-muted-foreground"
                aria-hidden
              />
              <Input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("searchPlaceholder")}
                className="h-8 w-48 bg-background pl-8 text-xs"
              />
            </div>
          </div>
        </div>

        {/* 3. Period Analytics */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {analytics.byCurrency.length === 0 ? (
            <div className="col-span-full rounded-lg border border-dashed p-5 text-center text-xs text-muted-foreground">
              {t("emptyTransactions")}
            </div>
          ) : (
            analytics.byCurrency.map((item) => (
              <Card key={item.currency} className="shadow-none">
                <CardContent className="space-y-2 p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold text-foreground">
                      {t("periodSummaryTitle", { currency: item.currency })}
                    </span>
                    <Badge variant="secondary" className="text-[10px]">
                      {t("paidRatio", {
                        paid: item.paidCount,
                        total: item.txCount,
                      })}
                    </Badge>
                  </div>

                  <div className="flex items-center justify-between text-sm">
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                      {t("earningsLabel")}
                    </span>
                    <strong className="font-semibold text-foreground tabular-nums">
                      {formatMoney(item.settledEarnings, item.currency)}
                    </strong>
                  </div>

                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Clock
                        className="h-3.5 w-3.5 text-amber-500"
                        aria-hidden
                      />
                      {t("pendingLabel")}
                    </span>
                    <span className="tabular-nums">
                      {formatMoney(item.pendingAmount, item.currency)}
                    </span>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>

        {/* 4. Transactions & Payment Audit Table */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              <FileSearch className="h-3.5 w-3.5" aria-hidden />
              <span>
                {t("auditTrailTitle", {
                  count: analytics.filteredTransactions.length,
                })}
              </span>
            </div>
            <span className="text-[11px] text-muted-foreground">
              {t("clickToInspect")}
            </span>
          </div>

          <div className="overflow-hidden rounded-xl border border-border">
            <Table className="text-xs">
              <TableHeader>
                <TableRow className="bg-emerald-500/5 hover:bg-emerald-500/5">
                  <TableHead
                    className="w-8 px-2"
                    aria-label={t("expandColumnAria")}
                  />
                  <TableHead className="text-[11px] font-semibold uppercase">
                    {t("columns.date")}
                  </TableHead>
                  <TableHead className="text-[11px] font-semibold uppercase">
                    {t("columns.serviceRef")}
                  </TableHead>
                  <TableHead className="text-[11px] font-semibold uppercase">
                    {t("columns.methodRef")}
                  </TableHead>
                  <TableHead className="text-[11px] font-semibold uppercase">
                    {t("columns.status")}
                  </TableHead>
                  <TableHead className="text-right text-[11px] font-semibold uppercase">
                    {t("columns.amount")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {analytics.filteredTransactions.map((tx) => {
                  const isExpanded = expandedTxId === tx.id
                  const extRef =
                    tx.payment_reference || tx.external_gateway_id || "—"
                  const meta = (tx.metadata ?? {}) as Record<string, unknown>
                  const practitionerName =
                    tx.practitioner_name ??
                    (typeof meta.practitioner_name === "string"
                      ? meta.practitioner_name
                      : null)
                  const partnerName =
                    tx.partner_name ??
                    (typeof meta.partner_name === "string"
                      ? meta.partner_name
                      : null)
                  const referenceLabel =
                    tx.reference_label ??
                    (typeof meta.reference_label === "string"
                      ? meta.reference_label
                      : null)
                  const metaInvoiceNumber =
                    typeof meta.invoice_number === "string"
                      ? meta.invoice_number
                      : null

                  return (
                    <Fragment key={tx.id}>
                      <TableRow
                        onClick={() => toggleTxDetails(tx.id)}
                        className="cursor-pointer"
                      >
                        <TableCell className="px-2 text-muted-foreground">
                          {isExpanded ? (
                            <ChevronUp className="h-3.5 w-3.5" aria-hidden />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" aria-hidden />
                          )}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-muted-foreground tabular-nums">
                          {formatTimestamp(tx.paid_at || tx.created_at)}
                        </TableCell>
                        <TableCell>
                          <div className="font-medium text-foreground">
                            {referenceLabel || tx.service_type}
                          </div>
                          <div className="font-mono text-[11px] text-muted-foreground">
                            {t("refShort", {
                              ref: tx.reference_id.slice(0, 8),
                              tx: tx.id.slice(0, 8),
                            })}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="font-medium text-foreground">
                            {tx.payment_method ?? "—"}
                            {tx.is_corporate_billing
                              ? t("corporateSuffix")
                              : ""}
                          </div>
                          <div className="font-mono text-[11px] text-muted-foreground">
                            {t("extRef", { ref: extRef })}
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <Badge
                            variant="outline"
                            className={
                              tx.payment_status === "PAID"
                                ? "border-emerald-500/35 bg-emerald-500/12 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300"
                                : "border-amber-500/35 bg-amber-500/12 text-[10px] font-semibold text-amber-700 dark:text-amber-300"
                            }
                          >
                            {tx.payment_status} · {tx.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-semibold whitespace-nowrap text-foreground tabular-nums">
                          {formatMoney(tx.amount, tx.currency)}
                        </TableCell>
                      </TableRow>

                      {isExpanded && (
                        <TableRow className="bg-emerald-500/3 hover:bg-emerald-500/3">
                          <TableCell colSpan={6} className="space-y-4 p-4">
                            <div className="grid gap-3 rounded-lg border bg-background p-3.5 text-[11px] sm:grid-cols-2 lg:grid-cols-3">
                              <div>
                                <span className="text-muted-foreground">
                                  {t("details.practitioner")}
                                </span>
                                <p className="mt-0.5 text-xs font-medium text-foreground">
                                  {practitionerName ||
                                    t("details.defaultPractitioner")}
                                </p>
                                <p className="mt-0.5 font-mono text-[10px] break-all text-muted-foreground">
                                  {t("details.idPrefix", {
                                    id: tx.practitioner_id,
                                  })}
                                </p>
                              </div>
                              <div>
                                <span className="text-muted-foreground">
                                  {t("details.referenceId")}
                                </span>
                                <p className="mt-0.5 text-xs font-medium text-foreground">
                                  {referenceLabel || tx.service_type}
                                </p>
                                <p className="mt-0.5 font-mono text-[10px] break-all text-muted-foreground">
                                  {t("details.idPrefix", {
                                    id: tx.reference_id,
                                  })}
                                </p>
                              </div>
                              <div>
                                <span className="text-muted-foreground">
                                  {t("details.transactionId")}
                                </span>
                                <p className="mt-0.5 font-mono font-medium break-all text-foreground">
                                  {tx.id}
                                </p>
                              </div>
                              <div>
                                <span className="text-muted-foreground">
                                  {t("details.paymentReference")}
                                </span>
                                <p className="mt-0.5 font-mono font-medium break-all text-foreground">
                                  {tx.payment_reference || "—"}
                                </p>
                              </div>
                              <div>
                                <span className="text-muted-foreground">
                                  {t("details.externalGatewayId")}
                                </span>
                                <p className="mt-0.5 font-mono font-medium break-all text-foreground">
                                  {tx.external_gateway_id || "—"}
                                </p>
                              </div>
                              <div>
                                <span className="text-muted-foreground">
                                  {t("details.corporateBilling")}
                                </span>
                                <p className="mt-0.5 text-xs font-medium text-foreground">
                                  {tx.is_corporate_billing
                                    ? partnerName || t("details.defaultPartner")
                                    : t("details.directLabel")}
                                </p>
                                {tx.billed_to_partner_id && (
                                  <p className="mt-0.5 font-mono text-[10px] break-all text-muted-foreground">
                                    {t("details.partnerIdPrefix", {
                                      id: tx.billed_to_partner_id,
                                    })}
                                  </p>
                                )}
                              </div>
                              <div>
                                <span className="text-muted-foreground">
                                  {t("details.invoiceId")}
                                </span>
                                <p className="mt-0.5 font-mono font-medium break-all text-foreground">
                                  {invoicesByTxId[tx.id]?.invoice_number ||
                                    metaInvoiceNumber ||
                                    tx.invoice_id ||
                                    "—"}
                                </p>
                              </div>
                              <div>
                                <span className="text-muted-foreground">
                                  {t("details.paidAt")}
                                </span>
                                <p className="mt-0.5 font-medium text-foreground">
                                  {tx.paid_at
                                    ? formatTimestamp(tx.paid_at)
                                    : t("details.notPaidYet")}
                                </p>
                              </div>
                              <div>
                                <span className="text-muted-foreground">
                                  {t("details.createdAt")}
                                </span>
                                <p className="mt-0.5 font-medium text-foreground">
                                  {formatTimestamp(tx.created_at)}
                                </p>
                              </div>
                            </div>

                            <FiscalInvoicePanel
                              transaction={tx}
                              onInvoiceGenerated={handleInvoiceGenerated}
                            />
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
