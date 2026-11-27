"use client"

/**
 * @file patient-consent-revoke-dialog.tsx
 * @description Mobile-first, fully responsive dialog for revoking a previously
 * signed Dental Informed Consent with a mandatory audited reason.
 */

import React, { useEffect, useState } from "react"
import { useTranslations } from "next-intl"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { ConsentActionConfirmDialog } from "@/components/ui/consent-action-confirm-dialog"
import { VitalisIcon } from "@/components/ui/vitalis-icon"
import type { DentalInformedConsent } from "@/lib/types/dental"

export interface PatientConsentRevokeDialogProps {
  consent: DentalInformedConsent | null
  open: boolean
  onOpenChange: (open: boolean) => void
  isPending: boolean
  errorMessage?: string | null
  onConfirmRevoke: (consentId: string, reason: string) => void
}

export function PatientConsentRevokeDialog({
  consent,
  open,
  onOpenChange,
  isPending,
  errorMessage = null,
  onConfirmRevoke,
}: PatientConsentRevokeDialogProps) {
  const t = useTranslations("PatientPortal.consents")
  const [revokeReason, setRevokeReason] = useState("")
  const [confirmOpen, setConfirmOpen] = useState(false)

  useEffect(() => {
    if (!open) {
      setConfirmOpen(false)
      return
    }
    setConfirmOpen(false)
    setRevokeReason("")
  }, [open, consent?.id])

  const executeRevoke = () => {
    if (!consent?.id || isPending) return
    setConfirmOpen(false)
    onConfirmRevoke(consent.id, revokeReason.trim())
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        size="lg"
        className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0"
      >
        {/* Pinned Header */}
        <DialogHeader className="shrink-0 border-b border-border/70 bg-rose-500/5 px-4 py-4 pr-12 text-left sm:px-6 sm:py-5">
          <div className="flex items-start gap-3">
            <VitalisIcon name="governance" size="md" className="mt-0.5" />
            <div className="min-w-0 space-y-1">
              <DialogTitle className="text-base leading-snug font-bold text-foreground sm:text-lg">
                {t("revokeDialogTitle")}
              </DialogTitle>
              <DialogDescription className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                {t("revokeDialogDescription")}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Scrollable Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 text-sm sm:px-6 sm:py-5">
          {errorMessage && (
            <Alert className="border-destructive/30 bg-destructive/10 py-3 text-destructive dark:text-rose-400">
              <AlertDescription className="text-sm font-medium">
                {errorMessage}
              </AlertDescription>
            </Alert>
          )}

          {consent && (
            <div className="rounded-xl border border-border/80 bg-muted/35 p-3.5 text-xs sm:text-sm">
              <p className="font-semibold text-foreground">
                {consent.medical_staff_name}{" "}
                <span className="font-normal text-muted-foreground">
                  ({consent.medical_staff_license_code})
                </span>
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {consent.treatment_place}
              </p>
            </div>
          )}

          <div className="space-y-2">
            <Label
              htmlFor="consent-revoke-reason"
              className="text-sm font-medium text-foreground"
            >
              {t("revokeReasonLabel")}
            </Label>
            <Textarea
              id="consent-revoke-reason"
              rows={4}
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
              placeholder={t("revokeReasonPlaceholder")}
              className="min-h-28 text-sm leading-relaxed"
            />
          </div>
        </div>

        {/* Pinned Footer */}
        <DialogFooter className="shrink-0 flex-col-reverse gap-2.5 border-t border-border/70 bg-muted/15 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-end sm:px-6 sm:py-4">
          <Button
            type="button"
            variant="outline"
            disabled={isPending}
            onClick={() => onOpenChange(false)}
            className="h-11 w-full text-sm font-medium sm:h-10 sm:w-auto sm:px-5"
          >
            {t("cancelButton")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={isPending || revokeReason.trim().length < 5}
            onClick={() => setConfirmOpen(true)}
            className="h-11 w-full text-sm font-semibold sm:h-10 sm:w-auto sm:px-5"
          >
            {isPending ? t("revokingButton") : t("confirmRevokeButton")}
          </Button>
        </DialogFooter>
      </DialogContent>
      </Dialog>

      <ConsentActionConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        tone="revoke"
        title={t("confirmAction.revoke.title")}
        description={t("confirmAction.revoke.description")}
        impactHeading={t("confirmAction.impactHeading")}
        impactPoints={[
          t("confirmAction.revoke.point1"),
          t("confirmAction.revoke.point2"),
          t("confirmAction.revoke.point3"),
        ]}
        cancelLabel={t("confirmAction.goBackButton")}
        confirmLabel={t("confirmAction.revoke.confirmButton")}
        isPending={isPending}
        onConfirm={executeRevoke}
      />
    </>
  )
}
