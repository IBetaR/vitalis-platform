"use client"

/**
 * @file fiscal-invoice-panel.tsx
 * @description Standalone fiscal invoice creation, region/IVA selector (backed by
 * ClientRegionBadge), confirmation alert dialog, existing-invoice guard, and
 * full invoice details inspection/print panel.
 */

import { useEffect, useMemo, useState } from "react"
import { useTranslations } from "next-intl"
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  Printer,
  ShieldCheck,
  X,
} from "lucide-react"
import {
  generateTransactionInvoiceAction,
  getTransactionInvoiceAction,
} from "@/app/actions/financial"
import {
  calculateInvoiceAmounts,
  getTaxRuleForCountry,
  normalizeCountryCode,
} from "@/lib/financial/tax-compliance"
import {
  ClientRegionBadge,
  detectClientRegion,
  type RegionCountryCode,
} from "@/components/dashboard/client-region-badge"
import type { CurrencyCode } from "@/lib/types/clinical"
import type {
  GeneratedInvoiceRecord,
  InvoiceLineItemRecord,
  ProfileTransactionItem,
} from "@/lib/types/financial-analytics"

interface FiscalInvoicePanelProps {
  transaction: ProfileTransactionItem
  onInvoiceGenerated?: (
    transactionId: string,
    invoice: GeneratedInvoiceRecord
  ) => void
}

const IVA_REGION_OPTIONS: {
  code: RegionCountryCode
  label: string
  defaultIva: number
}[] = [
  { code: "AR", label: "Argentina (AR)", defaultIva: 21 },
  { code: "VE", label: "Venezuela (VE)", defaultIva: 16 },
  { code: "CO", label: "Colombia (CO)", defaultIva: 19 },
  { code: "MX", label: "Mexico (MX)", defaultIva: 16 },
  { code: "CL", label: "Chile (CL)", defaultIva: 19 },
  { code: "PE", label: "Peru (PE)", defaultIva: 18 },
  { code: "UY", label: "Uruguay (UY)", defaultIva: 22 },
  { code: "BR", label: "Brazil (BR)", defaultIva: 17 },
  { code: "ES", label: "Spain (ES)", defaultIva: 21 },
  { code: "US", label: "United States (US)", defaultIva: 0 },
  { code: "LATAM", label: "LATAM General", defaultIva: 0 },
]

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

export function FiscalInvoicePanel({
  transaction: tx,
  onInvoiceGenerated,
}: FiscalInvoicePanelProps) {
  const t = useTranslations("Dashboard.financialAnalytics.invoice")

  const meta = (tx.metadata ?? {}) as Record<string, unknown>
  const defaultConcept =
    (typeof meta.concept === "string" && meta.concept) ||
    tx.reference_label ||
    (typeof meta.reference_label === "string" ? meta.reference_label : null) ||
    tx.service_type

  const detectedRegion = useMemo(
    () => detectClientRegion("LATAM Node / TLS 1.3"),
    []
  )

  const initialCountry = useMemo<RegionCountryCode>(() => {
    const matched = IVA_REGION_OPTIONS.find(
      (opt) => opt.code === detectedRegion.country
    )
    return matched ? matched.code : "AR"
  }, [detectedRegion.country])

  const [selectedCountry, setSelectedCountry] =
    useState<RegionCountryCode>(initialCountry)
  const [concept, setConcept] = useState<string>(defaultConcept)
  const [taxRateInput, setTaxRateInput] = useState<string>(() => {
    const rule = getTaxRuleForCountry(initialCountry)
    return String(rule.defaultTaxRate)
  })
  const [confirmOpen, setConfirmOpen] = useState<boolean>(false)
  const [isGenerating, setIsGenerating] = useState<boolean>(false)
  const [isLoadingDetails, setIsLoadingDetails] = useState<boolean>(false)
  const [showDetails, setShowDetails] = useState<boolean>(false)
  const [errorMsg, setErrorMsg] = useState<string>("")
  const [invoice, setInvoice] = useState<GeneratedInvoiceRecord | null>(null)
  const [reusedNotice, setReusedNotice] = useState<boolean>(false)

  // Keep IVA default synced when user switches country
  useEffect(() => {
    const opt = IVA_REGION_OPTIONS.find((item) => item.code === selectedCountry)
    if (opt) {
      setTaxRateInput(String(opt.defaultIva))
    } else {
      const rule = getTaxRuleForCountry(normalizeCountryCode(selectedCountry))
      setTaxRateInput(String(rule.defaultTaxRate))
    }
  }, [selectedCountry])

  // Auto-load persisted invoice if tx already has an invoice_id
  useEffect(() => {
    let active = true
    if (!tx.invoice_id || invoice) return

    setIsLoadingDetails(true)
    getTransactionInvoiceAction(tx.id)
      .then((existing) => {
        if (!active) return
        if (existing) {
          setInvoice(existing)
          onInvoiceGenerated?.(tx.id, existing)
        }
      })
      .catch(() => {
        // Ignore silent prefetch errors; user can still click View Invoice Details
      })
      .finally(() => {
        if (active) setIsLoadingDetails(false)
      })

    return () => {
      active = false
    }
  }, [tx.id, tx.invoice_id, invoice, onInvoiceGenerated])

  const canInvoice =
    tx.status === "CONFIRMED" &&
    (tx.payment_status === "PAID" ||
      tx.payment_method === "CORPORATE_AGREEMENT")

  const hasExistingInvoice = Boolean(invoice || tx.invoice_id)

  const parsedTaxRate = useMemo(() => {
    const n = Number(taxRateInput)
    return Number.isFinite(n) && n >= 0 ? n : 0
  }, [taxRateInput])

  const previewCalc = useMemo(
    () =>
      calculateInvoiceAmounts({
        amount: Number(tx.amount) || 0,
        countryCode: selectedCountry,
        customTaxRate: parsedTaxRate,
        pricesIncludeTax: false,
      }),
    [tx.amount, selectedCountry, parsedTaxRate]
  )

  const handleToggleDetails = async () => {
    if (showDetails) {
      setShowDetails(false)
      return
    }

    if (!invoice && hasExistingInvoice) {
      setIsLoadingDetails(true)
      setErrorMsg("")
      try {
        const loaded = await getTransactionInvoiceAction(tx.id)
        if (loaded) {
          setInvoice(loaded)
          setShowDetails(true)
          onInvoiceGenerated?.(tx.id, loaded)
        } else {
          setErrorMsg(t("errors.detailsNotFound"))
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : t("errors.loadDetailsFailed")
        )
      } finally {
        setIsLoadingDetails(false)
      }
      return
    }

    setShowDetails(true)
  }

  const handleConfirmGenerate = async () => {
    if (hasExistingInvoice) {
      setConfirmOpen(false)
      setShowDetails(true)
      return
    }

    setIsGenerating(true)
    setErrorMsg("")

    try {
      const res = await generateTransactionInvoiceAction({
        transactionId: tx.id,
        concept: concept.trim() || defaultConcept,
        taxRateOverride: parsedTaxRate,
      })

      setInvoice(res.invoice)
      setReusedNotice(Boolean(res.reused))
      setShowDetails(true)
      setConfirmOpen(false)
      onInvoiceGenerated?.(tx.id, res.invoice)
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : t("errors.generateFailed")
      )
      setConfirmOpen(false)
    } finally {
      setIsGenerating(false)
    }
  }

  const snapshot = (invoice?.compliance_snapshot ?? {}) as Record<
    string,
    unknown
  >
  const snapshotIssuer = (snapshot.issuer ?? {}) as Record<string, unknown>
  const snapshotRecipient = (snapshot.recipient ?? {}) as Record<
    string,
    unknown
  >
  const lineItems: InvoiceLineItemRecord[] = Array.isArray(invoice?.line_items)
    ? invoice.line_items
    : []

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="space-y-3 rounded-lg border bg-background p-3.5 text-xs"
    >
      {/* Top Bar: Title + Detected Client Region + Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 font-semibold text-foreground">
            <FileText className="h-4 w-4 text-emerald-600" aria-hidden />
            <span>{t("panelTitle")}</span>
          </div>

          <span className="inline-flex items-center rounded-md border bg-muted/40 px-2 py-0.5 text-[11px] text-muted-foreground">
            <ClientRegionBadge defaultRegion={detectedRegion.text} />
          </span>

          {hasExistingInvoice && (
            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-3 w-3" aria-hidden />
              {t("uniqueIssuedBadge")}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasExistingInvoice && (
            <button
              type="button"
              onClick={handleToggleDetails}
              disabled={isLoadingDetails}
              className="inline-flex items-center gap-1.5 rounded-md border border-emerald-600/40 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-700 transition-colors hover:bg-emerald-500/20 disabled:opacity-50 dark:text-emerald-300"
            >
              {showDetails ? (
                <>
                  <EyeOff className="h-3 w-3" aria-hidden />
                  {t("hideDetailsAction")}
                </>
              ) : (
                <>
                  <Eye className="h-3 w-3" aria-hidden />
                  {isLoadingDetails
                    ? t("loadingDetails")
                    : t("viewDetailsAction")}
                </>
              )}
            </button>
          )}

          {invoice && (
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 rounded-md border bg-background px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
            >
              <Printer className="h-3 w-3" aria-hidden />
              {t("printAction")}
            </button>
          )}

          {!hasExistingInvoice && (
            <button
              type="button"
              disabled={!canInvoice || isGenerating}
              onClick={() => {
                setErrorMsg("")
                setConfirmOpen(true)
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-[11px] font-medium text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <FileText className="h-3.5 w-3.5" aria-hidden />
              {isGenerating ? t("generating") : t("generateAction")}
            </button>
          )}
        </div>
      </div>

      {!canInvoice && !hasExistingInvoice && (
        <p className="text-[11px] text-amber-700 dark:text-amber-400">
          {t("notEligible")}
        </p>
      )}

      {/* Concept + IVA Region + Tax Rate Controls (only when no invoice exists yet) */}
      {!hasExistingInvoice && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <label className="block text-[11px] text-muted-foreground">
              {t("conceptLabel")}
            </label>
            <input
              type="text"
              value={concept}
              onChange={(e) => setConcept(e.target.value)}
              placeholder={t("conceptPlaceholder")}
              className="mt-1 w-full rounded-md border bg-background px-2.5 py-1.5 text-xs"
            />
          </div>

          <div>
            <label className="block text-[11px] text-muted-foreground">
              {t("ivaRegionLabel")}
            </label>
            <select
              value={selectedCountry}
              onChange={(e) =>
                setSelectedCountry(e.target.value as RegionCountryCode)
              }
              aria-label={t("ivaRegionLabel")}
              className="mt-1 w-full rounded-md border bg-background px-2.5 py-1.5 text-xs"
            >
              {IVA_REGION_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label} · IVA {opt.defaultIva}%
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-muted-foreground">
              {t("taxRateOverrideLabel")}
            </label>
            <input
              type="number"
              step="0.5"
              min="0"
              max="100"
              value={taxRateInput}
              onChange={(e) => setTaxRateInput(e.target.value)}
              placeholder={t("autoCountryRate")}
              className="mt-1 w-full rounded-md border bg-background px-2.5 py-1.5 text-xs"
            />
          </div>
        </div>
      )}

      {errorMsg && (
        <p className="text-[11px] text-destructive" role="alert">
          {errorMsg}
        </p>
      )}

      {/* Confirmation Alert Dialog */}
      {confirmOpen && !hasExistingInvoice && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby={`confirm-invoice-title-${tx.id}`}
          aria-describedby={`confirm-invoice-desc-${tx.id}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
        >
          <div className="w-full max-w-md space-y-4 rounded-xl border bg-card p-5 text-xs shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
                  <AlertTriangle className="h-4 w-4" aria-hidden />
                </span>
                <div>
                  <h4
                    id={`confirm-invoice-title-${tx.id}`}
                    className="text-sm font-semibold text-foreground"
                  >
                    {t("confirmDialog.title")}
                  </h4>
                  <p className="text-[11px] text-muted-foreground">
                    {t("confirmDialog.subtitle")}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                aria-label={t("confirmDialog.cancel")}
                className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>

            <div
              id={`confirm-invoice-desc-${tx.id}`}
              className="space-y-2 rounded-lg border bg-muted/30 p-3 text-[11px]"
            >
              <p className="leading-relaxed text-foreground">
                {t("confirmDialog.meaning")}
              </p>
              <div className="grid grid-cols-2 gap-2 border-t pt-2 text-[11px]">
                <div>
                  <span className="text-muted-foreground">
                    {t("conceptLabel")}:
                  </span>
                  <p className="font-medium text-foreground">
                    {concept.trim() || defaultConcept}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">
                    {t("ivaRegionLabel")}:
                  </span>
                  <p className="font-medium text-foreground">
                    {selectedCountry} ({parsedTaxRate}% {previewCalc.taxName})
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">
                    {t("subtotal")}:
                  </span>
                  <p className="font-semibold tabular-nums">
                    {formatMoney(previewCalc.subtotalAmount, tx.currency)}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">{t("total")}:</span>
                  <p className="font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                    {formatMoney(previewCalc.totalAmount, tx.currency)}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isGenerating}
                onClick={() => setConfirmOpen(false)}
                className="rounded-md border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
              >
                {t("confirmDialog.cancel")}
              </button>
              <button
                type="button"
                disabled={isGenerating}
                onClick={handleConfirmGenerate}
                className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
                {isGenerating
                  ? t("generating")
                  : t("confirmDialog.confirmAction")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Compact Summary Bar when Invoice Exists */}
      {invoice && (
        <div className="space-y-2 rounded-lg border bg-muted/25 p-3 text-[11px]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono font-bold text-foreground">
                {invoice.invoice_number}
              </span>
              <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                {invoice.country_code} · {invoice.tax_name} {invoice.tax_rate}%
              </span>
              <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-foreground">
                {invoice.status}
              </span>
              {reusedNotice && (
                <span className="inline-flex items-center gap-1 rounded bg-blue-500/15 px-1.5 py-0.5 text-[10px] font-medium text-blue-700 dark:text-blue-300">
                  <CheckCircle2 className="h-3 w-3" aria-hidden />
                  {t("reusedBadge")}
                </span>
              )}
            </div>
            <span className="text-muted-foreground">
              {invoice.regulatory_authority}
            </span>
          </div>

          <div>
            <span className="text-muted-foreground">{t("conceptLabel")}: </span>
            <strong className="font-medium text-foreground">
              {invoice.concept}
            </strong>
          </div>

          <div className="grid gap-2 pt-1 sm:grid-cols-3">
            <div>
              <span className="text-muted-foreground">{t("subtotal")}: </span>
              <span className="font-semibold tabular-nums">
                {formatMoney(invoice.subtotal_amount, invoice.currency)}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground">
                {invoice.tax_name} ({invoice.tax_rate}%):{" "}
              </span>
              <span className="font-semibold tabular-nums">
                {formatMoney(invoice.tax_amount, invoice.currency)}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground">{t("total")}: </span>
              <strong className="font-bold text-foreground tabular-nums">
                {formatMoney(invoice.total_amount, invoice.currency)}
              </strong>
            </div>
          </div>

          {/* Expanded Full Invoice Details */}
          {showDetails && (
            <div className="mt-2 space-y-3 rounded-md border bg-background p-3 text-[11px]">
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <span className="text-muted-foreground">
                    {t("details.invoiceId")}
                  </span>
                  <p className="mt-0.5 font-mono text-[10px] break-all text-foreground">
                    {invoice.id}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">
                    {t("details.scope")}
                  </span>
                  <p className="mt-0.5 font-mono font-medium text-foreground">
                    {invoice.scope}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">
                    {t("details.taxRegime")}
                  </span>
                  <p className="mt-0.5 font-medium text-foreground">
                    {invoice.tax_regime}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">
                    {t("details.issuer")}
                  </span>
                  <p className="mt-0.5 font-medium text-foreground">
                    {typeof snapshotIssuer.name === "string"
                      ? snapshotIssuer.name
                      : "—"}
                  </p>
                  <p className="font-mono text-[10px] text-muted-foreground">
                    {invoice.issuer_tax_id || "—"}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">
                    {t("details.recipient")}
                  </span>
                  <p className="mt-0.5 font-medium text-foreground">
                    {typeof snapshotRecipient.name === "string"
                      ? snapshotRecipient.name
                      : "—"}
                  </p>
                  <p className="font-mono text-[10px] text-muted-foreground">
                    {invoice.recipient_tax_id || "—"}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">
                    {t("details.issuedAt")}
                  </span>
                  <p className="mt-0.5 font-medium text-foreground">
                    {invoice.issued_at
                      ? new Date(invoice.issued_at).toLocaleString()
                      : "—"}
                  </p>
                </div>
              </div>

              {lineItems.length > 0 && (
                <div className="space-y-1 border-t pt-2">
                  <span className="font-medium text-muted-foreground">
                    {t("details.lineItems")}
                  </span>
                  <div className="divide-y rounded border">
                    {lineItems.map((item, idx) => (
                      <div
                        key={`${item.description}-${idx}`}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5"
                      >
                        <div>
                          <p className="font-medium text-foreground">
                            {item.description}
                          </p>
                          <p className="text-[10px] text-muted-foreground">
                            {item.quantity} ×{" "}
                            {formatMoney(item.unit_subtotal, invoice.currency)}{" "}
                            + {item.tax_rate}% {invoice.tax_name}
                          </p>
                        </div>
                        <span className="font-semibold tabular-nums">
                          {formatMoney(item.line_total, invoice.currency)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
