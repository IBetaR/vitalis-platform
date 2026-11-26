"use client"

/**
 * @file invoices-transactions-view.tsx
 * @description Role-aware invoices and transactions details table supporting
 * global inspection for admins/directors/auditors and self-scoped inspection for
 * specialists/practitioners, complete with detail dialog and inline invoice issuance.
 */

import { Fragment, useMemo, useState, useTransition } from "react"
import { useTranslations } from "next-intl"
import {
  Building2,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  FileText,
  Filter,
  Printer,
  ReceiptText,
  Search,
  ShieldCheck,
  User,
} from "lucide-react"
import {
  getInvoicesAndTransactionsLedgerAction,
  type LedgerRowItem,
  type PractitionerOption,
} from "@/app/actions/invoices-ledger"
import { FiscalInvoicePanel } from "@/components/dashboard/fiscal-invoice-panel"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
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
import type { CurrencyCode } from "@/lib/types/clinical"
import type {
  GeneratedInvoiceRecord,
  InvoiceLineItemRecord,
} from "@/lib/types/financial-analytics"

interface InvoicesTransactionsViewProps {
  initialRows: LedgerRowItem[]
  practitioners: PractitionerOption[]
  isAdminView: boolean
  isPatientView?: boolean
  viewerRole: string
}

function formatMoney(amount: number, currency: CurrencyCode | string) {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency:
        currency === "USDT" || currency === "USDC" ? "USD" : String(currency),
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
      .format(amount)
      .replace("US$", `${currency} `)
  } catch {
    return `${currency} ${Number(amount || 0).toFixed(2)}`
  }
}

export function InvoicesTransactionsView({
  initialRows,
  practitioners,
  isAdminView,
  isPatientView = false,
  viewerRole,
}: InvoicesTransactionsViewProps) {
  const t = useTranslations("Dashboard.invoicesLedger")

  const [rows, setRows] = useState<LedgerRowItem[]>(initialRows)
  const [selectedPractitionerId, setSelectedPractitionerId] =
    useState<string>("ALL")
  const [invoiceFilter, setInvoiceFilter] = useState<
    "ALL" | "INVOICED" | "UNINVOICED"
  >("ALL")
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<
    "ALL" | "PAID" | "PENDING"
  >("ALL")
  const [searchQuery, setSearchQuery] = useState<string>("")
  const [expandedRowKey, setExpandedRowKey] = useState<string | null>(null)
  const [inspectedRowKey, setInspectedRowKey] = useState<string | null>(null)
  const [isPendingFilter, startFilterTransition] = useTransition()

  const handlePractitionerChange = (nextId: string) => {
    setSelectedPractitionerId(nextId)
    if (!isAdminView) return

    startFilterTransition(async () => {
      const updated = await getInvoicesAndTransactionsLedgerAction({
        practitionerId: nextId,
      })
      setRows(updated.rows)
    })
  }

  const handleInvoiceGenerated = (
    transactionId: string,
    createdInvoice: GeneratedInvoiceRecord
  ) => {
    setRows((prev) =>
      prev.map((item) => {
        if (item.transaction.id !== transactionId) return item

        const subtotal = Number(createdInvoice.subtotal_amount) || 0
        const tax = Number(createdInvoice.tax_amount) || 0
        const total = Number(createdInvoice.total_amount) || 0

        return {
          ...item,
          invoice: createdInvoice,
          invoiceId: createdInvoice.id,
          invoiceNumber: createdInvoice.invoice_number,
          invoiceStatus: createdInvoice.status,
          concept: createdInvoice.concept || item.concept,
          countryCode: createdInvoice.country_code,
          taxName: createdInvoice.tax_name,
          taxRate: Number(createdInvoice.tax_rate),
          subtotalAmount: subtotal,
          taxAmount: tax,
          totalAmount: total,
          transaction: {
            ...item.transaction,
            invoice_id: createdInvoice.id,
          },
        }
      })
    )
  }

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()

    return rows.filter((item) => {
      if (
        invoiceFilter === "INVOICED" &&
        !item.invoiceNumber &&
        !item.invoiceId
      ) {
        return false
      }
      if (
        invoiceFilter === "UNINVOICED" &&
        (item.invoiceNumber || item.invoiceId)
      ) {
        return false
      }
      if (
        paymentStatusFilter !== "ALL" &&
        item.transaction.payment_status !== paymentStatusFilter
      ) {
        return false
      }
      if (
        isAdminView &&
        selectedPractitionerId !== "ALL" &&
        item.practitionerId !== selectedPractitionerId
      ) {
        return false
      }

      if (!q) return true

      const haystack = [
        item.invoiceNumber ?? "",
        item.invoiceId ?? "",
        item.transaction.id,
        item.transaction.reference_id,
        item.transaction.payment_reference ?? "",
        item.transaction.external_gateway_id ?? "",
        item.concept,
        item.practitionerName,
        item.partnerName ?? "",
        item.patientName ?? "",
        item.countryCode ?? "",
        item.currency,
      ]
        .join(" ")
        .toLowerCase()

      return haystack.includes(q)
    })
  }, [
    rows,
    invoiceFilter,
    paymentStatusFilter,
    isAdminView,
    selectedPractitionerId,
    searchQuery,
  ])

  const summary = useMemo(() => {
    const invoicedCount = filteredRows.filter((r) =>
      Boolean(r.invoiceNumber || r.invoiceId)
    ).length
    const paidCount = filteredRows.filter(
      (r) => r.transaction.payment_status === "PAID"
    ).length

    const totalsByCurrency = new Map<
      string,
      { currency: string; subtotal: number; tax: number; total: number }
    >()

    for (const r of filteredRows) {
      const cur = String(r.currency)
      const current = totalsByCurrency.get(cur) ?? {
        currency: cur,
        subtotal: 0,
        tax: 0,
        total: 0,
      }
      current.subtotal += r.subtotalAmount
      current.tax += r.taxAmount
      current.total += r.totalAmount
      totalsByCurrency.set(cur, current)
    }

    return {
      totalCount: filteredRows.length,
      invoicedCount,
      paidCount,
      totalsByCurrency: Array.from(totalsByCurrency.values()),
    }
  }, [filteredRows])

  const inspectedRow = useMemo(
    () => rows.find((r) => r.key === inspectedRowKey) ?? null,
    [rows, inspectedRowKey]
  )

  const handleExportCsv = () => {
    const headers = [
      "invoice_number",
      "invoice_id",
      "invoice_status",
      "transaction_id",
      "reference_id",
      "practitioner_id",
      "practitioner_name",
      "partner_name",
      "patient_name",
      "concept",
      "country_code",
      "tax_name",
      "tax_rate",
      "subtotal_amount",
      "tax_amount",
      "total_amount",
      "currency",
      "payment_status",
      "payment_method",
      "payment_reference",
      "created_at",
    ]

    const csvRows = filteredRows.map((r) =>
      [
        r.invoiceNumber ?? "",
        r.invoiceId ?? "",
        r.invoiceStatus ?? "",
        r.transaction.id,
        r.transaction.reference_id,
        r.practitionerId,
        r.practitionerName,
        r.partnerName ?? "",
        r.patientName ?? "",
        r.concept,
        r.countryCode ?? "",
        r.taxName ?? "",
        r.taxRate ?? "",
        r.subtotalAmount.toFixed(2),
        r.taxAmount.toFixed(2),
        r.totalAmount.toFixed(2),
        r.currency,
        r.transaction.payment_status,
        r.transaction.payment_method ?? "",
        r.transaction.payment_reference ?? "",
        r.createdAt,
      ]
        .map((val) => `"${String(val).replaceAll('"', '""')}"`)
        .join(",")
    )

    const blob = new Blob([[headers.join(","), ...csvRows].join("\n")], {
      type: "text/csv;charset=utf-8;",
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `invoices-transactions-${isAdminView ? "all" : "personal"}-${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <section className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 rounded-xl border bg-card p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <ReceiptText className="h-5 w-5 text-emerald-600" aria-hidden />
            <h1 className="text-lg font-semibold text-foreground">
              {t("title")}
            </h1>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                isAdminView
                  ? "bg-violet-500/15 text-violet-700 dark:text-violet-300"
                  : isPatientView
                    ? "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                    : "bg-teal-500/15 text-teal-700 dark:text-teal-300"
              }`}
            >
              {isAdminView ? (
                <>
                  <ShieldCheck className="h-3 w-3" aria-hidden />
                  {t("scopeBadges.adminAll")}
                </>
              ) : isPatientView ? (
                <>
                  <User className="h-3 w-3" aria-hidden />
                  {t("scopeBadges.patientOwn")}
                </>
              ) : (
                <>
                  <User className="h-3 w-3" aria-hidden />
                  {t("scopeBadges.specialistOwn")}
                </>
              )}
            </span>
            <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
              {viewerRole}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            {isAdminView
              ? t("subtitleAdmin")
              : isPatientView
                ? t("subtitlePatient")
                : t("subtitleSpecialist")}
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleExportCsv}
          className="gap-1.5 self-start rounded-lg text-xs font-medium sm:self-auto"
        >
          <Download className="h-3.5 w-3.5" aria-hidden />
          {t("exportCsv")}
        </Button>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border bg-card p-4 shadow-2xs">
          <span className="text-[11px] font-medium text-muted-foreground uppercase">
            {t("kpis.totalRecords")}
          </span>
          <p className="mt-1 text-2xl font-bold text-foreground tabular-nums">
            {summary.totalCount}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {t("kpis.invoicedCount", { count: summary.invoicedCount })} ·{" "}
            {t("kpis.paidCount", { count: summary.paidCount })}
          </p>
        </div>

        {summary.totalsByCurrency.slice(0, 3).map((bucket) => (
          <div
            key={bucket.currency}
            className="rounded-xl border bg-card p-4 shadow-2xs"
          >
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-semibold text-foreground">
                {bucket.currency}
              </span>
              <span className="text-[11px] text-muted-foreground">
                {t("kpis.volumeLabel")}
              </span>
            </div>
            <p className="mt-1 text-xl font-bold text-foreground tabular-nums">
              {formatMoney(bucket.total, bucket.currency)}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground tabular-nums">
              {t("kpis.subAndTax", {
                subtotal: formatMoney(bucket.subtotal, bucket.currency),
                tax: formatMoney(bucket.tax, bucket.currency),
              })}
            </p>
          </div>
        ))}
      </div>

      {/* Filters Bar */}
      <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-2xs lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Filter className="h-4 w-4 text-muted-foreground" aria-hidden />

          {!isPatientView && (
            <Select
              value={invoiceFilter}
              onValueChange={(val) =>
                setInvoiceFilter(val as "ALL" | "INVOICED" | "UNINVOICED")
              }
            >
              <SelectTrigger
                aria-label={t("filters.invoiceStatus")}
                className="h-8 w-auto min-w-35 rounded-md bg-background text-xs"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectGroup>
                  <SelectItem value="ALL">{t("filters.allInvoices")}</SelectItem>
                  <SelectItem value="INVOICED">
                    {t("filters.invoicedOnly")}
                  </SelectItem>
                  <SelectItem value="UNINVOICED">
                    {t("filters.uninvoicedOnly")}
                  </SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          )}

          <Select
            value={paymentStatusFilter}
            onValueChange={(val) =>
              setPaymentStatusFilter(val as "ALL" | "PAID" | "PENDING")
            }
          >
            <SelectTrigger
              aria-label={t("filters.paymentStatus")}
              className="h-8 w-auto min-w-35 rounded-md bg-background text-xs"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              <SelectGroup>
                <SelectItem value="ALL">{t("filters.allPayments")}</SelectItem>
                <SelectItem value="PAID">{t("filters.paidOnly")}</SelectItem>
                <SelectItem value="PENDING">
                  {t("filters.pendingOnly")}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>

          {isAdminView && (
            <Select
              value={selectedPractitionerId}
              disabled={isPendingFilter}
              onValueChange={handlePractitionerChange}
            >
              <SelectTrigger
                aria-label={t("filters.practitioner")}
                className="h-8 w-auto min-w-42.5 rounded-md bg-background text-xs"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectGroup>
                  <SelectItem value="ALL">
                    {t("filters.allPractitioners")}
                  </SelectItem>
                  {practitioners.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.fullName}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          )}
        </div>

        <div className="relative w-full lg:w-72">
          <Search
            className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t("filters.searchPlaceholder")}
            className="h-8 rounded-md bg-background pl-8 text-xs"
          />
        </div>
      </div>

      {/* Main Invoices & Transactions Details Table */}
      <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
        <Table className="text-xs">
          <TableHeader className="bg-muted/50">
            <TableRow className="hover:bg-transparent">
              <TableHead
                className="w-8 px-2 py-3 font-medium text-muted-foreground"
                aria-label={t("columns.expand")}
              />
              <TableHead className="px-3 py-3 font-medium text-muted-foreground">
                {t("columns.invoice")}
              </TableHead>
              <TableHead className="px-3 py-3 font-medium text-muted-foreground">
                {t("columns.conceptAndTx")}
              </TableHead>
              {(isAdminView || isPatientView) && (
                <TableHead className="px-3 py-3 font-medium text-muted-foreground">
                  {t("columns.practitioner")}
                </TableHead>
              )}
              <TableHead className="px-3 py-3 font-medium text-muted-foreground">
                {t("columns.payment")}
              </TableHead>
              <TableHead className="px-3 py-3 font-medium text-muted-foreground">
                {t("columns.tax")}
              </TableHead>
              <TableHead className="px-3 py-3 text-right font-medium text-muted-foreground">
                {t("columns.total")}
              </TableHead>
              <TableHead className="px-3 py-3 text-right font-medium text-muted-foreground">
                {t("columns.actions")}
              </TableHead>
            </TableRow>
          </TableHeader>

          <TableBody className="divide-y">
            {filteredRows.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={isAdminView || isPatientView ? 8 : 7}
                  className="px-4 py-8 text-center text-muted-foreground"
                >
                  {t("emptyState")}
                </TableCell>
              </TableRow>
            ) : (
              filteredRows.map((row) => {
                const isExpanded = expandedRowKey === row.key
                const hasInvoice = Boolean(row.invoiceNumber || row.invoiceId)
                const isPaid = row.transaction.payment_status === "PAID"

                return (
                  <Fragment key={row.key}>
                    <TableRow
                      onClick={() =>
                        setExpandedRowKey((prev) =>
                          prev === row.key ? null : row.key
                        )
                      }
                      className="cursor-pointer transition-colors hover:bg-muted/25"
                    >
                      <TableCell className="px-2 py-3 text-muted-foreground">
                        {isExpanded ? (
                          <ChevronUp className="h-3.5 w-3.5" aria-hidden />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" aria-hidden />
                        )}
                      </TableCell>

                      <TableCell className="px-3 py-3 whitespace-nowrap">
                        {hasInvoice ? (
                          <div className="space-y-0.5">
                            <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                              {row.invoiceNumber || row.invoiceId?.slice(0, 8)}
                            </span>
                            <div>
                              <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                                {row.invoiceStatus || t("statuses.issued")}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <span className="rounded bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                            {t("noInvoiceBadge")}
                          </span>
                        )}
                      </TableCell>

                      <TableCell className="px-3 py-3">
                        <div className="font-medium text-foreground">
                          {row.concept}
                        </div>
                        <div className="font-mono text-[10px] text-muted-foreground">
                          {t("txPrefix")} {row.transaction.id.slice(0, 8)} ·{" "}
                          {row.transaction.service_type}
                        </div>
                        <div className="text-[10px] text-muted-foreground">
                          {new Date(row.createdAt).toLocaleString()}
                        </div>
                      </TableCell>

                      {(isAdminView || isPatientView) && (
                        <TableCell className="px-3 py-3">
                          <div className="font-medium text-foreground">
                            {row.practitionerName}
                          </div>
                          {row.partnerName && (
                            <div className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                              <Building2 className="h-3 w-3" aria-hidden />
                              {row.partnerName}
                            </div>
                          )}
                        </TableCell>
                      )}

                      <TableCell className="px-3 py-3">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-medium ${
                            isPaid
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                          }`}
                        >
                          {isPaid ? t("statuses.paid") : t("statuses.pending")}
                        </span>
                        <div className="mt-0.5 text-[10px] text-muted-foreground">
                          {row.transaction.payment_method ?? t("missingValue")}
                        </div>
                      </TableCell>

                      <TableCell className="px-3 py-3 whitespace-nowrap">
                        {row.countryCode || row.taxRate != null ? (
                          <div className="font-mono text-[11px] text-foreground">
                            {row.countryCode ?? t("missingValue")} ·{" "}
                            {row.taxName ?? t("defaultTaxLabel")}{" "}
                            {row.taxRate != null ? `${row.taxRate}%` : ""}
                          </div>
                        ) : (
                          <span className="text-[10px] text-muted-foreground">
                            {t("missingValue")}
                          </span>
                        )}
                        <div className="text-[10px] text-muted-foreground tabular-nums">
                          {formatMoney(row.taxAmount, row.currency)}
                        </div>
                      </TableCell>

                      <TableCell className="px-3 py-3 text-right font-semibold whitespace-nowrap text-foreground tabular-nums">
                        {formatMoney(row.totalAmount, row.currency)}
                      </TableCell>

                      <TableCell
                        onClick={(e) => e.stopPropagation()}
                        className="px-3 py-3 text-right whitespace-nowrap"
                      >
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setInspectedRowKey(row.key)}
                          className="h-7 gap-1 rounded-md px-2.5 text-[11px] font-medium"
                        >
                          <Eye className="h-3 w-3" aria-hidden />
                          {t("inspectAction")}
                        </Button>
                      </TableCell>
                    </TableRow>

                    {isExpanded && (
                      <TableRow className="bg-muted/15 hover:bg-muted/15">
                        <TableCell
                          colSpan={isAdminView || isPatientView ? 8 : 7}
                          className="space-y-3 px-4 py-3.5"
                        >
                          {isPatientView &&
                            Array.isArray(row.invoice?.line_items) &&
                            row.invoice.line_items.length > 0 && (
                              <div className="space-y-1.5">
                                <span className="text-[11px] font-medium text-muted-foreground">
                                  {t("modal.lineItems")}
                                </span>
                                <div className="divide-y rounded-lg border bg-background">
                                  {(
                                    row.invoice
                                      .line_items as InvoiceLineItemRecord[]
                                  ).map((line, i) => (
                                    <div
                                      key={`${line.description}-${i}`}
                                      className="flex items-center justify-between px-3 py-2"
                                    >
                                      <div>
                                        <p className="font-medium text-foreground">
                                          {line.description}
                                        </p>
                                        <p className="text-[10px] text-muted-foreground">
                                          {line.quantity} ×{" "}
                                          {formatMoney(
                                            line.unit_subtotal,
                                            row.currency
                                          )}
                                        </p>
                                      </div>
                                      <span className="font-semibold tabular-nums">
                                        {formatMoney(
                                          line.line_total,
                                          row.currency
                                        )}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                          {Array.isArray(row.invoice?.adjustments) &&
                            row.invoice.adjustments.length > 0 && (
                              <div className="space-y-1.5">
                                <span className="text-[11px] font-medium text-muted-foreground">
                                  {t("modal.adjustmentsHeading")}
                                </span>
                                <div className="divide-y rounded-lg border border-emerald-500/25 bg-emerald-500/5">
                                  {row.invoice.adjustments.map((adj, idx) => (
                                    <div
                                      key={`${adj.code ?? adj.label}-${idx}`}
                                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                                    >
                                      <div>
                                        <p className="font-medium text-foreground">
                                          {adj.label}
                                          {adj.code && (
                                            <span className="ml-1.5 rounded bg-background px-1.5 py-0.5 font-mono text-[10px] ring-1 ring-border">
                                              {adj.code}
                                            </span>
                                          )}
                                        </p>
                                        <p className="text-[10px] text-muted-foreground">
                                          {adj.adjustment_type}
                                          {adj.voucher_reference
                                            ? ` · Ref: ${adj.voucher_reference}`
                                            : ""}
                                          {adj.reason ? ` · ${adj.reason}` : ""}
                                        </p>
                                      </div>
                                      <span className="font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                                        -
                                        {formatMoney(
                                          Number(adj.amount_deducted ?? 0),
                                          row.currency
                                        )}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                          {!isPatientView && (
                            <FiscalInvoicePanel
                              transaction={row.transaction}
                              onInvoiceGenerated={(txId, createdInv) =>
                                handleInvoiceGenerated(txId, createdInv)
                              }
                            />
                          )}
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Full Invoice & Transaction Detail Dialog */}
      <Dialog
        open={Boolean(inspectedRow)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setInspectedRowKey(null)
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto text-xs sm:max-w-2xl">
          {inspectedRow && (
            <>
              <DialogHeader className="border-b pb-3 text-left">
                <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
                  <div className="flex items-center gap-2">
                    <FileText
                      className="h-5 w-5 text-emerald-600"
                      aria-hidden
                    />
                    <div>
                      <DialogTitle className="text-base font-semibold text-foreground">
                        {inspectedRow.invoiceNumber ||
                          t("modal.untitledRecord")}
                      </DialogTitle>
                      <p className="font-mono text-[11px] text-muted-foreground">
                        {inspectedRow.transaction.id}
                      </p>
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => window.print()}
                    className="h-7 gap-1 rounded-md px-2.5 text-[11px] font-medium"
                  >
                    <Printer className="h-3 w-3" aria-hidden />
                    {t("modal.print")}
                  </Button>
                </div>
              </DialogHeader>

              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border bg-muted/25 p-3">
                    <span className="text-[10px] text-muted-foreground uppercase">
                      {t("modal.concept")}
                    </span>
                    <p className="mt-1 font-medium text-foreground">
                      {inspectedRow.concept}
                    </p>
                  </div>
                  <div className="rounded-lg border bg-muted/25 p-3">
                    <span className="text-[10px] text-muted-foreground uppercase">
                      {t("modal.practitioner")}
                    </span>
                    <p className="mt-1 font-medium text-foreground">
                      {inspectedRow.practitionerName}
                    </p>
                    <p className="font-mono text-[10px] text-muted-foreground">
                      {inspectedRow.practitionerId}
                    </p>
                  </div>
                  <div className="rounded-lg border bg-muted/25 p-3">
                    <span className="text-[10px] text-muted-foreground uppercase">
                      {t("modal.amounts")}
                    </span>
                    <p className="mt-1 text-foreground tabular-nums">
                      {t("modal.subtotal")}:{" "}
                      <strong>
                        {formatMoney(
                          inspectedRow.subtotalAmount,
                          inspectedRow.currency
                        )}
                      </strong>
                    </p>
                    <p className="text-foreground tabular-nums">
                      {t("modal.tax")}:{" "}
                      <strong>
                        {formatMoney(
                          inspectedRow.taxAmount,
                          inspectedRow.currency
                        )}
                      </strong>
                    </p>
                    <p className="text-sm font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                      {t("modal.total")}:{" "}
                      {formatMoney(
                        inspectedRow.totalAmount,
                        inspectedRow.currency
                      )}
                      {inspectedRow.invoice?.is_non_monetary && (
                        <span className="ml-2 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold">
                          {t("modal.nonMonetaryBadge")}
                        </span>
                      )}
                    </p>
                    {(Number(inspectedRow.invoice?.discount_total ?? 0) > 0 ||
                      Number(inspectedRow.invoice?.donation_waiver_total ?? 0) >
                        0) && (
                      <p className="text-[11px] text-emerald-700 tabular-nums dark:text-emerald-400">
                        {t("modal.adjustmentsTotal")}: -
                        {formatMoney(
                          Number(inspectedRow.invoice?.discount_total ?? 0) +
                            Number(
                              inspectedRow.invoice?.donation_waiver_total ?? 0
                            ),
                          inspectedRow.currency
                        )}
                      </p>
                    )}
                  </div>
                  <div className="rounded-lg border bg-muted/25 p-3">
                    <span className="text-[10px] text-muted-foreground uppercase">
                      {t("modal.paymentAndFiscal")}
                    </span>
                    <p className="mt-1 text-foreground">
                      {inspectedRow.transaction.payment_status === "PAID"
                        ? t("statuses.paid")
                        : t("statuses.pending")}{" "}
                      ·{" "}
                      {inspectedRow.transaction.payment_method ??
                        t("missingValue")}
                    </p>
                    <p className="font-mono text-[10px] text-muted-foreground">
                      {t("modal.ref")}:{" "}
                      {inspectedRow.transaction.payment_reference ||
                        inspectedRow.transaction.external_gateway_id ||
                        t("missingValue")}
                    </p>
                    <p className="font-mono text-[10px] text-muted-foreground">
                      {t("modal.jurisdiction")}:{" "}
                      {inspectedRow.countryCode || t("missingValue")} (
                      {inspectedRow.taxRate ?? 0}%{" "}
                      {inspectedRow.taxName || t("defaultTaxLabel")})
                    </p>
                  </div>
                </div>

                {Array.isArray(inspectedRow.invoice?.line_items) &&
                  inspectedRow.invoice.line_items.length > 0 && (
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-medium text-muted-foreground">
                        {t("modal.lineItems")}
                      </span>
                      <div className="divide-y rounded-lg border">
                        {(
                          inspectedRow.invoice
                            .line_items as InvoiceLineItemRecord[]
                        ).map((line, i) => (
                          <div
                            key={`${line.description}-${i}`}
                            className="flex items-center justify-between px-3 py-2"
                          >
                            <div>
                              <p className="font-medium text-foreground">
                                {line.description}
                              </p>
                              <p className="text-[10px] text-muted-foreground">
                                {line.quantity} ×{" "}
                                {formatMoney(
                                  line.unit_subtotal,
                                  inspectedRow.currency
                                )}{" "}
                                + {line.tax_rate}%
                              </p>
                            </div>
                            <span className="font-semibold tabular-nums">
                              {formatMoney(
                                line.line_total,
                                inspectedRow.currency
                              )}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                {Array.isArray(inspectedRow.invoice?.adjustments) &&
                  inspectedRow.invoice.adjustments.length > 0 && (
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-medium text-muted-foreground">
                        {t("modal.adjustmentsHeading")}
                      </span>
                      <div className="divide-y rounded-lg border border-emerald-500/25 bg-emerald-500/5">
                        {inspectedRow.invoice.adjustments.map((adj, idx) => (
                          <div
                            key={`${adj.code ?? adj.label}-${idx}`}
                            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                          >
                            <div>
                              <p className="font-medium text-foreground">
                                {adj.label}
                                {adj.code && (
                                  <span className="ml-1.5 rounded bg-background px-1.5 py-0.5 font-mono text-[10px] ring-1 ring-border">
                                    {adj.code}
                                  </span>
                                )}
                              </p>
                              <p className="text-[10px] text-muted-foreground">
                                {adj.adjustment_type}
                                {adj.voucher_reference
                                  ? ` · Ref: ${adj.voucher_reference}`
                                  : ""}
                                {adj.reason ? ` · ${adj.reason}` : ""}
                              </p>
                            </div>
                            <span className="font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                              -
                              {formatMoney(
                                Number(adj.amount_deducted ?? 0),
                                inspectedRow.currency
                              )}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                {!isPatientView && (
                  <FiscalInvoicePanel
                    transaction={inspectedRow.transaction}
                    onInvoiceGenerated={(txId, createdInv) =>
                      handleInvoiceGenerated(txId, createdInv)
                    }
                  />
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  )
}
