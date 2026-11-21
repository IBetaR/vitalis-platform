"use client"

/**
 * @file specialist-dashboard-view.tsx
 * @description Specialist clinical workspace view for Vitalis Platform,
 * providing assigned patient overview, clinical record inspection, personal financial
 * ledger/earnings analytics, and quick actions.
 */

import { Suspense, useEffect, useMemo, useState } from "react"
import { useTranslations } from "next-intl"
import { Sparkles } from "lucide-react"
import { StatsGrid } from "@/components/dashboard/stats-grid"
import { RecentClinicalRecords } from "@/components/dashboard/recent-clinical-records"
import { PatientsListPanel } from "@/components/dashboard/patients-list-panel"
import { QuickActions } from "@/components/dashboard/quick-actions"
import { ClinicalRecordViewer } from "@/components/dashboard/clinical-record-viewer"
import { ProfileFinancialAnalytics } from "@/components/dashboard/profile-financial-analytics"
import { FinancialAnalyticsSkeleton } from "@/components/dashboard/specialist-dashboard-skeleton"
import { getProfileFinancialDataAction } from "@/app/actions/financial-profile"
import { cn } from "@/lib/utils"
import type { User } from "@/lib/types/user"
import type { DashboardData, ClinicalRecordItem } from "@/lib/types/dashboard"
import type {
  LedgerBalanceItem,
  ProfileTransactionItem,
} from "@/lib/types/financial-analytics"

interface SpecialistDashboardViewProps {
  data: DashboardData
  user: User
  initialLedgers?: LedgerBalanceItem[]
  initialTransactions?: ProfileTransactionItem[]
}

export function SpecialistDashboardView({
  data,
  user,
  initialLedgers,
  initialTransactions,
}: SpecialistDashboardViewProps) {
  const t = useTranslations("Dashboard")

  const specialistRecords = data.recent_records
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(
    specialistRecords[0]?.id ?? null
  )

  const selectedRecord: ClinicalRecordItem | null = useMemo(() => {
    if (specialistRecords.length === 0) return null
    return (
      specialistRecords.find((r) => r.id === selectedRecordId) ??
      specialistRecords[0]
    )
  }, [specialistRecords, selectedRecordId])

  const hasInitialFinancials = Boolean(initialLedgers && initialTransactions)

  const [ledgers, setLedgers] = useState<LedgerBalanceItem[]>(
    initialLedgers ?? []
  )
  const [transactions, setTransactions] = useState<ProfileTransactionItem[]>(
    initialTransactions ?? []
  )
  const [loadingFinancials, setLoadingFinancials] =
    useState<boolean>(!hasInitialFinancials)

  useEffect(() => {
    if (hasInitialFinancials) return
    let active = true

    async function loadSpecialistFinancials() {
      setLoadingFinancials(true)
      try {
        const res = await getProfileFinancialDataAction({
          targetProfileId: user.id,
          scopeAll: false,
        })
        if (!active) return
        setLedgers(res.ledgers)
        setTransactions(res.transactions)
      } catch {
        if (!active) return
        setLedgers([])
        setTransactions([])
      } finally {
        if (active) setLoadingFinancials(false)
      }
    }

    loadSpecialistFinancials()
    return () => {
      active = false
    }
  }, [hasInitialFinancials, user.id])

  const displayName = user.full_name || user.name || t("defaultSpecialistName")

  return (
    <div className="flex flex-col gap-6">
      {/* Compact Welcome Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-4 py-2.5 text-xs sm:text-sm">
        <div className="flex items-center gap-2 text-foreground">
          <Sparkles
            className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
            aria-hidden
          />
          <span>{t("welcomeSpecialist", { name: displayName })}</span>
        </div>
        <span className="rounded-md bg-background/80 px-2 py-0.5 font-mono text-[11px] font-medium text-muted-foreground ring-1 ring-border">
          {user.specialty || user.role}
        </span>
      </div>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {t("specialistTitle")}
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {t("specialistSubtitle", { name: displayName })}
          </p>
        </div>
        <QuickActions />
      </div>

      <StatsGrid kpis={data.kpis} />

      {/* Own Financial Ledger, Period Earnings & Payment Audit */}
      <Suspense fallback={<FinancialAnalyticsSkeleton />}>
        {loadingFinancials ? (
          <div aria-label={t("financialSection.loading")} className="space-y-3">
            <FinancialAnalyticsSkeleton />
          </div>
        ) : (
          <ProfileFinancialAnalytics
            ledgers={ledgers}
            transactions={transactions}
            title={t("financialSection.title")}
            subtitle={t("financialSection.subtitle")}
          />
        )}
      </Suspense>

      <div className="grid gap-6 lg:grid-cols-2">
        <PatientsListPanel
          patients={data.patients}
          title={t("myAssignedPatients")}
        />
        <RecentClinicalRecords records={data.recent_records} />
      </div>

      {/* Clinical Record Detailed Inspector */}
      <div className="space-y-4 rounded-xl border bg-card p-6 shadow-xs">
        <div>
          <h3 className="text-base font-semibold text-foreground">
            {t("recordInspector.title")}
          </h3>
          <p className="text-xs text-muted-foreground">
            {t("recordInspector.subtitle")}
          </p>
        </div>

        {specialistRecords.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {t("recordInspector.empty")}
          </p>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2 border-b pb-3">
              {specialistRecords.map((rec) => {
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
                    {t("sessionBadge", {
                      patient: rec.patient,
                      session: rec.session,
                    })}
                  </button>
                )
              })}
            </div>

            {selectedRecord ? (
              <ClinicalRecordViewer record={selectedRecord} />
            ) : (
              <p className="py-6 text-center text-sm text-muted-foreground">
                {t("recordInspector.selectPrompt")}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
