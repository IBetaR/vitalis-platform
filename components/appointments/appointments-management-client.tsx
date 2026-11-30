"use client"

/**
 * @file appointments-management-client.tsx
 * @description Coordinator component managing appointment filter state,
 * server action mutations, shadcn/ui table view, and unified appointment Dialog.
 */

import { useEffect, useMemo, useState, useTransition } from "react"
import { useTranslations } from "next-intl"
import { CalendarCheck, FilterX } from "lucide-react"
import { toast } from "sonner"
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
  AppointmentDialog,
  type AppointmentDialogLabels,
  type AppointmentUpdateFormValues,
} from "@/components/appointments/appointment-dialog"
import {
  createAppointmentAction,
  updateAppointmentAction,
  softDeleteAppointmentAction,
  sendAppointmentReminderAction,
} from "@/app/actions/appointments"
import type {
  AppointmentRecordItem,
  AppointmentPatientOption,
  AppointmentPractitionerOption,
} from "@/lib/types/appointments"
import type { ServiceType } from "@/lib/types/clinical"
import type { CreateAppointmentInput } from "@/lib/schemas/appointments"

interface AppointmentsManagementClientProps {
  initialAppointments?: AppointmentRecordItem[]
  patientOptions?: AppointmentPatientOption[]
  practitionerOptions?: AppointmentPractitionerOption[]
  canCreate?: boolean
  canSelectAnyPractitioner?: boolean
  actorId?: string
  actorRole?: string
}

const STATUS_OPTIONS = [
  "SCHEDULED",
  "CONFIRMED",
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
] as const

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

export function AppointmentsManagementClient({
  initialAppointments = [],
  patientOptions = [],
  practitionerOptions = [],
  canCreate = false,
  canSelectAnyPractitioner = false,
  actorId = "",
  actorRole = "",
}: AppointmentsManagementClientProps) {
  const normalizedActorRole = actorRole.trim().toUpperCase()
  const isPatientView =
    normalizedActorRole === "PATIENT" || normalizedActorRole === "CLIENT_VIEWER"
  const t = useTranslations("Appointments.emptyState")
  const tAppointments = useTranslations("Appointments")
  const tFilters = useTranslations("Appointments.filters")
  const tTable = useTranslations("Appointments.table")
  const tIntegrations = useTranslations("Appointments.integrations")
  const tDetail = useTranslations("Appointments.detailDialog")
  const tNew = useTranslations("Appointments.newDialog")
  const tServiceTypes = useTranslations("Appointments.serviceTypes")
  const tFeedback = useTranslations("Appointments.feedback")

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
  const [remindingAppointmentId, setRemindingAppointmentId] = useState<
    string | null
  >(null)
  const [isPending, startTransition] = useTransition()

  useEffect(() => {
    setAppointments(initialAppointments)
  }, [initialAppointments])

  const serviceTypeSelectOptions = useMemo(
    () =>
      SERVICE_TYPE_OPTIONS.map((value) => ({
        value,
        label: tServiceTypes(value),
      })),
    [tServiceTypes]
  )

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
      searchPlaceholder: tAppointments("searchPlaceholder"),
      clearFilters: t("clearFilters"),
      newAppointment: tAppointments("newAppointment"),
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
      cancelled: tTable("cancelled"),
      inspect: tTable("inspect"),
      sendReminder: tTable("sendReminder"),
      sendingReminder: tTable("sendingReminder"),
    }),
    [appointments.length, filteredAppointments.length, tAppointments, tTable]
  )

  const dialogLabels: AppointmentDialogLabels = useMemo(
    () => ({
      createTitle: tNew("title"),
      createDescription: tNew("description"),
      editTitle: tDetail("title"),
      patient: tTable("patient"),
      openPatientRecord: tDetail("openPatientRecord"),
      practitioner: tTable("practitioner"),
      specialistFallback: tDetail("specialistFallback"),
      dateTime: tTable("dateTime"),
      status: tTable("status"),
      serviceType: tNew("serviceType"),
      price: tNew("price"),
      currency: tNew("currency"),
      markAsPaid: tNew("markAsPaid"),
      partnerPrefix: tDetail("partnerPrefix"),
      remove: tDetail("remove"),
      cancel: tNew("cancel"),
      createAction: tNew("saveAction"),
      updateAction: tDetail("updateAction"),
      saving: tNew("saving"),
      selectPatientAndDateError: tNew("selectPatientAndDateError"),
      invalidDateError: tDetail("invalidDateError"),
      sendReminder: tDetail("sendReminder"),
      sendingReminder: tDetail("sendingReminder"),
    }),
    [tDetail, tNew, tTable]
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
          msg: res.error ?? tFeedback("createError"),
        })
        return
      }

      setAppointments((prev) => [res.data!, ...prev])
      setIsNewModalOpen(false)
      resetForm()
      setFeedback({ type: "ok", msg: tFeedback("created") })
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
          msg: res.error ?? tFeedback("updateError"),
        })
        return
      }

      const isCancelled = values.status.toUpperCase() === "CANCELLED"
      const effectivePrice = isCancelled ? 0 : values.price
      const effectiveIsPaid = isCancelled ? false : values.isPaid
      const nextPaidAt = effectiveIsPaid
        ? (target.paidAt ?? new Date().toISOString())
        : null

      const updatedItem: AppointmentRecordItem = {
        ...target,
        status: values.status,
        serviceType: values.serviceType,
        scheduledAt: values.scheduledAt,
        price: effectivePrice,
        currency: values.currency,
        isPaid: effectiveIsPaid,
        paymentStatus: effectiveIsPaid ? "PAID" : "PENDING",
        transactionStatus: isCancelled
          ? "CANCELLED"
          : effectiveIsPaid
            ? "PAID"
            : "PENDING",
        paidAt: nextPaidAt,
      }

      setAppointments((prev) =>
        prev.map((a) => (a.id === target.id ? updatedItem : a))
      )
      setSelectedAppointment(null)
      setFeedback({ type: "ok", msg: tFeedback("statusUpdated") })
    })
  }

  const handleDelete = (id: string) => {
    setFeedback(null)
    startTransition(async () => {
      const res = await softDeleteAppointmentAction(id)
      if (!res.success) {
        setFeedback({
          type: "err",
          msg: res.error ?? tFeedback("deleteError"),
        })
        return
      }
      setAppointments((prev) => prev.filter((a) => a.id !== id))
      if (selectedAppointment?.id === id) {
        setSelectedAppointment(null)
      }
      setFeedback({ type: "ok", msg: tFeedback("removed") })
    })
  }

  const handlePatientDecision = (
    id: string,
    status: "CONFIRMED" | "CANCELLED"
  ) => {
    setFeedback(null)
    startTransition(async () => {
      const res = await updateAppointmentAction({ id, status })
      if (!res.success) {
        setFeedback({
          type: "err",
          msg: res.error ?? tFeedback("updateError"),
        })
        return
      }
      const isCancelled = status === "CANCELLED"
      setAppointments((prev) =>
        prev.map((a) =>
          a.id === id
            ? {
                ...a,
                status,
                price: isCancelled ? 0 : a.price,
                isPaid: isCancelled ? false : a.isPaid,
                paidAt: isCancelled ? null : a.paidAt,
                paymentStatus: isCancelled ? "PENDING" : a.paymentStatus,
                transactionStatus: isCancelled
                  ? "CANCELLED"
                  : a.transactionStatus,
                canConfirmOrCancel: !isCancelled,
              }
            : a
        )
      )
      setSelectedAppointment(null)
      setFeedback({ type: "ok", msg: tFeedback("statusUpdated") })
    })
  }

  const handleSendReminder = async (apt: AppointmentRecordItem) => {
    setFeedback(null)
    setRemindingAppointmentId(apt.id)
    try {
      const res = await sendAppointmentReminderAction(apt.id)
      if (!res.success) {
        const msg = res.error ?? tFeedback("reminderError")
        setFeedback({ type: "err", msg })
        toast.error(msg)
        return
      }
      if (res.status === "already_sent_recently") {
        const msg = tFeedback("reminderAlreadySentRecently")
        setFeedback({ type: "info", msg })
        toast.info(msg)
        return
      }
      const msg = tFeedback("reminderSent", { patient: apt.patientName })
      setFeedback({ type: "ok", msg })
      toast.success(msg)
    } catch {
      const msg = tFeedback("reminderError")
      setFeedback({ type: "err", msg })
      toast.error(msg)
    } finally {
      setRemindingAppointmentId(null)
    }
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
        hidePatientFilter={isPatientView}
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
                ? tAppointments("updatingAppointmentFor", {
                    patient: selectedAppointment.patientName,
                  })
                : tAppointments("savingAppointmentChanges")}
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
          onSendReminder={isPatientView ? undefined : handleSendReminder}
          remindingAppointmentId={remindingAppointmentId}
        />
      )}

      {(canCreate || Boolean(selectedAppointment)) && (
        <AppointmentDialog
          open={Boolean(selectedAppointment) || (canCreate && isNewModalOpen)}
          appointment={selectedAppointment}
          patientOptions={patientOptions}
          practitionerOptions={practitionerOptions}
          serviceTypeOptions={serviceTypeSelectOptions}
          canSelectAnyPractitioner={canSelectAnyPractitioner}
          actorId={actorId}
          statusOptions={STATUS_OPTIONS}
          isPending={isPending}
          labels={dialogLabels}
          onClose={() => {
            setSelectedAppointment(null)
            setIsNewModalOpen(false)
          }}
          onSubmitCreate={handleCreateSubmit}
          onSubmitUpdate={handleUpdateSubmit}
          onDelete={handleDelete}
          onSendReminder={isPatientView ? undefined : handleSendReminder}
          isSendingReminder={
            Boolean(selectedAppointment) &&
            remindingAppointmentId === selectedAppointment?.id
          }
          isPatientView={isPatientView}
          onPatientDecision={handlePatientDecision}
          onValidationError={(msg) => setFeedback({ type: "err", msg })}
        />
      )}
    </div>
  )
}
