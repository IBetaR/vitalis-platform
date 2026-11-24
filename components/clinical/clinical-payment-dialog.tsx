"use client"

/**
 * @file clinical-payment-dialog.tsx
 * @description Dedicated dialog for managing clinical record pricing, currency,
 * payment method details, optional external transaction reference, and
 * irreversible payment settlement on the ledger using shadcn/ui components.
 */

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import {
  DollarSign,
  Building2,
  AlertTriangle,
  Info,
  CreditCard,
  Loader2,
} from "lucide-react"
import { useTranslations } from "next-intl"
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
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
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
import { recordClinicalPaymentAction } from "@/app/actions/financial"
import type {
  ClinicalRecordItem,
  CurrencyCode,
  ServiceType,
} from "@/lib/types/clinical"
import type { PaymentMethodType } from "@/lib/types/financial"

interface ClinicalPaymentDialogProps {
  record: ClinicalRecordItem & {
    payment_reference?: string | null
    external_gateway_id?: string | null
  }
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

const normalizeCurrency = (val: unknown): CurrencyCode => {
  if (typeof val === "string") {
    const upper = val.trim().toUpperCase() as CurrencyCode
    if (CURRENCY_OPTIONS.includes(upper)) return upper
  }
  return "USD"
}

const parseNumericPrice = (val: unknown): number => {
  if (val === undefined || val === null || val === "") return 0
  const parsed = Number(val)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0
}

export function ClinicalPaymentDialog({
  record,
  isOpen,
  onClose,
  onSettled,
}: ClinicalPaymentDialogProps) {
  const t = useTranslations("ClinicalRecordForm")
  const router = useRouter()

  const safeT = (
    key: string,
    fallback: string,
    values?: Record<string, string | number>
  ) => {
    try {
      const msg = values ? t(key as never, values as never) : t(key as never)
      return typeof msg === "string" && msg.length > 0 ? msg : fallback
    } catch {
      return fallback
    }
  }

  const wasInitiallyPaid = Boolean(record.is_paid)
  const effectivePartnerId = record.partner_id ?? null

  const [price, setPrice] = useState<number>(parseNumericPrice(record.price))
  const [currency, setCurrency] = useState<CurrencyCode>(
    normalizeCurrency(record.currency)
  )
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType>(
    record.payment_method ||
      (effectivePartnerId ? "CORPORATE_AGREEMENT" : "CASH")
  )
  const [paymentReference, setPaymentReference] = useState<string>(
    record.payment_reference || record.external_gateway_id || ""
  )
  const [isPaid, setIsPaid] = useState<boolean>(wasInitiallyPaid)
  const [confirmIrreversibleOpen, setConfirmIrreversibleOpen] =
    useState<boolean>(false)
  const [loading, setLoading] = useState<boolean>(false)

  useEffect(() => {
    if (isOpen) {
      const partner = record.partner_id ?? null
      setPrice(parseNumericPrice(record.price))
      setCurrency(normalizeCurrency(record.currency))
      setPaymentMethod(
        record.payment_method || (partner ? "CORPORATE_AGREEMENT" : "CASH")
      )
      setPaymentReference(
        record.payment_reference || record.external_gateway_id || ""
      )
      setIsPaid(Boolean(record.is_paid))
      setConfirmIrreversibleOpen(false)
    }
  }, [isOpen, record])

  const requiresExternalRef = paymentMethod !== "CASH"

  const getReferenceLabel = (method: PaymentMethodType): string => {
    switch (method) {
      case "BINANCE":
        return safeT("refLabelBinance", "Binance Order / Prepay / TxID")
      case "BANK_TRANSFER":
        return safeT(
          "refLabelBankTransfer",
          "Bank Transfer / Operation Reference"
        )
      case "INSURANCE":
        return safeT(
          "refLabelInsurance",
          "Insurance Claim / Authorization Code"
        )
      case "CORPORATE_AGREEMENT":
        return safeT(
          "refLabelCorporate",
          "Corporate Voucher / Purchase Order Ref"
        )
      default:
        return safeT("refLabelDefault", "Transaction Reference")
    }
  }

  const getPaymentMethodInfo = (
    method: PaymentMethodType,
    curr: CurrencyCode,
    paid: boolean
  ): string => {
    const statusNote = paid
      ? safeT(
          "paymentInfoPaidNote",
          "Will be recorded as PAID in the financial ledger."
        )
      : safeT(
          "paymentInfoPendingNote",
          "Will remain PENDING until payment settlement is confirmed."
        )

    switch (method) {
      case "BINANCE":
        return `${safeT(
          "paymentInfoBinance",
          `Binance Pay / Crypto (${curr}): Best suited for USDT, USDC, or USD settlements. Stores order/TxID for verification and reconciliation.`,
          { currency: curr }
        )} ${statusNote}`
      case "BANK_TRANSFER":
        return `${safeT(
          "paymentInfoBankTransfer",
          `Bank Transfer (${curr}): Direct wire, mobile payment (Pago Móvil), or bank transfer settlement in ${curr}.`,
          { currency: curr }
        )} ${statusNote}`
      case "INSURANCE":
        return `${safeT(
          "paymentInfoInsurance",
          `Health Insurance (${curr}): Coverage/reimbursement workflow in ${curr}; verify policy approval or copay balance before final settlement.`,
          { currency: curr }
        )} ${statusNote}`
      case "CORPORATE_AGREEMENT":
        return `${
          effectivePartnerId
            ? safeT(
                "paymentInfoCorporateLinked",
                `Corporate Agreement (${curr}): Routed to the linked partner organization for consolidated invoicing and billing in ${curr}.`,
                { currency: curr }
              )
            : safeT(
                "paymentInfoCorporateUnlinked",
                `Corporate Agreement (${curr}): Intended for B2B / partner-billed sessions in ${curr}. Link a partner organization if corporate invoicing applies.`,
                { currency: curr }
              )
        } ${statusNote}`
      case "CASH":
      default:
        return `${safeT(
          "paymentInfoCash",
          `Cash (${curr}): Direct in-person settlement recorded in ${curr} on the financial transaction ledger.`,
          { currency: curr }
        )} ${statusNote}`
    }
  }

  const commitPaymentUpdate = async () => {
    setLoading(true)
    const toastId = toast.loading(t("toastUpdating"))

    try {
      const normalizedPrice = parseNumericPrice(price)

      await recordClinicalPaymentAction({
        recordId: record.id,
        patientId: record.patient_id,
        serviceType: (record.service_type as ServiceType) || "THERAPIES",
        price: normalizedPrice,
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
      console.error("Clinical Payment Update Error:", err)
      toast.dismiss(toastId)
      toast.error(err instanceof Error ? err.message : t("toastError"))
    } finally {
      setLoading(false)
    }
  }

  const handleSaveClick = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    const markingAsPaidNow = Boolean(isPaid) && !wasInitiallyPaid
    if (markingAsPaidNow) {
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

  const priceInputId = `payment-price-${record.id}`
  const currencySelectId = `payment-currency-${record.id}`
  const methodSelectId = `payment-method-${record.id}`
  const referenceInputId = `payment-ref-${record.id}`
  const isPaidCheckboxId = `payment_dialog_is_paid_${record.id}`

  return (
    <>
      <Dialog
        open={isOpen}
        onOpenChange={(open) => {
          if (!open && !loading) onClose()
        }}
      >
        <DialogContent className="max-w-lg gap-0 overflow-hidden p-0 sm:rounded-2xl">
          <DialogHeader className="border-b px-5 py-4 text-left">
            <DialogTitle className="flex items-center gap-2 text-sm font-bold text-foreground sm:text-base">
              <CreditCard
                className="h-5 w-5 text-teal-600 dark:text-teal-400"
                aria-hidden
              />
              <span>
                {safeT(
                  "paymentDialogTitle",
                  `Payment & Billing · ${record.specialty}`,
                  { specialty: record.specialty }
                )}
              </span>
            </DialogTitle>
          </DialogHeader>

          <form
            onSubmit={handleSaveClick}
            className="space-y-4 p-5 text-xs sm:text-sm"
          >
            {effectivePartnerId && (
              <Alert className="rounded-xl border-blue-500/20 bg-blue-500/10 py-2.5 text-blue-600 dark:text-blue-400">
                <Building2 className="h-4 w-4 shrink-0" aria-hidden />
                <AlertDescription className="text-xs font-medium">
                  {t("corporateBillingNotice")}
                </AlertDescription>
              </Alert>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label
                  htmlFor={priceInputId}
                  className="font-medium text-foreground"
                >
                  {t("priceLabel")}
                </Label>
                <div className="relative">
                  <DollarSign
                    className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground"
                    aria-hidden
                  />
                  <Input
                    id={priceInputId}
                    type="number"
                    step="0.01"
                    min={0}
                    value={price}
                    onChange={(e) =>
                      setPrice(parseNumericPrice(e.target.value))
                    }
                    className="h-10 rounded-xl bg-background pr-4 pl-9 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor={currencySelectId}
                  className="font-medium text-foreground"
                >
                  {safeT("currencyLabel", "Currency")}
                </Label>
                <Select
                  value={currency}
                  onValueChange={(val) => setCurrency(normalizeCurrency(val))}
                >
                  <SelectTrigger
                    id={currencySelectId}
                    className="h-10 rounded-xl bg-background text-sm"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    <SelectGroup>
                      {CURRENCY_OPTIONS.map((code) => (
                        <SelectItem key={code} value={code}>
                          {code}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor={methodSelectId}
                className="font-medium text-foreground"
              >
                {t("paymentMethodLabel")}
              </Label>
              <Select
                value={paymentMethod}
                onValueChange={(val) =>
                  setPaymentMethod(val as PaymentMethodType)
                }
              >
                <SelectTrigger
                  id={methodSelectId}
                  className="h-10 rounded-xl bg-background text-sm"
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

            {requiresExternalRef && (
              <div className="space-y-1.5">
                <Label
                  htmlFor={referenceInputId}
                  className="font-medium text-foreground"
                >
                  {getReferenceLabel(paymentMethod)}
                </Label>
                <Input
                  id={referenceInputId}
                  type="text"
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  placeholder={safeT(
                    "paymentReferencePlaceholder",
                    "e.g. TX-984312 or Binance order ID"
                  )}
                  className="h-10 rounded-xl bg-background text-sm"
                />
                <p className="text-[11px] text-muted-foreground">
                  {safeT(
                    "paymentReferenceHelp",
                    "Saved for manual audit lookup and future external API / gateway verification."
                  )}
                </p>
              </div>
            )}

            <div className="flex items-start gap-2.5 rounded-xl border bg-muted/40 p-3 text-xs text-muted-foreground">
              <Info
                className="mt-0.5 h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400"
                aria-hidden
              />
              <div className="space-y-0.5">
                <div className="font-semibold text-foreground tabular-nums">
                  {paymentMethod} · {currency}{" "}
                  {parseNumericPrice(price).toFixed(2)}
                </div>
                <p>{getPaymentMethodInfo(paymentMethod, currency, isPaid)}</p>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <Checkbox
                id={isPaidCheckboxId}
                checked={isPaid}
                onCheckedChange={(checked) => setIsPaid(checked === true)}
              />
              <Label
                htmlFor={isPaidCheckboxId}
                className="cursor-pointer font-medium text-foreground"
              >
                {t("markAsPaidLabel")}
              </Label>
            </div>

            <div className="flex items-center justify-end gap-3 border-t pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                className="rounded-xl px-4 py-2 text-xs font-semibold"
              >
                {t("cancel")}
              </Button>
              <Button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2 text-xs font-semibold text-white shadow hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
              >
                {loading && (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                )}
                <span>{t("saveChanges")}</span>
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Irreversible Financial Settlement Alert Dialog */}
      <AlertDialog
        open={confirmIrreversibleOpen}
        onOpenChange={(open) => {
          if (!loading) setConfirmIrreversibleOpen(open)
        }}
      >
        <AlertDialogContent className="max-w-md rounded-2xl p-5 sm:p-6">
          <AlertDialogHeader className="text-left">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
                <AlertTriangle className="h-5 w-5" aria-hidden />
              </div>
              <div className="space-y-1">
                <AlertDialogTitle className="text-sm font-bold text-foreground sm:text-base">
                  {t("paidAlertTitle")}
                </AlertDialogTitle>
                <AlertDialogDescription className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                  {t.rich("paidAlertDescription", {
                    amount: `${currency} ${parseNumericPrice(price).toFixed(2)}`,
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

          <div className="space-y-2.5">
            <div className="rounded-xl border bg-muted/40 p-3 text-xs text-muted-foreground">
              {getPaymentMethodInfo(paymentMethod, currency, true)}
            </div>

            {effectivePartnerId && (
              <Alert className="rounded-xl border-blue-500/20 bg-blue-500/10 py-2.5 text-blue-700 dark:text-blue-300">
                <AlertTitle className="sr-only">
                  {safeT("partnerBillingTitle", "Partner Billing")}
                </AlertTitle>
                <AlertDescription className="text-xs">
                  {t("paidAlertPartnerNotice")}
                </AlertDescription>
              </Alert>
            )}
          </div>

          <AlertDialogFooter className="gap-2.5 pt-2 sm:justify-end">
            <AlertDialogCancel
              disabled={loading}
              className="mt-0 rounded-xl px-4 py-2 text-xs font-semibold"
            >
              {t("cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={loading}
              onClick={(e) => {
                e.preventDefault()
                void commitPaymentUpdate()
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white shadow hover:bg-amber-700"
            >
              {loading && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
              )}
              <span>{t("paidAlertConfirm")}</span>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
