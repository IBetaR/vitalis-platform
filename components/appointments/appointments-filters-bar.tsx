"use client"

/**
 * @file appointments-filters-bar.tsx
 * @description Search, channel connector trigger, primary booking CTA,
 * and multi-facet filter controls for appointments.
 */

import { Search, Plus, FilterX } from "lucide-react"
import {
  AppointmentIntegrationsMenu,
  type AppointmentIntegrationsLabels,
} from "@/components/appointments/appointment-integrations-menu"

interface FilterOption {
  id: string
  name: string
}

export interface AppointmentsFiltersBarLabels {
  searchPlaceholder: string
  clearFilters: string
  newAppointment: string
  allPractitioners: string
  allPatients: string
  allStatuses: string
  allPayments: string
  paid: string
  unpaid: string
  fromDate: string
  toDate: string
  integrations: AppointmentIntegrationsLabels
}

interface AppointmentsFiltersBarProps {
  searchQuery: string
  onSearchChange: (val: string) => void
  practitionerFilter: string
  onPractitionerChange: (val: string) => void
  practitionerOptions: FilterOption[]
  patientFilter: string
  onPatientChange: (val: string) => void
  patientOptions: FilterOption[]
  statusFilter: string
  onStatusChange: (val: string) => void
  statusOptions: readonly string[]
  paymentFilter: string
  onPaymentChange: (val: string) => void
  dateFrom: string
  onDateFromChange: (val: string) => void
  dateTo: string
  onDateToChange: (val: string) => void
  hasFiltersApplied: boolean
  onResetFilters: () => void
  canCreate: boolean
  onOpenNewModal: () => void
  onSelectChannelPreview: (channelName: string) => void
  labels: AppointmentsFiltersBarLabels
}

export function AppointmentsFiltersBar({
  searchQuery,
  onSearchChange,
  practitionerFilter,
  onPractitionerChange,
  practitionerOptions,
  patientFilter,
  onPatientChange,
  patientOptions,
  statusFilter,
  onStatusChange,
  statusOptions,
  paymentFilter,
  onPaymentChange,
  dateFrom,
  onDateFromChange,
  dateTo,
  onDateToChange,
  hasFiltersApplied,
  onResetFilters,
  canCreate,
  onOpenNewModal,
  onSelectChannelPreview,
  labels,
}: AppointmentsFiltersBarProps) {
  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:w-80">
          <Search className="absolute top-3 left-3 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder={labels.searchPlaceholder}
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full rounded-xl border bg-card py-2 pr-4 pl-9 text-xs shadow-2xs focus:ring-2 focus:ring-primary focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasFiltersApplied && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1.5 rounded-xl border bg-card px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <FilterX className="h-3.5 w-3.5" />
              <span>{labels.clearFilters}</span>
            </button>
          )}

          {canCreate && (
            <AppointmentIntegrationsMenu
              labels={labels.integrations}
              onSelectChannelPreview={onSelectChannelPreview}
            />
          )}

          {canCreate && (
            <button
              type="button"
              onClick={onOpenNewModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-teal-800"
            >
              <Plus className="h-4 w-4" />
              <span>{labels.newAppointment}</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid gap-2.5 rounded-2xl border bg-card p-3 shadow-2xs sm:grid-cols-2 lg:grid-cols-6">
        <select
          aria-label={labels.allPractitioners}
          value={practitionerFilter}
          onChange={(e) => onPractitionerChange(e.target.value)}
          className="rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs text-foreground"
        >
          <option value="ALL">{labels.allPractitioners}</option>
          {practitionerOptions.map((pr) => (
            <option key={pr.id} value={pr.id}>
              {pr.name}
            </option>
          ))}
        </select>

        <select
          aria-label={labels.allPatients}
          value={patientFilter}
          onChange={(e) => onPatientChange(e.target.value)}
          className="rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs text-foreground"
        >
          <option value="ALL">{labels.allPatients}</option>
          {patientOptions.map((pt) => (
            <option key={pt.id} value={pt.id}>
              {pt.name}
            </option>
          ))}
        </select>

        <select
          aria-label={labels.allStatuses}
          value={statusFilter}
          onChange={(e) => onStatusChange(e.target.value)}
          className="rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs text-foreground"
        >
          <option value="ALL">{labels.allStatuses}</option>
          {statusOptions.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>

        <select
          aria-label={labels.allPayments}
          value={paymentFilter}
          onChange={(e) => onPaymentChange(e.target.value)}
          className="rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs text-foreground"
        >
          <option value="ALL">{labels.allPayments}</option>
          <option value="PAID">{labels.paid}</option>
          <option value="UNPAID">{labels.unpaid}</option>
        </select>

        <input
          type="date"
          aria-label={labels.fromDate}
          value={dateFrom}
          onChange={(e) => onDateFromChange(e.target.value)}
          className="rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs text-foreground"
        />

        <input
          type="date"
          aria-label={labels.toDate}
          value={dateTo}
          onChange={(e) => onDateToChange(e.target.value)}
          className="rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs text-foreground"
        />
      </div>
    </div>
  )
}
