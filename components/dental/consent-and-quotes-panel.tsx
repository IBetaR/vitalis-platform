"use client"

/**
 * @file consent-and-quotes-panel.tsx
 * @description Digital informed consent signing panel (with SHA-256 digest display,
 * patient data autofill from patient props or latest signed consent, and lock
 * once signed/hashed) and treatment quote builder with tariff autofill, partner
 * coverage split, and settlement actions using shadcn/ui components.
 */

import React, { useEffect, useMemo, useState, useTransition } from "react"
import { useTranslations } from "next-intl"
import { Check, Copy, FileCheck2, ReceiptText } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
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
import { Textarea } from "@/components/ui/textarea"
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

interface SelectableTariffOption {
  id: string
  tariffId: string | null
  internal_code: string
  name_en: string
  name_es: string
  unit_price: number
  unit_cost: number
  currency: CurrencyCode
}

const CURRENCIES: CurrencyCode[] = ["USD", "USDT", "USDC", "ARS", "VES", "COP"]

const FALLBACK_TARIFFS: SelectableTariffOption[] = [
  {
    id: "fallback-d0150",
    tariffId: null,
    internal_code: "D0150",
    name_en: "Comprehensive Oral Evaluation",
    name_es: "Evaluación Odontológica Integral",
    unit_price: 45,
    unit_cost: 10,
    currency: "USD",
  },
  {
    id: "fallback-d1110",
    tariffId: null,
    internal_code: "D1110",
    name_en: "Ultrasonic Prophylaxis & Polishing",
    name_es: "Profilaxis Ultrasónica y Pulido",
    unit_price: 55,
    unit_cost: 12,
    currency: "USD",
  },
  {
    id: "fallback-d2391",
    tariffId: null,
    internal_code: "D2391",
    name_en: "Composite Restoration (1 Surface)",
    name_es: "Restauración en Resina (1 Superficie)",
    unit_price: 70,
    unit_cost: 18,
    currency: "USD",
  },
  {
    id: "fallback-d3310",
    tariffId: null,
    internal_code: "D3310",
    name_en: "Root Canal Therapy",
    name_es: "Tratamiento de Conducto / Endodoncia",
    unit_price: 140,
    unit_cost: 38,
    currency: "USD",
  },
  {
    id: "fallback-d8080",
    tariffId: null,
    internal_code: "D8080",
    name_en: "Orthodontic Treatment Plan",
    name_es: "Plan de Tratamiento Ortodóncico",
    unit_price: 1800,
    unit_cost: 550,
    currency: "USD",
  },
]

/** Props for the consent and quotes panel. */
export interface ConsentAndQuotesPanelProps {
  /** Master dental record ID. */
  dentalRecordId: string
  /** Patient UUID. */
  patientId: string
  /** Default patient full name. */
  defaultPatientName: string
  /** Default patient identification number (DNI / ID / Passport). */
  defaultIdentificationNumber?: string
  /** Default practitioner display name. */
  defaultPractitionerName: string
  /** Default practitioner license / matricula code. */
  defaultPractitionerLicenseCode?: string
  /** Default clinic/treatment city. */
  defaultTreatmentPlace?: string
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

function parseConsentTimestamp(consent: DentalInformedConsent): number {
  const raw =
    (consent as { signed_at?: string | null }).signed_at ??
    (consent as { created_at?: string | null }).created_at ??
    ""
  const parsed = Date.parse(String(raw))
  return Number.isNaN(parsed) ? 0 : parsed
}

/**
 * Digital informed consent and treatment quote management panel.
 */
export function ConsentAndQuotesPanel({
  dentalRecordId,
  patientId,
  defaultPatientName,
  defaultIdentificationNumber = "",
  defaultPractitionerName,
  defaultPractitionerLicenseCode = "",
  defaultTreatmentPlace = "Resistencia, Chaco",
  consents,
  quotes,
  tariffs,
  locale = "en",
  onUpdated,
}: ConsentAndQuotesPanelProps) {
  const tDental = useTranslations("DentalSuite")
  const [isPending, startTransition] = useTransition()
  const [copiedHashId, setCopiedHashId] = useState<string | null>(null)
  const [statusMessage, setStatusMessage] = useState<{
    type: "info" | "err"
    text: string
  } | null>(null)

  const safeT = (
    key: string,
    fallback: string,
    values?: Record<string, string | number>
  ) => {
    try {
      const msg = values
        ? tDental(key as never, values as never)
        : tDental(key as never)
      return typeof msg === "string" && msg.length > 0 ? msg : fallback
    } catch {
      return fallback
    }
  }

  // Latest signed consent for this record/patient (if any)
  const latestSignedConsent = useMemo(() => {
    const signed = consents.filter((c) => Boolean(c.give_consent))
    if (signed.length === 0) return null
    return [...signed].sort(
      (a, b) => parseConsentTimestamp(b) - parseConsentTimestamp(a)
    )[0]
  }, [consents])

  const isConsentAlreadySigned = Boolean(
    latestSignedConsent?.give_consent && latestSignedConsent?.signature_hash
  )

  const resolvedPatientName =
    defaultPatientName.trim() || latestSignedConsent?.patient_name?.trim() || ""
  const resolvedIdentificationNumber =
    defaultIdentificationNumber.trim() ||
    latestSignedConsent?.identification_number?.trim() ||
    ""
  const resolvedPractitionerName =
    defaultPractitionerName.trim() ||
    latestSignedConsent?.medical_staff_name?.trim() ||
    ""
  const resolvedPractitionerLicenseCode =
    defaultPractitionerLicenseCode.trim() ||
    latestSignedConsent?.medical_staff_license_code?.trim() ||
    ""
  const resolvedTreatmentPlace =
    latestSignedConsent?.treatment_place?.trim() ||
    defaultTreatmentPlace.trim() ||
    ""

  // Consent state (autofilled from active patient, signed consent, or practitioner)
  const [treatmentPlace, setTreatmentPlace] = useState(resolvedTreatmentPlace)
  const [patientName, setPatientName] = useState(resolvedPatientName)
  const [identificationNumber, setIdentificationNumber] = useState(
    resolvedIdentificationNumber
  )
  const [medicalStaffName, setMedicalStaffName] = useState(
    resolvedPractitionerName
  )
  const [medicalStaffLicenseCode, setMedicalStaffLicenseCode] = useState(
    resolvedPractitionerLicenseCode
  )
  const [consentMainContent, setConsentMainContent] = useState(() =>
    safeT(
      "defaultConsentStatement",
      locale === "es"
        ? "He sido informado sobre el diagnóstico clínico, tratamientos alternativos, riesgos y resultados esperados."
        : "I have been informed of the clinical diagnosis, alternative treatments, risks, and expected outcomes."
    )
  )
  const [giveConsent, setGiveConsent] = useState(true)

  // Reset form when switching records/patients; apply non-empty autofill values without clobbering user input
  useEffect(() => {
    setPatientName(resolvedPatientName)
    setIdentificationNumber(resolvedIdentificationNumber)
    setMedicalStaffName(resolvedPractitionerName)
    setMedicalStaffLicenseCode(resolvedPractitionerLicenseCode)
    setTreatmentPlace(resolvedTreatmentPlace)
    setStatusMessage(null)
  }, [dentalRecordId, patientId])

  useEffect(() => {
    if (resolvedPatientName) {
      setPatientName((prev) => prev || resolvedPatientName)
    }
  }, [resolvedPatientName])

  useEffect(() => {
    if (resolvedIdentificationNumber) {
      setIdentificationNumber((prev) => prev || resolvedIdentificationNumber)
    }
  }, [resolvedIdentificationNumber])

  useEffect(() => {
    if (resolvedPractitionerName) {
      setMedicalStaffName((prev) => prev || resolvedPractitionerName)
    }
  }, [resolvedPractitionerName])

  useEffect(() => {
    if (resolvedPractitionerLicenseCode) {
      setMedicalStaffLicenseCode(
        (prev) => prev || resolvedPractitionerLicenseCode
      )
    }
  }, [resolvedPractitionerLicenseCode])

  useEffect(() => {
    if (resolvedTreatmentPlace) {
      setTreatmentPlace((prev) => prev || resolvedTreatmentPlace)
    }
  }, [resolvedTreatmentPlace])

  const selectableTariffs = useMemo<SelectableTariffOption[]>(() => {
    if (tariffs.length > 0) {
      return tariffs.map((t) => ({
        id: t.id,
        tariffId: t.id,
        internal_code: t.internal_code,
        name_en: t.name_en,
        name_es: t.name_es,
        unit_price: Number(t.unit_price),
        unit_cost: Number(t.unit_cost),
        currency: (t.currency as CurrencyCode) || "USD",
      }))
    }
    return FALLBACK_TARIFFS
  }, [tariffs])

  // Quote state
  const [currency, setCurrency] = useState<CurrencyCode>(
    selectableTariffs[0]?.currency ?? "USD"
  )
  const [isCorporateBilling, setIsCorporateBilling] = useState(false)
  const [coveragePct, setCoveragePct] = useState(0)
  const [selectedTariffId, setSelectedTariffId] = useState<string>(
    selectableTariffs[0]?.id ?? ""
  )

  useEffect(() => {
    if (
      selectableTariffs.length > 0 &&
      !selectableTariffs.some((t) => t.id === selectedTariffId)
    ) {
      const first = selectableTariffs[0]
      setSelectedTariffId(first.id)
      setCurrency(first.currency)
    }
  }, [selectableTariffs, selectedTariffId])

  const handleTariffChange = (nextId: string) => {
    setSelectedTariffId(nextId)
    const chosen = selectableTariffs.find((t) => t.id === nextId)
    if (chosen?.currency) {
      setCurrency(chosen.currency)
    }
  }

  const selectedTariff = useMemo(
    () =>
      selectableTariffs.find((t) => t.id === selectedTariffId) ??
      selectableTariffs[0] ??
      null,
    [selectableTariffs, selectedTariffId]
  )

  const clampedCoveragePct = Math.min(
    100,
    Math.max(0, Number(coveragePct) || 0)
  )
  const grossPreview = selectedTariff ? Number(selectedTariff.unit_price) : 100
  const effectiveCoveragePct = isCorporateBilling ? clampedCoveragePct : 0
  const partnerPreview = (grossPreview * effectiveCoveragePct) / 100
  const copayPreview = grossPreview - partnerPreview

  const isAutofilled = Boolean(
    resolvedPatientName ||
    resolvedIdentificationNumber ||
    resolvedPractitionerName ||
    resolvedPractitionerLicenseCode
  )

  const formatError = (err?: string) =>
    safeT(
      "actionErrorMessage",
      locale === "es" ? `Error: ${err ?? ""}` : `Error: ${err ?? ""}`,
      { error: err ?? "" }
    )

  const handleCopyHash = async (key: string, hash: string) => {
    try {
      await navigator.clipboard.writeText(hash)
      setCopiedHashId(key)
      window.setTimeout(() => {
        setCopiedHashId((prev) => (prev === key ? null : prev))
      }, 1500)
    } catch {
      // Ignore clipboard permission errors
    }
  }

  const handleSignConsent = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (isConsentAlreadySigned || isPending) return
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
        setStatusMessage({ type: "err", text: formatError(res.error) })
      } else {
        const hashPrefix = res.data?.signature_hash?.slice(0, 16)
        setStatusMessage({
          type: "info",
          text: hashPrefix
            ? safeT(
                "consentSignedMessage",
                locale === "es"
                  ? `Consentimiento firmado. SHA-256: ${hashPrefix}...`
                  : `Consent signed. SHA-256: ${hashPrefix}...`,
                { hashPrefix }
              )
            : safeT(
                "consentSavedMessage",
                locale === "es"
                  ? "Consentimiento guardado."
                  : "Consent record saved."
              ),
        })
        onUpdated?.()
      }
    })
  }

  const handleCreateQuote = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    setStatusMessage(null)
    const chosen = selectedTariff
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
            tariffId: chosen?.tariffId ?? null,
            procedureCode,
            description,
            quantity: 1,
            unitPrice,
            unitCost,
            coveragePct: effectiveCoveragePct,
          },
        ],
      })
      if (!res.success) {
        setStatusMessage({ type: "err", text: formatError(res.error) })
      } else {
        const quoteNumber = res.data?.quote_number ?? ""
        setStatusMessage({
          type: "info",
          text: safeT(
            "quoteCreatedMessage",
            locale === "es"
              ? `Presupuesto ${quoteNumber} creado.`
              : `Quote ${quoteNumber} created.`,
            { quoteNumber }
          ),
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
        setStatusMessage({ type: "err", text: formatError(res.error) })
      } else {
        const transactionId = res.data?.transactionId ?? ""
        setStatusMessage({
          type: "info",
          text: safeT(
            "itemSettledMessage",
            locale === "es"
              ? `Transacción ${transactionId} liquidada.`
              : `Settled transaction ${transactionId}.`,
            { transactionId }
          ),
        })
        onUpdated?.()
      }
    })
  }

  const copyHashLabel = safeT(
    "copySha256Button",
    locale === "es" ? "Copiar SHA-256" : "Copy SHA-256"
  )
  const copiedHashLabel = safeT(
    "copiedSha256Button",
    locale === "es" ? "Copiado" : "Copied"
  )
  const consentCheckboxId = `give-consent-${dentalRecordId}`
  const corporateCheckboxId = `corporate-billing-${dentalRecordId}`

  return (
    <div className="grid gap-6 text-foreground lg:grid-cols-2">
      {/* Informed Consent Card */}
      <Card className="border-t-2 border-t-sky-500 bg-card shadow-2xs">
        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <FileCheck2
              className="h-4 w-4 text-sky-600 dark:text-sky-400"
              aria-hidden
            />
            <span>
              {safeT(
                "informedConsentTitle",
                locale === "es"
                  ? "Consentimiento Informado Digital"
                  : "Digital Informed Consent"
              )}
            </span>
          </CardTitle>
          <div className="flex items-center gap-1.5">
            {isConsentAlreadySigned && (
              <Badge
                variant="outline"
                className="border-emerald-500/30 bg-emerald-500/15 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
              >
                {safeT(
                  "consentAlreadySignedBadge",
                  locale === "es" ? "Firmado y Sellado" : "Signed & Sealed"
                )}
              </Badge>
            )}
            {isAutofilled && (
              <Badge
                variant="outline"
                className="border-emerald-500/30 bg-emerald-500/10 text-[11px] font-medium text-emerald-700 dark:text-emerald-300"
              >
                {safeT(
                  "autofilledBadge",
                  locale === "es" ? "Autocompletado" : "Autofilled"
                )}
              </Badge>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <form onSubmit={handleSignConsent} className="space-y-3 text-sm">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                type="text"
                placeholder={safeT(
                  "patientNamePlaceholder",
                  locale === "es" ? "Nombre del Paciente" : "Patient Name"
                )}
                value={patientName}
                disabled={isConsentAlreadySigned}
                onChange={(e) => setPatientName(e.target.value)}
                required
                className="h-9 bg-background text-sm"
              />
              <Input
                type="text"
                placeholder={safeT(
                  "identificationPlaceholder",
                  locale === "es"
                    ? "ID / DNI / Pasaporte"
                    : "ID / DNI / Passport"
                )}
                value={identificationNumber}
                disabled={isConsentAlreadySigned}
                onChange={(e) => setIdentificationNumber(e.target.value)}
                required
                className="h-9 bg-background text-sm"
              />
              <Input
                type="text"
                placeholder={safeT(
                  "practitionerNamePlaceholder",
                  locale === "es"
                    ? "Nombre del Profesional"
                    : "Practitioner Name"
                )}
                value={medicalStaffName}
                disabled={isConsentAlreadySigned}
                onChange={(e) => setMedicalStaffName(e.target.value)}
                required
                className="h-9 bg-background text-sm"
              />
              <Input
                type="text"
                placeholder={safeT(
                  "licenseCodePlaceholder",
                  locale === "es"
                    ? "Licencia / Matrícula"
                    : "License / Matricula"
                )}
                value={medicalStaffLicenseCode}
                disabled={isConsentAlreadySigned}
                onChange={(e) => setMedicalStaffLicenseCode(e.target.value)}
                required
                className="h-9 bg-background text-sm"
              />
            </div>

            <Input
              type="text"
              placeholder={safeT(
                "treatmentPlacePlaceholder",
                locale === "es" ? "Lugar de Atención" : "Treatment Place"
              )}
              value={treatmentPlace}
              disabled={isConsentAlreadySigned}
              onChange={(e) => setTreatmentPlace(e.target.value)}
              required
              className="h-9 w-full bg-background text-sm"
            />

            <Textarea
              rows={3}
              value={consentMainContent}
              disabled={isConsentAlreadySigned}
              onChange={(e) => setConsentMainContent(e.target.value)}
              required
              className="w-full bg-background text-sm"
            />

            <div className="flex items-center gap-2 pt-0.5">
              <Checkbox
                id={consentCheckboxId}
                checked={giveConsent}
                disabled={isConsentAlreadySigned}
                onCheckedChange={(checked) => setGiveConsent(checked === true)}
              />
              <Label
                htmlFor={consentCheckboxId}
                className="cursor-pointer text-xs font-medium text-foreground/90"
              >
                {safeT(
                  "grantConsentLabel",
                  locale === "es"
                    ? "Otorgar consentimiento y generar sello SHA-256"
                    : "Grant informed consent & compute SHA-256 hash"
                )}
              </Label>
            </div>

            <Button
              type="submit"
              disabled={isPending || isConsentAlreadySigned}
              className="rounded-lg text-xs font-semibold shadow-2xs"
            >
              {isConsentAlreadySigned
                ? safeT(
                    "consentAlreadySignedButton",
                    locale === "es" ? "Ya Firmado" : "Already Signed"
                  )
                : safeT(
                    "signConsentButton",
                    locale === "es"
                      ? "Firmar Consentimiento"
                      : "Sign & Hash Consent"
                  )}
            </Button>
          </form>

          {consents.length > 0 && (
            <div className="space-y-2 pt-1">
              <Separator className="mb-3" />
              <span className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                {safeT(
                  "recordedConsentsTitle",
                  locale === "es"
                    ? "Consentimientos Registrados"
                    : "Recorded Consents"
                )}
              </span>
              {consents.map((c, idx) => {
                const rowKey = c.id ?? String(idx)
                const isCopied = copiedHashId === rowKey
                return (
                  <div
                    key={rowKey}
                    className="rounded-lg border border-border/70 bg-muted/50 p-2.5 text-xs text-foreground"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-semibold">
                        {c.patient_name} -{" "}
                        <span
                          className={
                            c.give_consent
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-destructive dark:text-rose-400"
                          }
                        >
                          {c.give_consent
                            ? safeT(
                                "consentSignedStatus",
                                locale === "es" ? "FIRMADO" : "SIGNED"
                              )
                            : safeT(
                                "consentDeclinedStatus",
                                locale === "es" ? "RECHAZADO" : "DECLINED"
                              )}
                        </span>
                      </div>
                      {c.signature_hash && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            handleCopyHash(rowKey, c.signature_hash!)
                          }
                          className="h-6 gap-1 rounded px-2 text-[10px] font-medium text-muted-foreground hover:text-foreground"
                        >
                          {isCopied ? (
                            <>
                              <Check
                                className="h-3 w-3 text-emerald-600 dark:text-emerald-400"
                                aria-hidden
                              />
                              <span>{copiedHashLabel}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" aria-hidden />
                              <span>{copyHashLabel}</span>
                            </>
                          )}
                        </Button>
                      )}
                    </div>
                    {c.signature_hash && (
                      <div className="mt-1 font-mono text-[10px] break-all text-muted-foreground">
                        SHA-256: {c.signature_hash}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Treatment Quotes Card */}
      <Card className="border-t-2 border-t-emerald-500 bg-card shadow-2xs">
        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <ReceiptText
              className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
              aria-hidden
            />
            <span>
              {safeT(
                "quotesCoverageTitle",
                locale === "es"
                  ? "Presupuestos y Cobertura"
                  : "Treatment Quotes & Coverage"
              )}
            </span>
          </CardTitle>
          {tariffs.length === 0 && (
            <Badge
              variant="outline"
              className="border-amber-500/30 bg-amber-500/10 text-[11px] font-medium text-amber-700 dark:text-amber-300"
            >
              {safeT(
                "defaultTariffsBadge",
                locale === "es" ? "Tarifario base" : "Default tariffs"
              )}
            </Badge>
          )}
        </CardHeader>

        <CardContent className="space-y-4">
          <form onSubmit={handleCreateQuote} className="space-y-3 text-sm">
            <Select value={selectedTariffId} onValueChange={handleTariffChange}>
              <SelectTrigger className="h-9 w-full bg-background text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectGroup>
                  {selectableTariffs.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.internal_code} -{" "}
                      {locale === "es" ? t.name_es : t.name_en} ({t.unit_price}{" "}
                      {t.currency})
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>

            {selectedTariff && (
              <div className="space-y-1.5 rounded-md border border-border/70 bg-muted/40 px-3 py-2 text-xs tabular-nums">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-foreground">
                    {selectedTariff.internal_code} -{" "}
                    {locale === "es"
                      ? selectedTariff.name_es
                      : selectedTariff.name_en}
                  </span>
                  <span className="font-semibold text-foreground">
                    {grossPreview.toFixed(2)} {currency}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                  <span>
                    {safeT(
                      "partnerCoverageLabel",
                      locale === "es" ? "Convenio" : "Partner"
                    )}{" "}
                    ({effectiveCoveragePct}%):{" "}
                    <strong className="text-foreground">
                      {partnerPreview.toFixed(2)} {currency}
                    </strong>
                  </span>
                  <span>
                    {safeT(
                      "patientCopayLabel",
                      locale === "es" ? "Coseguro" : "Copay"
                    )}
                    :{" "}
                    <strong className="text-foreground">
                      {copayPreview.toFixed(2)} {currency}
                    </strong>
                  </span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-3 items-center gap-3">
              <Select
                value={currency}
                onValueChange={(val) => setCurrency(val as CurrencyCode)}
              >
                <SelectTrigger className="h-9 bg-background text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  <SelectGroup>
                    {CURRENCIES.map((code) => (
                      <SelectItem key={code} value={code}>
                        {code}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>

              <div className="flex items-center gap-1.5">
                <Checkbox
                  id={corporateCheckboxId}
                  checked={isCorporateBilling}
                  onCheckedChange={(checked) =>
                    setIsCorporateBilling(checked === true)
                  }
                />
                <Label
                  htmlFor={corporateCheckboxId}
                  className="cursor-pointer text-xs font-medium text-foreground"
                >
                  {safeT(
                    "corporateBillingLabel",
                    locale === "es" ? "Corporativo" : "Corporate"
                  )}
                </Label>
              </div>

              <Input
                type="number"
                min={0}
                max={100}
                disabled={!isCorporateBilling}
                value={coveragePct}
                onChange={(e) => setCoveragePct(Number(e.target.value))}
                placeholder={safeT(
                  "coveragePercentPlaceholder",
                  locale === "es" ? "Cob %" : "Cov %"
                )}
                className="h-9 bg-background text-sm tabular-nums"
              />
            </div>

            <Button
              type="submit"
              disabled={isPending}
              className="rounded-lg bg-emerald-600 text-xs font-semibold text-white shadow-2xs hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
            >
              {safeT(
                "createQuoteButton",
                locale === "es" ? "Crear Presupuesto" : "Create Treatment Quote"
              )}
            </Button>
          </form>

          {quotes.length > 0 && (
            <div className="space-y-2 pt-1">
              <Separator className="mb-3" />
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
                    {safeT(
                      "partnerCoverageLabel",
                      locale === "es" ? "Convenio" : "Partner"
                    )}
                    : {Number(q.partner_coverage_amount).toFixed(2)} |{" "}
                    {safeT(
                      "patientCopayLabel",
                      locale === "es" ? "Coseguro" : "Copay"
                    )}
                    : {Number(q.patient_copay_amount).toFixed(2)}
                  </div>
                  <div className="mt-2 space-y-1">
                    {q.items.map((item) => (
                      <div
                        key={item.id ?? item.procedure_code}
                        className="flex items-center justify-between gap-2 rounded-md border border-border/60 bg-muted/50 px-2.5 py-1.5"
                      >
                        <span className="text-foreground/90">
                          {item.procedure_code} - {item.description}
                        </span>
                        {item.id && item.status !== "INVOICED" ? (
                          <Button
                            type="button"
                            size="sm"
                            disabled={isPending}
                            onClick={() => handleSettleItem(item.id!)}
                            className="h-6 rounded px-2 text-[11px] font-medium"
                          >
                            {safeT(
                              "settleItemButton",
                              locale === "es" ? "Liquidar" : "Settle"
                            )}
                          </Button>
                        ) : (
                          <Badge
                            variant="secondary"
                            className="rounded bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
                          >
                            {item.status}
                          </Badge>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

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
