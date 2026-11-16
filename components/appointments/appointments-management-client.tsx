/**
 * @file appointments-management-client.tsx
 * @description Client component shell for managing appointment schedules, filters, and interactive views.
 */

"use client"

import { useState } from "react"
import { useTranslations } from "next-intl"
import { Search, Plus, CalendarCheck, FilterX } from "lucide-react"
import { GenericEmptyState } from "@/components/ui/generic-empty-state"

interface AppointmentItem {
  id: string
  patientName: string
  specialistName: string
  dateTime: string
  status: "SCHEDULED" | "COMPLETED" | "CANCELLED"
  type: string
}

export function AppointmentsManagementClient() {
  const t = useTranslations("Appointments.emptyState")
  const tAppointments = useTranslations("Appointments")

  const [searchQuery, setSearchQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState("ALL")

  const [appointments] = useState<AppointmentItem[]>([])

  const hasFiltersApplied = searchQuery.trim() !== "" || statusFilter !== "ALL"

  const handleResetFilters = () => {
    setSearchQuery("")
    setStatusFilter("ALL")
  }

  const handleNewAppointment = () => {
    console.log("Open new appointment modal")
  }

  return (
    <div className="space-y-4">
      {/* Search and Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="absolute top-3 left-3 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder={
              tAppointments("searchPlaceholder") || "Search appointments..."
            }
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-xl border bg-card py-2 pr-4 pl-9 text-xs shadow-xs focus:ring-2 focus:ring-primary focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleNewAppointment}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-teal-800"
          >
            <Plus className="h-4 w-4" />{" "}
            {tAppointments("newAppointment") || "New Appointment"}
          </button>
        </div>
      </div>

      {/* Main Content Area using Generic Empty State */}
      {appointments.length === 0 ? (
        <GenericEmptyState
          icon={hasFiltersApplied ? FilterX : CalendarCheck}
          title={hasFiltersApplied ? t("filteredTitle") : t("title")}
          description={
            hasFiltersApplied ? t("filteredDescription") : t("description")
          }
          actionLabel={hasFiltersApplied ? undefined : t("scheduleAction")}
          onAction={hasFiltersApplied ? undefined : handleNewAppointment}
          secondaryActionLabel={
            hasFiltersApplied ? t("clearFilters") : undefined
          }
          onSecondaryAction={hasFiltersApplied ? handleResetFilters : undefined}
        />
      ) : (
        <div className="rounded-2xl border bg-card p-6 shadow-sm">
          {/* Appointment table or calendar view */}
        </div>
      )}
    </div>
  )
}
