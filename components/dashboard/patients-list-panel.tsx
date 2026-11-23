"use client"

import { useMemo, useState } from "react"
import { useTranslations } from "next-intl"
import { Search } from "lucide-react"
import { Input } from "@/components/ui/input"
import type { PatientItem } from "@/lib/types/patient"

interface PatientsListPanelProps {
  patients: PatientItem[]
  title?: string
}

function getPatientCreatedDate(patient: PatientItem): string | null {
  const record = patient as unknown as Record<string, unknown>
  const raw = record.created_at
  if (typeof raw !== "string" || !raw) return null
  const date = new Date(raw)
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString()
}

export function PatientsListPanel({ patients, title }: PatientsListPanelProps) {
  const t = useTranslations("Dashboard")
  const [query, setQuery] = useState("")

  const filteredPatients = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return patients
    return patients.filter(
      (p) =>
        p.full_name.toLowerCase().includes(q) ||
        (p.specialty && p.specialty.toLowerCase().includes(q)) ||
        (p.email && p.email.toLowerCase().includes(q))
    )
  }, [patients, query])

  return (
    <div className="rounded-xl border bg-card p-4 shadow-xs">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-foreground">
          {title || t("myAssignedPatients")}
        </h3>
        <span className="rounded-full bg-primary/10 px-2 py-0.5 font-mono text-[11px] font-medium text-primary tabular-nums">
          {filteredPatients.length}/{patients.length}
        </span>
      </div>

      {patients.length > 4 && (
        <div className="relative mb-2.5">
          <Search
            className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("searchPatientsPlaceholder")}
            className="h-7 rounded-lg bg-background pl-8 text-xs"
          />
        </div>
      )}

      <div className="max-h-72 divide-y overflow-y-auto pr-0.5">
        {filteredPatients.length === 0 ? (
          <p className="py-5 text-center text-xs text-muted-foreground">
            {t("noPatients")}
          </p>
        ) : (
          filteredPatients.map((patient) => {
            const formattedDate = getPatientCreatedDate(patient)
            const isActive = patient.status === "ACTIVE"

            return (
              <div
                key={patient.id}
                className="flex items-center justify-between gap-3 py-2 text-xs first:pt-0 last:pb-0"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate font-medium text-foreground">
                      {patient.full_name}
                    </p>
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      · {patient.specialty}
                    </span>
                  </div>
                  {patient.email && (
                    <p className="truncate text-[11px] text-muted-foreground">
                      {patient.email}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {formattedDate && (
                    <span className="hidden text-[11px] text-muted-foreground tabular-nums sm:inline">
                      {formattedDate}
                    </span>
                  )}
                  <span
                    className={
                      isActive
                        ? "rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400"
                        : "rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground"
                    }
                  >
                    {patient.status}
                  </span>
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
