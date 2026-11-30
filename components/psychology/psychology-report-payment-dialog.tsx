"use client"

/**
 * @file psychology-report-payment-dialog.tsx
 * @description Mobile-first, fully responsive dialog for settling or updating
 * payment metadata on an individual psychology evaluation/session report
 * (`psychology_reports`) via `recordPsychologyReportPaymentAction`.
 */

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useLocale, useTranslations } from "next-intl"
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Lock,
  ShieldAlert,
} from "lucide-react"
import { toast } from "sonner"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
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
import { VitalisIcon } from "@/components/ui/vitalis-icon"
import {
  recordPsychologyReportPaymentAction,
  type PsychologyReportPaymentSummary,
} from "@/app/actions/psychology"
import { cn } from "@/lib/utils"
import type { CurrencyCode } from "@/lib/types/clinical"
import type { PaymentMethodType } from "@/lib/types/financial"
import type { PsychologyReport } from "@/lib/types/psychology"

interface PsychologyReportPaymentDialogProps {
  report: PsychologyReport
  billing?: PsychologyReportPaymentSummary | null
  isOpen: boolean
  onClose: () => void
  onSettled?: () => void
}

const CURRENCY_OPTIONS: CurrencyCode[] = [
  "USD",
  "USDT",
  "USDC",
  "ARS",
  "VES",
  "COP",
]

const PAYMENT_METHODS: PaymentMethodType[] = [
  "CASH",
  "BANK_TRANSFER",
  "BINANCE",
  "INSURANCE",
  "CORPORATE_AGREEMENT",
]

function normalizeCurrency(val: unknown): CurrencyCode {
  if (typeof val === "string") {
    const upper = val.trim().toUpperCase() as CurrencyCode
    if (CURRENCY_OPTIONS.includes(upper)) return upper
  }
  return "USD"
}

function parsePrice(val: unknown): number {
  if (val === undefined || val === null || val === "") return 0
  const parsed = Number(val)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0
}

export function extractReportBillingSummary(
  report: PsychologyReport
): PsychologyReportPaymentSummary {
  const snap =
    report.record_snapshot && typeof report.record_snapshot === "object"
      ? (report.record_snapshot as Record<string, unknown>)
      : {}
  const rawBilling =
    snap.billing && typeof snap.billing === "object"
      ? (snap.billing as Record<string, unknown>)
      : {}

  return {
    price: parsePrice(rawBilling.price),
    currency: normalizeCurrency(rawBilling.currency),
    is_paid: Boolean(rawBilling.is_paid),
    payment_method:
      typeof rawBilling.payment_method === "string"
        ? (rawBilling.payment_method as PaymentMethodType)
        : "CASH",
    payment_reference:
      typeof rawBilling.payment_reference === "string"
        ? rawBilling.payment_reference
        : "",
    partner_id:
      typeof rawBilling.partner_id === "string" ? rawBilling.partner_id : null,
    paid_at: typeof rawBilling.paid_at === "string" ? rawBilling.paid_at : null,
  }
}

export function PsychologyReportPaymentDialog({
  report,
  billing,
  isOpen,
  onClose,
  onSettled,
}: PsychologyReportPaymentDialogProps) {
  const t = useTranslations("ClinicalRecordForm")
  const locale = useLocale()
  const router = useRouter()

  const initialSummary = billing ?? extractReportBillingSummary(report)
  const wasInitiallyPaid = Boolean(initialSummary.is_paid)
  const effectivePartnerId = initialSummary.partner_id ?? null

  const [price, setPrice] = useState<number>(initialSummary.price)
  const [currency, setCurrency] = useState<CurrencyCode>(
    initialSummary.currency
  )
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType>(
    initialSummary.payment_method ||
      (effectivePartnerId ? "CORPORATE_AGREEMENT" : "CASH")
  )
  const [paymentReference, setPaymentReference] = useState<string>(
    initialSummary.payment_reference || ""
  )
  const [isPaid, setIsPaid] = useState<boolean>(wasInitiallyPaid)
  const [confirmIrreversibleOpen, setConfirmIrreversibleOpen] =
    useState<boolean>(false)
  const [loading, setLoading] = useState<boolean>(false)

  useEffect(() => {
    if (isOpen) {
      const summary = billing ?? extractReportBillingSummary(report)
      const partner = summary.partner_id ?? null
      setPrice(summary.price)
      setCurrency(summary.currency)
      setPaymentMethod(
        summary.payment_method || (partner ? "CORPORATE_AGREEMENT" : "CASH")
      )
      setPaymentReference(summary.payment_reference || "")
      setIsPaid(Boolean(summary.is_paid))
      setConfirmIrreversibleOpen(false)
    }
  }, [isOpen, report, billing])

  const requiresExternalRef = paymentMethod !== "CASH"

  const getReferenceLabel = (method: PaymentMethodType): string => {
    switch (method) {
      case "BINANCE":
        return t("refLabelBinance")
      case "BANK_TRANSFER":
        return t("refLabelBankTransfer")
      case "INSURANCE":
        return t("refLabelInsurance")
      case "CORPORATE_AGREEMENT":
        return t("refLabelCorporate")
      default:
        return t("refLabelDefault")
    }
  }

  const getPaymentMethodInfo = (
    method: PaymentMethodType,
    curr: CurrencyCode,
    paid: boolean
  ): string => {
    const statusNote = paid
      ? t("paymentInfoPaidNote")
      : t("paymentInfoPendingNote")

    switch (method) {
      case "BINANCE":
        return `${t("paymentInfoBinance", { currency: curr })} ${statusNote}`
      case "BANK_TRANSFER":
        return `${t("paymentInfoBankTransfer", { currency: curr })} ${statusNote}`
      case "INSURANCE":
        return `${t("paymentInfoInsurance", { currency: curr })} ${statusNote}`
      case "CORPORATE_AGREEMENT":
        return `${
          effectivePartnerId
            ? t("paymentInfoCorporateLinked", { currency: curr })
            : t("paymentInfoCorporateUnlinked", { currency: curr })
        } ${statusNote}`
      case "CASH":
      default:
        return `${t("paymentInfoCash", { currency: curr })} ${statusNote}`
    }
  }

  const commitPaymentUpdate = async () => {
    setLoading(true)
    const toastId = toast.loading(t("toastUpdating"))

    try {
      await recordPsychologyReportPaymentAction({
        reportId: report.id,
        price: parsePrice(price),
        currency,
        isPaid: Boolean(isPaid),
        paymentMethod,
        paymentReference:
          paymentMethod === "CASH" ? null : paymentReference.trim() || null,
        partnerId: effectivePartnerId,
      })

      toast.dismiss(toastId)
      toast.success(t("toastUpdated"))
      setConfirmIrreversibleOpen(false)
      onClose()
      onSettled?.()
      router.refresh()
    } catch (err) {
      toast.dismiss(toastId)
      toast.error(err instanceof Error ? err.message : t("toastError"))
    } finally {
      setLoading(false)
    }
  }

  const handleSaveClick = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (Boolean(isPaid) && !wasInitiallyPaid) {
      setConfirmIrreversibleOpen(true)
      return
    }
    await commitPaymentUpdate()
  }

  const methodLabelMap: Record<PaymentMethodType, string> = {
    CASH: t("paymentCash"),
    BANK_TRANSFER: t("paymentBankTransfer"),
    BINANCE: t("paymentBinance"),
    INSURANCE: t("paymentInsurance"),
    CORPORATE_AGREEMENT: t("paymentCorporateAgreement"),
  }

  const formattedNumber = parsePrice(price).toLocaleString(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  const formattedAmount = `${currency} ${formattedNumber}`
  const formId = `psych-report-payment-form-${report.id}`
  const priceInputId = `psych-payment-price-${report.id}`
  const currencySelectId = `psych-payment-currency-${report.id}`
  const methodSelectId = `psych-payment-method-${report.id}`
  const referenceInputId = `psych-payment-ref-${report.id}`
  const isPaidCheckboxId = `psych_payment_is_paid_${report.id}`

  return (
    <>
      <Dialog
        open={isOpen}
        onOpenChange={(open) => {
          if (!open && !loading) onClose()
        }}
      >
        <DialogContent
          size="xl"
          className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:rounded-2xl"
        >
          {/* Pinned Header */}
          <DialogHeader className="shrink-0 border-b border-border/70 bg-muted/20 px-4 py-4 pr-12 text-left sm:px-6 sm:py-5">
            <div className="flex min-w-0 items-start gap-3">
              <VitalisIcon
                name="ledger"
                size="md"
                className="mt-0.5 shrink-0"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <DialogTitle className="text-base leading-snug font-bold text-foreground sm:text-lg">
                    {t("paymentDialogTitle", {
                      specialty: `${report.report_code} · #${report.session_number}`,
                    })}
                  </DialogTitle>
                  <Badge
                    variant="outline"
                    className={
                      isPaid
                        ? "border-emerald-500/35 bg-emerald-500/12 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
                        : "border-amber-500/40 bg-amber-500/12 text-[11px] font-semibold text-amber-800 dark:text-amber-300"
                    }
                  >
                    {isPaid
                      ? t("paymentStatusPaidBadge")
                      : t("paymentStatusPendingBadge")}
                  </Badge>
                </div>
                <DialogDescription className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                  {t("paymentDialogDescription")}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {/* Scrollable Form Body */}
          <form
            id={formId}
            onSubmit={handleSaveClick}
            className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4 text-sm sm:px-6 sm:py-5"
          >
            {effectivePartnerId && (
              <Alert className="flex items-start gap-3 rounded-xl border-sky-500/25 bg-sky-500/8 py-3 text-sky-800 dark:text-sky-300">
                <VitalisIcon
                  name="partners"
                  size="sm"
                  className="mt-0.5 shrink-0"
                />
                <div className="min-w-0">
                  <AlertTitle className="text-xs font-semibold sm:text-sm">
                    {t("partnerBillingTitle")}
                  </AlertTitle>
                  <AlertDescription className="text-xs leading-relaxed text-sky-700/90 sm:text-sm dark:text-sky-300/90">
                    {t("corporateBillingNotice")}
                  </AlertDescription>
                </div>
              </Alert>
            )}

            {/* Amount & Currency */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
              <div className="min-w-0 space-y-1.5 sm:col-span-7">
                <Label
                  htmlFor={priceInputId}
                  className="text-sm font-medium text-foreground"
                >
                  {t("paymentAmountLabel")}
                </Label>
                <div className="relative flex items-center">
                  <span
                    aria-hidden
                    className="pointer-events-none absolute left-3 rounded bg-muted px-1.5 py-0.5 font-mono text-xs font-semibold text-muted-foreground"
                  >
                    {currency}
                  </span>
                  <Input
                    id={priceInputId}
                    type="number"
                    step="0.01"
                    min={0}
                    disabled={wasInitiallyPaid}
                    value={price}
                    onChange={(e) => setPrice(parsePrice(e.target.value))}
                    className="h-10 rounded-xl bg-background pr-4 pl-16 text-sm font-medium tabular-nums sm:h-11 sm:text-base"
                  />
                </div>
              </div>

              <div className="min-w-0 space-y-1.5 sm:col-span-5">
                <Label
                  htmlFor={currencySelectId}
                  className="text-sm font-medium text-foreground"
                >
                  {t("currencyLabel")}
                </Label>
                <Select
                  value={currency}
                  disabled={wasInitiallyPaid}
                  onValueChange={(val) => setCurrency(normalizeCurrency(val))}
                >
                  <SelectTrigger
                    id={currencySelectId}
                    className="h-10 w-full rounded-xl bg-background font-mono text-sm sm:h-11"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    <SelectGroup>
                      {CURRENCY_OPTIONS.map((code) => (
                        <SelectItem
                          key={code}
                          value={code}
                          className="font-mono"
                        >
                          {code}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Payment Method */}
            <div className="min-w-0 space-y-1.5">
              <Label
                htmlFor={methodSelectId}
                className="text-sm font-medium text-foreground"
              >
                {t("paymentMethodLabel")}
              </Label>
              <Select
                value={paymentMethod}
                onValueChange={(val) => {
                  const next = val as PaymentMethodType
                  setPaymentMethod(next)
                  if (next === "CASH") {
                    setPaymentReference("")
                  }
                }}
              >
                <SelectTrigger
                  id={methodSelectId}
                  className="h-10 w-full rounded-xl bg-background text-sm sm:h-11"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  <SelectGroup>
                    {PAYMENT_METHODS.map((method) => (
                      <SelectItem key={method} value={method}>
                        {methodLabelMap[method]}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            {/* External Reference (non-cash methods) */}
            {requiresExternalRef && (
              <div className="min-w-0 space-y-1.5">
                <Label
                  htmlFor={referenceInputId}
                  className="text-sm font-medium text-foreground"
                >
                  {getReferenceLabel(paymentMethod)}
                </Label>
                <Input
                  id={referenceInputId}
                  type="text"
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  placeholder={t("paymentReferencePlaceholder")}
                  className="h-10 rounded-xl bg-background text-sm sm:h-11"
                />
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {t("paymentReferenceHelp")}
                </p>
              </div>
            )}

            {/* Ledger Settlement Preview Card */}
            <div className="min-w-0 space-y-2.5 rounded-xl border border-border/80 bg-muted/35 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <VitalisIcon name="benefits" size="sm" className="shrink-0" />
                  <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    {t("paymentSummaryTitle")}
                  </span>
                </div>
                <span className="font-mono text-sm font-bold text-foreground tabular-nums sm:text-base">
                  {formattedAmount}
                </span>
              </div>

              <Separator />

              <div className="space-y-1">
                <p className="text-xs font-semibold text-foreground sm:text-sm">
                  {methodLabelMap[paymentMethod]}
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                  {getPaymentMethodInfo(paymentMethod, currency, isPaid)}
                </p>
              </div>
            </div>

            {/* Mark as Paid Checkbox Card */}
            <div
              className={cn(
                "flex items-start gap-3 rounded-xl border p-3.5 transition-colors sm:p-4",
                isPaid
                  ? "border-emerald-500/35 bg-emerald-500/6"
                  : "border-border/80 bg-muted/20"
              )}
            >
              <Checkbox
                id={isPaidCheckboxId}
                checked={isPaid}
                disabled={wasInitiallyPaid}
                onCheckedChange={(checked) => {
                  if (!wasInitiallyPaid) {
                    setIsPaid(checked === true)
                  }
                }}
                className="mt-0.5 h-4.5 w-4.5 shrink-0"
              />
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Label
                    htmlFor={isPaidCheckboxId}
                    className={cn(
                      "text-sm leading-snug font-semibold text-foreground",
                      wasInitiallyPaid ? "cursor-default" : "cursor-pointer"
                    )}
                  >
                    {t("markAsPaidLabel")}
                  </Label>
                  {wasInitiallyPaid && (
                    <Badge
                      variant="outline"
                      className="gap-1 border-emerald-500/35 bg-emerald-500/12 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300"
                    >
                      <Lock className="h-2.5 w-2.5" aria-hidden />
                      <span>{t("paymentStatusPaidBadge")}</span>
                    </Badge>
                  )}
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {t("paymentMarkAsPaidHint")}
                </p>
              </div>
            </div>
          </form>

          {/* Pinned Footer */}
          <DialogFooter className="shrink-0 flex-col-reverse gap-2.5 border-t border-border/70 bg-muted/15 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-end sm:px-6 sm:py-4">
            <Button
              type="button"
              variant="outline"
              disabled={loading}
              onClick={onClose}
              className="h-11 w-full rounded-xl text-sm font-medium sm:h-10 sm:w-auto sm:px-5"
            >
              {t("cancel")}
            </Button>
            <Button
              type="submit"
              form={formId}
              disabled={loading}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-teal-700 text-sm font-semibold text-white shadow hover:bg-teal-800 sm:h-10 sm:w-auto sm:px-6 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <CheckCircle2 className="h-4 w-4" aria-hidden />
              )}
              <span>{t("saveChanges")}</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Irreversible Financial Settlement Alert Dialog */}
      <AlertDialog
        open={confirmIrreversibleOpen}
        onOpenChange={(open) => {
          if (!loading) setConfirmIrreversibleOpen(open)
        }}
      >
        <AlertDialogContent
          size="lg"
          className="max-h-[90dvh] gap-4 overflow-y-auto rounded-2xl p-4 sm:gap-5 sm:p-6"
        >
          <AlertDialogHeader className="place-items-start gap-2 text-left">
            <div className="flex min-w-0 items-start gap-3">
              <VitalisIcon
                name="ledger"
                size="md"
                className="mt-0.5 shrink-0"
              />
              <div className="min-w-0 space-y-1">
                <AlertDialogTitle className="text-base leading-snug font-bold text-foreground sm:text-lg">
                  {t("paidAlertTitle")}
                </AlertDialogTitle>
                <AlertDialogDescription className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                  {t.rich("paidAlertDescription", {
                    amount: formattedAmount,
                    bold: (chunks) => (
                      <span className="font-semibold text-foreground">
                        {chunks}
                      </span>
                    ),
                    irreversible: (chunks) => (
                      <span className="font-semibold text-amber-600 dark:text-amber-400">
                        {chunks}
                      </span>
                    ),
                  })}
                </AlertDialogDescription>
              </div>
            </div>
          </AlertDialogHeader>

          <div className="space-y-3">
            <div className="space-y-2.5 rounded-xl border border-amber-500/35 bg-amber-500/8 p-3.5 text-xs sm:p-4 sm:text-sm">
              <p className="font-semibold text-amber-900 dark:text-amber-300">
                {t("paidAlertImpactHeading")}
              </p>
              <ul className="space-y-2 text-foreground/90">
                {[
                  t("paidAlertPoint1"),
                  t("paidAlertPoint2"),
                  t("paidAlertPoint3"),
                ].map((point, index) => (
                  <li
                    key={index}
                    className="flex items-start gap-2.5 leading-relaxed"
                  >
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                      aria-hidden
                    />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-border/70 bg-muted/35 p-3.5 text-xs leading-relaxed text-muted-foreground sm:text-sm">
              {getPaymentMethodInfo(paymentMethod, currency, true)}
            </div>
          </div>

          <AlertDialogFooter className="flex-col-reverse gap-2.5 pt-1 sm:flex-row sm:justify-end">
            <AlertDialogCancel
              disabled={loading}
              className="mt-0 h-11 w-full rounded-xl text-sm font-medium sm:h-10 sm:w-auto sm:px-5"
            >
              {t("cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={loading}
              onClick={(e) => {
                e.preventDefault()
                void commitPaymentUpdate()
              }}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-amber-600 text-sm font-semibold text-white shadow hover:bg-amber-700 sm:h-10 sm:w-auto sm:px-5"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <ShieldAlert className="h-4 w-4" aria-hidden />
              )}
              <span>{t("paidAlertConfirm")}</span>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
