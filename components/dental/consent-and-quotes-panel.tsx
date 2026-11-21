/**
 * @file consent-and-quotes-panel.tsx
 * @description Digital informed consent signing panel (with SHA-256 digest display)
 * and treatment quote builder with partner coverage split and settlement actions.
 */

"use client"

import React, { useState, useTransition } from "react"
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
  const [statusMessage, setStatusMessage] = useState<string | null>(null)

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
        setStatusMessage(`Error: ${res.error}`)
      } else {
        setStatusMessage(
          res.data?.signature_hash
            ? `Consent signed. SHA-256: ${res.data.signature_hash.slice(0, 16)}...`
            : "Consent record saved."
        )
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
        setStatusMessage(`Error: ${res.error}`)
      } else {
        setStatusMessage(`Quote ${res.data?.quote_number} created.`)
        onUpdated?.()
      }
    })
  }

  const handleSettleItem = (itemId: string) => {
    setStatusMessage(null)
    startTransition(async () => {
      const res = await settleQuoteItemAction(itemId, patientId)
      if (!res.success) {
        setStatusMessage(`Error: ${res.error}`)
      } else {
        setStatusMessage(`Settled transaction ${res.data?.transactionId}.`)
        onUpdated?.()
      }
    })
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* Informed Consent Card */}
      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
        <h4 className="text-sm font-semibold text-slate-900">
          {locale === "es"
            ? "Consentimiento Informado Digital"
            : "Digital Informed Consent"}
        </h4>
        <form onSubmit={handleSignConsent} className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              placeholder="Patient Name"
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              required
              className="rounded border border-slate-300 px-2.5 py-1.5"
            />
            <input
              type="text"
              placeholder="ID / DNI / Passport"
              value={identificationNumber}
              onChange={(e) => setIdentificationNumber(e.target.value)}
              required
              className="rounded border border-slate-300 px-2.5 py-1.5"
            />
            <input
              type="text"
              placeholder="Practitioner Name"
              value={medicalStaffName}
              onChange={(e) => setMedicalStaffName(e.target.value)}
              required
              className="rounded border border-slate-300 px-2.5 py-1.5"
            />
            <input
              type="text"
              placeholder="License / Matrícula"
              value={medicalStaffLicenseCode}
              onChange={(e) => setMedicalStaffLicenseCode(e.target.value)}
              required
              className="rounded border border-slate-300 px-2.5 py-1.5"
            />
          </div>
          <input
            type="text"
            placeholder="Treatment Place"
            value={treatmentPlace}
            onChange={(e) => setTreatmentPlace(e.target.value)}
            required
            className="w-full rounded border border-slate-300 px-2.5 py-1.5"
          />
          <textarea
            rows={3}
            value={consentMainContent}
            onChange={(e) => setConsentMainContent(e.target.value)}
            required
            className="w-full rounded border border-slate-300 px-2.5 py-1.5"
          />
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={giveConsent}
              onChange={(e) => setGiveConsent(e.target.checked)}
            />
            {locale === "es"
              ? "Otorgar consentimiento y generar sello SHA-256"
              : "Grant informed consent & compute SHA-256 hash"}
          </label>
          <button
            type="submit"
            disabled={isPending}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {locale === "es" ? "Firmar Consentimiento" : "Sign & Hash Consent"}
          </button>
        </form>

        {consents.length > 0 && (
          <div className="space-y-2 border-t border-slate-100 pt-3">
            <span className="text-xs font-semibold text-slate-500">
              {locale === "es"
                ? "Consentimientos Registrados"
                : "Recorded Consents"}
            </span>
            {consents.map((c, idx) => (
              <div
                key={c.id ?? idx}
                className="rounded-md bg-slate-50 p-2.5 text-xs text-slate-700"
              >
                <div className="font-semibold">
                  {c.patient_name} — {c.give_consent ? "SIGNED" : "DECLINED"}
                </div>
                {c.signature_hash && (
                  <div className="mt-0.5 font-mono text-[10px] break-all text-slate-500">
                    SHA-256: {c.signature_hash}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Treatment Quotes Card */}
      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
        <h4 className="text-sm font-semibold text-slate-900">
          {locale === "es"
            ? "Presupuestos y Cobertura"
            : "Treatment Quotes & Coverage"}
        </h4>
        <form onSubmit={handleCreateQuote} className="space-y-3 text-sm">
          <select
            value={selectedTariffId}
            onChange={(e) => setSelectedTariffId(e.target.value)}
            className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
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
              className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
            >
              <option value="USD">USD</option>
              <option value="USDT">USDT</option>
              <option value="USDC">USDC</option>
              <option value="ARS">ARS</option>
              <option value="VES">VES</option>
              <option value="COP">COP</option>
            </select>
            <label className="flex items-center gap-1.5 text-xs">
              <input
                type="checkbox"
                checked={isCorporateBilling}
                onChange={(e) => setIsCorporateBilling(e.target.checked)}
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
              className="rounded border border-slate-300 px-2.5 py-1.5 disabled:opacity-40"
            />
          </div>

          <button
            type="submit"
            disabled={isPending}
            className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            {locale === "es" ? "Crear Presupuesto" : "Create Treatment Quote"}
          </button>
        </form>

        <div className="space-y-2 border-t border-slate-100 pt-3">
          {quotes.map((q) => (
            <div
              key={q.id}
              className="rounded-lg border border-slate-200 p-3 text-xs"
            >
              <div className="flex items-center justify-between font-semibold">
                <span>
                  {q.quote_number} ({q.status})
                </span>
                <span className="tabular-nums">
                  {Number(q.gross_amount).toFixed(2)} {q.currency}
                </span>
              </div>
              <div className="mt-1 text-slate-500">
                Partner: {Number(q.partner_coverage_amount).toFixed(2)} | Copay:{" "}
                {Number(q.patient_copay_amount).toFixed(2)}
              </div>
              <div className="mt-2 space-y-1">
                {q.items.map((item) => (
                  <div
                    key={item.id ?? item.procedure_code}
                    className="flex items-center justify-between rounded bg-slate-50 px-2 py-1"
                  >
                    <span>
                      {item.procedure_code} — {item.description}
                    </span>
                    {item.id && item.status !== "INVOICED" ? (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleSettleItem(item.id!)}
                        className="rounded bg-slate-900 px-2 py-0.5 text-[11px] text-white"
                      >
                        Settle
                      </button>
                    ) : (
                      <span className="font-medium text-emerald-700">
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
        <div className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-medium text-slate-800 lg:col-span-2">
          {statusMessage}
        </div>
      )}
    </div>
  )
}
