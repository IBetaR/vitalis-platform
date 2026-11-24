"use client"

/**
 * @file admin-dashboard-view.tsx
 * @description Executive and administrative dashboard view for Vitalis Platform,
 * providing institutional overview, specialty summary previews, financials, and audit visibility.
 */

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import {
  ArrowUpRight,
  CalendarClock,
  Sparkles,
  Stethoscope,
} from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { StatsGrid } from "@/components/dashboard/stats-grid"
import { FinancialSummaryPanel } from "@/components/dashboard/financial-summary-panel"
import { ProfileFinancialAnalytics } from "@/components/dashboard/profile-financial-analytics"
import { RecentClinicalRecords } from "@/components/dashboard/recent-clinical-records"
import { PatientsListPanel } from "@/components/dashboard/patients-list-panel"
import { QuickActions } from "@/components/dashboard/quick-actions"
import { ClinicalRecordSummaryCard } from "@/components/dashboard/clinical-record-summary-card"
import { getProfileFinancialDataAction } from "@/app/actions/financial-profile"
import { cn } from "@/lib/utils"
import type { User } from "@/lib/types/user"
import type {
  DashboardClinicalRecordSummary,
  DashboardData,
} from "@/lib/types/dashboard"
import type {
  LedgerBalanceItem,
  ProfileTransactionItem,
} from "@/lib/types/financial-analytics"

interface AdminDashboardViewProps {
  data: DashboardData
  user: User
  isDentalUser?: boolean
  initialLedgers?: LedgerBalanceItem[]
  initialTransactions?: ProfileTransactionItem[]
}

export function AdminDashboardView({
  data,
  user,
  isDentalUser = false,
  initialLedgers,
  initialTransactions,
}: AdminDashboardViewProps) {
  const t = useTranslations("Dashboard")

  const normalizedRole = String(user.role ?? "")
    .trim()
    .toUpperCase()

  const canViewGlobalFinancials =
    normalizedRole === "SYSTEM_ADMIN" ||
    normalizedRole === "CLINICAL_DIRECTOR" ||
    normalizedRole === "FINANCE_ADMIN" ||
    normalizedRole === "AUDITOR" ||
    Boolean(user.is_department_head)

  const psychologyRecords = useMemo(
    () =>
      data.recent_records.filter(
        (r) => String(r.specialty ?? "").toUpperCase() === "PSYCHOLOGY"
      ),
    [data.recent_records]
  )

  const psychologyPatients = useMemo(
    () =>
      data.patients.filter(
        (p) => String(p.specialty ?? "").toUpperCase() === "PSYCHOLOGY"
      ),
    [data.patients]
  )

  const dentalRecords = data.dental_records ?? []
  const upcomingAppointments = data.upcoming_appointments ?? []

  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(
    psychologyRecords[0]?.id ?? data.recent_records[0]?.id ?? null
  )

  const selectedRecord: DashboardClinicalRecordSummary | null = useMemo(() => {
    if (psychologyRecords.length === 0) return null
    return (
      psychologyRecords.find((r) => r.id === selectedRecordId) ??
      psychologyRecords[0]
    )
  }, [psychologyRecords, selectedRecordId])

  // Profile vs Institutional financial scope
  const [financialScope, setFinancialScope] = useState<"personal" | "global">(
    "personal"
  )
  const effectiveScope: "personal" | "global" =
    canViewGlobalFinancials && financialScope === "global"
      ? "global"
      : "personal"

  const [ledgers, setLedgers] = useState<LedgerBalanceItem[]>(
    initialLedgers ?? []
  )
  const [transactions, setTransactions] = useState<ProfileTransactionItem[]>(
    initialTransactions ?? []
  )
  const [loadingFinancials, setLoadingFinancials] = useState<boolean>(
    !initialLedgers || !initialTransactions
  )

  useEffect(() => {
    let active = true

    async function loadFinancials() {
      setLoadingFinancials(true)
      try {
        const res = await getProfileFinancialDataAction({
          targetProfileId: effectiveScope === "personal" ? user.id : undefined,
          scopeAll: effectiveScope === "global",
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

    loadFinancials()
    return () => {
      active = false
    }
  }, [effectiveScope, user.id])

  const defaultTab = normalizedRole === "AUDITOR" ? "audits" : "overview"
  const displayName = user.full_name || user.name || "Specialist"

  return (
    <div className="flex flex-col gap-6">
      {/* Compact Welcome Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-4 py-2.5 text-xs sm:text-sm">
        <div className="flex items-center gap-2 text-foreground">
          <Sparkles
            className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
            aria-hidden
          />
          <span>{t("welcomeAdmin", { name: displayName })}</span>
        </div>
        <div className="flex items-center gap-2">
          {isDentalUser && (
            <span className="rounded-md bg-teal-500/10 px-2 py-0.5 font-mono text-[11px] font-medium text-teal-700 ring-1 ring-teal-500/20 dark:text-teal-300">
              DENTAL_SUITE
            </span>
          )}
          <span className="rounded-md bg-background/80 px-2 py-0.5 font-mono text-[11px] font-medium text-muted-foreground ring-1 ring-border">
            {user.role}
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {t("adminTitle")}
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {t("adminSubtitle")}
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

          {(dentalRecords.length > 0 || upcomingAppointments.length > 0) && (
            <div className="grid gap-6 lg:grid-cols-2">
              {dentalRecords.length > 0 && (
                <div className="space-y-3 rounded-xl border bg-card p-5 shadow-xs">
                  <div className="flex items-center justify-between">
                    <h3 className="flex items-center gap-2 text-base font-semibold text-foreground">
                      <Stethoscope className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                      Active Dental Charts
                    </h3>
                    <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                      {dentalRecords.length}
                    </span>
                  </div>
                  <ul className="divide-y divide-border text-xs">
                    {dentalRecords.slice(0, 5).map((dr) => (
                      <li
                        key={dr.id}
                        className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium text-foreground">
                            {dr.patient} ·{" "}
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {dr.record_code}
                            </span>
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {dr.specialty} · {dr.status}
                          </p>
                        </div>
                        <Link
                          href={`/dashboard/patients/${dr.patient_id}`}
                          className="inline-flex shrink-0 items-center gap-1 rounded-md border bg-background px-2 py-1 text-[11px] font-medium text-foreground hover:bg-muted"
                        >
                          <span>Open</span>
                          <ArrowUpRight className="h-3 w-3" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {upcomingAppointments.length > 0 && (
                <div className="space-y-3 rounded-xl border bg-card p-5 shadow-xs">
                  <div className="flex items-center justify-between">
                    <h3 className="flex items-center gap-2 text-base font-semibold text-foreground">
                      <CalendarClock className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                      Upcoming Appointments
                    </h3>
                    <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                      {upcomingAppointments.length}
                    </span>
                  </div>
                  <ul className="divide-y divide-border text-xs">
                    {upcomingAppointments.slice(0, 5).map((apt) => (
                      <li
                        key={apt.id}
                        className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium text-foreground">
                            {apt.patient} · {apt.service_type}
                          </p>
                          <p className="text-[11px] text-muted-foreground tabular-nums">
                            {new Date(apt.scheduled_at).toLocaleString()} ·{" "}
                            {apt.status}
                          </p>
                        </div>
                        <Link
                          href={`/dashboard/patients/${apt.patient_id}`}
                          className="inline-flex shrink-0 items-center gap-1 rounded-md border bg-background px-2 py-1 text-[11px] font-medium text-foreground hover:bg-muted"
                        >
                          <span>Patient</span>
                          <ArrowUpRight className="h-3 w-3" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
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
                      <ClinicalRecordSummaryCard record={selectedRecord} />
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

          {/* Scope Toggle: Own Profile Ledger vs. Institutional All-Profiles View */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 shadow-xs">
            <div className="text-xs text-muted-foreground">
              Viewing:{" "}
              <strong className="font-semibold text-foreground">
                {effectiveScope === "personal"
                  ? `${displayName} (My Ledger & Earnings)`
                  : "All Institution Ledgers & Transactions"}
              </strong>
            </div>
            <div className="inline-flex rounded-lg border bg-muted/50 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setFinancialScope("personal")}
                className={cn(
                  "rounded-md px-3 py-1 font-medium transition-colors",
                  effectiveScope === "personal"
                    ? "bg-emerald-600 text-white shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                My Ledger
              </button>
              {canViewGlobalFinancials && (
                <button
                  type="button"
                  onClick={() => setFinancialScope("global")}
                  className={cn(
                    "rounded-md px-3 py-1 font-medium transition-colors",
                    effectiveScope === "global"
                      ? "bg-emerald-600 text-white shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Institution All
                </button>
              )}
            </div>
          </div>

          {loadingFinancials ? (
            <div className="rounded-xl border bg-card p-6 text-center text-xs text-muted-foreground">
              Loading financial ledger and period analytics...
            </div>
          ) : (
            <ProfileFinancialAnalytics
              ledgers={ledgers}
              transactions={transactions}
              title={
                effectiveScope === "personal"
                  ? `My Financial Ledger & Earnings (${displayName})`
                  : "Institutional Financial Ledger & Payment Audit"
              }
            />
          )}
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
