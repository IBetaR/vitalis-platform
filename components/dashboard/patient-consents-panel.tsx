"use client"

/**
 * @file patient-consents-panel.tsx
 * @description Patient Portal UI for reviewing, approving/signing, declining,
 * and revoking two-party Dental Informed Consents with SHA-256 verification evidence.
 * Delegates modal workflows to responsive `PatientConsentReviewDialog` and
 * `PatientConsentRevokeDialog` components.
 */

import React, { useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { useLocale, useTranslations } from "next-intl"
import { AlertTriangle, Check, Copy, ShieldCheck } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { VitalisIcon } from "@/components/ui/vitalis-icon"
import {
  PatientConsentReviewDialog,
  type PatientConsentDecisionPayload,
} from "@/components/dashboard/patient-consent-review-dialog"
import { PatientConsentRevokeDialog } from "@/components/dashboard/patient-consent-revoke-dialog"
import {
  respondToDentalConsentAction,
  revokeDentalConsentAction,
} from "@/app/actions/dental-consents"
import type {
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

  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err"
    msg: string
  } | null>(null)
  const [dialogError, setDialogError] = useState<string | null>(null)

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
    setDialogError(null)
    setFeedback(null)
    setActiveConsent(consent)
  }

  const openRevokeModal = (consent: DentalInformedConsent) => {
    setDialogError(null)
    setFeedback(null)
    setRevokeTarget(consent)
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

  const handleDecision = (payload: PatientConsentDecisionPayload) => {
    if (isPending) return
    setDialogError(null)
    setFeedback(null)

    startTransition(async () => {
      const res = await respondToDentalConsentAction(payload)

      if (!res.success || !res.data) {
        setDialogError(res.error ?? t("actionError"))
        return
      }

      setConsents((prev) =>
        prev.map((item) => (item.id === res.data!.id ? res.data! : item))
      )
      setFeedback({
        type: "ok",
        msg:
          payload.decision === "SIGN"
            ? t("signedSuccess")
            : t("declinedSuccess"),
      })
      setActiveConsent(null)
      router.refresh()
    })
  }

  const handleRevoke = (consentId: string, reason: string) => {
    if (isPending) return
    setDialogError(null)
    setFeedback(null)

    startTransition(async () => {
      const res = await revokeDentalConsentAction({ consentId, reason })

      if (!res.success || !res.data) {
        setDialogError(res.error ?? t("actionError"))
        return
      }

      setConsents((prev) =>
        prev.map((item) => (item.id === res.data!.id ? res.data! : item))
      )
      setFeedback({ type: "ok", msg: t("revokedSuccess") })
      setRevokeTarget(null)
      router.refresh()
    })
  }

  const renderStatusBadge = (status: DentalConsentStatus) => {
    if (status === "SIGNED") {
      return (
        <Badge
          variant="outline"
          className="border-emerald-500/30 bg-emerald-500/15 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
        >
          {t("status.SIGNED")}
        </Badge>
      )
    }
    if (status === "PENDING_PATIENT_SIGNATURE") {
      return (
        <Badge
          variant="outline"
          className="border-amber-500/40 bg-amber-500/15 text-[11px] font-semibold text-amber-800 dark:text-amber-300"
        >
          {t("status.PENDING_PATIENT_SIGNATURE")}
        </Badge>
      )
    }
    if (status === "REVOKED") {
      return (
        <Badge
          variant="outline"
          className="border-rose-500/30 bg-rose-500/15 text-[11px] font-semibold text-rose-700 dark:text-rose-300"
        >
          {t("status.REVOKED")}
        </Badge>
      )
    }
    if (status === "EXPIRED") {
      return (
        <Badge
          variant="outline"
          className="border-muted-foreground/30 bg-muted text-[11px] font-semibold text-muted-foreground"
        >
          {t("status.EXPIRED")}
        </Badge>
      )
    }
    return (
      <Badge
        variant="outline"
        className="border-destructive/30 bg-destructive/10 text-[11px] font-semibold text-destructive"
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
        <CardTitle className="flex items-center gap-2.5 text-sm font-semibold sm:text-base">
          <VitalisIcon name="consents" size="md" />
          <span>{t("title", { count: consents.length })}</span>
        </CardTitle>
        {pendingCount > 0 && (
          <Badge
            variant="outline"
            className="gap-1 border-amber-500/40 bg-amber-500/15 text-xs font-semibold text-amber-800 dark:text-amber-300"
          >
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
            <span>{t("pendingBanner", { count: pendingCount })}</span>
          </Badge>
        )}
      </CardHeader>

      <CardContent className="space-y-3.5">
        {feedback && (
          <Alert
            className={
              feedback.type === "ok"
                ? "border-emerald-500/30 bg-emerald-500/10 py-2.5 text-emerald-700 dark:text-emerald-300"
                : "border-destructive/30 bg-destructive/10 py-2.5 text-destructive dark:text-rose-400"
            }
          >
            <AlertDescription className="text-xs font-medium sm:text-sm">
              {feedback.msg}
            </AlertDescription>
          </Alert>
        )}

        {consents.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            {t("empty")}
          </p>
        ) : (
          <div className="space-y-3.5">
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
                  className={`rounded-xl border p-4 text-sm transition-colors sm:p-5 ${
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
                        <span className="text-xs text-muted-foreground sm:text-sm">
                          ({consent.medical_staff_license_code})
                        </span>
                        {renderStatusBadge(status)}
                      </div>
                      <p className="text-xs text-muted-foreground">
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
                          className="h-9 gap-1.5 rounded-lg px-3.5 text-xs font-semibold sm:text-sm"
                        >
                          <ShieldCheck className="h-4 w-4" aria-hidden />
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
                          className="h-8 gap-1.5 text-xs"
                        >
                          {copiedId === key ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                              <span>{t("copiedHash")}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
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
                          onClick={() => openRevokeModal(consent)}
                          className="h-8 border-rose-500/30 text-xs text-rose-700 hover:bg-rose-500/10 dark:text-rose-300"
                        >
                          {t("revokeButton")}
                        </Button>
                      )}
                    </div>
                  </div>

                  <p className="mt-3 text-sm leading-relaxed whitespace-pre-wrap text-foreground/90">
                    {consent.consent_main_content}
                  </p>

                  {consent.recommendations && (
                    <p className="mt-2 text-xs leading-relaxed text-muted-foreground sm:text-sm">
                      <strong className="text-foreground/85">
                        {t("recommendationsLabel")}:
                      </strong>{" "}
                      {consent.recommendations}
                    </p>
                  )}

                  {consent.guardian_name && (
                    <p className="mt-1.5 text-xs text-muted-foreground sm:text-sm">
                      <strong className="text-foreground/85">
                        {t("signedByGuardianLabel")}:
                      </strong>{" "}
                      {consent.guardian_name}
                      {consent.guardian_relationship
                        ? ` (${consent.guardian_relationship})`
                        : ""}
                    </p>
                  )}

                  {consent.revoked_at && (
                    <p className="mt-1.5 text-xs text-rose-700 sm:text-sm dark:text-rose-300">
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
                    <div className="mt-2.5 font-mono text-[11px] break-all text-muted-foreground">
                      SHA-256: {consent.signature_hash}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}

        {/* Extracted Mobile-First Dialogs */}
        <PatientConsentReviewDialog
          consent={activeConsent}
          open={Boolean(activeConsent)}
          onOpenChange={(open) => {
            if (!open) {
              setActiveConsent(null)
              setDialogError(null)
            }
          }}
          defaultFullName={defaultFullName}
          defaultDocumentNumber={defaultDocumentNumber}
          isPending={isPending}
          errorMessage={dialogError}
          onSubmitDecision={handleDecision}
        />

        <PatientConsentRevokeDialog
          consent={revokeTarget}
          open={Boolean(revokeTarget)}
          onOpenChange={(open) => {
            if (!open) {
              setRevokeTarget(null)
              setDialogError(null)
            }
          }}
          isPending={isPending}
          errorMessage={dialogError}
          onConfirmRevoke={handleRevoke}
        />
      </CardContent>
    </Card>
  )
}
