"use client"

/**
 * @file patient-consents-panel.tsx
 * @description Patient Portal UI for reviewing, approving/signing, declining,
 * and revoking two-party Dental Informed Consents with SHA-256 verification evidence.
 */

import React, { useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { useLocale, useTranslations } from "next-intl"
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  FileCheck2,
  ShieldCheck,
  XCircle,
} from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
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
  respondToDentalConsentAction,
  revokeDentalConsentAction,
} from "@/app/actions/dental-consents"
import type {
  DentalConsentSignerRole,
  DentalConsentStatus,
  DentalInformedConsent,
} from "@/lib/types/dental"

interface PatientConsentsPanelProps {
  consents: DentalInformedConsent[]
  defaultFullName?: string
  defaultDocumentNumber?: string
}

function resolveConsentStatus(c: DentalInformedConsent): DentalConsentStatus {
  if (c.status) return c.status
  if (c.give_consent && c.signature_hash) return "SIGNED"
  if (!c.give_consent && !c.signed_at && !c.signature_hash) {
    return "PENDING_PATIENT_SIGNATURE"
  }
  return "DECLINED"
}

export function PatientConsentsPanel({
  consents: initialConsents,
  defaultFullName = "",
  defaultDocumentNumber = "",
}: PatientConsentsPanelProps) {
  const t = useTranslations("PatientPortal.consents")
  const locale = useLocale()
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  const [consents, setConsents] =
    useState<DentalInformedConsent[]>(initialConsents)
  const [activeConsent, setActiveConsent] =
    useState<DentalInformedConsent | null>(null)
  const [revokeTarget, setRevokeTarget] =
    useState<DentalInformedConsent | null>(null)

  // Signing modal state (always unchecked by default for legal intent!)
  const [hasReadAndUnderstood, setHasReadAndUnderstood] = useState(false)
  const [signerRole, setSignerRole] =
    useState<DentalConsentSignerRole>("PATIENT")
  const [typedFullName, setTypedFullName] = useState(defaultFullName)
  const [documentConfirmation, setDocumentConfirmation] = useState(
    defaultDocumentNumber
  )
  const [guardianName, setGuardianName] = useState("")
  const [guardianId, setGuardianId] = useState("")
  const [guardianRelation, setGuardianRelation] = useState("")
  const [decisionNote, setDecisionNote] = useState("")
  const [revokeReason, setRevokeReason] = useState("")

  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err"
    msg: string
  } | null>(null)

  const dateTimeFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale === "es" ? "es-AR" : "en-US", {
        dateStyle: "medium",
        timeStyle: "short",
      }),
    [locale]
  )

  const pendingCount = useMemo(
    () =>
      consents.filter(
        (c) => resolveConsentStatus(c) === "PENDING_PATIENT_SIGNATURE"
      ).length,
    [consents]
  )

  const openReviewModal = (consent: DentalInformedConsent) => {
    setActiveConsent(consent)
    setHasReadAndUnderstood(false)
    setSignerRole("PATIENT")
    setTypedFullName(defaultFullName || consent.patient_name || "")
    setDocumentConfirmation(defaultDocumentNumber || "")
    setGuardianName("")
    setGuardianId("")
    setGuardianRelation("")
    setDecisionNote("")
    setFeedback(null)
  }

  const handleCopyHash = async (id: string, hash: string) => {
    try {
      await navigator.clipboard.writeText(hash)
      setCopiedId(id)
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev))
      }, 1500)
    } catch {
      // Ignore clipboard errors
    }
  }

  const handleDecision = (decision: "SIGN" | "DECLINE") => {
    if (!activeConsent?.id || isPending) return
    setFeedback(null)

    startTransition(async () => {
      const res = await respondToDentalConsentAction({
        consentId: activeConsent.id,
        decision,
        hasReadAndUnderstood:
          decision === "SIGN" ? hasReadAndUnderstood : false,
        typedFullName: typedFullName.trim(),
        documentNumberConfirmation: documentConfirmation.trim(),
        signerRole,
        guardianName:
          signerRole === "LEGAL_GUARDIAN" ? guardianName.trim() : null,
        guardianIdentificationNumber:
          signerRole === "LEGAL_GUARDIAN" ? guardianId.trim() : null,
        guardianRelationship:
          signerRole === "LEGAL_GUARDIAN" ? guardianRelation.trim() : null,
        decisionNote: decisionNote.trim() || null,
      })

      if (!res.success || !res.data) {
        setFeedback({
          type: "err",
          msg: res.error ?? t("actionError"),
        })
        return
      }

      setConsents((prev) =>
        prev.map((item) => (item.id === res.data!.id ? res.data! : item))
      )
      setFeedback({
        type: "ok",
        msg: decision === "SIGN" ? t("signedSuccess") : t("declinedSuccess"),
      })
      setActiveConsent(null)
      router.refresh()
    })
  }

  const handleRevoke = () => {
    if (!revokeTarget?.id || isPending) return
    setFeedback(null)

    startTransition(async () => {
      const res = await revokeDentalConsentAction({
        consentId: revokeTarget.id,
        reason: revokeReason.trim(),
      })

      if (!res.success || !res.data) {
        setFeedback({
          type: "err",
          msg: res.error ?? t("actionError"),
        })
        return
      }

      setConsents((prev) =>
        prev.map((item) => (item.id === res.data!.id ? res.data! : item))
      )
      setFeedback({ type: "ok", msg: t("revokedSuccess") })
      setRevokeTarget(null)
      setRevokeReason("")
      router.refresh()
    })
  }

  const renderStatusBadge = (status: DentalConsentStatus) => {
    if (status === "SIGNED") {
      return (
        <Badge
          variant="outline"
          className="border-emerald-500/30 bg-emerald-500/15 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300"
        >
          {t("status.SIGNED")}
        </Badge>
      )
    }
    if (status === "PENDING_PATIENT_SIGNATURE") {
      return (
        <Badge
          variant="outline"
          className="border-amber-500/40 bg-amber-500/15 text-[10px] font-semibold text-amber-800 dark:text-amber-300"
        >
          {t("status.PENDING_PATIENT_SIGNATURE")}
        </Badge>
      )
    }
    if (status === "REVOKED") {
      return (
        <Badge
          variant="outline"
          className="border-rose-500/30 bg-rose-500/15 text-[10px] font-semibold text-rose-700 dark:text-rose-300"
        >
          {t("status.REVOKED")}
        </Badge>
      )
    }
    if (status === "EXPIRED") {
      return (
        <Badge
          variant="outline"
          className="border-muted-foreground/30 bg-muted text-[10px] font-semibold text-muted-foreground"
        >
          {t("status.EXPIRED")}
        </Badge>
      )
    }
    return (
      <Badge
        variant="outline"
        className="border-destructive/30 bg-destructive/10 text-[10px] font-semibold text-destructive"
      >
        {t("status.DECLINED")}
      </Badge>
    )
  }

  return (
    <Card
      id="portal-consents"
      className="scroll-mt-20 border-t-2 border-t-violet-500/70 shadow-2xs"
    >
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-500/12 text-violet-600 dark:text-violet-400">
            <FileCheck2 className="h-4 w-4" aria-hidden />
          </span>
          <span>{t("title", { count: consents.length })}</span>
        </CardTitle>
        {pendingCount > 0 && (
          <Badge
            variant="outline"
            className="gap-1 border-amber-500/40 bg-amber-500/15 text-xs font-semibold text-amber-800 dark:text-amber-300"
          >
            <AlertTriangle className="h-3 w-3" aria-hidden />
            <span>{t("pendingBanner", { count: pendingCount })}</span>
          </Badge>
        )}
      </CardHeader>

      <CardContent className="space-y-3">
        {feedback && (
          <Alert
            className={
              feedback.type === "ok"
                ? "border-emerald-500/30 bg-emerald-500/10 py-2.5 text-emerald-700 dark:text-emerald-300"
                : "border-destructive/30 bg-destructive/10 py-2.5 text-destructive dark:text-rose-400"
            }
          >
            <AlertDescription className="text-xs font-medium">
              {feedback.msg}
            </AlertDescription>
          </Alert>
        )}

      {consents.length === 0 ? (
        <p className="py-6 text-center text-xs text-muted-foreground">
          {t("empty")}
        </p>
      ) : (
        <div className="space-y-3">
          {consents.map((consent, idx) => {
            const key = consent.id ?? String(idx)
            const status = resolveConsentStatus(consent)
            const isPendingSignature = status === "PENDING_PATIENT_SIGNATURE"
            const isSigned = status === "SIGNED"
            const timestampRaw =
              consent.signed_at ??
              consent.practitioner_signed_at ??
              consent.created_at
            const formattedTs =
              timestampRaw && !Number.isNaN(Date.parse(timestampRaw))
                ? dateTimeFormatter.format(new Date(timestampRaw))
                : ""

            return (
              <div
                key={key}
                className={`rounded-lg border p-4 text-xs transition-colors ${
                  isPendingSignature
                    ? "border-amber-500/40 bg-amber-500/5"
                    : "border-border/70 bg-muted/30"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-foreground">
                        {consent.medical_staff_name}
                      </span>
                      <span className="text-muted-foreground">
                        ({consent.medical_staff_license_code})
                      </span>
                      {renderStatusBadge(status)}
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {consent.treatment_place}
                      {formattedTs ? ` · ${formattedTs}` : ""}
                      {consent.verification_method
                        ? ` · ${consent.verification_method}`
                        : ""}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {isPendingSignature && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => openReviewModal(consent)}
                        className="h-8 gap-1.5 rounded-md text-xs font-semibold"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        <span>{t("reviewAndSignButton")}</span>
                      </Button>
                    )}

                    {isSigned && consent.signature_hash && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          handleCopyHash(key, consent.signature_hash!)
                        }
                        className="h-7 gap-1 text-[11px]"
                      >
                        {copiedId === key ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-600" />
                            <span>{t("copiedHash")}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>{t("copyHash")}</span>
                          </>
                        )}
                      </Button>
                    )}

                    {isSigned && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setRevokeTarget(consent)
                          setRevokeReason("")
                          setFeedback(null)
                        }}
                        className="h-7 border-rose-500/30 text-[11px] text-rose-700 hover:bg-rose-500/10 dark:text-rose-300"
                      >
                        {t("revokeButton")}
                      </Button>
                    )}
                  </div>
                </div>

                <p className="mt-2.5 leading-relaxed whitespace-pre-wrap text-foreground/90">
                  {consent.consent_main_content}
                </p>

                {consent.recommendations && (
                  <p className="mt-1.5 text-[11px] text-muted-foreground">
                    <strong className="text-foreground/80">
                      {t("recommendationsLabel")}:
                    </strong>{" "}
                    {consent.recommendations}
                  </p>
                )}

                {consent.guardian_name && (
                  <p className="mt-1.5 text-[11px] text-muted-foreground">
                    <strong className="text-foreground/80">
                      {t("signedByGuardianLabel")}:
                    </strong>{" "}
                    {consent.guardian_name}
                    {consent.guardian_relationship
                      ? ` (${consent.guardian_relationship})`
                      : ""}
                  </p>
                )}

                {consent.revoked_at && (
                  <p className="mt-1.5 text-[11px] text-rose-700 dark:text-rose-300">
                    {t("revokedAtLabel", {
                      date: dateTimeFormatter.format(
                        new Date(consent.revoked_at)
                      ),
                    })}
                    {consent.revocation_reason
                      ? ` — ${consent.revocation_reason}`
                      : ""}
                  </p>
                )}

                {consent.signature_hash && (
                  <div className="mt-2 font-mono text-[10px] break-all text-muted-foreground">
                    SHA-256: {consent.signature_hash}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Review & Sign / Decline Dialog */}
      <Dialog
        open={Boolean(activeConsent)}
        onOpenChange={(open) => {
          if (!open) setActiveConsent(null)
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-4 w-4 text-sky-600 dark:text-sky-400" />
              <span>{t("reviewDialogTitle")}</span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              {t("reviewDialogDescription")}
            </DialogDescription>
          </DialogHeader>

          {activeConsent && (
            <div className="space-y-4 text-xs">
              <div className="space-y-2 rounded-lg border border-border bg-muted/40 p-3.5">
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div>
                    <span className="text-muted-foreground">
                      {t("practitionerLabel")}:
                    </span>
                    <p className="font-semibold text-foreground">
                      {activeConsent.medical_staff_name} (
                      {activeConsent.medical_staff_license_code})
                    </p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">
                      {t("locationLabel")}:
                    </span>
                    <p className="font-semibold text-foreground">
                      {activeConsent.treatment_place}
                    </p>
                  </div>
                </div>
                <Separator />
                <p className="text-xs leading-relaxed whitespace-pre-wrap text-foreground">
                  {activeConsent.consent_main_content}
                </p>
                {activeConsent.recommendations && (
                  <p className="text-[11px] text-muted-foreground">
                    <strong className="text-foreground">
                      {t("recommendationsLabel")}:
                    </strong>{" "}
                    {activeConsent.recommendations}
                  </p>
                )}
                {activeConsent.indications && (
                  <p className="text-[11px] text-muted-foreground">
                    <strong className="text-foreground">
                      {t("indicationsLabel")}:
                    </strong>{" "}
                    {activeConsent.indications}
                  </p>
                )}
              </div>

              {/* Signer capacity: Patient vs Legal Guardian */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">
                  {t("signerCapacityLabel")}
                </Label>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={signerRole === "PATIENT" ? "default" : "outline"}
                    onClick={() => setSignerRole("PATIENT")}
                    className="h-8 flex-1 text-xs"
                  >
                    {t("capacityPatient")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={
                      signerRole === "LEGAL_GUARDIAN" ? "default" : "outline"
                    }
                    onClick={() => setSignerRole("LEGAL_GUARDIAN")}
                    className="h-8 flex-1 text-xs"
                  >
                    {t("capacityGuardian")}
                  </Button>
                </div>
              </div>

              {signerRole === "LEGAL_GUARDIAN" && (
                <div className="grid gap-2.5 rounded-lg border border-border/80 bg-muted/20 p-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label className="text-[11px]">
                      {t("guardianNameLabel")}
                    </Label>
                    <Input
                      value={guardianName}
                      onChange={(e) => setGuardianName(e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">
                      {t("guardianIdLabel")}
                    </Label>
                    <Input
                      value={guardianId}
                      onChange={(e) => setGuardianId(e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">
                      {t("guardianRelationLabel")}
                    </Label>
                    <Input
                      value={guardianRelation}
                      onChange={(e) => setGuardianRelation(e.target.value)}
                      placeholder={t("guardianRelationPlaceholder")}
                      className="h-8 text-xs"
                    />
                  </div>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-xs font-medium">
                    {t("typedNameLabel")}
                  </Label>
                  <Input
                    value={typedFullName}
                    onChange={(e) => setTypedFullName(e.target.value)}
                    placeholder={t("typedNamePlaceholder")}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-medium">
                    {t("documentConfirmationLabel")}
                  </Label>
                  <Input
                    value={documentConfirmation}
                    onChange={(e) => setDocumentConfirmation(e.target.value)}
                    placeholder={t("documentConfirmationPlaceholder")}
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-medium">
                  {t("optionalNoteLabel")}
                </Label>
                <Textarea
                  rows={2}
                  value={decisionNote}
                  onChange={(e) => setDecisionNote(e.target.value)}
                  placeholder={t("optionalNotePlaceholder")}
                  className="text-xs"
                />
              </div>

              <div className="flex items-start gap-2.5 rounded-lg border border-sky-500/30 bg-sky-500/5 p-3">
                <Checkbox
                  id="portal-consent-attestation"
                  checked={hasReadAndUnderstood}
                  onCheckedChange={(checked) =>
                    setHasReadAndUnderstood(checked === true)
                  }
                  className="mt-0.5"
                />
                <Label
                  htmlFor="portal-consent-attestation"
                  className="cursor-pointer text-xs leading-snug font-medium text-foreground"
                >
                  {t("legalAttestationCheckbox")}
                </Label>
              </div>
            </div>
          )}

          <DialogFooter className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => handleDecision("DECLINE")}
              className="gap-1.5 border-destructive/40 text-xs text-destructive hover:bg-destructive/10"
            >
              <XCircle className="h-3.5 w-3.5" />
              <span>{t("declineButton")}</span>
            </Button>
            <Button
              type="button"
              disabled={
                isPending ||
                !hasReadAndUnderstood ||
                typedFullName.trim().length < 2
              }
              onClick={() => handleDecision("SIGN")}
              className="gap-1.5 text-xs font-semibold"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>
                {isPending ? t("signingButton") : t("approveAndSignButton")}
              </span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Revoke Consent Dialog */}
      <Dialog
        open={Boolean(revokeTarget)}
        onOpenChange={(open) => {
          if (!open) setRevokeTarget(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">
              {t("revokeDialogTitle")}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {t("revokeDialogDescription")}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label className="text-xs font-medium">
              {t("revokeReasonLabel")}
            </Label>
            <Textarea
              rows={3}
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
              placeholder={t("revokeReasonPlaceholder")}
              className="text-xs"
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => setRevokeTarget(null)}
              className="text-xs"
            >
              {t("cancelButton")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isPending || revokeReason.trim().length < 5}
              onClick={handleRevoke}
              className="text-xs font-semibold"
            >
              {isPending ? t("revokingButton") : t("confirmRevokeButton")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      </CardContent>
    </Card>
  )
}
