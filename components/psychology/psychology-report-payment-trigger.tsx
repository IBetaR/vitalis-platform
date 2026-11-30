"use client"

/**
 * @file psychology-report-payment-trigger.tsx
 * @description Localized trigger button that opens `PsychologyReportPaymentDialog`
 * for an individual psychology evaluation/session report, reflecting paid vs.
 * pending settlement status.
 */

import { useState } from "react"
import { useTranslations } from "next-intl"
import { CheckCircle2, Clock } from "lucide-react"
import {
  extractReportBillingSummary,
  PsychologyReportPaymentDialog,
} from "@/components/psychology/psychology-report-payment-dialog"
import type { PsychologyReportPaymentSummary } from "@/app/actions/psychology"
import { cn } from "@/lib/utils"
import type { PsychologyReport } from "@/lib/types/psychology"

interface PsychologyReportPaymentTriggerProps {
  report: PsychologyReport
  billing?: PsychologyReportPaymentSummary | null
  className?: string
  onSettled?: () => void
}

export function PsychologyReportPaymentTrigger({
  report,
  billing,
  className,
  onSettled,
}: PsychologyReportPaymentTriggerProps) {
  const t = useTranslations("ClinicalRecordForm")
  const [open, setOpen] = useState(false)
  const summary = billing ?? extractReportBillingSummary(report)
  const isPaid = Boolean(summary.is_paid)

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none",
          isPaid
            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
            : "border-amber-500/30 bg-amber-500/10 text-amber-700 hover:bg-amber-500/20 dark:text-amber-300",
          className
        )}
      >
        {isPaid ? (
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
        ) : (
          <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden />
        )}
        <span className="truncate">
          {isPaid ? t("paymentDetailsTrigger") : t("settlePaymentTrigger")}
        </span>
      </button>

      <PsychologyReportPaymentDialog
        report={report}
        billing={summary}
        isOpen={open}
        onClose={() => setOpen(false)}
        onSettled={onSettled}
      />
    </>
  )
}
