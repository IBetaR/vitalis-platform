// app/(dashboard)/dashboard/page.tsx
import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { StatsGrid } from "@/components/dashboard/stats-grid"
import { RecentClinicalRecords } from "@/components/dashboard/recent-clinical-records"
import { ClinicalAlerts } from "@/components/dashboard/clinical-alerts"
import { QuickActions } from "@/components/dashboard/quick-actions"
import { SpecialtySnapshot } from "@/components/dashboard/specialty-snapshot"
import { PracticeHealth } from "@/components/dashboard/practice-health"
import { PatientsOverview } from "@/components/dashboard/patients-overview"
import { ClinicalIntakePanel } from "@/components/dashboard/clinical-intake-panel"
import { FinancialSummaryPanel } from "@/components/dashboard/financial-summary-panel"
import { PractitionerHoursPanel } from "@/components/dashboard/practitioner-hours-panel"
import { getDashboardData } from "@/lib/api/dashboard"
import { FinancialSummaryCard } from "@/components/dashboard/financial-summary-card"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Dashboard")
  return {
    title: t("title"),
    description: t("subtitle"),
  }
}

export default async function DashboardPage() {
  const t = await getTranslations("Dashboard")
  const data = await getDashboardData()

  return (
    <div className="flex flex-col gap-6 pb-10 md:gap-8">
      {/* 1. Header & Quick Clinical Actions */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t("title")}</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {t("subtitle")}
          </p>
        </div>
        <QuickActions />
      </div>

      {/* 2. Macro Financial Liquidity & Practice KPIs */}
      <div className="flex flex-col gap-6">
        <FinancialSummaryPanel summary={data.financial_summary} />
        <StatsGrid kpis={data.kpis} />
      </div>

      {/* 3. Clinical Intake & Workforce Productivity */}
      <div className="grid gap-6 lg:grid-cols-2">
        <ClinicalIntakePanel
          summary={data.inspection_summary}
          items={data.recent_inspections}
        />
        <PractitionerHoursPanel />
      </div>

      {/* 4. Critical Attention Needed (Practice Health & Alerts) */}
      <div className="grid gap-6 lg:grid-cols-2">
        <PracticeHealth items={data.fleet_health} />
        <ClinicalAlerts items={data.low_stock_items} />
      </div>

      {/* 5. Primary Clinical Records Execution Stream */}
      <RecentClinicalRecords workOrders={data.recent_work_orders} />

      {/* 6. Strategic Specialty Distribution & Asset Overview */}
      <div className="grid gap-6 lg:grid-cols-3">
        <SpecialtySnapshot warehouses={data.warehouse_snapshot} />
        <PatientsOverview clients={data.clients_overview} />
        <FinancialSummaryCard summary={data.financial_summary} />
      </div>
    </div>
  )
}