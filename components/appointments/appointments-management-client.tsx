"use client"

/**
 * @file appointments-management-client.tsx
 * @description Coordinator component managing appointment filter state,
 * server action mutations, shadcn/ui table view, and detail/creation Dialogs.
 */

import { useEffect, useMemo, useState, useTransition } from "react"
import { useTranslations } from "next-intl"
import { CalendarCheck, FilterX } from "lucide-react"
import { GenericEmptyState } from "@/components/ui/generic-empty-state"
import { Item, ItemContent, ItemMedia, ItemTitle } from "@/components/ui/item"
import { Spinner } from "@/components/ui/spinner"
import {
  AppointmentsFiltersBar,
  type AppointmentsFiltersBarLabels,
} from "@/components/appointments/appointments-filters-bar"
import {
  AppointmentsTable,
  type AppointmentsTableLabels,
} from "@/components/appointments/appointments-table"
import {
  AppointmentDetailDialog,
  type AppointmentDetailDialogLabels,
  type AppointmentUpdateFormValues,
} from "@/components/appointments/appointment-detail-dialog"
import {
  NewAppointmentDialog,
  type NewAppointmentDialogLabels,
} from "@/components/appointments/new-appointment-dialog"
import {
  createAppointmentAction,
  updateAppointmentAction,
  softDeleteAppointmentAction,
} from "@/app/actions/appointments"
import type {
  AppointmentRecordItem,
  AppointmentPatientOption,
  AppointmentPractitionerOption,
} from "@/lib/types/appointments"
import type { CreateAppointmentInput } from "@/lib/schemas/appointments"

interface AppointmentsManagementClientProps {
  initialAppointments?: AppointmentRecordItem[]
  patientOptions?: AppointmentPatientOption[]
  practitionerOptions?: AppointmentPractitionerOption[]
  canCreate?: boolean
  canSelectAnyPractitioner?: boolean
  actorId?: string
}

const STATUS_OPTIONS = [
  "SCHEDULED",
  "CONFIRMED",
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
] as const

export function AppointmentsManagementClient({
  initialAppointments = [],
  patientOptions = [],
  practitionerOptions = [],
  canCreate = false,
  canSelectAnyPractitioner = false,
  actorId = "",
}: AppointmentsManagementClientProps) {
  const t = useTranslations("Appointments.emptyState")
  const tAppointments = useTranslations("Appointments")
  const tFilters = useTranslations("Appointments.filters")
  const tTable = useTranslations("Appointments.table")
  const tIntegrations = useTranslations("Appointments.integrations")

  const [appointments, setAppointments] =
    useState<AppointmentRecordItem[]>(initialAppointments)
  const [searchQuery, setSearchQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [paymentFilter, setPaymentFilter] = useState("ALL")
  const [practitionerFilter, setPractitionerFilter] = useState("ALL")
  const [patientFilter, setPatientFilter] = useState("ALL")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")

  const [selectedAppointment, setSelectedAppointment] =
    useState<AppointmentRecordItem | null>(null)
  const [isNewModalOpen, setIsNewModalOpen] = useState(false)
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err" | "info"
    msg: string
  } | null>(null)
  const [isPending, startTransition] = useTransition()

  useEffect(() => {
    setAppointments(initialAppointments)
  }, [initialAppointments])

  const uniquePractitionerFilters = useMemo(() => {
    const map = new Map<string, string>()
    for (const apt of appointments) {
      map.set(apt.practitionerId, apt.practitionerName)
    }
    for (const pr of practitionerOptions) {
      map.set(pr.id, pr.fullName)
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }))
  }, [appointments, practitionerOptions])

  const uniquePatientFilters = useMemo(() => {
    const map = new Map<string, string>()
    for (const apt of appointments) {
      map.set(apt.patientId, apt.patientName)
    }
    for (const pt of patientOptions) {
      map.set(pt.id, pt.fullName)
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }))
  }, [appointments, patientOptions])

  const hasFiltersApplied =
    searchQuery.trim() !== "" ||
    statusFilter !== "ALL" ||
    paymentFilter !== "ALL" ||
    practitionerFilter !== "ALL" ||
    patientFilter !== "ALL" ||
    dateFrom !== "" ||
    dateTo !== ""

  const filteredAppointments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const fromTs = dateFrom ? new Date(`${dateFrom}T00:00:00`).getTime() : null
    const toTs = dateTo ? new Date(`${dateTo}T23:59:59.999`).getTime() : null

    return appointments.filter((apt) => {
      if (statusFilter !== "ALL" && apt.status !== statusFilter) return false
      if (paymentFilter === "PAID" && !apt.isPaid) return false
      if (paymentFilter === "UNPAID" && apt.isPaid) return false
      if (
        practitionerFilter !== "ALL" &&
        apt.practitionerId !== practitionerFilter
      ) {
        return false
      }
      if (patientFilter !== "ALL" && apt.patientId !== patientFilter) {
        return false
      }

      const aptTs = new Date(apt.scheduledAt).getTime()
      if (fromTs !== null && !Number.isNaN(fromTs) && aptTs < fromTs) {
        return false
      }
      if (toTs !== null && !Number.isNaN(toTs) && aptTs > toTs) {
        return false
      }

      if (q) {
        const hay = [
          apt.patientName,
          apt.patientDocument ?? "",
          apt.practitionerName,
          apt.practitionerSpecialty ?? "",
          apt.partnerName ?? "",
          apt.dentalRecordCode ?? "",
          apt.serviceType,
          apt.status,
          apt.currency,
        ]
          .join(" ")
          .toLowerCase()
        if (!hay.includes(q)) return false
      }

      return true
    })
  }, [
    appointments,
    searchQuery,
    statusFilter,
    paymentFilter,
    practitionerFilter,
    patientFilter,
    dateFrom,
    dateTo,
  ])

  const filterLabels: AppointmentsFiltersBarLabels = useMemo(
    () => ({
      searchPlaceholder:
        tAppointments("searchPlaceholder") ||
        "Search patient, practitioner, partner...",
      clearFilters: t("clearFilters"),
      newAppointment: tAppointments("newAppointment") || "New Appointment",
      allPractitioners: tFilters("allPractitioners"),
      allPatients: tFilters("allPatients"),
      allStatuses: tFilters("allStatuses"),
      allPayments: tFilters("allPayments"),
      paid: tFilters("paid"),
      unpaid: tFilters("unpaid"),
      fromDate: tFilters("fromDate"),
      toDate: tFilters("toDate"),
      integrations: {
        buttonLabel: tIntegrations("buttonLabel"),
        comingSoon: tIntegrations("comingSoon"),
        menuTitle: tIntegrations("menuTitle"),
        googleCalendar: tIntegrations("googleCalendar"),
        googleCalendarDesc: tIntegrations("googleCalendarDesc"),
        gmail: tIntegrations("gmail"),
        gmailDesc: tIntegrations("gmailDesc"),
        messaging: tIntegrations("messaging"),
        messagingDesc: tIntegrations("messagingDesc"),
        previewNotice: tIntegrations("previewNotice"),
      },
    }),
    [t, tAppointments, tFilters, tIntegrations]
  )

  const tableLabels: AppointmentsTableLabels = useMemo(
    () => ({
      showingCount: tAppointments("showingCount", {
        filtered: filteredAppointments.length,
        total: appointments.length,
      }),
      dateTime: tTable("dateTime"),
      patient: tTable("patient"),
      practitioner: tTable("practitioner"),
      servicePartner: tTable("servicePartner"),
      status: tTable("status"),
      feePayment: tTable("feePayment"),
      details: tTable("details"),
      paid: tTable("paid"),
      unpaid: tTable("unpaid"),
      inspect: tTable("inspect"),
    }),
    [appointments.length, filteredAppointments.length, tAppointments, tTable]
  )

  const detailDialogLabels: AppointmentDetailDialogLabels = useMemo(
    () => ({
      title: "Appointment Details & Update",
      patient: tTable("patient"),
      openPatientRecord: "Open Patient Record →",
      practitioner: tTable("practitioner"),
      specialistFallback: "Specialist",
      dateTime: tTable("dateTime"),
      status: tTable("status"),
      serviceType: "Service Type",
      price: "Price",
      currency: "Currency",
      markAsPaid: "Mark as paid",
      partnerPrefix: "Partner",
      remove: "Remove",
      cancel: "Cancel",
      updateAction: "Update Appointment",
      saving: "Saving...",
      invalidDateError: "Invalid scheduled date/time.",
    }),
    [tTable]
  )

  const newDialogLabels: NewAppointmentDialogLabels = useMemo(
    () => ({
      title: tAppointments("newAppointment") || "New Appointment",
      description:
        "Schedule a new session, set fee and currency, and track payment status.",
      patient: tTable("patient"),
      practitioner: tTable("practitioner"),
      dateTime: tTable("dateTime"),
      status: tTable("status"),
      serviceType: "Service Type",
      price: "Price",
      currency: "Currency",
      markAsPaid: "Mark as paid",
      cancel: "Cancel",
      saveAction: "Save Appointment",
      saving: "Saving...",
      selectPatientAndDateError: "Select a patient and scheduled date/time.",
    }),
    [tAppointments, tTable]
  )

  const handleResetFilters = () => {
    setSearchQuery("")
    setStatusFilter("ALL")
    setPaymentFilter("ALL")
    setPractitionerFilter("ALL")
    setPatientFilter("ALL")
    setDateFrom("")
    setDateTo("")
  }

  const handleSelectChannelPreview = (channelName: string) => {
    setFeedback({
      type: "info",
      msg: tIntegrations("stagedFeedback", { channel: channelName }),
    })
  }

  const handleCreateSubmit = (
    payload: CreateAppointmentInput,
    resetForm: () => void
  ) => {
    setFeedback(null)
    startTransition(async () => {
      const res = await createAppointmentAction(payload)
      if (!res.success || !res.data) {
        setFeedback({
          type: "err",
          msg: res.error ?? "Failed to schedule appointment.",
        })
        return
      }

      setAppointments((prev) => [res.data!, ...prev])
      setIsNewModalOpen(false)
      resetForm()
      setFeedback({ type: "ok", msg: "Appointment scheduled." })
    })
  }

  const handleUpdateSubmit = (values: AppointmentUpdateFormValues) => {
    if (!selectedAppointment) return
    setFeedback(null)
    const target = selectedAppointment

    startTransition(async () => {
      const res = await updateAppointmentAction({
        id: values.id,
        status: values.status as (typeof STATUS_OPTIONS)[number],
        serviceType: values.serviceType,
        scheduledAt: values.scheduledAt,
        price: values.price,
        currency: values.currency,
        isPaid: values.isPaid,
      })

      if (!res.success) {
        setFeedback({
          type: "err",
          msg: res.error ?? "Failed to update appointment.",
        })
        return
      }

      const nextPaidAt = values.isPaid
        ? (target.paidAt ?? new Date().toISOString())
        : null

      const updatedItem: AppointmentRecordItem = {
        ...target,
        status: values.status,
        serviceType: values.serviceType,
        scheduledAt: values.scheduledAt,
        price: values.price,
        currency: values.currency,
        isPaid: values.isPaid,
        paymentStatus: values.isPaid ? "PAID" : "PENDING",
        transactionStatus: values.isPaid ? "PAID" : "PENDING",
        paidAt: nextPaidAt,
      }

      setAppointments((prev) =>
        prev.map((a) => (a.id === target.id ? updatedItem : a))
      )
      setSelectedAppointment(null)
      setFeedback({ type: "ok", msg: "Appointment updated." })
    })
  }

  const handleDelete = (id: string) => {
    setFeedback(null)
    startTransition(async () => {
      const res = await softDeleteAppointmentAction(id)
      if (!res.success) {
        setFeedback({
          type: "err",
          msg: res.error ?? "Failed to remove appointment.",
        })
        return
      }
      setAppointments((prev) => prev.filter((a) => a.id !== id))
      if (selectedAppointment?.id === id) {
        setSelectedAppointment(null)
      }
      setFeedback({ type: "ok", msg: "Appointment removed." })
    })
  }

  const feedbackClass =
    feedback?.type === "ok"
      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
      : feedback?.type === "info"
        ? "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300"
        : "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"

  return (
    <div className="space-y-4">
      <AppointmentsFiltersBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        practitionerFilter={practitionerFilter}
        onPractitionerChange={setPractitionerFilter}
        practitionerOptions={uniquePractitionerFilters}
        patientFilter={patientFilter}
        onPatientChange={setPatientFilter}
        patientOptions={uniquePatientFilters}
        statusFilter={statusFilter}
        onStatusChange={setStatusFilter}
        statusOptions={STATUS_OPTIONS}
        paymentFilter={paymentFilter}
        onPaymentChange={setPaymentFilter}
        dateFrom={dateFrom}
        onDateFromChange={setDateFrom}
        dateTo={dateTo}
        onDateToChange={setDateTo}
        hasFiltersApplied={hasFiltersApplied}
        onResetFilters={handleResetFilters}
        canCreate={canCreate}
        onOpenNewModal={() => setIsNewModalOpen(true)}
        onSelectChannelPreview={handleSelectChannelPreview}
        labels={filterLabels}
      />

      {isPending && (
        <Item variant="muted" className="rounded-xl">
          <ItemMedia>
            <Spinner />
          </ItemMedia>
          <ItemContent>
            <ItemTitle className="line-clamp-1 text-xs">
              {selectedAppointment
                ? `${selectedAppointment.patientName} — Updating appointment...`
                : "Saving appointment changes..."}
            </ItemTitle>
          </ItemContent>
          {selectedAppointment && (
            <ItemContent className="flex-none justify-end">
              <span className="text-xs font-medium tabular-nums">
                {selectedAppointment.price.toFixed(2)}{" "}
                {selectedAppointment.currency}
              </span>
            </ItemContent>
          )}
        </Item>
      )}

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${feedbackClass}`}
        >
          {feedback.msg}
        </div>
      )}

      {filteredAppointments.length === 0 ? (
        <GenericEmptyState
          icon={hasFiltersApplied ? FilterX : CalendarCheck}
          title={hasFiltersApplied ? t("filteredTitle") : t("title")}
          description={
            hasFiltersApplied ? t("filteredDescription") : t("description")
          }
          actionLabel={
            hasFiltersApplied || !canCreate ? undefined : t("scheduleAction")
          }
          onAction={
            hasFiltersApplied || !canCreate
              ? undefined
              : () => setIsNewModalOpen(true)
          }
          secondaryActionLabel={
            hasFiltersApplied ? t("clearFilters") : undefined
          }
          onSecondaryAction={hasFiltersApplied ? handleResetFilters : undefined}
        />
      ) : (
        <AppointmentsTable
          appointments={filteredAppointments}
          totalCount={appointments.length}
          labels={tableLabels}
          onInspect={setSelectedAppointment}
        />
      )}

      <AppointmentDetailDialog
        appointment={selectedAppointment}
        statusOptions={STATUS_OPTIONS}
        isPending={isPending}
        labels={detailDialogLabels}
        onClose={() => setSelectedAppointment(null)}
        onSubmitUpdate={handleUpdateSubmit}
        onDelete={handleDelete}
        onValidationError={(msg) => setFeedback({ type: "err", msg })}
      />

      {canCreate && (
        <NewAppointmentDialog
          open={isNewModalOpen}
          patientOptions={patientOptions}
          practitionerOptions={practitionerOptions}
          canSelectAnyPractitioner={canSelectAnyPractitioner}
          actorId={actorId}
          statusOptions={STATUS_OPTIONS}
          isPending={isPending}
          labels={newDialogLabels}
          onClose={() => setIsNewModalOpen(false)}
          onSubmitCreate={handleCreateSubmit}
          onValidationError={(msg) => setFeedback({ type: "err", msg })}
        />
      )}
    </div>
  )
}
