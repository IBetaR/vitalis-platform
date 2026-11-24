"use client"

/**
 * @file appointment-detail-dialog.tsx
 * @description shadcn/ui Dialog for inspecting, editing, and soft-deleting an appointment,
 * including linked dental record and odontogram session visibility.
 */

import { useEffect, useState } from "react"
import Link from "next/link"
import { Trash2, User, Stethoscope, FileSpreadsheet } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import {
  APPOINTMENT_CURRENCIES,
  type AppointmentCurrency,
  type AppointmentRecordItem,
} from "@/lib/types/appointments"

export interface AppointmentDetailDialogLabels {
  title: string
  patient: string
  openPatientRecord: string
  practitioner: string
  specialistFallback: string
  dateTime: string
  status: string
  serviceType: string
  price: string
  currency: string
  markAsPaid: string
  partnerPrefix: string
  remove: string
  cancel: string
  updateAction: string
  saving: string
  invalidDateError: string
}

export interface AppointmentUpdateFormValues {
  id: string
  status: string
  serviceType: string
  scheduledAt: string
  price: number
  currency: AppointmentCurrency
  isPaid: boolean
}

interface AppointmentDetailDialogProps {
  appointment: AppointmentRecordItem | null
  statusOptions: readonly string[]
  isPending: boolean
  labels: AppointmentDetailDialogLabels
  onClose: () => void
  onSubmitUpdate: (values: AppointmentUpdateFormValues) => void
  onDelete: (id: string) => void
  onValidationError: (message: string) => void
}

function toDatetimeLocalValue(iso: string) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  const offsetMs = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16)
}

export function AppointmentDetailDialog({
  appointment,
  statusOptions,
  isPending,
  labels,
  onClose,
  onSubmitUpdate,
  onDelete,
  onValidationError,
}: AppointmentDetailDialogProps) {
  const [scheduledAt, setScheduledAt] = useState("")
  const [serviceType, setServiceType] = useState("APPOINTMENT")
  const [status, setStatus] = useState("SCHEDULED")
  const [price, setPrice] = useState("0")
  const [currency, setCurrency] = useState<AppointmentCurrency>("USD")
  const [isPaid, setIsPaid] = useState(false)

  useEffect(() => {
    if (!appointment) return
    setScheduledAt(toDatetimeLocalValue(appointment.scheduledAt))
    setServiceType(appointment.serviceType)
    setStatus(
      statusOptions.includes(appointment.status)
        ? appointment.status
        : "SCHEDULED"
    )
    setPrice(String(appointment.price ?? 0))
    setCurrency(appointment.currency)
    setIsPaid(Boolean(appointment.isPaid))
  }, [appointment, statusOptions])

  const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!appointment) return

    const parsedPrice = Number(price || 0)
    const nextScheduledIso = scheduledAt
      ? new Date(scheduledAt).toISOString()
      : appointment.scheduledAt

    if (Number.isNaN(Date.parse(nextScheduledIso))) {
      onValidationError(labels.invalidDateError)
      return
    }

    onSubmitUpdate({
      id: appointment.id,
      status,
      serviceType: serviceType.trim() || "APPOINTMENT",
      scheduledAt: nextScheduledIso,
      price: Number.isNaN(parsedPrice) || parsedPrice < 0 ? 0 : parsedPrice,
      currency,
      isPaid,
    })
  }

  return (
    <Dialog
      open={Boolean(appointment)}
      onOpenChange={(open) => {
        if (!open && !isPending) onClose()
      }}
    >
      <DialogContent className="sm:max-w-lg">
        {appointment && (
          <>
            <DialogHeader>
              <DialogTitle>{labels.title}</DialogTitle>
              <DialogDescription className="tabular-nums">
                {new Date(appointment.scheduledAt).toLocaleString()}
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-3 text-xs sm:grid-cols-2">
              <div className="rounded-xl border bg-muted/30 p-3">
                <div className="flex items-center gap-1.5 text-muted-foreground">
                  <User className="h-3.5 w-3.5" />
                  <span>{labels.patient}</span>
                </div>
                <p className="mt-1 font-semibold text-foreground">
                  {appointment.patientName}
                </p>
                <Link
                  href={`/dashboard/patients/${appointment.patientId}`}
                  className="mt-1 inline-block text-[11px] font-medium text-teal-700 underline dark:text-teal-400"
                >
                  {labels.openPatientRecord}
                </Link>
              </div>

              <div className="rounded-xl border bg-muted/30 p-3">
                <div className="flex items-center gap-1.5 text-muted-foreground">
                  <Stethoscope className="h-3.5 w-3.5" />
                  <span>{labels.practitioner}</span>
                </div>
                <p className="mt-1 font-semibold text-foreground">
                  {appointment.practitionerName}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {appointment.practitionerSpecialty ||
                    labels.specialistFallback}
                </p>
              </div>
            </div>

            {(appointment.dentalRecordCode ||
              (appointment.linkedOdontogramSessionCount ?? 0) > 0) && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal-500/25 bg-teal-500/5 px-3 py-2 text-xs">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                  <span className="font-medium text-foreground">
                    {appointment.dentalRecordCode ?? "Dental Record"}
                  </span>
                </div>
                <Badge variant="secondary" className="text-[10px] tabular-nums">
                  {appointment.linkedOdontogramSessionCount ?? 0} odontogram
                  session
                  {(appointment.linkedOdontogramSessionCount ?? 0) === 1
                    ? ""
                    : "s"}
                </Badge>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="font-medium text-muted-foreground">
                    {labels.dateTime}
                  </span>
                  <Input
                    type="datetime-local"
                    required
                    disabled={!appointment.canManage || isPending}
                    value={scheduledAt}
                    onChange={(e) => setScheduledAt(e.target.value)}
                    className="h-8 rounded-lg bg-background px-3 text-xs"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-medium text-muted-foreground">
                    {labels.status}
                  </span>
                  <select
                    disabled={!appointment.canManage || isPending}
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="h-8 w-full rounded-lg border border-input bg-background px-3 text-xs text-foreground disabled:opacity-50"
                  >
                    {statusOptions.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block space-y-1">
                  <span className="font-medium text-muted-foreground">
                    {labels.serviceType}
                  </span>
                  <Input
                    type="text"
                    disabled={!appointment.canManage || isPending}
                    value={serviceType}
                    onChange={(e) => setServiceType(e.target.value)}
                    className="h-8 rounded-lg bg-background px-3 text-xs"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-medium text-muted-foreground">
                    {labels.price}
                  </span>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    disabled={!appointment.canManage || isPending}
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className="h-8 rounded-lg bg-background px-3 text-xs tabular-nums"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-medium text-muted-foreground">
                    {labels.currency}
                  </span>
                  <select
                    disabled={!appointment.canManage || isPending}
                    value={currency}
                    onChange={(e) =>
                      setCurrency(e.target.value as AppointmentCurrency)
                    }
                    className="h-8 w-full rounded-lg border border-input bg-background px-3 text-xs text-foreground disabled:opacity-50"
                  >
                    {APPOINTMENT_CURRENCIES.map((cur) => (
                      <option key={cur} value={cur}>
                        {cur}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <label className="flex items-center gap-2 font-medium text-foreground">
                  <input
                    type="checkbox"
                    disabled={!appointment.canManage || isPending}
                    checked={isPaid}
                    onChange={(e) => setIsPaid(e.target.checked)}
                    className="h-4 w-4 rounded border-input disabled:opacity-50"
                  />
                  <span>
                    {labels.markAsPaid}
                    {appointment.paidAt && isPaid
                      ? ` · ${new Date(appointment.paidAt).toLocaleDateString()}`
                      : ""}
                  </span>
                </label>

                {appointment.partnerName && (
                  <span className="text-[11px] text-muted-foreground">
                    {labels.partnerPrefix}: {appointment.partnerName}
                  </span>
                )}
              </div>

              {appointment.canManage && (
                <DialogFooter className="gap-2 border-t pt-3 sm:justify-between">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isPending}
                    onClick={() => onDelete(appointment.id)}
                    className="h-8 gap-1.5 rounded-lg border-rose-500/30 bg-rose-500/10 px-3 text-xs font-medium text-rose-700 hover:bg-rose-500/20 hover:text-rose-800 dark:text-rose-300"
                  >
                    {isPending ? (
                      <Spinner className="h-3.5 w-3.5" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                    <span>{labels.remove}</span>
                  </Button>

                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isPending}
                      onClick={onClose}
                      className="h-8 rounded-xl px-3.5 text-xs font-medium"
                    >
                      {labels.cancel}
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={isPending}
                      className="h-8 gap-1.5 rounded-xl bg-teal-700 px-4 text-xs font-semibold text-white hover:bg-teal-800"
                    >
                      {isPending && <Spinner className="h-3.5 w-3.5" />}
                      <span>
                        {isPending ? labels.saving : labels.updateAction}
                      </span>
                    </Button>
                  </div>
                </DialogFooter>
              )}
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
