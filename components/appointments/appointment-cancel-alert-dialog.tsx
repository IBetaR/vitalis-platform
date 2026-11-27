"use client"

/**
 * @file appointment-cancel-alert-dialog.tsx
 * @description Reusable shadcn/ui AlertDialog confirming appointment cancellation
 * across both the practitioner/admin scheduler and the patient portal. Clearly
 * communicates real-time participant notification and automatic 0.00 fee reset.
 */

import { useLocale, useTranslations } from "next-intl"
import { Ban, Bell, CalendarClock, ReceiptText } from "lucide-react"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Spinner } from "@/components/ui/spinner"
import { VitalisIcon } from "@/components/ui/vitalis-icon"

export interface AppointmentCancelAlertDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
  isPending?: boolean
  actorKind: "patient" | "staff"
  counterpartName?: string
  scheduledAt?: string
  currentPrice?: number
  currency?: string
}

export function AppointmentCancelAlertDialog({
  open,
  onOpenChange,
  onConfirm,
  isPending = false,
  actorKind,
  counterpartName,
  scheduledAt,
  currentPrice = 0,
  currency = "USD",
}: AppointmentCancelAlertDialogProps) {
  const locale = useLocale()
  const t = useTranslations("Appointments.cancelConfirm")

  const formattedDate =
    scheduledAt && !Number.isNaN(Date.parse(scheduledAt))
      ? new Intl.DateTimeFormat(locale === "es" ? "es-AR" : "en-US", {
          dateStyle: "medium",
          timeStyle: "short",
        }).format(new Date(scheduledAt))
      : ""

  const formattedOldPrice = Number(currentPrice || 0).toLocaleString(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  const formattedZero = (0).toLocaleString(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!isPending) onOpenChange(next)
      }}
    >
      <AlertDialogContent size="sm" className="gap-4">
        <AlertDialogHeader className="place-items-start text-left">
          <div className="flex items-center gap-3">
            <VitalisIcon name="appointments" size="md" />
            <div className="space-y-0.5">
              <AlertDialogTitle className="text-sm font-semibold sm:text-base">
                {t("title")}
              </AlertDialogTitle>
              <AlertDialogDescription className="text-xs leading-relaxed">
                {actorKind === "patient"
                  ? t("descriptionPatient")
                  : t("descriptionStaff")}
              </AlertDialogDescription>
            </div>
          </div>
        </AlertDialogHeader>

        {/* Context Summary */}
        {(counterpartName || formattedDate) && (
          <div className="space-y-1.5 rounded-xl border border-border/70 bg-muted/30 p-3 text-xs">
            {counterpartName && (
              <p className="font-semibold text-foreground">{counterpartName}</p>
            )}
            {formattedDate && (
              <div className="flex items-center gap-1.5 text-muted-foreground tabular-nums">
                <CalendarClock className="size-3.5 shrink-0" aria-hidden />
                <span>{formattedDate}</span>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2 pt-1 tabular-nums">
              <span className="text-muted-foreground line-through">
                {formattedOldPrice} {currency}
              </span>
              <span className="text-muted-foreground">→</span>
              <Badge
                variant="outline"
                className="border-rose-500/35 bg-rose-500/10 font-mono text-[11px] font-semibold text-rose-700 dark:text-rose-300"
              >
                {formattedZero} {currency}
              </Badge>
            </div>
          </div>
        )}

        {/* Impact Breakdown */}
        <ul className="space-y-2 rounded-xl border border-rose-500/25 bg-rose-500/5 p-3 text-xs text-foreground/90">
          <li className="flex items-start gap-2">
            <Bell
              className="mt-0.5 size-3.5 shrink-0 text-teal-600 dark:text-teal-400"
              aria-hidden
            />
            <span className="leading-relaxed">
              {actorKind === "patient"
                ? t("notifySpecialistImpact")
                : t("notifyPatientImpact")}
            </span>
          </li>
          <li className="flex items-start gap-2">
            <ReceiptText
              className="mt-0.5 size-3.5 shrink-0 text-rose-600 dark:text-rose-400"
              aria-hidden
            />
            <span className="leading-relaxed">
              {t("zeroBalanceImpact", { zero: `${formattedZero} ${currency}` })}
            </span>
          </li>
        </ul>

        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending} className="text-xs">
            {t("keepButton")}
          </AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={isPending}
            onClick={(e) => {
              e.preventDefault()
              onConfirm()
            }}
            className="gap-1.5 text-xs font-semibold"
          >
            {isPending ? (
              <Spinner className="size-3.5" />
            ) : (
              <Ban className="size-3.5" aria-hidden />
            )}
            <span>
              {isPending ? t("cancellingButton") : t("confirmButton")}
            </span>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
