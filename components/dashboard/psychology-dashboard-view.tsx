/**
 * @file psychology-dashboard-view.tsx
 * @description Specialty-focused workspace for Psychologists and Neurodevelopment
 * specialists, centered on longitudinal psychology records, F.P.V. reports,
 * assigned patients, session activity, credentials shortcut, and personal financial ledger.
 */

"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import {
  ArrowUpRight,
  Award,
  ChevronDown,
  FilePlus2,
  Lock,
  Sparkles,
  UserPlus,
} from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { StatsGrid } from "@/components/dashboard/stats-grid"
import { PatientsListPanel } from "@/components/dashboard/patients-list-panel"
import { ProfileFinancialAnalytics } from "@/components/dashboard/profile-financial-analytics"
import { FinancialAnalyticsSkeleton } from "@/components/dashboard/specialist-dashboard-skeleton"
import { getProfileFinancialDataAction } from "@/app/actions/financial-profile"
import type { CrudScope } from "@/lib/auth/permissions"
import type { User } from "@/lib/types/user"
import type { DashboardData } from "@/lib/types/dashboard"
import type {
  LedgerBalanceItem,
  ProfileTransactionItem,
} from "@/lib/types/financial-analytics"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "../ui/collapsible"

interface PsychologyDashboardViewProps {
  data: DashboardData
  user: User
  psychologyScope?: CrudScope
  patientsScope?: CrudScope
  initialLedgers?: LedgerBalanceItem[]
  initialTransactions?: ProfileTransactionItem[]
}

type PsychologyTab = "records" | "patients" | "activity" | "financials"

const DEFAULT_READONLY_SCOPE: CrudScope = {
  canView: true,
  canCreate: false,
  canUpdate: false,
  canDelete: false,
  isReadOnlyAudit: true,
}

export function PsychologyDashboardView({
  data,
  user,
  psychologyScope = DEFAULT_READONLY_SCOPE,
  patientsScope = DEFAULT_READONLY_SCOPE,
  initialLedgers,
  initialTransactions,
}: PsychologyDashboardViewProps) {
  const t = useTranslations("Dashboard")

  const [activeTab, setActiveTab] = useState<PsychologyTab>("records")

  const psychologyRecords = useMemo(
    () =>
      data.recent_records.filter((rec) => {
        const spec = String(rec.specialty ?? "").toUpperCase()
        return (
          spec === "PSYCHOLOGY" ||
          spec === "NEURODEVELOPMENT" ||
          spec === "PSYCHIATRY" ||
          spec === "CLINICAL_REPORT"
        )
      }),
    [data.recent_records]
  )

  const psychologyPatients = useMemo(() => {
    const ownedOrRecordPatientIds = new Set<string>()
    for (const rec of psychologyRecords) {
      if (rec.patient_id) ownedOrRecordPatientIds.add(rec.patient_id)
    }
    for (const apt of data.upcoming_appointments ?? []) {
      if (apt.patient_id) ownedOrRecordPatientIds.add(apt.patient_id)
    }

    return data.patients.filter((pat) => {
      const spec = String(pat.specialty ?? "").toUpperCase()
      const matchesSpecialty =
        spec === "PSYCHOLOGY" ||
        spec === "NEURODEVELOPMENT" ||
        spec === "PSYCHIATRY"
      return matchesSpecialty || ownedOrRecordPatientIds.has(pat.id)
    })
  }, [data.patients, data.upcoming_appointments, psychologyRecords])

  const upcomingAppointments = data.upcoming_appointments ?? []

  const hasInitialFinancials = Boolean(initialLedgers && initialTransactions)
  const [ledgers, setLedgers] = useState<LedgerBalanceItem[]>(
    initialLedgers ?? []
  )
  const [transactions, setTransactions] = useState<ProfileTransactionItem[]>(
    initialTransactions ?? []
  )
  const [financialsLoaded, setFinancialsLoaded] =
    useState<boolean>(hasInitialFinancials)
  const [loadingFinancials, setLoadingFinancials] = useState<boolean>(false)

  useEffect(() => {
    if (activeTab !== "financials" || financialsLoaded) return
    let active = true

    async function loadFinancials() {
      setLoadingFinancials(true)
      try {
        const res = await getProfileFinancialDataAction({
          targetProfileId: user.id,
          scopeAll: false,
        })
        if (!active) return
        setLedgers(res.ledgers)
        setTransactions(res.transactions)
        setFinancialsLoaded(true)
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
  }, [activeTab, financialsLoaded, user.id])

  const displayName = user.full_name || user.name || t("defaultSpecialistName")

  const activePatientsCount = useMemo(
    () =>
      psychologyPatients.filter(
        (p) => String(p.status ?? "").toUpperCase() === "ACTIVE"
      ).length,
    [psychologyPatients]
  )

  const finalizedReportsCount = useMemo(
    () =>
      psychologyRecords.filter((r) => {
        const st = String(r.status ?? "").toUpperCase()
        return st === "FINALIZED" || st === "SIGNED" || st === "COMPLETED"
      }).length,
    [psychologyRecords]
  )

  const localizedKpis = useMemo(() => {
    const fin = data.financial_summary
    const currency = fin?.currency || "USD"
    const monthlyIncome = Number(fin?.monthly_income ?? 0)
    const pendingReceivables = Number(fin?.pending_receivables ?? 0)

    const currencyBuckets = (fin?.balances_by_currency ?? []).filter(
      (b) =>
        Number(b.monthly_pending_amount ?? 0) > 0 ||
        Number(b.monthly_paid_income ?? 0) > 0
    )

    const pendingBreakdown = currencyBuckets
      .filter((b) => Number(b.monthly_pending_amount ?? 0) > 0)
      .map((b) => ({
        label: b.currency,
        value: `${b.currency} ${Number(b.monthly_pending_amount ?? 0).toFixed(2)}`,
      }))

    const incomeValue = `${currency} ${monthlyIncome.toFixed(2)}`
    const pendingBadge =
      pendingReceivables > 0
        ? t("kpis.receivablesBadge", {
            amount: `${currency} ${pendingReceivables.toFixed(2)}`,
          })
        : t("kpis.scheduledBadge")

    return [
      {
        label: t("kpis.assignedPatients"),
        value: String(psychologyPatients.length),
        change: t("kpis.activePatientsBadge", { count: activePatientsCount }),
        tone: "info" as const,
      },
      {
        label: t("kpis.psychologyReports"),
        value: String(psychologyRecords.length),
        change: t("kpis.finalizedBadge", { count: finalizedReportsCount }),
        tone: "positive" as const,
      },
      {
        label: t("kpis.upcomingSessions"),
        value: String(upcomingAppointments.length),
        change: t("kpis.scheduledBadge"),
        tone: "neutral" as const,
      },
      {
        label: t("kpis.monthlyIncome"),
        value: incomeValue,
        change: pendingBadge,
        tone:
          pendingReceivables > 0 ? ("warning" as const) : ("positive" as const),
        breakdown: pendingBreakdown.length > 1 ? pendingBreakdown : undefined,
      },
    ]
  }, [
    data.financial_summary,
    psychologyPatients.length,
    activePatientsCount,
    psychologyRecords.length,
    finalizedReportsCount,
    upcomingAppointments.length,
    t,
  ])

  return (
    <div className="flex w-full flex-col gap-3.5 sm:gap-4">
      {/* Compact Psychology Specialty Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-teal-600/25 bg-teal-600/5 px-3.5 py-2 text-xs">
        <div className="flex min-w-0 items-center gap-2.5 text-foreground">
          <img
            src="/brand/vitalis-mark.svg"
            alt=""
            width={20}
            height={20}
            aria-hidden="true"
            className="h-5 w-5 shrink-0 rounded-md"
          />
          <span className="truncate font-medium">
            {t("welcomeSpecialist", { name: displayName })}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge
            variant="outline"
            className="border-teal-600/30 bg-teal-600/15 font-mono text-[10px] font-semibold text-teal-800 dark:text-teal-200"
          >
            {t("psychologySection.suiteBadge")}
          </Badge>
          <Badge variant="secondary" className="font-mono text-[10px]">
            {user.specialty || user.role}
          </Badge>
          {psychologyScope.isReadOnlyAudit && (
            <Badge
              variant="outline"
              className="gap-1 border-amber-500/30 bg-amber-500/10 text-[10px] text-amber-700 dark:text-amber-300"
            >
              <Lock className="h-3 w-3" aria-hidden />
              <span>{t("psychologySection.readOnlyScope")}</span>
            </Badge>
          )}
        </div>
      </div>

      {/* Compact Header + Scope-Gated Actions */}
      <div className="flex flex-col gap-3 rounded-2xl border bg-card px-4 py-3 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <img
            src="/icons/module-psychology.svg"
            alt=""
            width={40}
            height={40}
            aria-hidden="true"
            className="h-10 w-10 shrink-0"
          />
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold tracking-tight text-foreground sm:text-xl">
              {t("specialistTitle")}
            </h1>
            <p className="truncate text-xs text-muted-foreground">
              {t("psychologySection.reportsTitle")} · {displayName}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm" className="h-8 text-xs">
            <Link href={`/dashboard/users/${user.id}`}>
              <Award
                className="mr-1.5 h-3.5 w-3.5 text-teal-700 dark:text-teal-300"
                aria-hidden
              />
              <span>{t("psychologySection.credentialsCta")}</span>
            </Link>
          </Button>

          {patientsScope.canCreate && (
            <Button asChild variant="outline" size="sm" className="h-8 text-xs">
              <Link href="/dashboard/patients/new?specialty=PSYCHOLOGY">
                <UserPlus className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                <span>{t("psychologySection.newPatientCta")}</span>
              </Link>
            </Button>
          )}

          {psychologyScope.canCreate && psychologyPatients[0] && (
            <Button
              asChild
              size="sm"
              className="h-8 bg-teal-700 text-xs text-white hover:bg-teal-800"
            >
              <Link
                href={`/dashboard/patients/${psychologyPatients[0].id}/psychology`}
              >
                <FilePlus2 className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                <span>{t("psychologySection.openWorkspaceCta")}</span>
              </Link>
            </Button>
          )}
        </div>
      </div>

      {/* KPI Summary */}
      <StatsGrid kpis={localizedKpis} />

      <Tabs
        value={activeTab}
        onValueChange={(val) => setActiveTab(val as PsychologyTab)}
        className="w-full space-y-3.5"
      >
        {/* Distinct, Calm Tab Palette */}
        <TabsList className="h-auto w-full justify-start gap-1.5 overflow-x-auto rounded-xl border bg-muted/40 p-1 sm:w-fit">
          <TabsTrigger
            value="records"
            className="group shrink-0 gap-2 rounded-lg border border-transparent px-3 py-1.5 text-xs font-medium transition-colors data-[state=active]:border-teal-600/35 data-[state=active]:bg-teal-600/12 data-[state=active]:text-teal-700 data-[state=active]:shadow-none dark:data-[state=active]:text-teal-300"
          >
            <img
              src="/icons/module-psychology.svg"
              alt=""
              width={18}
              height={18}
              aria-hidden="true"
              className="h-4.5 w-4.5 shrink-0"
            />
            <span>{t("tabs.psychology")}</span>
            <span className="rounded-full bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground group-data-[state=active]:bg-teal-600/15 group-data-[state=active]:text-teal-800 dark:group-data-[state=active]:text-teal-200">
              {psychologyRecords.length}
            </span>
          </TabsTrigger>

          <TabsTrigger
            value="patients"
            className="group shrink-0 gap-2 rounded-lg border border-transparent px-3 py-1.5 text-xs font-medium transition-colors data-[state=active]:border-indigo-500/35 data-[state=active]:bg-indigo-500/12 data-[state=active]:text-indigo-700 data-[state=active]:shadow-none dark:data-[state=active]:text-indigo-300"
          >
            <img
              src="/icons/module-patients.svg"
              alt=""
              width={18}
              height={18}
              aria-hidden="true"
              className="h-4.5 w-4.5 shrink-0"
            />
            <span>{t("tabs.myPatients")}</span>
            <span className="rounded-full bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground group-data-[state=active]:bg-indigo-500/15 group-data-[state=active]:text-indigo-800 dark:group-data-[state=active]:text-indigo-200">
              {psychologyPatients.length}
            </span>
          </TabsTrigger>

          <TabsTrigger
            value="activity"
            className="group shrink-0 gap-2 rounded-lg border border-transparent px-3 py-1.5 text-xs font-medium transition-colors data-[state=active]:border-amber-600/35 data-[state=active]:bg-amber-500/12 data-[state=active]:text-amber-800 data-[state=active]:shadow-none dark:data-[state=active]:text-amber-300"
          >
            <img
              src="/icons/module-activity.svg"
              alt=""
              width={18}
              height={18}
              aria-hidden="true"
              className="h-4.5 w-4.5 shrink-0"
            />
            <span>{t("tabs.recentActivity")}</span>
            <span className="rounded-full bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground group-data-[state=active]:bg-amber-500/15 group-data-[state=active]:text-amber-800 dark:group-data-[state=active]:text-amber-200">
              {upcomingAppointments.length + psychologyRecords.length}
            </span>
          </TabsTrigger>

          <TabsTrigger
            value="financials"
            className="shrink-0 gap-2 rounded-lg border border-transparent px-3 py-1.5 text-xs font-medium transition-colors data-[state=active]:border-emerald-600/35 data-[state=active]:bg-emerald-500/12 data-[state=active]:text-emerald-700 data-[state=active]:shadow-none dark:data-[state=active]:text-emerald-300"
          >
            <img
              src="/icons/module-ledger.svg"
              alt=""
              width={18}
              height={18}
              aria-hidden="true"
              className="h-4.5 w-4.5 shrink-0"
            />
            <span>{t("tabs.earningsAndLedger")}</span>
          </TabsTrigger>
        </TabsList>

        {/* --- TAB 1: PSYCHOLOGY RECORDS & F.P.V. REPORTS (SINGLE COLUMN) --- */}
        <TabsContent value="records" className="mt-0 space-y-3.5">
          <Collapsible className="rounded-2xl border border-indigo-500/20 bg-card px-3.5 py-2.5 shadow-2xs data-open:bg-muted/20">
            <div className="flex items-center justify-between gap-2">
              <CollapsibleTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="group h-8 justify-between gap-2.5 px-2 text-xs font-bold tracking-wide text-indigo-800 uppercase hover:bg-indigo-500/10 dark:text-indigo-300"
                >
                  <span>
                    {t("psychologySection.patientsTitle")} (
                    {psychologyPatients.length})
                  </span>
                  <ChevronDown
                    className="h-3.5 w-3.5 transition-transform duration-200 group-data-[state=open]:rotate-180"
                    aria-hidden
                  />
                </Button>
              </CollapsibleTrigger>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setActiveTab("patients")}
                className="h-7 px-2 text-[11px] text-muted-foreground hover:text-foreground"
              >
                {t("tabs.myPatients")}
                <ArrowUpRight className="ml-1 h-3 w-3" aria-hidden />
              </Button>
            </div>

            <CollapsibleContent className="pt-2.5">
              <PatientsListPanel
                patients={psychologyPatients}
                title={t("psychologySection.patientsTitle")}
              />
            </CollapsibleContent>
          </Collapsible>

          <div className="space-y-3 rounded-2xl border border-teal-600/20 bg-card p-4 shadow-2xs">
            <div className="flex items-center justify-between border-b pb-2.5">
              <div className="flex items-center gap-2.5">
                <img
                  src="/icons/module-psychology.svg"
                  alt=""
                  width={28}
                  height={28}
                  aria-hidden="true"
                  className="h-7 w-7 shrink-0"
                />
                <div>
                  <h3 className="text-sm font-bold text-teal-800 sm:text-base dark:text-teal-300">
                    {t("psychologySection.reportsTitle")}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {t("psychologySection.patientsSubtitle")}
                  </p>
                </div>
              </div>
              <Badge
                variant="outline"
                className="border-teal-600/30 font-mono text-[11px] text-teal-700 dark:text-teal-300"
              >
                {psychologyRecords.length}
              </Badge>
            </div>

            {psychologyRecords.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                {t("psychologySection.emptyRecords")}
              </p>
            ) : (
              <ul className="max-h-[62vh] divide-y divide-border/70 overflow-y-auto pr-1 text-xs">
                {psychologyRecords.map((rec) => (
                  <li
                    key={rec.id}
                    className="flex flex-wrap items-center justify-between gap-2.5 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="truncate font-semibold text-foreground">
                        {rec.patient}{" "}
                        <span className="font-mono text-[11px] font-normal text-muted-foreground">
                          ·{" "}
                          {t("psychologySection.sessionLabel", {
                            session: rec.session,
                          })}
                        </span>
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {rec.diagnosis || rec.status}
                      </p>
                    </div>
                    {rec.patient_id && (
                      <div className="flex shrink-0 items-center gap-1.5">
                        <Link
                          href={`/dashboard/patients/${rec.patient_id}/psychology`}
                          className="inline-flex items-center gap-1 rounded-lg border border-teal-600/30 bg-teal-600/10 px-2.5 py-1 text-[11px] font-medium text-teal-800 transition-colors hover:bg-teal-600/20 dark:text-teal-200"
                        >
                          <span>
                            {psychologyScope.canUpdate
                              ? t("psychologySection.editRecordAction")
                              : t("psychologySection.inspectRecordAction")}
                          </span>
                          <ArrowUpRight className="h-3 w-3" aria-hidden />
                        </Link>
                        <Link
                          href={`/dashboard/patients/${rec.patient_id}`}
                          className="inline-flex items-center gap-1 rounded-lg border bg-background px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
                        >
                          <span>
                            {t("psychologySection.patientFileAction")}
                          </span>
                          <ArrowUpRight className="h-3 w-3" aria-hidden />
                        </Link>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </TabsContent>

        {/* --- TAB 2: MY PATIENTS --- */}
        <TabsContent value="patients" className="mt-0">
          <div className="rounded-2xl border border-indigo-500/20 bg-card p-1 shadow-2xs">
            <PatientsListPanel
              patients={psychologyPatients}
              title={t("myAssignedPatients")}
            />
          </div>
        </TabsContent>

        {/* --- TAB 3: SESSION & CLINICAL ACTIVITY --- */}
        <TabsContent value="activity" className="mt-0">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
            {/* Upcoming Appointments */}
            <div className="space-y-3 rounded-2xl border border-amber-600/20 bg-card p-4 shadow-2xs lg:col-span-7">
              <div className="flex items-center justify-between border-b pb-2.5">
                <h3 className="flex items-center gap-2.5 text-sm font-bold text-amber-800 sm:text-base dark:text-amber-300">
                  <img
                    src="/icons/module-appointments.svg"
                    alt=""
                    width={28}
                    height={28}
                    aria-hidden="true"
                    className="h-7 w-7 shrink-0"
                  />
                  <span>{t("activityTab.title")}</span>
                </h3>
                <Badge
                  variant="outline"
                  className="border-amber-600/30 font-mono text-[11px] text-amber-800 dark:text-amber-300"
                >
                  {upcomingAppointments.length}
                </Badge>
              </div>

              {upcomingAppointments.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  {t("activityTab.empty")}
                </p>
              ) : (
                <ul className="max-h-[58vh] divide-y divide-border/70 overflow-y-auto pr-1 text-xs">
                  {upcomingAppointments.map((apt) => (
                    <li
                      key={apt.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-foreground">
                          {apt.patient} · {apt.service_type}
                        </p>
                        <p className="text-[11px] text-muted-foreground tabular-nums">
                          {new Date(apt.scheduled_at).toLocaleString()} ·{" "}
                          {apt.status}
                        </p>
                      </div>
                      <Link
                        href={`/dashboard/patients/${apt.patient_id}/psychology`}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-600/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-800 transition-colors hover:bg-amber-500/20 dark:text-amber-200"
                      >
                        <span>{t("psychologySection.openSessionAction")}</span>
                        <ArrowUpRight className="h-3 w-3" aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Recent Clinical Sessions Feed */}
            <div className="space-y-3 rounded-2xl border border-amber-600/20 bg-card p-4 shadow-2xs lg:col-span-5">
              <div className="flex items-center justify-between border-b pb-2.5">
                <h3 className="flex items-center gap-2.5 text-sm font-bold text-foreground">
                  <img
                    src="/icons/module-records.svg"
                    alt=""
                    width={28}
                    height={28}
                    aria-hidden="true"
                    className="h-7 w-7 shrink-0"
                  />
                  <span>{t("psychologySection.reportsTitle")}</span>
                </h3>
                <Badge variant="secondary" className="font-mono text-[11px]">
                  {psychologyRecords.length}
                </Badge>
              </div>

              {psychologyRecords.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  {t("psychologySection.emptyRecords")}
                </p>
              ) : (
                <ul className="max-h-[58vh] divide-y divide-border/70 overflow-y-auto pr-1 text-xs">
                  {psychologyRecords.map((rec) => (
                    <li
                      key={rec.id}
                      className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-foreground">
                          {rec.patient}
                        </p>
                        <p className="truncate text-[11px] text-muted-foreground">
                          {t("psychologySection.sessionLabel", {
                            session: rec.session,
                          })}{" "}
                          · {rec.diagnosis || rec.status}
                        </p>
                      </div>
                      {rec.patient_id && (
                        <Link
                          href={`/dashboard/patients/${rec.patient_id}/psychology`}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border bg-background px-2 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
                        >
                          <span>
                            {t("psychologySection.inspectRecordAction")}
                          </span>
                          <ArrowUpRight className="h-3 w-3" aria-hidden />
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </TabsContent>

        {/* --- TAB 4: EARNINGS & LEDGER --- */}
        <TabsContent value="financials" className="mt-0">
          {loadingFinancials ? (
            <div
              aria-label={t("financialSection.loading")}
              className="space-y-3"
            >
              <FinancialAnalyticsSkeleton />
            </div>
          ) : (
            <div className="rounded-2xl border border-emerald-600/20 bg-card p-1 shadow-2xs">
              <ProfileFinancialAnalytics
                ledgers={ledgers}
                transactions={transactions}
                title={t("financialSection.title")}
                subtitle={t("financialSection.subtitle")}
              />
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Subtle footer badge */}
      <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <Sparkles className="h-3.5 w-3.5 text-teal-600" aria-hidden />
        <span>{t("psychologySection.scopedFooter")}</span>
      </div>
    </div>
  )
}
