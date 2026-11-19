/**
 * @file record-payment-trigger.tsx
 * @description Client trigger button that opens ClinicalPaymentDialog for a
 * given clinical record, showing paid or pending settlement state.
 */

"use client"

import { useState } from "react"
import { CreditCard, CheckCircle2, Clock } from "lucide-react"
import { ClinicalPaymentDialog } from "@/components/clinical/clinical-payment-dialog"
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
  className = "",
  onSettled,
}: RecordPaymentTriggerProps) {
  const [open, setOpen] = useState(false)
  const isPaid = Boolean(record.is_paid)

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
          isPaid
            ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
            : "border-amber-500/25 bg-amber-500/10 text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
        } ${className}`}
      >
        {isPaid ? (
          <CheckCircle2 className="h-3.5 w-3.5" />
        ) : (
          <Clock className="h-3.5 w-3.5" />
        )}
        <CreditCard className="h-3.5 w-3.5 opacity-80" />
        <span>{isPaid ? "Payment Details" : "Settle Payment"}</span>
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
