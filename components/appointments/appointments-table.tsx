"use client"

/**
 * @file appointments-table.tsx
 * @description Appointments table built with shadcn/ui Table primitives,
 * status badges, payment indicators, and row detail inspection triggers.
 */

import { useMemo } from "react"
import { Eye, CheckCircle2, Clock, Building2 } from "lucide-react"
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import type { AppointmentRecordItem } from "@/lib/types/appointments"

export interface AppointmentsTableLabels {
  showingCount: string
  dateTime: string
  patient: string
  practitioner: string
  servicePartner: string
  status: string
  feePayment: string
  details: string
  paid: string
  unpaid: string
  inspect: string
}

interface AppointmentsTableProps {
  appointments: AppointmentRecordItem[]
  totalCount: number
  labels: AppointmentsTableLabels
  onInspect: (apt: AppointmentRecordItem) => void
}

function statusBadgeClass(status: string) {
  switch (status.toUpperCase()) {
    case "COMPLETED":
    case "CONFIRMED":
      return "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/25"
    case "CANCELLED":
    case "NO_SHOW":
      return "bg-rose-500/10 text-rose-700 dark:text-rose-300 ring-1 ring-rose-500/25"
    default:
      return "bg-sky-500/10 text-sky-700 dark:text-sky-300 ring-1 ring-sky-500/25"
  }
}

export function AppointmentsTable({
  appointments,
  totalCount,
  labels,
  onInspect,
}: AppointmentsTableProps) {
  const summaryTotals = useMemo(() => {
    const totalsByCurrency = appointments.reduce<Record<string, number>>(
      (acc, apt) => {
        acc[apt.currency] = (acc[apt.currency] ?? 0) + Number(apt.price ?? 0)
        return acc
      },
      {}
    )

    return Object.entries(totalsByCurrency)
      .map(([currency, amount]) => `${amount.toFixed(2)} ${currency}`)
      .join(" · ")
  }, [appointments])

  return (
    <div className="overflow-hidden rounded-2xl border bg-card shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 text-xs text-muted-foreground">
        <span className="tabular-nums">{labels.showingCount}</span>
      </div>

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
          {appointments.map((apt) => (
            <TableRow
              key={apt.id}
              className="transition-colors hover:bg-muted/30"
            >
              <TableCell className="px-4 py-3 font-medium whitespace-nowrap text-foreground tabular-nums">
                {new Date(apt.scheduledAt).toLocaleString()}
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
                <span className="font-medium text-foreground">
                  {apt.serviceType}
                </span>
                {apt.partnerName && (
                  <div className="mt-0.5 inline-flex items-center gap-1 rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                    <Building2 className="h-3 w-3" />
                    <span>{apt.partnerName}</span>
                  </div>
                )}
              </TableCell>
              <TableCell className="px-4 py-3">
                <span
                  className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusBadgeClass(apt.status)}`}
                >
                  {apt.status}
                </span>
              </TableCell>
              <TableCell className="px-4 py-3 text-right whitespace-nowrap tabular-nums">
                <div className="font-semibold text-foreground">
                  {apt.price.toFixed(2)} {apt.currency}
                </div>
                <div
                  className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                    apt.isPaid
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-amber-600 dark:text-amber-400"
                  }`}
                >
                  {apt.isPaid ? (
                    <>
                      <CheckCircle2 className="h-3 w-3" />
                      <span>{labels.paid}</span>
                    </>
                  ) : (
                    <>
                      <Clock className="h-3 w-3" />
                      <span>{labels.unpaid}</span>
                    </>
                  )}
                </div>
              </TableCell>
              <TableCell className="px-4 py-3 text-right">
                <button
                  type="button"
                  onClick={() => onInspect(apt)}
                  className="inline-flex items-center gap-1 rounded-lg border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>{labels.inspect}</span>
                </button>
              </TableCell>
            </TableRow>
          ))}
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
  )
}
