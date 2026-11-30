"use client"

/**
 * @file record-payment-trigger.tsx
 * @description Client trigger button that opens ClinicalPaymentDialog for a
 * given clinical record, showing paid or pending settlement state.
 */

import { useState } from "react"
import { useTranslations } from "next-intl"
import { CheckCircle2, Clock } from "lucide-react"
import { ClinicalPaymentDialog } from "@/components/clinical/clinical-payment-dialog"
import { cn } from "@/lib/utils"
import type { ClinicalRecordItem } from "@/lib/types/clinical"

interface RecordPaymentTriggerProps {
  record: ClinicalRecordItem & {
    payment_reference?: string | null
    external_gateway_id?: string | null
  }
  className?: string
  onSettled?: () => void
}

export function RecordPaymentTrigger({
  record,
  className,
  onSettled,
}: RecordPaymentTriggerProps) {
  const t = useTranslations("ClinicalRecordForm")
  const [open, setOpen] = useState(false)
  const isPaid = Boolean(record.is_paid)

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

      <ClinicalPaymentDialog
        record={record}
        isOpen={open}
        onClose={() => setOpen(false)}
        onSettled={onSettled}
      />
    </>
  )
}
