/**
 * @file clinical-payment-dialog.tsx
 * @description Dedicated dialog for managing clinical record pricing, currency,
 * payment method details, optional external transaction reference, and
 * irreversible payment settlement on the ledger.
 */

"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import {
  X,
  DollarSign,
  Building2,
  AlertTriangle,
  Info,
  CreditCard,
  Loader2,
} from "lucide-react"
import { useTranslations } from "next-intl"
import { toast } from "sonner"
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

const getReferenceLabel = (method: PaymentMethodType): string => {
  switch (method) {
    case "BINANCE":
      return "Binance Order / Prepay / TxID"
    case "BANK_TRANSFER":
      return "Bank Transfer / Operation Reference"
    case "INSURANCE":
      return "Insurance Claim / Authorization Code"
    case "CORPORATE_AGREEMENT":
      return "Corporate Voucher / Purchase Order Ref"
    default:
      return "Transaction Reference"
  }
}

export function ClinicalPaymentDialog({
  record,
  isOpen,
  onClose,
  onSettled,
}: ClinicalPaymentDialogProps) {
  const t = useTranslations("ClinicalRecordForm")
  const router = useRouter()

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

  if (!isOpen) return null

  const requiresExternalRef = paymentMethod !== "CASH"

  const getPaymentMethodInfo = (
    method: PaymentMethodType,
    curr: CurrencyCode,
    paid: boolean
  ): string => {
    const statusNote = paid
      ? "Will be recorded as PAID in the financial ledger."
      : "Will remain PENDING until payment settlement is confirmed."

    switch (method) {
      case "BINANCE":
        return `Binance Pay / Crypto (${curr}): Best suited for USDT, USDC, or USD settlements. Stores order/TxID for verification and reconciliation. ${statusNote}`
      case "BANK_TRANSFER":
        return `Bank Transfer (${curr}): Direct wire, mobile payment (Pago Móvil), or bank transfer settlement in ${curr}. ${statusNote}`
      case "INSURANCE":
        return `Health Insurance (${curr}): Coverage/reimbursement workflow in ${curr}; verify policy approval or copay balance before final settlement. ${statusNote}`
      case "CORPORATE_AGREEMENT":
        return effectivePartnerId
          ? `Corporate Agreement (${curr}): Routed to the linked partner organization for consolidated invoicing and billing in ${curr}. ${statusNote}`
          : `Corporate Agreement (${curr}): Intended for B2B / partner-billed sessions in ${curr}. Link a partner organization if corporate invoicing applies. ${statusNote}`
      case "CASH":
      default:
        return `Cash (${curr}): Direct in-person settlement recorded in ${curr} on the financial transaction ledger. ${statusNote}`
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

  const handleSaveClick = async (e: React.FormEvent) => {
    e.preventDefault()
    const markingAsPaidNow = Boolean(isPaid) && !wasInitiallyPaid
    if (markingAsPaidNow) {
      setConfirmIrreversibleOpen(true)
      return
    }
    await commitPaymentUpdate()
  }

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 backdrop-blur-xs sm:p-4">
        <div className="w-full max-w-lg overflow-hidden rounded-2xl border bg-card shadow-2xl">
          <div className="flex items-center justify-between border-b px-5 py-4">
            <div className="flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-teal-600" />
              <h3 className="text-sm font-bold text-foreground sm:text-base">
                Payment & Billing · {record.specialty}
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form
            onSubmit={handleSaveClick}
            className="space-y-4 p-5 text-xs sm:text-sm"
          >
            {effectivePartnerId && (
              <div className="flex items-center gap-2 rounded-xl bg-blue-500/10 p-3 text-xs font-medium text-blue-600 dark:text-blue-400">
                <Building2 className="h-4 w-4 shrink-0" />
                <span>{t("corporateBillingNotice")}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="font-medium text-foreground">
                  {t("priceLabel")}
                </label>
                <div className="relative">
                  <DollarSign className="absolute top-3 left-3 h-4 w-4 text-muted-foreground" />
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={price}
                    onChange={(e) =>
                      setPrice(parseNumericPrice(e.target.value))
                    }
                    className="w-full rounded-xl border bg-background py-2.5 pr-4 pl-9 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="font-medium text-foreground">Currency</label>
                <select
                  value={currency}
                  onChange={(e) =>
                    setCurrency(normalizeCurrency(e.target.value))
                  }
                  className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                >
                  {CURRENCY_OPTIONS.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="font-medium text-foreground">
                {t("paymentMethodLabel")}
              </label>
              <select
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(e.target.value as PaymentMethodType)
                }
                className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
              >
                {PAYMENT_METHODS.map((method) => {
                  const labelMap: Record<PaymentMethodType, string> = {
                    CASH: t("paymentCash"),
                    BANK_TRANSFER: t("paymentBankTransfer"),
                    BINANCE: t("paymentBinance"),
                    INSURANCE: t("paymentInsurance"),
                    CORPORATE_AGREEMENT: t("paymentCorporateAgreement"),
                  }
                  return (
                    <option key={method} value={method}>
                      {labelMap[method]}
                    </option>
                  )
                })}
              </select>
            </div>

            {requiresExternalRef && (
              <div className="space-y-1.5">
                <label className="font-medium text-foreground">
                  {getReferenceLabel(paymentMethod)}
                </label>
                <input
                  type="text"
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  placeholder="e.g. TX-984312 or Binance order ID"
                  className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                />
                <p className="text-[11px] text-muted-foreground">
                  Saved for manual audit lookup and future external API /
                  gateway verification.
                </p>
              </div>
            )}

            <div className="flex items-start gap-2.5 rounded-xl border bg-muted/40 p-3 text-xs text-muted-foreground">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
              <div className="space-y-0.5">
                <div className="font-semibold text-foreground">
                  {paymentMethod} · {currency}{" "}
                  {parseNumericPrice(price).toFixed(2)}
                </div>
                <p>{getPaymentMethodInfo(paymentMethod, currency, isPaid)}</p>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <input
                type="checkbox"
                id="payment_dialog_is_paid"
                checked={isPaid}
                onChange={(e) => setIsPaid(e.target.checked)}
                className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
              />
              <label
                htmlFor="payment_dialog_is_paid"
                className="cursor-pointer font-medium text-foreground"
              >
                {t("markAsPaidLabel")}
              </label>
            </div>

            <div className="flex items-center justify-end gap-3 border-t pt-4">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border px-4 py-2.5 text-xs font-semibold transition-colors hover:bg-muted"
              >
                {t("cancel")}
              </button>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-xs font-semibold text-white shadow transition-colors hover:bg-teal-800 disabled:opacity-50"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                {t("saveChanges")}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Irreversible Financial Settlement Alert Dialog */}
      {confirmIrreversibleOpen && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="payment-alert-title"
          aria-describedby="payment-alert-desc"
          className="fixed inset-0 z-60 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md space-y-4 rounded-2xl border bg-card p-5 shadow-2xl sm:p-6">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h4
                  id="payment-alert-title"
                  className="text-sm font-bold text-foreground sm:text-base"
                >
                  {t("paidAlertTitle")}
                </h4>
                <p
                  id="payment-alert-desc"
                  className="text-xs leading-relaxed text-muted-foreground sm:text-sm"
                >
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
                </p>
              </div>
            </div>

            <div className="rounded-xl border bg-muted/40 p-3 text-xs text-muted-foreground">
              {getPaymentMethodInfo(paymentMethod, currency, true)}
            </div>

            {effectivePartnerId && (
              <div className="rounded-xl border border-blue-500/20 bg-blue-500/10 p-3 text-xs text-blue-700 dark:text-blue-300">
                {t("paidAlertPartnerNotice")}
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => setConfirmIrreversibleOpen(false)}
                className="rounded-xl border px-4 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted disabled:opacity-50"
              >
                {t("cancel")}
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={commitPaymentUpdate}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white shadow transition-colors hover:bg-amber-700 disabled:opacity-50"
              >
                {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {t("paidAlertConfirm")}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
