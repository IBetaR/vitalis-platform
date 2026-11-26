"use client"

/**
 * @file appointments-filters-bar.tsx
 * @description Search, channel connector trigger, primary booking CTA,
 * and multi-facet filter controls for appointments using shadcn/ui primitives.
 */

import { Search, Plus, FilterX } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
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
  hidePatientFilter?: boolean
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
  hidePatientFilter = false,
  onOpenNewModal,
  onSelectChannelPreview,
  labels,
}: AppointmentsFiltersBarProps) {
  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:w-80">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="text"
            placeholder={labels.searchPlaceholder}
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className="h-9 rounded-xl bg-card pr-4 pl-9 text-xs shadow-2xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasFiltersApplied && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onResetFilters}
              className="h-9 gap-1.5 rounded-xl bg-card px-3 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              <FilterX className="h-3.5 w-3.5" />
              <span>{labels.clearFilters}</span>
            </Button>
          )}

          {canCreate && (
            <AppointmentIntegrationsMenu
              labels={labels.integrations}
              onSelectChannelPreview={onSelectChannelPreview}
            />
          )}

          {canCreate && (
            <Button
              type="button"
              size="sm"
              onClick={onOpenNewModal}
              className="h-9 gap-1.5 rounded-xl bg-teal-700 px-4 text-xs font-semibold text-white shadow-2xs hover:bg-teal-800"
            >
              <Plus className="h-4 w-4" />
              <span>{labels.newAppointment}</span>
            </Button>
          )}
        </div>
      </div>

      <div
        className={`grid gap-2.5 rounded-2xl border bg-card p-3 shadow-2xs sm:grid-cols-2 ${
          hidePatientFilter ? "lg:grid-cols-5" : "lg:grid-cols-6"
        }`}
      >
        <Select value={practitionerFilter} onValueChange={onPractitionerChange}>
          <SelectTrigger
            aria-label={labels.allPractitioners}
            className="h-8 w-full rounded-lg bg-background text-xs"
          >
            <SelectValue placeholder={labels.allPractitioners} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL" className="text-xs">
              {labels.allPractitioners}
            </SelectItem>
            {practitionerOptions.map((pr) => (
              <SelectItem key={pr.id} value={pr.id} className="text-xs">
                {pr.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {!hidePatientFilter && (
          <Select value={patientFilter} onValueChange={onPatientChange}>
            <SelectTrigger
              aria-label={labels.allPatients}
              className="h-8 w-full rounded-lg bg-background text-xs"
            >
              <SelectValue placeholder={labels.allPatients} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL" className="text-xs">
                {labels.allPatients}
              </SelectItem>
              {patientOptions.map((pt) => (
                <SelectItem key={pt.id} value={pt.id} className="text-xs">
                  {pt.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        <Select value={statusFilter} onValueChange={onStatusChange}>
          <SelectTrigger
            aria-label={labels.allStatuses}
            className="h-8 w-full rounded-lg bg-background text-xs"
          >
            <SelectValue placeholder={labels.allStatuses} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL" className="text-xs">
              {labels.allStatuses}
            </SelectItem>
            {statusOptions.map((st) => (
              <SelectItem key={st} value={st} className="text-xs">
                {st}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={paymentFilter} onValueChange={onPaymentChange}>
          <SelectTrigger
            aria-label={labels.allPayments}
            className="h-8 w-full rounded-lg bg-background text-xs"
          >
            <SelectValue placeholder={labels.allPayments} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL" className="text-xs">
              {labels.allPayments}
            </SelectItem>
            <SelectItem value="PAID" className="text-xs">
              {labels.paid}
            </SelectItem>
            <SelectItem value="UNPAID" className="text-xs">
              {labels.unpaid}
            </SelectItem>
          </SelectContent>
        </Select>

        <Input
          type="date"
          aria-label={labels.fromDate}
          value={dateFrom}
          onChange={(e) => onDateFromChange(e.target.value)}
          className="h-8 rounded-lg bg-background px-2.5 text-xs"
        />

        <Input
          type="date"
          aria-label={labels.toDate}
          value={dateTo}
          onChange={(e) => onDateToChange(e.target.value)}
          className="h-8 rounded-lg bg-background px-2.5 text-xs"
        />
      </div>
    </div>
  )
}
