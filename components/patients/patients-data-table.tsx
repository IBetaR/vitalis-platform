/**
 * @file patients-data-table.tsx
 * @description Patient directory table with corporate partner indicators,
 * deferred search filtering, non-blocking modal triggers, and integrated new
 * patient modal dialog.
 */

"use client"

import { useDeferredValue, useMemo, useState, useTransition } from "react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { Search, Eye, UserPlus, Building2 } from "lucide-react"
import type { PatientItem } from "@/lib/types/patient"
import { PatientCreateDialog } from "./patient-create-dialog"

interface PatientsDataTableProps {
  patients: PatientItem[]
}

export function PatientsDataTable({ patients }: PatientsDataTableProps) {
  const t = useTranslations("Patients")
  const [searchQuery, setSearchQuery] = useState("")
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [isPending, startTransition] = useTransition()

  const deferredQuery = useDeferredValue(searchQuery.trim().toLowerCase())

  const filteredPatients = useMemo(() => {
    if (!deferredQuery) return patients
    return patients.filter(
      (p) =>
        p.full_name.toLowerCase().includes(deferredQuery) ||
        p.document_number?.toLowerCase().includes(deferredQuery) ||
        p.email?.toLowerCase().includes(deferredQuery) ||
        p.affiliation_code?.toLowerCase().includes(deferredQuery)
    )
  }, [patients, deferredQuery])

  const handleOpenCreate = () => {
    startTransition(() => {
      setIsCreateOpen(true)
    })
  }

  return (
    <div className="space-y-4">
      {/* Header Toolbar: Search & New Patient Button */}
      <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
        <div className="relative w-full sm:w-96">
          <Search className="absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder={t("searchPlaceholder")}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-lg border border-input bg-background py-2 pr-4 pl-9 text-sm text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-ring focus:outline-none"
          />
        </div>

        <div className="flex w-full items-center justify-between gap-4 sm:w-auto sm:justify-end">
          <div className="text-xs font-medium text-muted-foreground tabular-nums">
            Total:{" "}
            <span className="font-bold text-foreground">
              {filteredPatients.length}
            </span>{" "}
            patients
          </div>
          <button
            type="button"
            disabled={isPending}
            onClick={handleOpenCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <UserPlus className="h-4 w-4" />
            New Patient
          </button>
        </div>
      </div>

      {/* Data Table */}
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-muted/50 text-xs text-muted-foreground uppercase">
              <tr>
                <th className="p-4 font-semibold">{t("table.name")}</th>
                <th className="p-4 font-semibold">{t("table.document")}</th>
                <th className="p-4 font-semibold">{t("table.specialty")}</th>
                <th className="p-4 font-semibold">Partner / Affiliation</th>
                <th className="p-4 font-semibold">{t("table.status")}</th>
                <th className="p-4 font-semibold">{t("table.created")}</th>
                <th className="p-4 text-right font-semibold">
                  {t("table.actions")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredPatients.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="p-8 text-center text-muted-foreground"
                  >
                    No patients found matching your criteria.
                  </td>
                </tr>
              ) : (
                filteredPatients.map((patient) => (
                  <tr
                    key={patient.id}
                    className="transition-colors hover:bg-muted/30"
                  >
                    <td className="p-4">
                      <div className="font-medium text-foreground">
                        {patient.full_name}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {patient.email || "No email registered"}
                      </div>
                    </td>
                    <td className="p-4 text-muted-foreground">
                      <span className="font-semibold text-foreground">
                        {patient.document_type}:
                      </span>{" "}
                      {patient.document_number}
                    </td>
                    <td className="p-4">
                      <span className="rounded-md bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary uppercase">
                        {patient.specialty}
                      </span>
                    </td>
                    <td className="p-4">
                      {patient.partner_id ? (
                        <div className="inline-flex items-center gap-1.5 rounded-md bg-blue-500/10 px-2.5 py-1 text-xs font-medium text-blue-600 dark:text-blue-400">
                          <Building2 className="h-3.5 w-3.5" />
                          <span>
                            {patient.affiliation_code || "Corporate Partner"}
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          Private (B2C)
                        </span>
                      )}
                    </td>
                    <td className="p-4">
                      <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        {patient.status}
                      </span>
                    </td>
                    <td className="p-4 text-xs text-muted-foreground tabular-nums">
                      {new Date(patient.created_at).toLocaleDateString()}
                    </td>
                    <td className="p-4 text-right">
                      <Link
                        href={`/dashboard/patients/${patient.id}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-secondary px-3 py-1.5 text-xs font-medium text-secondary-foreground transition-colors hover:bg-secondary/80"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        {t("viewRecord")}
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Dialog Component */}
      <PatientCreateDialog
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
      />
    </div>
  )
}
