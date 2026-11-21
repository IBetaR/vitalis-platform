/**
 * @file consent-and-quotes-panel.tsx
 * @description Digital informed consent signing panel (with SHA-256 digest display)
 * and treatment quote builder with partner coverage split and settlement actions.
 */

"use client"

import React, { useEffect, useState, useTransition } from "react"
import { signDentalInformedConsentAction } from "@/app/actions/dental-consents"
import {
  createDentalTreatmentQuoteAction,
  settleQuoteItemAction,
} from "@/app/actions/dental-quotes"
import type {
  CurrencyCode,
  DentalInformedConsent,
  DentalProcedureTariff,
  DentalTreatmentQuote,
} from "@/lib/types/dental"

const INPUT_CLASS =
  "rounded-md border border-input bg-background px-2.5 py-1.5 text-sm text-foreground placeholder:text-muted-foreground transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"

/** Props for the consent and quotes panel. */
export interface ConsentAndQuotesPanelProps {
  /** Master dental record ID. */
  dentalRecordId: string
  /** Patient UUID. */
  patientId: string
  /** Default patient full name. */
  defaultPatientName: string
  /** Default practitioner display name. */
  defaultPractitionerName: string
  /** Existing consents for the record. */
  consents: DentalInformedConsent[]
  /** Existing quotes for the patient. */
  quotes: DentalTreatmentQuote[]
  /** Tariff catalog for quick quote line items. */
  tariffs: DentalProcedureTariff[]
  /** Active UI locale (`en` or `es`). */
  locale?: "en" | "es"
  /** Callback to refresh parent state after mutations. */
  onUpdated?: () => void
}

/**
 * Digital informed consent and treatment quote management panel.
 */
export function ConsentAndQuotesPanel({
  dentalRecordId,
  patientId,
  defaultPatientName,
  defaultPractitionerName,
  consents,
  quotes,
  tariffs,
  locale = "en",
  onUpdated,
}: ConsentAndQuotesPanelProps) {
  const [isPending, startTransition] = useTransition()
  const [statusMessage, setStatusMessage] = useState<{
    type: "info" | "err"
    text: string
  } | null>(null)

  // Consent state
  const [treatmentPlace, setTreatmentPlace] = useState("Resistencia, Chaco")
  const [patientName, setPatientName] = useState(defaultPatientName)
  const [identificationNumber, setIdentificationNumber] = useState("")
  const [medicalStaffName, setMedicalStaffName] = useState(
    defaultPractitionerName
  )
  const [medicalStaffLicenseCode, setMedicalStaffLicenseCode] = useState("")
  const [consentMainContent, setConsentMainContent] = useState(
    "I have been informed of the clinical diagnosis, alternative treatments, risks, and expected outcomes."
  )
  const [giveConsent, setGiveConsent] = useState(true)

  // Quote state
  const [currency, setCurrency] = useState<CurrencyCode>("USD")
  const [isCorporateBilling, setIsCorporateBilling] = useState(false)
  const [coveragePct, setCoveragePct] = useState(0)
  const [selectedTariffId, setSelectedTariffId] = useState<string>(
    tariffs[0]?.id ?? ""
  )

  useEffect(() => {
    if (tariffs.length > 0 && !tariffs.some((t) => t.id === selectedTariffId)) {
      setSelectedTariffId(tariffs[0].id)
    }
  }, [tariffs, selectedTariffId])

  const handleSignConsent = (e: React.FormEvent) => {
    e.preventDefault()
    setStatusMessage(null)
    startTransition(async () => {
      const res = await signDentalInformedConsentAction({
        dentalRecordId,
        patientId,
        treatmentPlace,
        patientName,
        identificationNumber,
        medicalStaffName,
        medicalStaffLicenseCode,
        consentMainContent,
        giveConsent,
      })
      if (!res.success) {
        setStatusMessage({ type: "err", text: `Error: ${res.error}` })
      } else {
        setStatusMessage({
          type: "info",
          text: res.data?.signature_hash
            ? `Consent signed. SHA-256: ${res.data.signature_hash.slice(0, 16)}...`
            : "Consent record saved.",
        })
        onUpdated?.()
      }
    })
  }

  const handleCreateQuote = (e: React.FormEvent) => {
    e.preventDefault()
    setStatusMessage(null)
    const chosen = tariffs.find((t) => t.id === selectedTariffId)
    const unitPrice = chosen ? Number(chosen.unit_price) : 100
    const unitCost = chosen ? Number(chosen.unit_cost) : 25
    const procedureCode = chosen ? chosen.internal_code : "D0150"
    const description = chosen
      ? locale === "es"
        ? chosen.name_es
        : chosen.name_en
      : "Comprehensive Dental Evaluation"

    startTransition(async () => {
      const res = await createDentalTreatmentQuoteAction({
        dentalRecordId,
        patientId,
        isCorporateBilling,
        currency,
        items: [
          {
            tariffId: chosen?.id ?? null,
            procedureCode,
            description,
            quantity: 1,
            unitPrice,
            unitCost,
            coveragePct: isCorporateBilling ? coveragePct : 0,
          },
        ],
      })
      if (!res.success) {
        setStatusMessage({ type: "err", text: `Error: ${res.error}` })
      } else {
        setStatusMessage({
          type: "info",
          text: `Quote ${res.data?.quote_number} created.`,
        })
        onUpdated?.()
      }
    })
  }

  const handleSettleItem = (itemId: string) => {
    setStatusMessage(null)
    startTransition(async () => {
      const res = await settleQuoteItemAction(itemId, patientId)
      if (!res.success) {
        setStatusMessage({ type: "err", text: `Error: ${res.error}` })
      } else {
        setStatusMessage({
          type: "info",
          text: `Settled transaction ${res.data?.transactionId}.`,
        })
        onUpdated?.()
      }
    })
  }

  return (
    <div className="grid gap-6 text-foreground lg:grid-cols-2">
      {/* Informed Consent Card */}
      <div className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-2xs">
        <h4 className="text-sm font-semibold text-foreground">
          {locale === "es"
            ? "Consentimiento Informado Digital"
            : "Digital Informed Consent"}
        </h4>
        <form onSubmit={handleSignConsent} className="space-y-3 text-sm">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              placeholder="Patient Name"
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              required
              className={INPUT_CLASS}
            />
            <input
              type="text"
              placeholder="ID / DNI / Passport"
              value={identificationNumber}
              onChange={(e) => setIdentificationNumber(e.target.value)}
              required
              className={INPUT_CLASS}
            />
            <input
              type="text"
              placeholder="Practitioner Name"
              value={medicalStaffName}
              onChange={(e) => setMedicalStaffName(e.target.value)}
              required
              className={INPUT_CLASS}
            />
            <input
              type="text"
              placeholder="License / Matrícula"
              value={medicalStaffLicenseCode}
              onChange={(e) => setMedicalStaffLicenseCode(e.target.value)}
              required
              className={INPUT_CLASS}
            />
          </div>
          <input
            type="text"
            placeholder="Treatment Place"
            value={treatmentPlace}
            onChange={(e) => setTreatmentPlace(e.target.value)}
            required
            className={INPUT_CLASS + " w-full"}
          />
          <textarea
            rows={3}
            value={consentMainContent}
            onChange={(e) => setConsentMainContent(e.target.value)}
            required
            className={INPUT_CLASS + " w-full"}
          />
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-foreground/90">
            <input
              type="checkbox"
              checked={giveConsent}
              onChange={(e) => setGiveConsent(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-input accent-primary"
            />
            {locale === "es"
              ? "Otorgar consentimiento y generar sello SHA-256"
              : "Grant informed consent & compute SHA-256 hash"}
          </label>
          <button
            type="submit"
            disabled={isPending}
            className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-2xs transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          >
            {locale === "es" ? "Firmar Consentimiento" : "Sign & Hash Consent"}
          </button>
        </form>

        {consents.length > 0 && (
          <div className="space-y-2 border-t border-border pt-3">
            <span className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              {locale === "es"
                ? "Consentimientos Registrados"
                : "Recorded Consents"}
            </span>
            {consents.map((c, idx) => (
              <div
                key={c.id ?? idx}
                className="rounded-lg border border-border/70 bg-muted/50 p-2.5 text-xs text-foreground"
              >
                <div className="font-semibold">
                  {c.patient_name} —{" "}
                  <span
                    className={
                      c.give_consent
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-destructive dark:text-rose-400"
                    }
                  >
                    {c.give_consent ? "SIGNED" : "DECLINED"}
                  </span>
                </div>
                {c.signature_hash && (
                  <div className="mt-0.5 font-mono text-[10px] break-all text-muted-foreground">
                    SHA-256: {c.signature_hash}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Treatment Quotes Card */}
      <div className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-2xs">
        <h4 className="text-sm font-semibold text-foreground">
          {locale === "es"
            ? "Presupuestos y Cobertura"
            : "Treatment Quotes & Coverage"}
        </h4>
        <form onSubmit={handleCreateQuote} className="space-y-3 text-sm">
          <select
            value={selectedTariffId}
            onChange={(e) => setSelectedTariffId(e.target.value)}
            className={INPUT_CLASS + " w-full"}
          >
            {tariffs.map((t) => (
              <option key={t.id} value={t.id}>
                {t.internal_code} — {locale === "es" ? t.name_es : t.name_en} (
                {t.unit_price} {t.currency})
              </option>
            ))}
          </select>

          <div className="grid grid-cols-3 gap-3">
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className={INPUT_CLASS}
            >
              <option value="USD">USD</option>
              <option value="USDT">USDT</option>
              <option value="USDC">USDC</option>
              <option value="ARS">ARS</option>
              <option value="VES">VES</option>
              <option value="COP">COP</option>
            </select>
            <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-foreground">
              <input
                type="checkbox"
                checked={isCorporateBilling}
                onChange={(e) => setIsCorporateBilling(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-input accent-primary"
              />
              Corporate
            </label>
            <input
              type="number"
              min={0}
              max={100}
              disabled={!isCorporateBilling}
              value={coveragePct}
              onChange={(e) => setCoveragePct(Number(e.target.value))}
              placeholder="Cov %"
              className={INPUT_CLASS + " tabular-nums"}
            />
          </div>

          <button
            type="submit"
            disabled={isPending}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-emerald-700 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
          >
            {locale === "es" ? "Crear Presupuesto" : "Create Treatment Quote"}
          </button>
        </form>

        <div className="space-y-2 border-t border-border pt-3">
          {quotes.map((q) => (
            <div
              key={q.id}
              className="rounded-lg border border-border bg-background/60 p-3 text-xs"
            >
              <div className="flex items-center justify-between font-semibold text-foreground">
                <span>
                  {q.quote_number} ({q.status})
                </span>
                <span className="tabular-nums">
                  {Number(q.gross_amount).toFixed(2)} {q.currency}
                </span>
              </div>
              <div className="mt-1 text-muted-foreground tabular-nums">
                Partner: {Number(q.partner_coverage_amount).toFixed(2)} | Copay:{" "}
                {Number(q.patient_copay_amount).toFixed(2)}
              </div>
              <div className="mt-2 space-y-1">
                {q.items.map((item) => (
                  <div
                    key={item.id ?? item.procedure_code}
                    className="flex items-center justify-between gap-2 rounded-md border border-border/60 bg-muted/50 px-2.5 py-1.5"
                  >
                    <span className="text-foreground/90">
                      {item.procedure_code} — {item.description}
                    </span>
                    {item.id && item.status !== "INVOICED" ? (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleSettleItem(item.id!)}
                        className="rounded bg-primary px-2 py-0.5 text-[11px] font-medium text-primary-foreground transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Settle
                      </button>
                    ) : (
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                        {item.status}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {statusMessage && (
        <div
          className={`rounded-lg border px-3 py-2 text-xs font-medium lg:col-span-2 ${
            statusMessage.type === "err"
              ? "border-destructive/30 bg-destructive/10 text-destructive dark:text-rose-400"
              : "border-border bg-muted/60 text-foreground"
          }`}
        >
          {statusMessage.text}
        </div>
      )}
    </div>
  )
}
