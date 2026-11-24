"use client"

/**
 * @file clinical-record-summary-card.tsx
 * @description Lightweight summary card for dashboard clinical record previews,
 * avoiding heavy specialty report views and full metadata payloads on the overview screen.
 */

import Link from "next/link"
import { ArrowUpRight, Calendar, FileText, Stethoscope } from "lucide-react"
import { RecordPaymentTrigger } from "@/components/clinical/record-payment-trigger"
import type { DashboardClinicalRecordSummary } from "@/lib/types/dashboard"
import type { ClinicalRecordItem } from "@/lib/types/clinical"

interface ClinicalRecordSummaryCardProps {
  record: DashboardClinicalRecordSummary
}

export function ClinicalRecordSummaryCard({
  record,
}: ClinicalRecordSummaryCardProps) {
  const specialtyOrService =
    record.specialty || record.service_type || "PSYCHOLOGY"
  const sessionNumber = record.session_number ?? record.session ?? 1
  const priceValue = Number.isFinite(Number(record.price))
    ? Number(record.price)
    : 0
  const currencyValue = record.currency || "USD"
  const diagnosisText =
    record.diagnosis || record.diagnosis_summary || "No summary recorded"

  const paymentPayload = {
    ...record,
    session_number: sessionNumber,
    session: sessionNumber,
    price: priceValue,
    currency: currencyValue,
    is_paid: Boolean(record.is_paid),
    partner_id: record.partner_id ?? null,
    service_type: record.service_type || "THERAPIES",
  } as unknown as ClinicalRecordItem

  return (
    <div className="space-y-4 rounded-xl border bg-card p-5 shadow-xs">
      <div className="flex flex-col gap-3 border-b pb-3.5 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-base font-bold tracking-tight text-foreground">
              {record.patient}
            </h4>
            <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-semibold text-secondary-foreground">
              {record.status || "COMPLETED"}
            </span>
          </div>

          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1 font-semibold text-foreground uppercase">
              <Stethoscope className="h-3.5 w-3.5 text-primary" />
              {specialtyOrService}
            </span>
            <span>·</span>
            <span>Session #{sessionNumber}</span>
            {record.date && (
              <>
                <span>·</span>
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Calendar className="h-3 w-3" />
                  {record.date}
                </span>
              </>
            )}
            {priceValue > 0 && (
              <>
                <span>·</span>
                <span className="font-mono font-medium text-foreground tabular-nums">
                  {currencyValue} {priceValue.toFixed(2)}
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <RecordPaymentTrigger record={paymentPayload} />
          {record.patient_id && (
            <Link
              href={`/dashboard/patients/${record.patient_id}`}
              className="inline-flex items-center gap-1 rounded-lg border bg-background px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted"
            >
              <span>Full Record</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </div>

      <div className="flex items-start gap-2.5 text-xs">
        <FileText className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
        <div className="min-w-0 space-y-0.5">
          <span className="text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
            Diagnosis / Summary
          </span>
          <p className="text-sm text-foreground">{diagnosisText}</p>
        </div>
      </div>
    </div>
  )
}
