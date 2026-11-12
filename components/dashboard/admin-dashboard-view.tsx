"use client"

import { useState } from "react"
import { useTranslations } from "next-intl"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { StatsGrid } from "@/components/dashboard/stats-grid"
import { FinancialSummaryPanel } from "@/components/dashboard/financial-summary-panel"
import { RecentClinicalRecords } from "@/components/dashboard/recent-clinical-records"
import { PatientsListPanel } from "@/components/dashboard/patients-list-panel"
import { QuickActions } from "@/components/dashboard/quick-actions"
import { ClinicalRecordViewer } from "@/components/dashboard/clinical-record-viewer"
import type { User } from "@/lib/types/user"
import type { DashboardData, ClinicalRecordItem } from "@/lib/types/dashboard"

interface AdminDashboardViewProps {
  data: DashboardData
  user: User
}

export function AdminDashboardView({ data, user }: AdminDashboardViewProps) {
  const t = useTranslations("Dashboard")

  const psychologyRecords = data.recent_records.filter(
    (r) => r.specialty === "PSYCHOLOGY"
  )

  const [selectedRecord, setSelectedRecord] =
    useState<ClinicalRecordItem | null>(
      psychologyRecords[0] || data.recent_records[0] || null
    )

  const psychologyPatients = data.patients.filter(
    (p) => p.specialty === "PSYCHOLOGY"
  )

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {t("adminTitle")}
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {t("adminSubtitle")} ({user.name})
          </p>
        </div>
        <QuickActions />
      </div>

      <Tabs defaultValue="overview" className="space-y-6">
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
              title="All Institution Patients"
            />
            <RecentClinicalRecords records={data.recent_records} />
          </div>
        </TabsContent>

        <TabsContent value="psychology" className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-1">
              <div className="rounded-xl border bg-card p-5 shadow-sm">
                <h3 className="mb-2 text-base font-semibold">
                  Psychology Patients
                </h3>
                <p className="mb-4 text-xs text-muted-foreground">
                  Complete registry of psychology patients.
                </p>
                <PatientsListPanel patients={psychologyPatients} title="" />
              </div>
            </div>

            <div className="space-y-6 lg:col-span-2">
              <div className="space-y-4 rounded-xl border bg-card p-5 shadow-sm">
                <h3 className="text-base font-semibold">
                  Psychological Reports & Clinical Evaluations
                </h3>
                {psychologyRecords.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    No psychology clinical records found in this view.
                  </p>
                ) : (
                  <div className="space-y-4">
                    <div className="flex flex-wrap gap-2 border-b pb-3">
                      {psychologyRecords.map((rec) => (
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
                        Select a clinical record to inspect the structured
                        report.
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
          <div className="rounded-xl border bg-card p-6 shadow-sm">
            <h3 className="mb-2 text-lg font-semibold">System Audit Logs</h3>
            <p className="text-sm text-muted-foreground">
              Immutable event tracking across institutional sessions and
              security policies.
            </p>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}
