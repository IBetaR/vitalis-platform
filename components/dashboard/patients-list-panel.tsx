"use client"

import { useTranslations } from "next-intl"
import type { PatientItem } from "@/lib/types/dashboard"

interface PatientsListPanelProps {
  patients: PatientItem[]
  title?: string
}

export function PatientsListPanel({ patients, title }: PatientsListPanelProps) {
  const t = useTranslations("Dashboard")

  return (
    <div className="rounded-xl border bg-card p-5 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-base font-semibold">
          {title || "Assigned Patients"}
        </h3>
        <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
          {patients.length} total
        </span>
      </div>

      <div className="divide-y">
        {patients.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">
            {t("noPatients") || "No patients registered in this view."}
          </p>
        ) : (
          patients.map((patient) => (
            <div
              key={patient.id}
              className="flex items-center justify-between py-3 text-sm first:pt-0 last:pb-0"
            >
              <div>
                <p className="font-medium text-foreground">
                  {patient.full_name}
                </p>
                <p className="text-xs text-muted-foreground">
                  {patient.specialty}{" "}
                  {patient.email ? `• ${patient.email}` : ""}
                </p>
              </div>
              <div className="text-right">
                <span className="rounded bg-emerald-500/10 px-2 py-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  {patient.status}
                </span>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {new Date(patient.created_at).toLocaleDateString()}
                </p>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
