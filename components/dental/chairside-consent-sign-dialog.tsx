"use client"

/**
 * @file chairside-consent-sign-dialog.tsx
 * @description Mobile & tablet-first, fully responsive Chairside Patient Signing
 * dialog used inside `DentalConsentsPanel` for in-clinic co-signing with SHA-256 sealing.
 */

import React, { useEffect, useState } from "react"
import { useTranslations } from "next-intl"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { ConsentActionConfirmDialog } from "@/components/ui/consent-action-confirm-dialog"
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
import { VitalisIcon } from "@/components/ui/vitalis-icon"
import type { DentalConsentSignerRole } from "@/lib/types/dental"

export interface ChairsideConsentSignDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  checkboxId: string
  patientName: string
  identificationNumber: string
  treatmentPlace: string
  medicalStaffName: string
  medicalStaffLicenseCode: string
  consentMainContent: string
  signerRole: DentalConsentSignerRole
  onSignerRoleChange: (role: DentalConsentSignerRole) => void
  typedName: string
  onTypedNameChange: (value: string) => void
  guardianName: string
  onGuardianNameChange: (value: string) => void
  guardianId: string
  onGuardianIdChange: (value: string) => void
  guardianRelation: string
  onGuardianRelationChange: (value: string) => void
  confirmed: boolean
  onConfirmedChange: (checked: boolean) => void
  isPending: boolean
  onConfirmSign: () => void
}

export function ChairsideConsentSignDialog({
  open,
  onOpenChange,
  checkboxId,
  patientName,
  identificationNumber,
  treatmentPlace,
  medicalStaffName,
  medicalStaffLicenseCode,
  consentMainContent,
  signerRole,
  onSignerRoleChange,
  typedName,
  onTypedNameChange,
  guardianName,
  onGuardianNameChange,
  guardianId,
  onGuardianIdChange,
  guardianRelation,
  onGuardianRelationChange,
  confirmed,
  onConfirmedChange,
  isPending,
  onConfirmSign,
}: ChairsideConsentSignDialogProps) {
  const t = useTranslations("DentalSuite")
  const [confirmOpen, setConfirmOpen] = useState(false)

  useEffect(() => {
    if (!open) setConfirmOpen(false)
  }, [open])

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
                {t("chairsideDialogTitle")}
              </DialogTitle>
              <DialogDescription className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                {t("chairsideDialogDescription")}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Scrollable Body */}
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4 text-sm sm:px-6 sm:py-5">
          <div className="space-y-3 rounded-xl border border-border bg-muted/35 p-4 sm:p-5">
            <div>
              <p className="text-sm font-semibold text-foreground sm:text-base">
                {patientName} ({identificationNumber}) — {treatmentPlace}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
                {medicalStaffName} ({medicalStaffLicenseCode})
              </p>
            </div>
            <Separator />
            <p className="text-sm leading-relaxed whitespace-pre-wrap text-foreground sm:text-base">
              {consentMainContent}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <Button
              type="button"
              variant={signerRole === "PATIENT" ? "default" : "outline"}
              onClick={() => onSignerRoleChange("PATIENT")}
              className="h-11 text-sm font-medium sm:h-10"
            >
              {t("chairsideRolePatient")}
            </Button>
            <Button
              type="button"
              variant={signerRole === "LEGAL_GUARDIAN" ? "default" : "outline"}
              onClick={() => onSignerRoleChange("LEGAL_GUARDIAN")}
              className="h-11 text-sm font-medium sm:h-10"
            >
              {t("chairsideRoleGuardian")}
            </Button>
          </div>

          {signerRole === "LEGAL_GUARDIAN" && (
            <div className="grid grid-cols-1 gap-3.5 rounded-xl border border-border/80 bg-muted/20 p-4 sm:grid-cols-3">
              <Input
                placeholder={t("guardianNamePlaceholder")}
                value={guardianName}
                onChange={(e) => onGuardianNameChange(e.target.value)}
                className="h-10 text-sm sm:h-11"
              />
              <Input
                placeholder={t("guardianIdPlaceholder")}
                value={guardianId}
                onChange={(e) => onGuardianIdChange(e.target.value)}
                className="h-10 text-sm sm:h-11"
              />
              <Input
                placeholder={t("guardianRelationPlaceholder")}
                value={guardianRelation}
                onChange={(e) => onGuardianRelationChange(e.target.value)}
                className="h-10 text-sm sm:h-11"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <Label className="text-sm font-medium">
              {t("chairsideTypedNameLabel")}
            </Label>
            <Input
              value={typedName}
              onChange={(e) => onTypedNameChange(e.target.value)}
              className="h-10 text-sm sm:h-11"
            />
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-sky-500/30 bg-sky-500/6 p-3.5 sm:p-4">
            <Checkbox
              id={checkboxId}
              checked={confirmed}
              onCheckedChange={(checked) => onConfirmedChange(checked === true)}
              className="mt-1 h-4.5 w-4.5 shrink-0"
            />
            <Label
              htmlFor={checkboxId}
              className="cursor-pointer text-sm leading-relaxed font-medium text-foreground"
            >
              {t("chairsideAttestationText")}
            </Label>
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
            {t("cancelAction")}
          </Button>
          <Button
            type="button"
            disabled={isPending || !confirmed || typedName.trim().length < 2}
            onClick={() => setConfirmOpen(true)}
            className="h-11 w-full text-sm font-semibold sm:h-10 sm:w-auto sm:px-6"
          >
            {t("chairsideApproveAndSealButton")}
          </Button>
        </DialogFooter>
      </DialogContent>
      </Dialog>

      <ConsentActionConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        tone="sign"
        title={t("chairsideConfirm.title")}
        description={t("chairsideConfirm.description")}
        impactHeading={t("chairsideConfirm.impactHeading")}
        impactPoints={[
          t("chairsideConfirm.point1"),
          t("chairsideConfirm.point2"),
          t("chairsideConfirm.point3"),
        ]}
        cancelLabel={t("chairsideConfirm.goBackButton")}
        confirmLabel={t("chairsideConfirm.confirmButton")}
        isPending={isPending}
        onConfirm={() => {
          setConfirmOpen(false)
          onConfirmSign()
        }}
      />
    </>
  )
}
