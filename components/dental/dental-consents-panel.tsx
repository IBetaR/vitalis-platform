"use client"

/**
 * @file dental-consents-panel.tsx
 * @description Dedicated Two-Party Dental Informed Consent tab component supporting
 * Patient Portal issuance (`PENDING_PATIENT_SIGNATURE`), In-Clinic Chairside Tablet
 * co-signing (`CHAIRSIDE_KIOSK` / `LEGAL_GUARDIAN`), and SHA-256 audit verification.
 */

import React, { useEffect, useMemo, useState, useTransition } from "react"
import { useTranslations } from "next-intl"
import { Check, Copy, Send, ShieldCheck, Tablet } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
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
import { Separator } from "@/components/ui/separator"
import { Textarea } from "@/components/ui/textarea"
import {
  issueDentalConsentAction,
  signDentalInformedConsentAction,
} from "@/app/actions/dental-consents"
import type {
  DentalConsentSignerRole,
  DentalConsentStatus,
  DentalInformedConsent,
} from "@/lib/types/dental"

export interface DentalConsentsPanelProps {
  dentalRecordId: string
  patientId: string
  defaultPatientName: string
  defaultIdentificationNumber?: string
  defaultPractitionerName: string
  defaultPractitionerLicenseCode?: string
  defaultTreatmentPlace?: string
  consents: DentalInformedConsent[]
  onUpdated?: () => void
}

function parseConsentTimestamp(consent: DentalInformedConsent): number {
  const raw = consent.signed_at ?? consent.created_at ?? ""
  const parsed = Date.parse(String(raw))
  return Number.isNaN(parsed) ? 0 : parsed
}

function resolveConsentStatus(c: DentalInformedConsent): DentalConsentStatus {
  if (c.status) return c.status
  if (c.give_consent && c.signature_hash) return "SIGNED"
  if (!c.give_consent && !c.signed_at && !c.signature_hash) {
    return "PENDING_PATIENT_SIGNATURE"
  }
  return "DECLINED"
}

export function DentalConsentsPanel({
  dentalRecordId,
  patientId,
  defaultPatientName,
  defaultIdentificationNumber = "",
  defaultPractitionerName,
  defaultPractitionerLicenseCode = "",
  defaultTreatmentPlace = "Resistencia, Chaco",
  consents,
  onUpdated,
}: DentalConsentsPanelProps) {
  const t = useTranslations("DentalSuite")
  const [isPending, startTransition] = useTransition()
  const [copiedHashId, setCopiedHashId] = useState<string | null>(null)
  const [statusMessage, setStatusMessage] = useState<{
    type: "info" | "err"
    text: string
  } | null>(null)

  const latestSignedConsent = useMemo(() => {
    const signed = consents.filter((c) => resolveConsentStatus(c) === "SIGNED")
    if (signed.length === 0) return null
    return [...signed].sort(
      (a, b) => parseConsentTimestamp(b) - parseConsentTimestamp(a)
    )[0]
  }, [consents])

  const latestPendingConsent = useMemo(() => {
    const pending = consents.filter(
      (c) => resolveConsentStatus(c) === "PENDING_PATIENT_SIGNATURE"
    )
    if (pending.length === 0) return null
    return [...pending].sort(
      (a, b) => parseConsentTimestamp(b) - parseConsentTimestamp(a)
    )[0]
  }, [consents])

  const isConsentAlreadySigned = Boolean(
    latestSignedConsent?.give_consent && latestSignedConsent?.signature_hash
  )
  const hasPendingPatientConsent = Boolean(latestPendingConsent)
  const isConsentFormLocked = isConsentAlreadySigned || hasPendingPatientConsent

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
    t("defaultConsentStatement")
  )
  const [recommendations, setRecommendations] = useState("")
  const [indications, setIndications] = useState("")

  // Chairside modal state (unchecked by default for legal intent)
  const [chairsideOpen, setChairsideOpen] = useState(false)
  const [chairsideConfirmed, setChairsideConfirmed] = useState(false)
  const [chairsideSignerRole, setChairsideSignerRole] =
    useState<DentalConsentSignerRole>("PATIENT")
  const [chairsideTypedName, setChairsideTypedName] =
    useState(resolvedPatientName)
  const [chairsideGuardianName, setChairsideGuardianName] = useState("")
  const [chairsideGuardianId, setChairsideGuardianId] = useState("")
  const [chairsideGuardianRelation, setChairsideGuardianRelation] = useState("")

  useEffect(() => {
    setPatientName(resolvedPatientName)
    setIdentificationNumber(resolvedIdentificationNumber)
    setMedicalStaffName(resolvedPractitionerName)
    setMedicalStaffLicenseCode(resolvedPractitionerLicenseCode)
    setTreatmentPlace(resolvedTreatmentPlace)
    setStatusMessage(null)
  }, [dentalRecordId, patientId]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (resolvedPatientName) setPatientName((prev) => prev || resolvedPatientName)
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

  const isAutofilled = Boolean(
    resolvedPatientName ||
      resolvedIdentificationNumber ||
      resolvedPractitionerName ||
      resolvedPractitionerLicenseCode
  )

  const handleCopyHash = async (key: string, hash: string) => {
    try {
      await navigator.clipboard.writeText(hash)
      setCopiedHashId(key)
      window.setTimeout(() => {
        setCopiedHashId((prev) => (prev === key ? null : prev))
      }, 1500)
    } catch {
      // Ignore clipboard errors
    }
  }

  const handleIssueConsentToPortal = (
    e: React.SubmitEvent<HTMLFormElement>
  ) => {
    e.preventDefault()
    if (isConsentFormLocked || isPending) return
    setStatusMessage(null)
    startTransition(async () => {
      const res = await issueDentalConsentAction({
        dentalRecordId,
        patientId,
        treatmentPlace,
        patientName,
        identificationNumber,
        medicalStaffName,
        medicalStaffLicenseCode,
        consentMainContent,
        recommendations: recommendations.trim() || null,
        indications: indications.trim() || null,
        expiresInHours: 72,
      })
      if (!res.success) {
        setStatusMessage({
          type: "err",
          text: t("actionErrorMessage", { error: res.error ?? "" }),
        })
      } else {
        setStatusMessage({
          type: "info",
          text: t("consentIssuedToPortalMessage"),
        })
        onUpdated?.()
      }
    })
  }

  const openChairsideDialog = () => {
    if (isConsentFormLocked || isPending) return
    setChairsideConfirmed(false)
    setChairsideSignerRole("PATIENT")
    setChairsideTypedName(patientName)
    setChairsideGuardianName("")
    setChairsideGuardianId("")
    setChairsideGuardianRelation("")
    setChairsideOpen(true)
  }

  const handleChairsideSign = () => {
    if (isConsentFormLocked || isPending || !chairsideConfirmed) return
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
        recommendations: recommendations.trim() || null,
        indications: indications.trim() || null,
        giveConsent: true,
        verificationMethod: "CHAIRSIDE_KIOSK",
        signerRole: chairsideSignerRole,
        patientTypedName: chairsideTypedName.trim(),
        guardianName:
          chairsideSignerRole === "LEGAL_GUARDIAN"
            ? chairsideGuardianName.trim()
            : null,
        guardianIdentificationNumber:
          chairsideSignerRole === "LEGAL_GUARDIAN"
            ? chairsideGuardianId.trim()
            : null,
        guardianRelationship:
          chairsideSignerRole === "LEGAL_GUARDIAN"
            ? chairsideGuardianRelation.trim()
            : null,
      })
      if (!res.success) {
        setStatusMessage({
          type: "err",
          text: t("actionErrorMessage", { error: res.error ?? "" }),
        })
      } else {
        const hashPrefix = res.data?.signature_hash?.slice(0, 16)
        setChairsideOpen(false)
        setStatusMessage({
          type: "info",
          text: hashPrefix
            ? t("consentSignedMessage", { hashPrefix })
            : t("consentSavedMessage"),
        })
        onUpdated?.()
      }
    })
  }

  const consentCheckboxId = `chairside-consent-${dentalRecordId}`

  return (
    <Card className="border-t-2 border-t-sky-500 bg-card shadow-2xs">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
        <CardTitle className="flex items-center gap-2.5 text-sm font-semibold text-foreground">
          <img
            src="/icons/module-consents.svg"
            alt=""
            width={28}
            height={28}
            aria-hidden="true"
            className="h-7 w-7 shrink-0"
          />
          <span>{t("informedConsentTitle")}</span>
        </CardTitle>
        <div className="flex items-center gap-1.5">
          {isConsentAlreadySigned && (
            <Badge
              variant="outline"
              className="border-emerald-500/30 bg-emerald-500/15 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
            >
              {t("consentAlreadySignedBadge")}
            </Badge>
          )}
          {!isConsentAlreadySigned && hasPendingPatientConsent && (
            <Badge
              variant="outline"
              className="border-amber-500/40 bg-amber-500/15 text-[11px] font-semibold text-amber-800 dark:text-amber-300"
            >
              {t("consentPendingPatientBadge")}
            </Badge>
          )}
          {isAutofilled && (
            <Badge
              variant="outline"
              className="border-emerald-500/30 bg-emerald-500/10 text-[11px] font-medium text-emerald-700 dark:text-emerald-300"
            >
              {t("autofilledBadge")}
            </Badge>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {statusMessage && (
          <div
            role="status"
            className={`rounded-lg border px-3 py-2 text-xs font-medium ${
              statusMessage.type === "info"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-destructive/30 bg-destructive/10 text-destructive dark:text-rose-400"
            }`}
          >
            {statusMessage.text}
          </div>
        )}

        <form onSubmit={handleIssueConsentToPortal} className="space-y-3 text-sm">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              type="text"
              placeholder={t("patientNamePlaceholder")}
              value={patientName}
              disabled={isConsentFormLocked}
              onChange={(e) => setPatientName(e.target.value)}
              required
              className="h-9 bg-background text-sm"
            />
            <Input
              type="text"
              placeholder={t("identificationPlaceholder")}
              value={identificationNumber}
              disabled={isConsentFormLocked}
              onChange={(e) => setIdentificationNumber(e.target.value)}
              required
              className="h-9 bg-background text-sm"
            />
            <Input
              type="text"
              placeholder={t("practitionerNamePlaceholder")}
              value={medicalStaffName}
              disabled={isConsentFormLocked}
              onChange={(e) => setMedicalStaffName(e.target.value)}
              required
              className="h-9 bg-background text-sm"
            />
            <Input
              type="text"
              placeholder={t("licenseCodePlaceholder")}
              value={medicalStaffLicenseCode}
              disabled={isConsentFormLocked}
              onChange={(e) => setMedicalStaffLicenseCode(e.target.value)}
              required
              className="h-9 bg-background text-sm"
            />
          </div>

          <Input
            type="text"
            placeholder={t("treatmentPlacePlaceholder")}
            value={treatmentPlace}
            disabled={isConsentFormLocked}
            onChange={(e) => setTreatmentPlace(e.target.value)}
            required
            className="h-9 w-full bg-background text-sm"
          />

          <Textarea
            rows={3}
            value={consentMainContent}
            disabled={isConsentFormLocked}
            onChange={(e) => setConsentMainContent(e.target.value)}
            required
            className="w-full bg-background text-sm"
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              type="text"
              placeholder={t("consentRecommendationsPlaceholder")}
              value={recommendations}
              disabled={isConsentFormLocked}
              onChange={(e) => setRecommendations(e.target.value)}
              className="h-9 bg-background text-xs"
            />
            <Input
              type="text"
              placeholder={t("consentIndicationsPlaceholder")}
              value={indications}
              disabled={isConsentFormLocked}
              onChange={(e) => setIndications(e.target.value)}
              className="h-9 bg-background text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <Button
              type="submit"
              disabled={isPending || isConsentFormLocked}
              className="gap-1.5 rounded-lg text-xs font-semibold shadow-2xs"
            >
              <Send className="h-3.5 w-3.5" aria-hidden />
              <span>
                {isConsentAlreadySigned
                  ? t("consentAlreadySignedButton")
                  : hasPendingPatientConsent
                    ? t("consentAwaitingPatientButton")
                    : t("sendToPatientPortalButton")}
              </span>
            </Button>

            {!isConsentFormLocked && (
              <Button
                type="button"
                variant="outline"
                disabled={
                  isPending ||
                  !patientName.trim() ||
                  !identificationNumber.trim() ||
                  !medicalStaffName.trim() ||
                  !medicalStaffLicenseCode.trim() ||
                  consentMainContent.trim().length < 10
                }
                onClick={openChairsideDialog}
                className="gap-1.5 rounded-lg text-xs font-semibold"
              >
                <Tablet className="h-3.5 w-3.5" aria-hidden />
                <span>{t("chairsideSignButton")}</span>
              </Button>
            )}
          </div>
        </form>

        {/* Chairside Patient Signing Modal */}
        <Dialog open={chairsideOpen} onOpenChange={setChairsideOpen}>
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                <span>{t("chairsideDialogTitle")}</span>
              </DialogTitle>
              <DialogDescription className="text-xs">
                {t("chairsideDialogDescription")}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3 text-xs">
              <div className="space-y-1.5 rounded-lg border border-border bg-muted/40 p-3">
                <p className="font-semibold text-foreground">
                  {patientName} ({identificationNumber}) — {treatmentPlace}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {medicalStaffName} ({medicalStaffLicenseCode})
                </p>
                <Separator />
                <p className="leading-relaxed whitespace-pre-wrap text-foreground">
                  {consentMainContent}
                </p>
              </div>

              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={
                    chairsideSignerRole === "PATIENT" ? "default" : "outline"
                  }
                  onClick={() => setChairsideSignerRole("PATIENT")}
                  className="h-8 flex-1 text-xs"
                >
                  {t("chairsideRolePatient")}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={
                    chairsideSignerRole === "LEGAL_GUARDIAN"
                      ? "default"
                      : "outline"
                  }
                  onClick={() => setChairsideSignerRole("LEGAL_GUARDIAN")}
                  className="h-8 flex-1 text-xs"
                >
                  {t("chairsideRoleGuardian")}
                </Button>
              </div>

              {chairsideSignerRole === "LEGAL_GUARDIAN" && (
                <div className="grid gap-2 rounded-lg border border-border/80 bg-muted/20 p-3 sm:grid-cols-3">
                  <Input
                    placeholder={t("guardianNamePlaceholder")}
                    value={chairsideGuardianName}
                    onChange={(e) => setChairsideGuardianName(e.target.value)}
                    className="h-8 text-xs"
                  />
                  <Input
                    placeholder={t("guardianIdPlaceholder")}
                    value={chairsideGuardianId}
                    onChange={(e) => setChairsideGuardianId(e.target.value)}
                    className="h-8 text-xs"
                  />
                  <Input
                    placeholder={t("guardianRelationPlaceholder")}
                    value={chairsideGuardianRelation}
                    onChange={(e) =>
                      setChairsideGuardianRelation(e.target.value)
                    }
                    className="h-8 text-xs"
                  />
                </div>
              )}

              <div className="space-y-1">
                <Label className="text-xs font-medium">
                  {t("chairsideTypedNameLabel")}
                </Label>
                <Input
                  value={chairsideTypedName}
                  onChange={(e) => setChairsideTypedName(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>

              <div className="flex items-start gap-2.5 rounded-lg border border-sky-500/30 bg-sky-500/5 p-3">
                <Checkbox
                  id={consentCheckboxId}
                  checked={chairsideConfirmed}
                  onCheckedChange={(checked) =>
                    setChairsideConfirmed(checked === true)
                  }
                  className="mt-0.5"
                />
                <Label
                  htmlFor={consentCheckboxId}
                  className="cursor-pointer text-xs leading-snug font-medium text-foreground"
                >
                  {t("chairsideAttestationText")}
                </Label>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isPending}
                onClick={() => setChairsideOpen(false)}
                className="text-xs"
              >
                {t("cancelAction")}
              </Button>
              <Button
                type="button"
                disabled={
                  isPending ||
                  !chairsideConfirmed ||
                  chairsideTypedName.trim().length < 2
                }
                onClick={handleChairsideSign}
                className="text-xs font-semibold"
              >
                {t("chairsideApproveAndSealButton")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {consents.length > 0 && (
          <div className="space-y-2 pt-1">
            <Separator className="mb-3" />
            <span className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              {t("recordedConsentsTitle")}
            </span>
            {consents.map((c, idx) => {
              const rowKey = c.id ?? String(idx)
              const isCopied = copiedHashId === rowKey
              const status = resolveConsentStatus(c)
              const statusColor =
                status === "SIGNED"
                  ? "text-emerald-600 dark:text-emerald-400"
                  : status === "PENDING_PATIENT_SIGNATURE"
                    ? "text-amber-700 dark:text-amber-300"
                    : "text-destructive dark:text-rose-400"
              const statusText =
                status === "SIGNED"
                  ? t("consentSignedStatus")
                  : status === "PENDING_PATIENT_SIGNATURE"
                    ? t("consentPendingStatus")
                    : status === "REVOKED"
                      ? t("consentRevokedStatus")
                      : status === "EXPIRED"
                        ? t("consentExpiredStatus")
                        : t("consentDeclinedStatus")
              return (
                <div
                  key={rowKey}
                  className="rounded-lg border border-border/70 bg-muted/50 p-2.5 text-xs text-foreground"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold">
                      {c.patient_name} -{" "}
                      <span className={statusColor}>{statusText}</span>
                      {c.verification_method && (
                        <span className="ml-1.5 text-[10px] font-normal text-muted-foreground">
                          [{c.verification_method}]
                        </span>
                      )}
                    </div>
                    {c.signature_hash && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleCopyHash(rowKey, c.signature_hash!)}
                        className="h-6 gap-1 rounded px-2 text-[10px] font-medium text-muted-foreground hover:text-foreground"
                      >
                        {isCopied ? (
                          <>
                            <Check
                              className="h-3 w-3 text-emerald-600 dark:text-emerald-400"
                              aria-hidden
                            />
                            <span>{t("copiedSha256Button")}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" aria-hidden />
                            <span>{t("copySha256Button")}</span>
                          </>
                        )}
                      </Button>
                    )}
                  </div>
                  {c.guardian_name && (
                    <div className="mt-1 text-[10px] text-muted-foreground">
                      {t("legalGuardianPrefix")}: {c.guardian_name}
                      {c.guardian_relationship
                        ? ` (${c.guardian_relationship})`
                        : ""}
                    </div>
                  )}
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
  )
}
