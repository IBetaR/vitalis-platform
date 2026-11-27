"use client"

/**
 * @file patient-consent-review-dialog.tsx
 * @description Mobile-first, fully responsive dialog for reviewing, approving/signing,
 * or declining a two-party Dental Informed Consent from the Patient Portal.
 * Features pinned header/footer, smooth scrolling body, readable clinical typography,
 * legal guardian capacity support, and explicit unchecked-by-default attestation.
 */

import React, { useEffect, useState } from "react"
import { useTranslations } from "next-intl"
import { CheckCircle2, XCircle } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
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
import { Separator } from "@/components/ui/separator"
import { Textarea } from "@/components/ui/textarea"
import { ConsentActionConfirmDialog } from "@/components/ui/consent-action-confirm-dialog"
import { VitalisIcon } from "@/components/ui/vitalis-icon"
import type {
  DentalConsentSignerRole,
  DentalInformedConsent,
} from "@/lib/types/dental"

export interface PatientConsentDecisionPayload {
  consentId: string
  decision: "SIGN" | "DECLINE"
  hasReadAndUnderstood: boolean
  typedFullName: string
  documentNumberConfirmation: string
  signerRole: DentalConsentSignerRole
  guardianName: string | null
  guardianIdentificationNumber: string | null
  guardianRelationship: string | null
  decisionNote: string | null
}

export interface PatientConsentReviewDialogProps {
  consent: DentalInformedConsent | null
  open: boolean
  onOpenChange: (open: boolean) => void
  defaultFullName?: string
  defaultDocumentNumber?: string
  isPending: boolean
  errorMessage?: string | null
  onSubmitDecision: (payload: PatientConsentDecisionPayload) => void
}

export function PatientConsentReviewDialog({
  consent,
  open,
  onOpenChange,
  defaultFullName = "",
  defaultDocumentNumber = "",
  isPending,
  errorMessage = null,
  onSubmitDecision,
}: PatientConsentReviewDialogProps) {
  const t = useTranslations("PatientPortal.consents")

  // Always unchecked by default to preserve explicit legal intent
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
  const [pendingDecision, setPendingDecision] = useState<
    "SIGN" | "DECLINE" | null
  >(null)

  useEffect(() => {
    if (!open || !consent) {
      setPendingDecision(null)
      return
    }
    setPendingDecision(null)
    setHasReadAndUnderstood(false)
    setSignerRole("PATIENT")
    setTypedFullName(defaultFullName || consent.patient_name || "")
    setDocumentConfirmation(defaultDocumentNumber || "")
    setGuardianName("")
    setGuardianId("")
    setGuardianRelation("")
    setDecisionNote("")
  }, [open, consent, defaultFullName, defaultDocumentNumber])

  const executeDecision = (decision: "SIGN" | "DECLINE") => {
    if (!consent?.id || isPending) return
    setPendingDecision(null)
    onSubmitDecision({
      consentId: consent.id,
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
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        size="2xl"
        className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0"
      >
        {/* Pinned Header */}
        <DialogHeader className="shrink-0 border-b border-border/70 bg-muted/20 px-4 py-4 pr-12 text-left sm:px-6 sm:py-5">
          <div className="flex items-start gap-3">
            <VitalisIcon name="consents" size="md" className="mt-0.5" />
            <div className="min-w-0 space-y-1">
              <DialogTitle className="text-base leading-snug font-bold text-foreground sm:text-lg md:text-xl">
                {t("reviewDialogTitle")}
              </DialogTitle>
              <DialogDescription className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                {t("reviewDialogDescription")}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Scrollable Body */}
        {consent && (
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4 text-sm sm:px-6 sm:py-5">
            {errorMessage && (
              <Alert className="border-destructive/30 bg-destructive/10 py-3 text-destructive dark:text-rose-400">
                <AlertDescription className="text-sm font-medium">
                  {errorMessage}
                </AlertDescription>
              </Alert>
            )}

            {/* Clinical Document Preview */}
            <div className="space-y-3.5 rounded-xl border border-border bg-muted/35 p-4 sm:p-5">
              <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 sm:text-sm">
                <div>
                  <span className="text-xs text-muted-foreground">
                    {t("practitionerLabel")}:
                  </span>
                  <p className="mt-0.5 font-semibold text-foreground">
                    {consent.medical_staff_name} (
                    {consent.medical_staff_license_code})
                  </p>
                </div>
                <div>
                  <span className="text-xs text-muted-foreground">
                    {t("locationLabel")}:
                  </span>
                  <p className="mt-0.5 font-semibold text-foreground">
                    {consent.treatment_place}
                  </p>
                </div>
              </div>

              <Separator />

              <p className="text-sm leading-relaxed whitespace-pre-wrap text-foreground sm:text-base">
                {consent.consent_main_content}
              </p>

              {consent.recommendations && (
                <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                  <strong className="text-foreground">
                    {t("recommendationsLabel")}:
                  </strong>{" "}
                  {consent.recommendations}
                </p>
              )}

              {consent.indications && (
                <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                  <strong className="text-foreground">
                    {t("indicationsLabel")}:
                  </strong>{" "}
                  {consent.indications}
                </p>
              )}
            </div>

            {/* Signer Capacity: Patient vs Legal Guardian */}
            <div className="space-y-2">
              <Label className="text-sm font-semibold text-foreground">
                {t("signerCapacityLabel")}
              </Label>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <Button
                  type="button"
                  variant={signerRole === "PATIENT" ? "default" : "outline"}
                  onClick={() => setSignerRole("PATIENT")}
                  className="h-11 text-sm font-medium sm:h-10"
                >
                  {t("capacityPatient")}
                </Button>
                <Button
                  type="button"
                  variant={
                    signerRole === "LEGAL_GUARDIAN" ? "default" : "outline"
                  }
                  onClick={() => setSignerRole("LEGAL_GUARDIAN")}
                  className="h-11 text-sm font-medium sm:h-10"
                >
                  {t("capacityGuardian")}
                </Button>
              </div>
            </div>

            {signerRole === "LEGAL_GUARDIAN" && (
              <div className="grid grid-cols-1 gap-3.5 rounded-xl border border-border/80 bg-muted/20 p-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium sm:text-sm">
                    {t("guardianNameLabel")}
                  </Label>
                  <Input
                    value={guardianName}
                    onChange={(e) => setGuardianName(e.target.value)}
                    className="h-10 text-sm sm:h-11"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium sm:text-sm">
                    {t("guardianIdLabel")}
                  </Label>
                  <Input
                    value={guardianId}
                    onChange={(e) => setGuardianId(e.target.value)}
                    className="h-10 text-sm sm:h-11"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium sm:text-sm">
                    {t("guardianRelationLabel")}
                  </Label>
                  <Input
                    value={guardianRelation}
                    onChange={(e) => setGuardianRelation(e.target.value)}
                    placeholder={t("guardianRelationPlaceholder")}
                    className="h-10 text-sm sm:h-11"
                  />
                </div>
              </div>
            )}

            {/* Signer Identity Confirmation */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-sm font-medium">
                  {t("typedNameLabel")}
                </Label>
                <Input
                  value={typedFullName}
                  onChange={(e) => setTypedFullName(e.target.value)}
                  placeholder={t("typedNamePlaceholder")}
                  className="h-10 text-sm sm:h-11"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-sm font-medium">
                  {t("documentConfirmationLabel")}
                </Label>
                <Input
                  value={documentConfirmation}
                  onChange={(e) => setDocumentConfirmation(e.target.value)}
                  placeholder={t("documentConfirmationPlaceholder")}
                  className="h-10 text-sm sm:h-11"
                />
              </div>
            </div>

            {/* Optional Note */}
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">
                {t("optionalNoteLabel")}
              </Label>
              <Textarea
                rows={3}
                value={decisionNote}
                onChange={(e) => setDecisionNote(e.target.value)}
                placeholder={t("optionalNotePlaceholder")}
                className="min-h-20 text-sm leading-relaxed"
              />
            </div>

            {/* Explicit Legal Attestation Checkbox */}
            <div className="flex items-start gap-3 rounded-xl border border-sky-500/30 bg-sky-500/6 p-3.5 sm:p-4">
              <Checkbox
                id="portal-consent-attestation"
                checked={hasReadAndUnderstood}
                onCheckedChange={(checked) =>
                  setHasReadAndUnderstood(checked === true)
                }
                className="mt-1 h-4.5 w-4.5 shrink-0"
              />
              <Label
                htmlFor="portal-consent-attestation"
                className="cursor-pointer text-sm leading-relaxed font-medium text-foreground"
              >
                {t("legalAttestationCheckbox")}
              </Label>
            </div>
          </div>
        )}

        {/* Pinned Footer */}
        <DialogFooter className="shrink-0 flex-col-reverse gap-2.5 border-t border-border/70 bg-muted/15 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-4">
          <Button
            type="button"
            variant="outline"
            disabled={isPending}
            onClick={() => setPendingDecision("DECLINE")}
            className="h-11 w-full gap-2 border-destructive/40 text-sm font-medium text-destructive hover:bg-destructive/10 sm:h-10 sm:w-auto sm:px-5"
          >
            <XCircle className="h-4 w-4" aria-hidden />
            <span>{t("declineButton")}</span>
          </Button>
          <Button
            type="button"
            disabled={
              isPending ||
              !hasReadAndUnderstood ||
              typedFullName.trim().length < 2
            }
            onClick={() => setPendingDecision("SIGN")}
            className="h-11 w-full gap-2 text-sm font-semibold sm:h-10 sm:w-auto sm:px-6"
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden />
            <span>
              {isPending ? t("signingButton") : t("approveAndSignButton")}
            </span>
          </Button>
        </DialogFooter>
      </DialogContent>
      </Dialog>

      <ConsentActionConfirmDialog
        open={pendingDecision !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setPendingDecision(null)
        }}
        tone={pendingDecision === "DECLINE" ? "decline" : "sign"}
        title={
          pendingDecision === "DECLINE"
            ? t("confirmAction.decline.title")
            : t("confirmAction.sign.title")
        }
        description={
          pendingDecision === "DECLINE"
            ? t("confirmAction.decline.description")
            : t("confirmAction.sign.description")
        }
        impactHeading={t("confirmAction.impactHeading")}
        impactPoints={
          pendingDecision === "DECLINE"
            ? [
                t("confirmAction.decline.point1"),
                t("confirmAction.decline.point2"),
                t("confirmAction.decline.point3"),
              ]
            : [
                t("confirmAction.sign.point1"),
                t("confirmAction.sign.point2"),
                t("confirmAction.sign.point3"),
              ]
        }
        cancelLabel={t("confirmAction.goBackButton")}
        confirmLabel={
          pendingDecision === "DECLINE"
            ? t("confirmAction.decline.confirmButton")
            : t("confirmAction.sign.confirmButton")
        }
        isPending={isPending}
        onConfirm={() => {
          if (pendingDecision) {
            executeDecision(pendingDecision)
          }
        }}
      />
    </>
  )
}
