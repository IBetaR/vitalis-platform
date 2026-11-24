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
  Activity,
  ArrowUpRight,
  Award,
  Brain,
  CalendarClock,
  FilePlus2,
  FileSpreadsheet,
  Lock,
  Sparkles,
  UserPlus,
  Users,
  Wallet,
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

  return (
    <div className="flex flex-col gap-6">
      {/* Psychology Specialty Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal-500/25 bg-teal-500/5 px-4 py-2.5 text-xs sm:text-sm">
        <div className="flex items-center gap-2 text-foreground">
          <Brain
            className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-300"
            aria-hidden
          />
          <span>{t("welcomeSpecialist", { name: displayName })}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant="outline"
            className="border-teal-500/30 bg-teal-500/15 font-mono text-[11px] font-semibold text-teal-800 dark:text-teal-200"
          >
            {t("psychologySection.suiteBadge")}
          </Badge>
          <Badge variant="secondary" className="font-mono text-[11px]">
            {user.specialty || user.role}
          </Badge>
          {psychologyScope.isReadOnlyAudit && (
            <Badge
              variant="outline"
              className="gap-1 border-amber-500/30 bg-amber-500/10 text-[11px] text-amber-700 dark:text-amber-300"
            >
              <Lock className="h-3 w-3" aria-hidden />
              <span>{t("psychologySection.readOnlyScope")}</span>
            </Badge>
          )}
        </div>
      </div>

      {/* Header + Scope-Gated Actions */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-foreground">
            <span>{t("specialistTitle")}</span>
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {t("psychologySection.reportsTitle")} · {displayName}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={`/dashboard/users/${user.id}`}>
              <Award
                className="mr-1.5 h-4 w-4 text-teal-700 dark:text-teal-300"
                aria-hidden
              />
              <span>{t("psychologySection.credentialsCta")}</span>
            </Link>
          </Button>

          {patientsScope.canCreate && (
            <Button asChild variant="outline" size="sm">
              <Link href="/dashboard/patients/new?specialty=PSYCHOLOGY">
                <UserPlus className="mr-1.5 h-4 w-4" aria-hidden />
                <span>{t("psychologySection.newPatientCta")}</span>
              </Link>
            </Button>
          )}

          {psychologyScope.canCreate && psychologyPatients[0] && (
            <Button asChild size="sm">
              <Link
                href={`/dashboard/patients/${psychologyPatients[0].id}/psychology`}
              >
                <FilePlus2 className="mr-1.5 h-4 w-4" aria-hidden />
                <span>{t("psychologySection.openWorkspaceCta")}</span>
              </Link>
            </Button>
          )}
        </div>
      </div>

      {/* KPI Summary */}
      <StatsGrid kpis={data.kpis} />

      <Tabs
        value={activeTab}
        onValueChange={(val) => setActiveTab(val as PsychologyTab)}
        className="space-y-6"
      >
        <div className="overflow-x-auto pb-1">
          <TabsList className="inline-flex w-max min-w-full sm:w-auto sm:min-w-0">
            <TabsTrigger value="records" className="shrink-0 gap-2 px-4">
              <FileSpreadsheet className="h-4 w-4" aria-hidden />
              <span>{t("tabs.psychology")}</span>
              <span className="rounded-full bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                {psychologyRecords.length}
              </span>
            </TabsTrigger>

            <TabsTrigger value="patients" className="shrink-0 gap-2 px-4">
              <Users className="h-4 w-4" aria-hidden />
              <span>{t("tabs.myPatients")}</span>
              <span className="rounded-full bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                {psychologyPatients.length}
              </span>
            </TabsTrigger>

            <TabsTrigger value="activity" className="shrink-0 gap-2 px-4">
              <Activity className="h-4 w-4" aria-hidden />
              <span>{t("tabs.recentActivity")}</span>
              <span className="rounded-full bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                {upcomingAppointments.length + psychologyRecords.length}
              </span>
            </TabsTrigger>

            <TabsTrigger value="financials" className="shrink-0 gap-2 px-4">
              <Wallet className="h-4 w-4" aria-hidden />
              <span>{t("tabs.earningsAndLedger")}</span>
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="records" className="mt-0 space-y-6">
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-1">
              <PatientsListPanel
                patients={psychologyPatients}
                title={t("psychologySection.patientsTitle")}
              />
            </div>

            <div className="space-y-4 rounded-xl border bg-card p-5 shadow-xs lg:col-span-2">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-semibold text-foreground">
                    {t("psychologySection.reportsTitle")}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {t("psychologySection.patientsSubtitle")}
                  </p>
                </div>
                <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                  {psychologyRecords.length}
                </span>
              </div>

              {psychologyRecords.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  {t("psychologySection.emptyRecords")}
                </p>
              ) : (
                <ul className="divide-y divide-border text-xs">
                  {psychologyRecords.map((rec) => (
                    <li
                      key={rec.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0 space-y-0.5">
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
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/dashboard/patients/${rec.patient_id}/psychology`}
                            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-teal-500/30 bg-teal-500/10 px-2.5 py-1 text-[11px] font-medium text-teal-800 transition-colors hover:bg-teal-500/20 dark:text-teal-200"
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
                            className="inline-flex shrink-0 items-center gap-1 rounded-md border bg-background px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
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
          </div>
        </TabsContent>

        <TabsContent value="patients" className="mt-0">
          <PatientsListPanel
            patients={psychologyPatients}
            title={t("myAssignedPatients")}
          />
        </TabsContent>

        <TabsContent value="activity" className="mt-0">
          <div className="space-y-3 rounded-xl border bg-card p-5 shadow-xs">
            <h3 className="flex items-center gap-2 text-base font-semibold text-foreground">
              <CalendarClock
                className="h-4 w-4 text-teal-700 dark:text-teal-300"
                aria-hidden
              />
              {t("activityTab.title")}
            </h3>
            {upcomingAppointments.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                {t("activityTab.empty")}
              </p>
            ) : (
              <ul className="divide-y divide-border text-xs">
                {upcomingAppointments.map((apt) => (
                  <li
                    key={apt.id}
                    className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div>
                      <p className="font-medium text-foreground">
                        {apt.patient} · {apt.service_type}
                      </p>
                      <p className="text-[11px] text-muted-foreground tabular-nums">
                        {new Date(apt.scheduled_at).toLocaleString()} ·{" "}
                        {apt.status}
                      </p>
                    </div>
                    <Link
                      href={`/dashboard/patients/${apt.patient_id}/psychology`}
                      className="inline-flex items-center gap-1 rounded-md border bg-background px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
                    >
                      <span>{t("psychologySection.openSessionAction")}</span>
                      <ArrowUpRight className="h-3 w-3" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </TabsContent>

        <TabsContent value="financials" className="mt-0">
          {loadingFinancials ? (
            <div
              aria-label={t("financialSection.loading")}
              className="space-y-3"
            >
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
