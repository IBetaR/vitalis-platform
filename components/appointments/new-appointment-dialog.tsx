"use client"

/**
 * @file new-appointment-dialog.tsx
 * @description shadcn/ui Dialog for scheduling a new appointment.
 */

import { useEffect, useMemo, useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Spinner } from "@/components/ui/spinner"
import {
  APPOINTMENT_CURRENCIES,
  type AppointmentCurrency,
  type AppointmentPatientOption,
  type AppointmentPractitionerOption,
} from "@/lib/types/appointments"
import type { CreateAppointmentInput } from "@/lib/schemas/appointments"

export interface NewAppointmentDialogLabels {
  title: string
  description: string
  patient: string
  practitioner: string
  dateTime: string
  status: string
  serviceType: string
  price: string
  currency: string
  markAsPaid: string
  cancel: string
  saveAction: string
  saving: string
  selectPatientAndDateError: string
}

interface NewAppointmentDialogProps {
  open: boolean
  patientOptions: AppointmentPatientOption[]
  practitionerOptions: AppointmentPractitionerOption[]
  canSelectAnyPractitioner: boolean
  actorId: string
  statusOptions: readonly string[]
  isPending: boolean
  labels: NewAppointmentDialogLabels
  onClose: () => void
  onSubmitCreate: (
    payload: CreateAppointmentInput,
    resetForm: () => void
  ) => void
  onValidationError: (message: string) => void
}

export function NewAppointmentDialog({
  open,
  patientOptions,
  practitionerOptions,
  canSelectAnyPractitioner,
  actorId,
  statusOptions,
  isPending,
  labels,
  onClose,
  onSubmitCreate,
  onValidationError,
}: NewAppointmentDialogProps) {
  const defaultPractitionerId = useMemo(
    () =>
      practitionerOptions.find((p) => p.id === actorId)?.id ??
      practitionerOptions[0]?.id ??
      "",
    [practitionerOptions, actorId]
  )

  const [patientId, setPatientId] = useState(patientOptions[0]?.id ?? "")
  const [practitionerId, setPractitionerId] = useState(defaultPractitionerId)
  const [scheduledAt, setScheduledAt] = useState("")
  const [serviceType, setServiceType] = useState("APPOINTMENT")
  const [status, setStatus] =
    useState<CreateAppointmentInput["status"]>("SCHEDULED")
  const [price, setPrice] = useState("0")
  const [currency, setCurrency] = useState<AppointmentCurrency>("USD")
  const [isPaid, setIsPaid] = useState(false)

  useEffect(() => {
    if (!open) return
    if (!patientId && patientOptions[0]?.id) {
      setPatientId(patientOptions[0].id)
    } else if (
      patientId &&
      patientOptions.length > 0 &&
      !patientOptions.some((pt) => pt.id === patientId)
    ) {
      setPatientId(patientOptions[0].id)
    }

    if (!practitionerId && defaultPractitionerId) {
      setPractitionerId(defaultPractitionerId)
    }
  }, [open, patientId, patientOptions, practitionerId, defaultPractitionerId])

  const selectedPatient = useMemo(
    () => patientOptions.find((pt) => pt.id === patientId) ?? null,
    [patientOptions, patientId]
  )

  const resetForm = () => {
    setScheduledAt("")
    setServiceType("APPOINTMENT")
    setStatus("SCHEDULED")
    setPrice("0")
    setCurrency("USD")
    setIsPaid(false)
  }

  const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!patientId || !scheduledAt) {
      onValidationError(labels.selectPatientAndDateError)
      return
    }

    const parsedPrice = Number(price)
    const safePrice =
      Number.isFinite(parsedPrice) && parsedPrice >= 0 ? parsedPrice : 0

    onSubmitCreate(
      {
        patientId,
        practitionerId: canSelectAnyPractitioner
          ? practitionerId || undefined
          : actorId || undefined,
        partnerId: selectedPatient?.partnerId ?? undefined,
        serviceType: serviceType.trim() || "APPOINTMENT",
        status,
        scheduledAt,
        price: safePrice,
        currency,
        isPaid,
      },
      resetForm
    )
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !isPending) onClose()
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{labels.title}</DialogTitle>
          <DialogDescription>{labels.description}</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <label className="block space-y-1">
            <span className="font-medium text-muted-foreground">
              {labels.patient}
            </span>
            <select
              required
              disabled={isPending || patientOptions.length === 0}
              value={patientId}
              onChange={(e) => setPatientId(e.target.value)}
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-xs text-foreground disabled:opacity-50"
            >
              {patientOptions.length === 0 ? (
                <option value="">—</option>
              ) : (
                patientOptions.map((pt) => (
                  <option key={pt.id} value={pt.id}>
                    {pt.fullName}
                    {pt.documentNumber ? ` (${pt.documentNumber})` : ""}
                  </option>
                ))
              )}
            </select>
          </label>

          {canSelectAnyPractitioner && (
            <label className="block space-y-1">
              <span className="font-medium text-muted-foreground">
                {labels.practitioner}
              </span>
              <select
                disabled={isPending}
                value={practitionerId}
                onChange={(e) => setPractitionerId(e.target.value)}
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-xs text-foreground disabled:opacity-50"
              >
                {practitionerOptions.map((pr) => (
                  <option key={pr.id} value={pr.id}>
                    {pr.fullName}
                    {pr.specialty ? ` · ${pr.specialty}` : ""}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="font-medium text-muted-foreground">
                {labels.dateTime}
              </span>
              <input
                type="datetime-local"
                required
                disabled={isPending}
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-xs text-foreground disabled:opacity-50"
              />
            </label>

            <label className="block space-y-1">
              <span className="font-medium text-muted-foreground">
                {labels.status}
              </span>
              <select
                disabled={isPending}
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as CreateAppointmentInput["status"])
                }
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-xs text-foreground disabled:opacity-50"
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
              <input
                type="text"
                disabled={isPending}
                value={serviceType}
                onChange={(e) => setServiceType(e.target.value)}
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-xs text-foreground disabled:opacity-50"
              />
            </label>

            <label className="block space-y-1">
              <span className="font-medium text-muted-foreground">
                {labels.price}
              </span>
              <input
                type="number"
                step="0.01"
                min="0"
                disabled={isPending}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-xs text-foreground tabular-nums disabled:opacity-50"
              />
            </label>

            <label className="block space-y-1">
              <span className="font-medium text-muted-foreground">
                {labels.currency}
              </span>
              <select
                disabled={isPending}
                value={currency}
                onChange={(e) =>
                  setCurrency(e.target.value as AppointmentCurrency)
                }
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-xs text-foreground disabled:opacity-50"
              >
                {APPOINTMENT_CURRENCIES.map((cur) => (
                  <option key={cur} value={cur}>
                    {cur}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {selectedPatient?.partnerName && (
            <div className="rounded-lg border border-border/70 bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground">
              Partner:{" "}
              <span className="font-medium text-foreground">
                {selectedPatient.partnerName}
              </span>
            </div>
          )}

          <label className="flex items-center gap-2 font-medium text-foreground">
            <input
              type="checkbox"
              disabled={isPending}
              checked={isPaid}
              onChange={(e) => setIsPaid(e.target.checked)}
              className="h-4 w-4 rounded border-input disabled:opacity-50"
            />
            <span>{labels.markAsPaid}</span>
          </label>

          <DialogFooter className="gap-2 border-t pt-3">
            <button
              type="button"
              disabled={isPending}
              onClick={onClose}
              className="rounded-xl border px-3.5 py-2 text-xs font-medium hover:bg-muted disabled:opacity-50"
            >
              {labels.cancel}
            </button>
            <button
              type="submit"
              disabled={isPending || !patientId}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              {isPending && <Spinner className="h-3.5 w-3.5" />}
              <span>{isPending ? labels.saving : labels.saveAction}</span>
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
