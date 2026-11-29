/**
 * @file patients-data-table.tsx
 * @description Patient directory table built with shadcn/ui Table primitives,
 * corporate partner indicators, deferred search filtering, non-blocking modal
 * triggers, and integrated new patient modal dialog.
 */

"use client"

import { useDeferredValue, useMemo, useState, useTransition } from "react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { Search, Eye, UserPlus, Building2 } from "lucide-react"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import type { CrudScope, SpecialtyCluster } from "@/lib/auth/permissions"
import { Specialty, type PatientItem } from "@/lib/types/patient"
import { PatientCreateDialog } from "./patient-create-dialog"

interface PatientsDataTableProps {
  patients: PatientItem[]
  canCreate?: boolean
  canUpdate?: boolean
  canDelete?: boolean
  isReadOnlyAudit?: boolean
  specialtyCluster?: SpecialtyCluster
  isExecutive?: boolean
  psychologyScope?: CrudScope
}

export function PatientsDataTable({
  patients,
  canCreate = true,
  specialtyCluster,
  isExecutive = false,
}: PatientsDataTableProps) {
  const t = useTranslations("Patients")
  const [searchQuery, setSearchQuery] = useState("")
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [isPending, startTransition] = useTransition()

  const deferredQuery = useDeferredValue(searchQuery.trim().toLowerCase())

  const directPsychologyRoute =
    !isExecutive && specialtyCluster === "PSYCHOLOGY"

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
    if (!canCreate) return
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
            {t.rich("totalPatientsCount", {
              count: filteredPatients.length,
              strong: (chunks) => (
                <span className="font-bold text-foreground">{chunks}</span>
              ),
            })}
          </div>
          {canCreate && (
            <button
              type="button"
              disabled={isPending}
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <UserPlus className="h-4 w-4" />
              {t("newPatient")}
            </button>
          )}
        </div>
      </div>

      {/* Data Table */}
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
        <Table className="text-sm">
          <TableHeader className="bg-muted/50">
            <TableRow className="hover:bg-transparent">
              <TableHead className="p-4 text-xs font-semibold text-muted-foreground uppercase">
                {t("table.name")}
              </TableHead>
              <TableHead className="p-4 text-xs font-semibold text-muted-foreground uppercase">
                {t("table.document")}
              </TableHead>
              <TableHead className="p-4 text-xs font-semibold text-muted-foreground uppercase">
                {t("table.specialty")}
              </TableHead>
              <TableHead className="p-4 text-xs font-semibold text-muted-foreground uppercase">
                {t("table.partnerAffiliation")}
              </TableHead>
              <TableHead className="p-4 text-xs font-semibold text-muted-foreground uppercase">
                {t("table.status")}
              </TableHead>
              <TableHead className="p-4 text-xs font-semibold text-muted-foreground uppercase">
                {t("table.created")}
              </TableHead>
              <TableHead className="p-4 text-right text-xs font-semibold text-muted-foreground uppercase">
                {t("table.actions")}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-border">
            {filteredPatients.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={7}
                  className="p-8 text-center text-muted-foreground"
                >
                  {t("noFilteredPatients")}
                </TableCell>
              </TableRow>
            ) : (
              filteredPatients.map((patient) => {
                const recordHref = directPsychologyRoute
                  ? `/dashboard/patients/${patient.id}/psychology`
                  : `/dashboard/patients/${patient.id}`

                return (
                  <TableRow
                    key={patient.id}
                    className="transition-colors hover:bg-muted/30"
                  >
                    <TableCell className="p-4">
                      <div className="font-medium text-foreground">
                        {patient.full_name}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {patient.email || t("noEmailRegistered")}
                      </div>
                    </TableCell>
                    <TableCell className="p-4 text-muted-foreground">
                      <span className="font-semibold text-foreground">
                        {patient.document_type}:
                      </span>{" "}
                      {patient.document_number}
                    </TableCell>
                    <TableCell className="p-4">
                      <span className="rounded-md bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary uppercase">
                        {patient.specialty}
                      </span>
                    </TableCell>
                    <TableCell className="p-4">
                      {patient.partner_id ? (
                        <div className="inline-flex items-center gap-1.5 rounded-md bg-blue-500/10 px-2.5 py-1 text-xs font-medium text-blue-600 dark:text-blue-400">
                          <Building2 className="h-3.5 w-3.5" />
                          <span>
                            {patient.affiliation_code || t("corporateDefault")}
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          {t("privatePatient")}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="p-4">
                      <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        {patient.status}
                      </span>
                    </TableCell>
                    <TableCell className="p-4 text-xs text-muted-foreground tabular-nums">
                      {new Date(patient.created_at).toLocaleDateString()}
                    </TableCell>
                    <TableCell className="p-4 text-right">
                      <Link
                        href={recordHref}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-secondary px-3 py-1.5 text-xs font-medium text-secondary-foreground transition-colors hover:bg-secondary/80"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        {t("viewRecord")}
                      </Link>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Modal Dialog Component */}
      {canCreate && (
        <PatientCreateDialog
          isOpen={isCreateOpen}
          onClose={() => setIsCreateOpen(false)}
          defaultSpecialty={
            specialtyCluster === "PSYCHOLOGY"
              ? Specialty.PSYCHOLOGY
              : specialtyCluster === "DENTAL"
                ? Specialty.ODONTOLOGY
                : undefined
          }
        />
      )}
    </div>
  )
}
