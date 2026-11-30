"use client"

/**
 * @file appointments-table.tsx
 * @description Appointments table built with shadcn/ui Table, Badge, and Button
 * primitives, localized status labels, locale-aware date/currency formatting,
 * multi-currency totals, payment indicators, and row detail inspection triggers.
 */

import { useMemo } from "react"
import { useLocale, useTranslations } from "next-intl"
import { Eye, CheckCircle2, Clock, Building2, XCircle } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { VitalisIcon } from "@/components/ui/vitalis-icon"
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { isAppointmentEligibleForManualReminder } from "@/lib/notifications/appointment-reminders"
import { cn } from "@/lib/utils"
import type { AppointmentRecordItem } from "@/lib/types/appointments"

export interface AppointmentsTableLabels {
  showingCount: string
  totalLabel?: string
  dateTime: string
  patient: string
  practitioner: string
  servicePartner: string
  status: string
  feePayment: string
  details: string
  paid: string
  unpaid: string
  cancelled?: string
  inspect: string
  sendReminder?: string
  sendingReminder?: string
}

interface AppointmentsTableProps {
  appointments: AppointmentRecordItem[]
  totalCount: number
  labels: AppointmentsTableLabels
  onInspect: (apt: AppointmentRecordItem) => void
  onSendReminder?: (apt: AppointmentRecordItem) => void
  remindingAppointmentId?: string | null
}

function statusBadgeClass(status: string) {
  switch (status.trim().toUpperCase()) {
    case "COMPLETED":
    case "CONFIRMED":
      return "border-emerald-500/35 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
    case "CANCELLED":
    case "NO_SHOW":
      return "border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300"
    default:
      return "border-sky-500/35 bg-sky-500/15 text-sky-700 dark:text-sky-300"
  }
}

export function AppointmentsTable({
  appointments,
  totalCount,
  labels,
  onInspect,
  onSendReminder,
  remindingAppointmentId = null,
}: AppointmentsTableProps) {
  const locale = useLocale()
  const tStatuses = useTranslations("Appointments.statuses")

  const dateTimeFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        dateStyle: "medium",
        timeStyle: "short",
      }),
    [locale]
  )

  const formatDateTime = (raw: string) => {
    const parsed = Date.parse(raw)
    return Number.isNaN(parsed)
      ? raw
      : dateTimeFormatter.format(new Date(parsed))
  }

  const formatStatusLabel = (rawStatus: string) => {
    const normalized = rawStatus.trim().toUpperCase() as Parameters<
      typeof tStatuses.has
    >[0]
    return tStatuses.has(normalized) ? tStatuses(normalized) : rawStatus
  }

  const summaryTotals = useMemo(() => {
    const totalsByCurrency = appointments.reduce<Record<string, number>>(
      (acc, apt) => {
        if (apt.status.trim().toUpperCase() === "CANCELLED") return acc
        acc[apt.currency] = (acc[apt.currency] ?? 0) + Number(apt.price ?? 0)
        return acc
      },
      {}
    )

    return Object.entries(totalsByCurrency)
      .map(([currency, amount]) => {
        const formattedAmount = amount.toLocaleString(locale, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })
        return `${formattedAmount} ${currency}`
      })
      .join(" · ")
  }, [appointments, locale])

  return (
    <div className="min-w-0 overflow-hidden rounded-2xl border bg-card shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 text-xs text-muted-foreground">
        <span className="tabular-nums">{labels.showingCount}</span>
        <span className="font-medium text-foreground tabular-nums">
          {labels.totalLabel ? `${labels.totalLabel}: ` : ""}
          {appointments.length} / {totalCount}
        </span>
      </div>

      <div className="min-w-0 overflow-x-auto">
        <Table className="text-xs">
          <TableHeader className="bg-muted/40">
            <TableRow className="hover:bg-transparent">
              <TableHead className="px-4 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                {labels.dateTime}
              </TableHead>
              <TableHead className="px-4 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                {labels.patient}
              </TableHead>
              <TableHead className="px-4 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                {labels.practitioner}
              </TableHead>
              <TableHead className="px-4 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                {labels.servicePartner}
              </TableHead>
              <TableHead className="px-4 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                {labels.status}
              </TableHead>
              <TableHead className="px-4 py-3 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                {labels.feePayment}
              </TableHead>
              <TableHead className="px-4 py-3 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                {labels.details}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-border/70">
            {appointments.map((apt) => {
              const isCancelled =
                apt.status.trim().toUpperCase() === "CANCELLED"
              const effectivePrice = isCancelled ? 0 : Number(apt.price ?? 0)
              const formattedPrice = effectivePrice.toLocaleString(locale, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })
              const isReminding = remindingAppointmentId === apt.id

              return (
                <TableRow
                  key={apt.id}
                  className="transition-colors hover:bg-muted/30"
                >
                  <TableCell className="px-4 py-3 font-medium whitespace-nowrap text-foreground tabular-nums">
                    {formatDateTime(apt.scheduledAt)}
                  </TableCell>
                  <TableCell className="px-4 py-3">
                    <div className="font-semibold text-foreground">
                      {apt.patientName}
                    </div>
                    {apt.patientDocument && (
                      <div className="font-mono text-[11px] text-muted-foreground">
                        {apt.patientDocument}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="px-4 py-3">
                    <div className="font-medium text-foreground">
                      {apt.practitionerName}
                    </div>
                    {apt.practitionerSpecialty && (
                      <div className="text-[11px] text-muted-foreground">
                        {apt.practitionerSpecialty}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="px-4 py-3">
                    <div className="font-medium text-foreground">
                      {apt.serviceType}
                    </div>
                    {apt.partnerName && (
                      <Badge
                        variant="outline"
                        className="mt-1 gap-1 border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300"
                      >
                        <Building2 className="h-3 w-3" aria-hidden />
                        <span>{apt.partnerName}</span>
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="px-4 py-3">
                    <Badge
                      variant="outline"
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                        statusBadgeClass(apt.status)
                      )}
                    >
                      {formatStatusLabel(apt.status)}
                    </Badge>
                  </TableCell>
                  <TableCell className="px-4 py-3 text-right whitespace-nowrap tabular-nums">
                    <div
                      className={cn(
                        isCancelled
                          ? "font-medium text-muted-foreground line-through"
                          : "font-semibold text-foreground"
                      )}
                    >
                      {formattedPrice} {apt.currency}
                    </div>
                    <div
                      className={cn(
                        "inline-flex items-center gap-1 text-[11px] font-medium",
                        isCancelled
                          ? "text-rose-600 dark:text-rose-400"
                          : apt.isPaid
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-amber-600 dark:text-amber-400"
                      )}
                    >
                      {isCancelled ? (
                        <>
                          <XCircle className="h-3 w-3" aria-hidden />
                          <span>
                            {labels.cancelled ?? formatStatusLabel("CANCELLED")}
                          </span>
                        </>
                      ) : apt.isPaid ? (
                        <>
                          <CheckCircle2 className="h-3 w-3" aria-hidden />
                          <span>{labels.paid}</span>
                        </>
                      ) : (
                        <>
                          <Clock className="h-3 w-3" aria-hidden />
                          <span>{labels.unpaid}</span>
                        </>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="px-4 py-3 text-right">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      {apt.canManage &&
                        onSendReminder &&
                        isAppointmentEligibleForManualReminder({
                          status: apt.status,
                          scheduledAt: apt.scheduledAt,
                        }) && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isReminding}
                            onClick={() => onSendReminder(apt)}
                            title={labels.sendReminder}
                            className="h-7 gap-1 rounded-lg border-sky-500/30 bg-sky-500/10 px-2 text-xs font-medium text-sky-700 hover:bg-sky-500/15 dark:text-sky-300"
                          >
                            {isReminding ? (
                              <Spinner className="size-3.5" />
                            ) : (
                              <VitalisIcon
                                name="appointmentReminder"
                                size="xs"
                              />
                            )}
                            <span className="hidden xl:inline">
                              {isReminding
                                ? (labels.sendingReminder ??
                                  labels.sendReminder)
                                : labels.sendReminder}
                            </span>
                          </Button>
                        )}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => onInspect(apt)}
                        className="h-7 gap-1 rounded-lg px-2.5 text-xs font-medium"
                      >
                        <Eye className="size-3.5" aria-hidden />
                        <span>{labels.inspect}</span>
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
          {summaryTotals && (
            <TableFooter className="bg-muted/30 text-xs">
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={5}
                  className="px-4 py-2.5 font-medium text-muted-foreground"
                >
                  {labels.feePayment}
                </TableCell>
                <TableCell
                  colSpan={2}
                  className="px-4 py-2.5 text-right font-semibold text-foreground tabular-nums"
                >
                  {summaryTotals}
                </TableCell>
              </TableRow>
            </TableFooter>
          )}
        </Table>
      </div>
    </div>
  )
}
