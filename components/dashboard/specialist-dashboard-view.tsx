"use client"

import { useState } from "react"
import { useTranslations } from "next-intl"
import { StatsGrid } from "@/components/dashboard/stats-grid"
import { RecentClinicalRecords } from "@/components/dashboard/recent-clinical-records"
import { PatientsListPanel } from "@/components/dashboard/patients-list-panel"
import { QuickActions } from "@/components/dashboard/quick-actions"
import { ClinicalRecordViewer } from "@/components/dashboard/clinical-record-viewer"
import type { User } from "@/lib/types/user"
import type { DashboardData, ClinicalRecordItem } from "@/lib/types/dashboard"

interface SpecialistDashboardViewProps {
  data: DashboardData
  user: User
}

export function SpecialistDashboardView({
  data,
  user,
}: SpecialistDashboardViewProps) {
  const t = useTranslations("Dashboard")

  const specialistRecords = data.recent_records
  const [selectedRecord, setSelectedRecord] =
    useState<ClinicalRecordItem | null>(specialistRecords[0] || null)

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {t("specialistTitle")}
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {t("specialistSubtitle", { name: user.name })}
          </p>
        </div>
        <QuickActions />
      </div>

      <StatsGrid kpis={data.kpis} />

      <div className="grid gap-6 lg:grid-cols-2">
        <PatientsListPanel
          patients={data.patients}
          title="My Assigned Patients"
        />
        <RecentClinicalRecords records={data.recent_records} />
      </div>

      {/* Clinical Record Detailed Inspector */}
      <div className="space-y-4 rounded-xl border bg-card p-6 shadow-sm">
        <div>
          <h3 className="text-base font-semibold">Clinical Record Inspector</h3>
          <p className="text-xs text-muted-foreground">
            Select a record to review structured reports and session notes.
          </p>
        </div>

        {specialistRecords.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            No clinical records found for your active practice.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2 border-b pb-3">
              {specialistRecords.map((rec) => (
                <button
                  key={rec.id}
                  onClick={() => setSelectedRecord(rec)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    selectedRecord?.id === rec.id
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "bg-muted text-muted-foreground hover:bg-muted/80"
                  }`}
                >
                  {rec.patient} (Session #{rec.session})
                </button>
              ))}
            </div>

            {selectedRecord ? (
              <ClinicalRecordViewer record={selectedRecord} />
            ) : (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Select a clinical record above to inspect details.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
    