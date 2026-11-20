"use client"

/**
 * @file profile-financial-analytics.tsx
 * @description Profile financial ledger, period earnings analytics (day, week, month,
 * custom period), transaction detail inspection, and payment audit component.
 */

import { Fragment, useMemo, useState } from "react"
import { useTranslations } from "next-intl"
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
import { FiscalInvoicePanel } from "@/components/dashboard/fiscal-invoice-panel"
import { computeProfileFinancialAnalytics } from "@/lib/financial/analytics"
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
    <section className="space-y-6 rounded-xl border bg-card p-6 shadow-xs">
      {/* Header + Export */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-lg font-semibold text-foreground">
            {resolvedTitle}
          </h3>
          <p className="text-xs text-muted-foreground">{resolvedSubtitle}</p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-1.5 self-start rounded-lg border bg-background px-3 py-1.5 text-xs font-medium text-foreground shadow-2xs transition-colors hover:bg-muted sm:self-auto"
        >
          <Download className="h-3.5 w-3.5" aria-hidden />
          {t("exportCsv")}
        </button>
      </div>

      {/* 1. Settled Ledger Balances */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-medium tracking-wider text-muted-foreground uppercase">
          <Wallet className="h-3.5 w-3.5 text-emerald-600" aria-hidden />
          <span>{t("currentLedgerBalances")}</span>
        </div>
        {ledgers.length === 0 ? (
          <div className="rounded-lg border border-dashed p-4 text-xs text-muted-foreground">
            {t("emptyLedgers")}
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {ledgers.map((item) => (
              <div
                key={item.id}
                className="rounded-lg border bg-muted/30 p-3.5"
              >
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="font-mono font-semibold text-foreground">
                    {item.currency}
                  </span>
                  <span>{t("ledgerBadge")}</span>
                </div>
                <p className="mt-1 text-xl font-bold text-foreground tabular-nums">
                  {formatMoney(item.balance_amount, item.currency)}
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {t("updatedAt", {
                    date: new Date(item.updated_at).toLocaleString(),
                  })}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 2. Period Selector & Filters */}
      <div className="flex flex-col gap-3 rounded-lg border bg-muted/20 p-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          <Calendar
            className="mr-1 h-4 w-4 text-muted-foreground"
            aria-hidden
          />
          {PERIOD_PRESETS.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setPreset(id)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                preset === id
                  ? "bg-emerald-600 text-white"
                  : "bg-background text-muted-foreground hover:text-foreground"
              }`}
            >
              {t(`periods.${id}`)}
            </button>
          ))}

          {preset === "custom" && (
            <div className="ml-1 flex flex-wrap items-center gap-2 text-xs">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                aria-label={t("startDateAria")}
                className="rounded-md border bg-background px-2 py-1 text-xs"
              />
              <span className="text-muted-foreground">
                {t("dateRangeSeparator")}
              </span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                aria-label={t("endDateAria")}
                className="rounded-md border bg-background px-2 py-1 text-xs"
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "ALL" | "PAID" | "PENDING")
            }
            aria-label={t("statusFilterAria")}
            className="rounded-md border bg-background px-2.5 py-1.5 text-xs"
          >
            <option value="ALL">{t("allStatuses")}</option>
            <option value="PAID">{t("paidOnly")}</option>
            <option value="PENDING">{t("pendingOnly")}</option>
          </select>

          <select
            value={methodFilter}
            onChange={(e) =>
              setMethodFilter(e.target.value as "ALL" | PaymentMethodType)
            }
            aria-label={t("methodFilterAria")}
            className="rounded-md border bg-background px-2.5 py-1.5 text-xs"
          >
            <option value="ALL">{t("allMethods")}</option>
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search
              className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-muted-foreground"
              aria-hidden
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("searchPlaceholder")}
              className="rounded-md border bg-background py-1.5 pr-2.5 pl-8 text-xs"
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
            <div
              key={item.currency}
              className="space-y-2 rounded-lg border bg-background p-4"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-foreground">
                  {t("periodSummaryTitle", { currency: item.currency })}
                </span>
                <span className="text-[11px] text-muted-foreground">
                  {t("paidRatio", {
                    paid: item.paidCount,
                    total: item.txCount,
                  })}
                </span>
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
                  <Clock className="h-3.5 w-3.5 text-amber-500" aria-hidden />
                  {t("pendingLabel")}
                </span>
                <span className="tabular-nums">
                  {formatMoney(item.pendingAmount, item.currency)}
                </span>
              </div>
            </div>
          ))
        )}
      </div>

      {/* 4. Transactions & Payment Audit Table */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-medium tracking-wider text-muted-foreground uppercase">
            <FileSearch
              className="h-3.5 w-3.5 text-muted-foreground"
              aria-hidden
            />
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

        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-left text-xs">
            <thead className="border-b bg-muted/50 text-muted-foreground">
              <tr>
                <th
                  className="w-8 px-2 py-2.5 font-medium"
                  aria-label={t("expandColumnAria")}
                />
                <th className="px-3 py-2.5 font-medium">{t("columns.date")}</th>
                <th className="px-3 py-2.5 font-medium">
                  {t("columns.serviceRef")}
                </th>
                <th className="px-3 py-2.5 font-medium">
                  {t("columns.methodRef")}
                </th>
                <th className="px-3 py-2.5 font-medium">
                  {t("columns.status")}
                </th>
                <th className="px-3 py-2.5 text-right font-medium">
                  {t("columns.amount")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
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
                    <tr
                      onClick={() => toggleTxDetails(tx.id)}
                      className="cursor-pointer transition-colors hover:bg-muted/25"
                    >
                      <td className="px-2 py-2.5 text-muted-foreground">
                        {isExpanded ? (
                          <ChevronUp className="h-3.5 w-3.5" aria-hidden />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" aria-hidden />
                        )}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-muted-foreground">
                        {new Date(tx.paid_at || tx.created_at).toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-foreground">
                          {referenceLabel || tx.service_type}
                        </div>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          {t("refShort", {
                            ref: tx.reference_id.slice(0, 8),
                            tx: tx.id.slice(0, 8),
                          })}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-foreground">
                          {tx.payment_method ?? "—"}
                          {tx.is_corporate_billing ? t("corporateSuffix") : ""}
                        </div>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          {t("extRef", { ref: extRef })}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            tx.payment_status === "PAID"
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                          }`}
                        >
                          {tx.payment_status} · {tx.status}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold whitespace-nowrap text-foreground tabular-nums">
                        {formatMoney(tx.amount, tx.currency)}
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr className="bg-muted/15">
                        <td colSpan={6} className="space-y-4 px-4 py-3.5">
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
                                {t("details.idPrefix", { id: tx.reference_id })}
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
                                  ? new Date(tx.paid_at).toLocaleString()
                                  : t("details.notPaidYet")}
                              </p>
                            </div>
                            <div>
                              <span className="text-muted-foreground">
                                {t("details.createdAt")}
                              </span>
                              <p className="mt-0.5 font-medium text-foreground">
                                {new Date(tx.created_at).toLocaleString()}
                              </p>
                            </div>
                          </div>

                          <FiscalInvoicePanel
                            transaction={tx}
                            onInvoiceGenerated={handleInvoiceGenerated}
                          />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  )
}
