"use client"

/**
 * @file admin-dashboard-view.tsx
 * @description Executive and administrative dashboard view for Vitalis Platform,
 * providing institutional overview, specialty records inspection, financials, and audit visibility.
 */

import { useMemo, useState } from "react"
import { useTranslations } from "next-intl"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { StatsGrid } from "@/components/dashboard/stats-grid"
import { FinancialSummaryPanel } from "@/components/dashboard/financial-summary-panel"
import { RecentClinicalRecords } from "@/components/dashboard/recent-clinical-records"
import { PatientsListPanel } from "@/components/dashboard/patients-list-panel"
import { QuickActions } from "@/components/dashboard/quick-actions"
import { ClinicalRecordViewer } from "@/components/dashboard/clinical-record-viewer"
import { cn } from "@/lib/utils"
import type { User } from "@/lib/types/user"
import type { DashboardData, ClinicalRecordItem } from "@/lib/types/dashboard"

interface AdminDashboardViewProps {
  data: DashboardData
  user: User
}

export function AdminDashboardView({ data, user }: AdminDashboardViewProps) {
  const t = useTranslations("Dashboard")

  const psychologyRecords = useMemo(
    () => data.recent_records.filter((r) => r.specialty === "PSYCHOLOGY"),
    [data.recent_records]
  )

  const psychologyPatients = useMemo(
    () => data.patients.filter((p) => p.specialty === "PSYCHOLOGY"),
    [data.patients]
  )

  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(
    psychologyRecords[0]?.id ?? data.recent_records[0]?.id ?? null
  )

  const selectedRecord: ClinicalRecordItem | null = useMemo(() => {
    if (psychologyRecords.length === 0) return null
    return (
      psychologyRecords.find((r) => r.id === selectedRecordId) ??
      psychologyRecords[0]
    )
  }, [psychologyRecords, selectedRecordId])

  const defaultTab = user.role === "AUDITOR" ? "audits" : "overview"
  const displayName = user.full_name || user.name

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {t("adminTitle")}
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {t("adminSubtitle")} ({displayName})
          </p>
        </div>
        <QuickActions />
      </div>

      <Tabs defaultValue={defaultTab} className="space-y-6">
        <TabsList className="bg-muted/60 p-1">
          <TabsTrigger value="overview">{t("tabs.overview")}</TabsTrigger>
          <TabsTrigger value="psychology">{t("tabs.psychology")}</TabsTrigger>
          <TabsTrigger value="financials">{t("tabs.financials")}</TabsTrigger>
          <TabsTrigger value="audits">{t("tabs.audits")}</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6">
          <FinancialSummaryPanel summary={data.financial_summary} />
          <StatsGrid kpis={data.kpis} />
          <div className="grid gap-6 lg:grid-cols-2">
            <PatientsListPanel
              patients={data.patients}
              title={t("allPatientsTitle")}
            />
            <RecentClinicalRecords records={data.recent_records} />
          </div>
        </TabsContent>

        <TabsContent value="psychology" className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-1">
              <div className="rounded-xl border bg-card p-5 shadow-xs">
                <h3 className="mb-1 text-base font-semibold text-foreground">
                  {t("psychologySection.patientsTitle")}
                </h3>
                <p className="mb-4 text-xs text-muted-foreground">
                  {t("psychologySection.patientsSubtitle")}
                </p>
                <PatientsListPanel patients={psychologyPatients} title="" />
              </div>
            </div>

            <div className="space-y-6 lg:col-span-2">
              <div className="space-y-4 rounded-xl border bg-card p-5 shadow-xs">
                <h3 className="text-base font-semibold text-foreground">
                  {t("psychologySection.reportsTitle")}
                </h3>

                {psychologyRecords.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    {t("psychologySection.emptyRecords")}
                  </p>
                ) : (
                  <div className="space-y-4">
                    <div className="flex flex-wrap gap-2 border-b pb-3">
                      {psychologyRecords.map((rec) => {
                        const isSelected = selectedRecord?.id === rec.id
                        return (
                          <button
                            key={rec.id}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => setSelectedRecordId(rec.id)}
                            className={cn(
                              "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                              isSelected
                                ? "bg-emerald-600 text-white shadow-xs"
                                : "bg-muted text-muted-foreground hover:bg-muted/80 hover:text-foreground"
                            )}
                          >
                            {rec.patient} (Session #{rec.session})
                          </button>
                        )
                      })}
                    </div>

                    {selectedRecord ? (
                      <ClinicalRecordViewer record={selectedRecord} />
                    ) : (
                      <p className="py-6 text-center text-sm text-muted-foreground">
                        {t("psychologySection.selectPrompt")}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="financials" className="space-y-6">
          <FinancialSummaryPanel summary={data.financial_summary} />
        </TabsContent>

        <TabsContent value="audits" className="space-y-6">
          <div className="rounded-xl border bg-card p-6 shadow-xs">
            <h3 className="mb-2 text-lg font-semibold text-foreground">
              {t("auditsSection.title")}
            </h3>
            <p className="text-sm text-muted-foreground">
              {t("auditsSection.description")}
            </p>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}
