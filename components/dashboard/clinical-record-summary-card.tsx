"use client"

/**
 * @file clinical-record-summary-card.tsx
 * @description Lightweight shadcn/ui summary card for dashboard clinical record
 * previews with soft sky/teal clinical accents and 100% localized copy.
 */

import Link from "next/link"
import { useTranslations } from "next-intl"
import { ArrowUpRight, Calendar, FileText, Stethoscope } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { RecordPaymentTrigger } from "@/components/clinical/record-payment-trigger"
import type { DashboardClinicalRecordSummary } from "@/lib/types/dashboard"
import type { ClinicalRecordItem } from "@/lib/types/clinical"

interface ClinicalRecordSummaryCardProps {
  record: DashboardClinicalRecordSummary
}

export function ClinicalRecordSummaryCard({
  record,
}: ClinicalRecordSummaryCardProps) {
  const t = useTranslations("Dashboard.recordSummaryCard")
  const specialtyOrService =
    record.specialty || record.service_type || "PSYCHOLOGY"
  const sessionNumber = record.session_number ?? record.session ?? 1
  const priceValue = Number.isFinite(Number(record.price))
    ? Number(record.price)
    : 0
  const currencyValue = record.currency || "USD"
  const diagnosisText =
    record.diagnosis || record.diagnosis_summary || t("noSummaryRecorded")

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
    <Card className="border-l-2 border-l-sky-500/70 bg-sky-500/[0.02] shadow-2xs">
      <CardContent className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-base font-bold tracking-tight text-foreground">
                {record.patient}
              </h4>
              <Badge
                variant="outline"
                className="border-teal-500/35 bg-teal-500/10 text-[10px] font-semibold text-teal-700 dark:text-teal-300"
              >
                {record.status || "COMPLETED"}
              </Badge>
            </div>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1 font-semibold text-foreground uppercase">
                <Stethoscope
                  className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400"
                  aria-hidden
                />
                {specialtyOrService}
              </span>
              <span>·</span>
              <span>{t("sessionLabel", { session: sessionNumber })}</span>
              {record.date && (
                <>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Calendar className="h-3 w-3" aria-hidden />
                    {record.date}
                  </span>
                </>
              )}
              {priceValue > 0 && (
                <>
                  <span>·</span>
                  <Badge
                    variant="secondary"
                    className="font-mono text-[11px] tabular-nums"
                  >
                    {currencyValue} {priceValue.toFixed(2)}
                  </Badge>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <RecordPaymentTrigger record={paymentPayload} />
            {record.patient_id && (
              <Button
                asChild
                variant="outline"
                size="sm"
                className="h-8 gap-1 text-xs font-semibold"
              >
                <Link href={`/dashboard/patients/${record.patient_id}`}>
                  <span>{t("fullRecordButton")}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
              </Button>
            )}
          </div>
        </div>

        <Separator />

        <div className="flex items-start gap-2.5 rounded-lg border border-border/60 bg-background/80 p-3 text-xs">
          <FileText
            className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400"
            aria-hidden
          />
          <div className="min-w-0 space-y-0.5">
            <span className="text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
              {t("diagnosisSummaryLabel")}
            </span>
            <p className="text-sm text-foreground">{diagnosisText}</p>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
