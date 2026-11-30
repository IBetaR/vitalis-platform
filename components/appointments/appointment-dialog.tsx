"use client"

/**
 * @file appointment-dialog.tsx
 * @description Unified shadcn/ui Dialog for creating a new appointment or
 * inspecting, updating, and soft-deleting an existing appointment.
 */

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useLocale, useTranslations } from "next-intl"
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  Stethoscope,
  Trash2,
  User,
  XCircle,
} from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { VitalisIcon } from "@/components/ui/vitalis-icon"
import { AppointmentCancelAlertDialog } from "@/components/appointments/appointment-cancel-alert-dialog"
import { isAppointmentEligibleForManualReminder } from "@/lib/notifications/appointment-reminders"
import {
  APPOINTMENT_CURRENCIES,
  type AppointmentCurrency,
  type AppointmentPatientOption,
  type AppointmentPractitionerOption,
  type AppointmentRecordItem,
} from "@/lib/types/appointments"
import type { ServiceType } from "@/lib/types/clinical"
import type { CreateAppointmentInput } from "@/lib/schemas/appointments"

export interface AppointmentDialogLabels {
  createTitle: string
  createDescription: string
  editTitle: string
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
  createAction: string
  updateAction: string
  saving: string
  selectPatientAndDateError: string
  invalidDateError: string
  pastDateTimeError?: string
  sendReminder?: string
  sendingReminder?: string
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

export interface ServiceTypeSelectOption {
  value: string
  label: string
}

const SERVICE_TYPE_OPTIONS: readonly ServiceType[] = [
  "APPOINTMENT",
  "DENTAL_PROCEDURE",
  "ORTHODONTIC_TREATMENT",
  "THERAPIES",
  "CLINICAL_REPORT",
  "ADVISORY",
  "MENTORSHIP",
  "RECRUITMENT_HR",
]

const DENTAL_SERVICE_TYPES: readonly ServiceType[] = [
  "APPOINTMENT",
  "DENTAL_PROCEDURE",
  "ORTHODONTIC_TREATMENT",
]

const RETROACTIVE_ALLOWED_STATUSES = new Set(["COMPLETED", "NO_SHOW"])
const PAST_GRACE_MS = 15 * 60 * 1000 // 15-minute walk-in arrival grace window

function isDentalPractitioner(
  specialty?: string | null,
  role?: string | null
): boolean {
  const s = (specialty ?? "").trim().toUpperCase()
  const r = (role ?? "").trim().toUpperCase()
  return (
    s.includes("DENT") ||
    s.includes("ODONT") ||
    s.includes("ORTHO") ||
    r === "DENTIST" ||
    r === "ORTHODONTIST" ||
    r === "ODONTOLOGIST"
  )
}

function getDefaultServiceTypeForPractitioner(
  specialty?: string | null,
  role?: string | null
): ServiceType {
  const s = (specialty ?? "").trim().toUpperCase()
  const r = (role ?? "").trim().toUpperCase()
  if (s.includes("ORTHO") || r === "ORTHODONTIST") {
    return "ORTHODONTIC_TREATMENT"
  }
  if (isDentalPractitioner(s, r)) {
    return "DENTAL_PROCEDURE"
  }
  return "APPOINTMENT"
}

function getAllowedServiceTypesForPractitioner(
  specialty?: string | null,
  role?: string | null
): readonly ServiceType[] {
  const s = (specialty ?? "").trim().toUpperCase()
  const r = (role ?? "").trim().toUpperCase()

  if (!s && !r) return SERVICE_TYPE_OPTIONS

  if (isDentalPractitioner(s, r)) {
    return DENTAL_SERVICE_TYPES
  }

  if (
    s.includes("PSYCH") ||
    s.includes("NEURO") ||
    r === "PSYCHOLOGIST" ||
    r === "PSYCHIATRIST"
  ) {
    return ["APPOINTMENT", "THERAPIES", "CLINICAL_REPORT"]
  }

  if (
    s.includes("HR") ||
    s.includes("RECRUIT") ||
    s.includes("ADVIS") ||
    s.includes("MENTOR")
  ) {
    return [
      "APPOINTMENT",
      "ADVISORY",
      "MENTORSHIP",
      "RECRUITMENT_HR",
      "CLINICAL_REPORT",
    ]
  }

  return ["APPOINTMENT", "CLINICAL_REPORT"]
}

interface AppointmentDialogProps {
  open: boolean
  appointment?: AppointmentRecordItem | null
  patientOptions: AppointmentPatientOption[]
  practitionerOptions: AppointmentPractitionerOption[]
  serviceTypeOptions?: readonly ServiceTypeSelectOption[]
  canSelectAnyPractitioner: boolean
  actorId: string
  actorSpecialty?: string | null
  actorRole?: string | null
  statusOptions: readonly string[]
  isPending: boolean
  labels: AppointmentDialogLabels
  onClose: () => void
  onSubmitCreate: (
    payload: CreateAppointmentInput,
    resetForm: () => void
  ) => void
  onSubmitUpdate: (values: AppointmentUpdateFormValues) => void
  onDelete?: (id: string) => void
  onSendReminder?: (appointment: AppointmentRecordItem) => void
  isSendingReminder?: boolean
  isPatientView?: boolean
  onPatientDecision?: (id: string, status: "CONFIRMED" | "CANCELLED") => void
  onValidationError: (message: string) => void
}

function toDatetimeLocalValue(iso: string) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  const offsetMs = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16)
}

function getNextDefaultSlotLocalValue(): string {
  const now = new Date()
  const rounded = new Date(now.getTime() + 30 * 60_000)
  const mins = rounded.getMinutes()
  rounded.setMinutes(mins < 30 ? 30 : 60, 0, 0)
  return toDatetimeLocalValue(rounded.toISOString())
}

export function AppointmentDialog({
  open,
  appointment = null,
  patientOptions,
  practitionerOptions,
  serviceTypeOptions,
  canSelectAnyPractitioner,
  actorId,
  actorSpecialty = null,
  actorRole = null,
  statusOptions,
  isPending,
  labels,
  onClose,
  onSubmitCreate,
  onSubmitUpdate,
  onDelete,
  onSendReminder,
  isSendingReminder = false,
  isPatientView = false,
  onPatientDecision,
  onValidationError,
}: AppointmentDialogProps) {
  const locale = useLocale()
  const t = useTranslations("Appointments")
  const tStatuses = useTranslations("Appointments.statuses")
  const tServiceTypes = useTranslations("Appointments.serviceTypes")
  const tPortalApt = useTranslations("PatientPortal.appointments")

  const isEditing = Boolean(appointment)
  const canManage = isEditing ? Boolean(appointment?.canManage) : true

  const formatStatusLabel = useCallback(
    (rawStatus: string) => {
      const normalized = rawStatus.trim().toUpperCase()
      try {
        return tStatuses(normalized as never)
      } catch {
        return rawStatus
      }
    },
    [tStatuses]
  )

  const formatServiceTypeLabel = useCallback(
    (rawServiceType: string) => {
      const normalized = rawServiceType.trim().toUpperCase()
      try {
        return tServiceTypes(normalized as never)
      } catch {
        return rawServiceType
      }
    },
    [tServiceTypes]
  )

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
  const [serviceType, setServiceType] = useState<string>("APPOINTMENT")
  const [status, setStatus] = useState<string>("SCHEDULED")
  const [price, setPrice] = useState("0")
  const [currency, setCurrency] = useState<AppointmentCurrency>("USD")
  const [isPaid, setIsPaid] = useState(false)
  const [pendingCancelPayload, setPendingCancelPayload] =
    useState<AppointmentUpdateFormValues | null>(null)
  const [patientCancelAlertOpen, setPatientCancelAlertOpen] = useState(false)

  const normalizedStatus = status.trim().toUpperCase()
  const isStatusCancelled = normalizedStatus === "CANCELLED"

  const selectedPractitioner = useMemo(() => {
    if (isEditing && appointment) {
      return (
        practitionerOptions.find((p) => p.id === appointment.practitionerId) ??
        null
      )
    }
    return (
      practitionerOptions.find((p) => p.id === practitionerId) ??
      practitionerOptions.find((p) => p.id === actorId) ??
      null
    )
  }, [isEditing, appointment, practitionerOptions, practitionerId, actorId])

  const effectiveSpecialty = isEditing
    ? (appointment?.practitionerSpecialty ?? selectedPractitioner?.specialty)
    : (selectedPractitioner?.specialty ??
      (!canSelectAnyPractitioner ? actorSpecialty : null))

  const effectiveRole = isEditing
    ? null
    : !canSelectAnyPractitioner
      ? actorRole
      : null

  const defaultServiceForPractitioner = useMemo(
    () =>
      getDefaultServiceTypeForPractitioner(effectiveSpecialty, effectiveRole),
    [effectiveSpecialty, effectiveRole]
  )

  const allowedServiceTypesForPractitioner = useMemo(
    () =>
      getAllowedServiceTypesForPractitioner(effectiveSpecialty, effectiveRole),
    [effectiveSpecialty, effectiveRole]
  )

  useEffect(() => {
    if (!open) return

    if (appointment) {
      setPatientId(appointment.patientId)
      setPractitionerId(appointment.practitionerId)
      setScheduledAt(toDatetimeLocalValue(appointment.scheduledAt))
      setServiceType(appointment.serviceType || "APPOINTMENT")
      setStatus(
        statusOptions.includes(appointment.status)
          ? appointment.status
          : "SCHEDULED"
      )
      setPrice(String(appointment.price ?? 0))
      setCurrency(appointment.currency)
      setIsPaid(Boolean(appointment.isPaid))
      return
    }

    if (!scheduledAt) {
      setScheduledAt(getNextDefaultSlotLocalValue())
    }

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
  }, [
    open,
    appointment,
    scheduledAt,
    patientId,
    patientOptions,
    practitionerId,
    defaultPractitionerId,
    statusOptions,
  ])

  useEffect(() => {
    if (!open || isEditing) return
    setServiceType(defaultServiceForPractitioner)
  }, [open, isEditing, defaultServiceForPractitioner])

  useEffect(() => {
    if (!open || !isPatientView) return
    if (
      !allowedServiceTypesForPractitioner.includes(serviceType as ServiceType)
    ) {
      setServiceType(defaultServiceForPractitioner)
    }
  }, [
    open,
    isPatientView,
    allowedServiceTypesForPractitioner,
    defaultServiceForPractitioner,
    serviceType,
  ])

  const selectedPatient = useMemo(
    () => patientOptions.find((pt) => pt.id === patientId) ?? null,
    [patientOptions, patientId]
  )

  const resolvedServiceOptions = useMemo<ServiceTypeSelectOption[]>(() => {
    const baseAll: ServiceTypeSelectOption[] =
      serviceTypeOptions && serviceTypeOptions.length > 0
        ? [...serviceTypeOptions]
        : SERVICE_TYPE_OPTIONS.map((value) => ({
            value,
            label: formatServiceTypeLabel(value),
          }))

    const list = isPatientView
      ? baseAll.filter((opt) =>
          allowedServiceTypesForPractitioner.includes(opt.value as ServiceType)
        )
      : baseAll

    if (serviceType && !list.some((opt) => opt.value === serviceType)) {
      list.unshift({
        value: serviceType,
        label: formatServiceTypeLabel(serviceType),
      })
    }

    return list
  }, [
    serviceTypeOptions,
    isPatientView,
    allowedServiceTypesForPractitioner,
    serviceType,
    formatServiceTypeLabel,
  ])

  const showDentalSpecialtyMismatchNotice = useMemo(() => {
    if (isPatientView) return false
    if (!isDentalPractitioner(effectiveSpecialty, effectiveRole)) return false
    return !DENTAL_SERVICE_TYPES.includes(serviceType as ServiceType)
  }, [isPatientView, effectiveSpecialty, effectiveRole, serviceType])

  // Evaluate whether selected scheduledAt is in the past beyond the walk-in grace window
  const pastTimestampState = useMemo(() => {
    if (!scheduledAt) return "ok" as const
    const parsedMs = Date.parse(scheduledAt)
    if (Number.isNaN(parsedMs)) return "invalid" as const

    // When editing, ignore past check if the timestamp wasn't changed
    if (isEditing && appointment) {
      const originalLocal = toDatetimeLocalValue(appointment.scheduledAt)
      if (scheduledAt === originalLocal) return "ok" as const
    }

    const isBeyondGrace = parsedMs < Date.now() - PAST_GRACE_MS
    if (!isBeyondGrace) return "ok" as const

    if (isPatientView) return "blocked_patient" as const
    if (RETROACTIVE_ALLOWED_STATUSES.has(normalizedStatus)) {
      return "retroactive_allowed" as const
    }
    return "blocked_staff" as const
  }, [scheduledAt, isEditing, appointment, isPatientView, normalizedStatus])

  const resetForm = () => {
    setScheduledAt(getNextDefaultSlotLocalValue())
    setServiceType(defaultServiceForPractitioner)
    setStatus("SCHEDULED")
    setPrice("0")
    setCurrency("USD")
    setIsPaid(false)
  }

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()

    if (pastTimestampState === "invalid") {
      onValidationError(labels.invalidDateError)
      return
    }

    if (pastTimestampState === "blocked_patient") {
      onValidationError(t("newDialog.pastDateTimePatientError"))
      return
    }

    if (pastTimestampState === "blocked_staff") {
      onValidationError(
        labels.pastDateTimeError ?? t("newDialog.pastDateTimeError")
      )
      return
    }

    const parsedPrice = Number(price || 0)
    const safePrice =
      Number.isNaN(parsedPrice) || parsedPrice < 0 ? 0 : parsedPrice

    if (appointment) {
      const nextScheduledIso = scheduledAt
        ? new Date(scheduledAt).toISOString()
        : appointment.scheduledAt

      if (Number.isNaN(Date.parse(nextScheduledIso))) {
        onValidationError(labels.invalidDateError)
        return
      }

      const nextPayload: AppointmentUpdateFormValues = {
        id: appointment.id,
        status,
        serviceType: serviceType.trim() || defaultServiceForPractitioner,
        scheduledAt: nextScheduledIso,
        price: isStatusCancelled ? 0 : safePrice,
        currency,
        isPaid: isStatusCancelled ? false : isPaid,
      }

      if (
        isStatusCancelled &&
        appointment.status.trim().toUpperCase() !== "CANCELLED"
      ) {
        setPendingCancelPayload(nextPayload)
        return
      }

      onSubmitUpdate(nextPayload)
      return
    }

    if (!patientId || !scheduledAt) {
      onValidationError(labels.selectPatientAndDateError)
      return
    }

    onSubmitCreate(
      {
        patientId,
        practitionerId: canSelectAnyPractitioner
          ? practitionerId || undefined
          : actorId || undefined,
        partnerId: selectedPatient?.partnerId ?? undefined,
        serviceType: serviceType.trim() || defaultServiceForPractitioner,
        status: status as CreateAppointmentInput["status"],
        scheduledAt,
        price: safePrice,
        currency,
        isPaid,
      },
      resetForm
    )
  }

  const sessionCount = appointment?.linkedOdontogramSessionCount ?? 0
  const activePartnerName = isEditing
    ? appointment?.partnerName
    : selectedPatient?.partnerName

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !isPending) {
            setPendingCancelPayload(null)
            setPatientCancelAlertOpen(false)
            onClose()
          }
        }}
      >
        <DialogContent className={isEditing ? "sm:max-w-lg" : "sm:max-w-md"}>
          <DialogHeader>
            <div className="flex items-center gap-3">
              <VitalisIcon name="appointments" size="md" />
              <div className="space-y-0.5">
                <DialogTitle>
                  {isEditing ? labels.editTitle : labels.createTitle}
                </DialogTitle>
                <DialogDescription
                  className={isEditing ? "tabular-nums" : undefined}
                >
                  {isEditing && appointment
                    ? new Date(appointment.scheduledAt).toLocaleString(locale)
                    : labels.createDescription}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {isEditing && appointment ? (
            <>
              <div className="grid gap-3 text-xs sm:grid-cols-2">
                <div className="rounded-xl border bg-muted/30 p-3">
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <User className="h-3.5 w-3.5" aria-hidden />
                    <span>{labels.patient}</span>
                  </div>
                  <p className="mt-1 font-semibold text-foreground">
                    {appointment.patientName}
                  </p>
                  {!isPatientView && (
                    <Link
                      href={`/dashboard/patients/${appointment.patientId}`}
                      className="mt-1 inline-block text-[11px] font-medium text-teal-700 underline dark:text-teal-400"
                    >
                      {labels.openPatientRecord}
                    </Link>
                  )}
                </div>

                <div className="rounded-xl border bg-muted/30 p-3">
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <Stethoscope className="h-3.5 w-3.5" aria-hidden />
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

              {(appointment.dentalRecordCode || sessionCount > 0) && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal-500/25 bg-teal-500/5 px-3 py-2 text-xs">
                  <div className="flex items-center gap-2">
                    <FileSpreadsheet
                      className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400"
                      aria-hidden
                    />
                    <span className="font-medium text-foreground">
                      {appointment.dentalRecordCode ??
                        t("dentalRecordFallback")}
                    </span>
                  </div>
                  <Badge
                    variant="secondary"
                    className="text-[10px] tabular-nums"
                  >
                    {t("odontogramSessions", { count: sessionCount })}
                  </Badge>
                </div>
              )}

              {canManage &&
                onSendReminder &&
                isAppointmentEligibleForManualReminder({
                  status: appointment.status,
                  scheduledAt: appointment.scheduledAt,
                }) && (
                  <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-primary/25 bg-primary/5 px-3 py-2.5 text-xs">
                    <div className="flex items-center gap-2.5">
                      <VitalisIcon name="appointmentReminder" size="sm" />
                      <div className="space-y-0.5">
                        <p className="font-semibold text-foreground">
                          {t("detailDialog.reminderCardTitle")}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {t("detailDialog.reminderChannelHint")}
                        </p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isPending || isSendingReminder}
                      onClick={() => onSendReminder(appointment)}
                      className="h-8 gap-1.5 rounded-lg border-primary/35 bg-background px-3 text-xs font-semibold text-primary hover:bg-primary/10"
                    >
                      {isSendingReminder ? (
                        <Spinner className="size-3.5" />
                      ) : (
                        <VitalisIcon name="appointmentReminder" size="xs" />
                      )}
                      <span>
                        {isSendingReminder
                          ? (labels.sendingReminder ??
                            t("detailDialog.sendingReminder"))
                          : (labels.sendReminder ??
                            t("detailDialog.sendReminder"))}
                      </span>
                    </Button>
                  </div>
                )}
            </>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="space-y-1.5">
                <Label
                  htmlFor="appt-patient"
                  className="text-xs text-muted-foreground"
                >
                  {labels.patient}
                </Label>
                <Select
                  disabled={isPending || patientOptions.length === 0}
                  value={patientId}
                  onValueChange={setPatientId}
                >
                  <SelectTrigger
                    id="appt-patient"
                    className="h-9 w-full rounded-lg text-xs"
                  >
                    <SelectValue placeholder="—" />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    {patientOptions.map((pt) => (
                      <SelectItem key={pt.id} value={pt.id}>
                        {pt.fullName}
                        {pt.documentNumber ? ` (${pt.documentNumber})` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {canSelectAnyPractitioner && (
                <div className="space-y-1.5">
                  <Label
                    htmlFor="appt-practitioner"
                    className="text-xs text-muted-foreground"
                  >
                    {labels.practitioner}
                  </Label>
                  <Select
                    disabled={isPending}
                    value={practitionerId}
                    onValueChange={setPractitionerId}
                  >
                    <SelectTrigger
                      id="appt-practitioner"
                      className="h-9 w-full rounded-lg text-xs"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      {practitionerOptions.map((pr) => (
                        <SelectItem key={pr.id} value={pr.id}>
                          {pr.fullName}
                          {pr.specialty ? ` · ${pr.specialty}` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3 text-xs">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label
                  htmlFor="appt-datetime"
                  className="text-xs text-muted-foreground"
                >
                  {labels.dateTime}
                </Label>
                <Input
                  id="appt-datetime"
                  type="datetime-local"
                  required
                  min={
                    isPatientView
                      ? toDatetimeLocalValue(new Date().toISOString())
                      : undefined
                  }
                  disabled={!canManage || isPending}
                  value={scheduledAt}
                  onChange={(e) => setScheduledAt(e.target.value)}
                  className="h-8 rounded-lg bg-background px-3 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label
                  htmlFor="appt-status"
                  className="text-xs text-muted-foreground"
                >
                  {labels.status}
                </Label>
                <Select
                  disabled={!canManage || isPending}
                  value={status}
                  onValueChange={(nextStatus) => {
                    setStatus(nextStatus)
                    if (nextStatus.toUpperCase() === "CANCELLED") {
                      setPrice("0")
                      setIsPaid(false)
                    }
                  }}
                >
                  <SelectTrigger
                    id="appt-status"
                    className="h-8 w-full rounded-lg bg-background px-3 text-xs"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    {statusOptions.map((st) => (
                      <SelectItem key={st} value={st}>
                        {formatStatusLabel(st)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {pastTimestampState === "retroactive_allowed" && (
              <Alert className="border-amber-500/35 bg-amber-500/10 py-2 text-amber-800 dark:text-amber-300">
                <AlertTriangle className="size-3.5" aria-hidden />
                <AlertDescription className="text-[11px] leading-relaxed">
                  {t("newDialog.retroactiveLogNotice")}
                </AlertDescription>
              </Alert>
            )}

            {(pastTimestampState === "blocked_staff" ||
              pastTimestampState === "blocked_patient") && (
              <Alert className="border-rose-500/30 bg-rose-500/5 py-2 text-rose-800 dark:text-rose-300">
                <AlertTriangle className="size-3.5" aria-hidden />
                <AlertDescription className="text-[11px] leading-relaxed">
                  {pastTimestampState === "blocked_patient"
                    ? t("newDialog.pastDateTimePatientError")
                    : (labels.pastDateTimeError ??
                      t("newDialog.pastDateTimeError"))}
                </AlertDescription>
              </Alert>
            )}

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label
                  htmlFor="appt-service"
                  className="text-xs text-muted-foreground"
                >
                  {labels.serviceType}
                </Label>
                <Select
                  disabled={!canManage || isPending}
                  value={serviceType}
                  onValueChange={setServiceType}
                >
                  <SelectTrigger
                    id="appt-service"
                    className="h-8 w-full rounded-lg bg-background px-3 text-xs"
                  >
                    <SelectValue
                      placeholder={t("newDialog.serviceTypePlaceholder")}
                    />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    {resolvedServiceOptions.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label
                  htmlFor="appt-price"
                  className="text-xs text-muted-foreground"
                >
                  {labels.price}
                </Label>
                <Input
                  id="appt-price"
                  type="number"
                  step="0.01"
                  min="0"
                  disabled={!canManage || isPending || isStatusCancelled}
                  value={isStatusCancelled ? "0.00" : price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="h-8 rounded-lg bg-background px-3 text-xs tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <Label
                  htmlFor="appt-currency"
                  className="text-xs text-muted-foreground"
                >
                  {labels.currency}
                </Label>
                <Select
                  disabled={!canManage || isPending}
                  value={currency}
                  onValueChange={(val) =>
                    setCurrency(val as AppointmentCurrency)
                  }
                >
                  <SelectTrigger
                    id="appt-currency"
                    className="h-8 w-full rounded-lg bg-background px-3 text-xs"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    {APPOINTMENT_CURRENCIES.map((cur) => (
                      <SelectItem key={cur} value={cur}>
                        {cur}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {showDentalSpecialtyMismatchNotice && (
              <Alert className="border-amber-500/35 bg-amber-500/10 py-2 text-amber-800 dark:text-amber-300">
                <AlertTriangle className="size-3.5" aria-hidden />
                <AlertDescription className="text-[11px] leading-relaxed">
                  {t("newDialog.specialtyMismatchNotice")}
                </AlertDescription>
              </Alert>
            )}

            {!isEditing && activePartnerName && (
              <div className="rounded-lg border border-border/70 bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground">
                {labels.partnerPrefix}:{" "}
                <span className="font-medium text-foreground">
                  {activePartnerName}
                </span>
              </div>
            )}

            {isStatusCancelled && (
              <Alert className="border-rose-500/30 bg-rose-500/5 py-2 text-rose-800 dark:text-rose-300">
                <AlertTriangle className="size-3.5" aria-hidden />
                <AlertDescription className="text-[11px] leading-relaxed">
                  {t("detailDialog.cancelledZeroNotice")}
                </AlertDescription>
              </Alert>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="appt-paid"
                  disabled={!canManage || isPending || isStatusCancelled}
                  checked={isStatusCancelled ? false : isPaid}
                  onCheckedChange={(checked) => setIsPaid(checked === true)}
                />
                <Label
                  htmlFor="appt-paid"
                  className="cursor-pointer text-xs font-medium text-foreground"
                >
                  {labels.markAsPaid}
                  {isEditing && appointment?.paidAt && isPaid
                    ? t("paidOnSuffix", {
                        date: new Date(appointment.paidAt).toLocaleDateString(
                          locale
                        ),
                      })
                    : ""}
                </Label>
              </div>

              {isEditing && activePartnerName && (
                <span className="text-[11px] text-muted-foreground">
                  {labels.partnerPrefix}: {activePartnerName}
                </span>
              )}
            </div>

            {!canManage &&
              isEditing &&
              appointment &&
              appointment.canConfirmOrCancel &&
              onPatientDecision && (
                <DialogFooter className="gap-2 border-t pt-3 sm:justify-between">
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
                  <div className="flex flex-wrap items-center gap-2">
                    {appointment.status !== "CONFIRMED" && (
                      <Button
                        type="button"
                        size="sm"
                        disabled={isPending}
                        onClick={() =>
                          onPatientDecision(appointment.id, "CONFIRMED")
                        }
                        className="h-8 gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                        <span>{tPortalApt("confirmButton")}</span>
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isPending}
                      onClick={() => setPatientCancelAlertOpen(true)}
                      className="h-8 gap-1.5 rounded-xl border-destructive/40 px-3.5 text-xs font-medium text-destructive hover:bg-destructive/10"
                    >
                      <XCircle className="h-3.5 w-3.5" aria-hidden />
                      <span>{tPortalApt("cancelButton")}</span>
                    </Button>
                  </div>
                </DialogFooter>
              )}

            {canManage && (
              <DialogFooter
                className={
                  isEditing
                    ? "gap-2 border-t pt-3 sm:justify-between"
                    : "gap-2 border-t pt-3"
                }
              >
                {isEditing && appointment && onDelete && (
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
                      <Trash2 className="h-3.5 w-3.5" aria-hidden />
                    )}
                    <span>{labels.remove}</span>
                  </Button>
                )}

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
                    disabled={
                      isPending ||
                      (!isEditing && !patientId) ||
                      pastTimestampState === "blocked_staff" ||
                      pastTimestampState === "blocked_patient"
                    }
                    className="h-8 gap-1.5 rounded-xl bg-teal-700 px-4 text-xs font-semibold text-white hover:bg-teal-800"
                  >
                    {isPending && <Spinner className="h-3.5 w-3.5" />}
                    <span>
                      {isPending
                        ? labels.saving
                        : isEditing
                          ? labels.updateAction
                          : labels.createAction}
                    </span>
                  </Button>
                </div>
              </DialogFooter>
            )}
          </form>
        </DialogContent>
      </Dialog>

      {appointment && (
        <AppointmentCancelAlertDialog
          open={Boolean(pendingCancelPayload)}
          onOpenChange={(next) => {
            if (!next) setPendingCancelPayload(null)
          }}
          onConfirm={() => {
            if (!pendingCancelPayload) return
            const payloadToSubmit = pendingCancelPayload
            setPendingCancelPayload(null)
            onSubmitUpdate(payloadToSubmit)
          }}
          isPending={isPending}
          actorKind="staff"
          counterpartName={appointment.patientName}
          scheduledAt={
            pendingCancelPayload?.scheduledAt ?? appointment.scheduledAt
          }
          currentPrice={appointment.price}
          currency={appointment.currency}
        />
      )}

      {appointment && onPatientDecision && (
        <AppointmentCancelAlertDialog
          open={patientCancelAlertOpen}
          onOpenChange={setPatientCancelAlertOpen}
          onConfirm={() => {
            setPatientCancelAlertOpen(false)
            onPatientDecision(appointment.id, "CANCELLED")
          }}
          isPending={isPending}
          actorKind="patient"
          counterpartName={appointment.practitionerName}
          scheduledAt={appointment.scheduledAt}
          currentPrice={appointment.price}
          currency={appointment.currency}
        />
      )}
    </>
  )
}
