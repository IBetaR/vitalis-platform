"use client"

/**
 * @file patients-list-panel.tsx
 * @description Searchable shadcn/ui patient directory panel with soft indigo
 * accents, localized badges/dates, and direct links to full clinical workspaces.
 */

import { useMemo, useState } from "react"
import Link from "next/link"
import { useLocale, useTranslations } from "next-intl"
import { ArrowUpRight, Search } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import type { DashboardPatientSummary } from "@/lib/types/dashboard"

interface PatientsListPanelProps {
  patients: DashboardPatientSummary[]
  title?: string
}

export function PatientsListPanel({ patients, title }: PatientsListPanelProps) {
  const t = useTranslations("Dashboard")
  const locale = useLocale()
  const [query, setQuery] = useState("")

  const dateFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale === "es" ? "es-AR" : "en-US", {
        dateStyle: "medium",
      }),
    [locale]
  )

  const filteredPatients = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return patients
    return patients.filter((p) => {
      const email =
        "email" in p && typeof p.email === "string" ? p.email.toLowerCase() : ""
      return (
        p.full_name.toLowerCase().includes(q) ||
        Boolean(p.specialty && p.specialty.toLowerCase().includes(q)) ||
        Boolean(
          p.document_number && p.document_number.toLowerCase().includes(q)
        ) ||
        Boolean(
          p.affiliation_code && p.affiliation_code.toLowerCase().includes(q)
        ) ||
        email.includes(q)
      )
    })
  }, [patients, query])

  return (
    <Card className="border-t-2 border-t-indigo-500/70 shadow-2xs">
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
        <CardTitle className="flex items-center gap-2.5 text-sm font-semibold text-foreground sm:text-base">
          <img
            src="/icons/module-patients.svg"
            alt=""
            width={28}
            height={28}
            aria-hidden="true"
            className="h-7 w-7 shrink-0"
          />
          <span>{title || t("myAssignedPatients")}</span>
        </CardTitle>
        <Badge
          variant="outline"
          className="border-indigo-500/35 bg-indigo-500/10 font-mono text-[11px] font-medium text-indigo-700 tabular-nums dark:text-indigo-300"
        >
          {filteredPatients.length}/{patients.length}
        </Badge>
      </CardHeader>

      <CardContent className="space-y-3 pt-0">
        {patients.length > 4 && (
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-muted-foreground"
              aria-hidden
            />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("searchPatientsPlaceholder")}
              className="h-8 bg-background pl-8 text-xs"
            />
          </div>
        )}

        <div className="max-h-96 divide-y divide-border/70 overflow-y-auto pr-0.5">
          {filteredPatients.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              {t("noPatients")}
            </p>
          ) : (
            filteredPatients.map((patient) => {
              const parsedDate = patient.created_at
                ? Date.parse(patient.created_at)
                : Number.NaN
              const formattedDate = Number.isNaN(parsedDate)
                ? null
                : dateFormatter.format(new Date(parsedDate))
              const isActive = (patient.status || "ACTIVE") === "ACTIVE"
              const email =
                "email" in patient && typeof patient.email === "string"
                  ? patient.email
                  : null

              return (
                <Link
                  key={patient.id}
                  href={`/dashboard/patients/${patient.id}`}
                  className="group flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 text-xs transition-colors hover:bg-indigo-500/5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate font-semibold text-foreground group-hover:text-indigo-700 dark:group-hover:text-indigo-300">
                        {patient.full_name}
                      </p>
                      {patient.specialty && (
                        <span className="shrink-0 text-[11px] text-muted-foreground">
                          · {patient.specialty}
                        </span>
                      )}
                      {patient.has_dental_record && (
                        <Badge
                          variant="outline"
                          className="border-teal-500/35 bg-teal-500/10 px-1.5 py-0 font-mono text-[10px] font-medium text-teal-700 dark:text-teal-300"
                        >
                          {t("patientsPanel.dentalBadge")}
                        </Badge>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                      {email ||
                        (patient.document_number
                          ? `${patient.document_type || t("patientsPanel.defaultDocType")}: ${patient.document_number}`
                          : patient.affiliation_code
                            ? `${t("patientsPanel.refPrefix")}: ${patient.affiliation_code}`
                            : "")}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {formattedDate && (
                      <span className="hidden text-[11px] text-muted-foreground tabular-nums sm:inline">
                        {formattedDate}
                      </span>
                    )}
                    <Badge
                      variant="outline"
                      className={
                        isActive
                          ? "border-emerald-500/35 bg-emerald-500/12 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300"
                          : "text-[10px] font-semibold text-muted-foreground"
                      }
                    >
                      {patient.status || t("patientsPanel.statusActive")}
                    </Badge>
                    <ArrowUpRight
                      className="h-3.5 w-3.5 text-muted-foreground opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100"
                      aria-hidden
                    />
                  </div>
                </Link>
              )
            })
          )}
        </div>
      </CardContent>
    </Card>
  )
}
