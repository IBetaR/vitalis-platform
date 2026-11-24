"use client"

/**
 * @file specialist-dashboard-view.tsx
 * @description Tabbed specialist clinical workspace for Vitalis Platform,
 * separating clinical/dental summaries & inspection, assigned patients directory,
 * recent activity stream, and personal financial ledger / earnings analytics.
 */

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import {
  Activity,
  ArrowUpRight,
  CalendarClock,
  CreditCard,
  FileText,
  Sparkles,
  Stethoscope,
  UserCheck,
  Users,
  Wallet,
} from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { StatsGrid } from "@/components/dashboard/stats-grid"
import { RecentClinicalRecords } from "@/components/dashboard/recent-clinical-records"
import { PatientsListPanel } from "@/components/dashboard/patients-list-panel"
import { QuickActions } from "@/components/dashboard/quick-actions"
import { ClinicalRecordSummaryCard } from "@/components/dashboard/clinical-record-summary-card"
import { ProfileFinancialAnalytics } from "@/components/dashboard/profile-financial-analytics"
import { FinancialAnalyticsSkeleton } from "@/components/dashboard/specialist-dashboard-skeleton"
import { getProfileFinancialDataAction } from "@/app/actions/financial-profile"
import { cn } from "@/lib/utils"
import type { User } from "@/lib/types/user"
import type {
  DashboardClinicalRecordSummary,
  DashboardData,
  DashboardPatientSummary,
} from "@/lib/types/dashboard"
import type {
  LedgerBalanceItem,
  ProfileTransactionItem,
} from "@/lib/types/financial-analytics"

interface SpecialistDashboardViewProps {
  data: DashboardData
  user: User
  isDentalUser?: boolean
  initialLedgers?: LedgerBalanceItem[]
  initialTransactions?: ProfileTransactionItem[]
}

type WorkspaceTab = "clinical" | "patients" | "activity" | "financials"
type ActivityCategory = "clinical" | "patients" | "appointments" | "payments"
type ActivityFilter = "all" | ActivityCategory

interface ActivityEntry {
  id: string
  category: ActivityCategory
  title: string
  description: string
  timestamp: string
  sortTime: number
  badge: string
  recordId?: string
  patientHref?: string
}

function parseSortTime(raw?: string | null): number {
  if (!raw) return 0
  const parsed = Date.parse(raw)
  return Number.isNaN(parsed) ? 0 : parsed
}

function formatActivityTime(raw: string): string {
  const ts = Date.parse(raw)
  if (Number.isNaN(ts)) return raw
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(ts))
}

function getPatientActivityDate(patient: DashboardPatientSummary): string {
  return patient.last_session || patient.updated_at || patient.created_at || ""
}

function getTxActivityTitle(
  tx: ProfileTransactionItem,
  fallbackAmount: string
): string {
  const record = tx as unknown as Record<string, unknown>

  if (typeof record.concept === "string" && record.concept.trim()) {
    return record.concept
  }

  const meta =
    record.metadata && typeof record.metadata === "object"
      ? (record.metadata as Record<string, unknown>)
      : undefined

  const metaConcept = meta?.concept ?? meta?.description ?? meta?.notes
  if (typeof metaConcept === "string" && metaConcept.trim()) {
    return metaConcept
  }

  if (typeof record.service_type === "string" && record.service_type.trim()) {
    const shortRef = tx.reference_id ? ` · ${tx.reference_id.slice(0, 8)}` : ""
    return `${record.service_type}${shortRef}`
  }

  return tx.reference_id || fallbackAmount
}

export function SpecialistDashboardView({
  data,
  user,
  isDentalUser = false,
  initialLedgers,
  initialTransactions,
}: SpecialistDashboardViewProps) {
  const t = useTranslations("Dashboard")

  const [activeTab, setActiveTab] = useState<WorkspaceTab>("clinical")
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>("all")

  const specialistRecords = data.recent_records
  const dentalRecords = data.dental_records ?? []
  const upcomingAppointments = data.upcoming_appointments ?? []

  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(
    specialistRecords[0]?.id ?? null
  )

  const selectedRecord: DashboardClinicalRecordSummary | null = useMemo(() => {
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
  const [financialsLoaded, setFinancialsLoaded] =
    useState<boolean>(hasInitialFinancials)
  const [loadingFinancials, setLoadingFinancials] = useState<boolean>(false)

  // Fetch personal financials when opening Financials or Activity tab (if not already loaded)
  useEffect(() => {
    if (
      (activeTab !== "financials" && activeTab !== "activity") ||
      financialsLoaded
    ) {
      return
    }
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
        setFinancialsLoaded(true)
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
  }, [activeTab, financialsLoaded, user.id])

  const activityEntries: ActivityEntry[] = useMemo(() => {
    const items: ActivityEntry[] = []

    for (const rec of specialistRecords) {
      const rawDate = rec.date || ""
      items.push({
        id: `rec-${rec.id}`,
        category: "clinical",
        title: t("sessionBadge", {
          patient: rec.patient,
          session: rec.session,
        }),
        description:
          rec.diagnosis || rec.status || t("activityTab.clinicalNote"),
        timestamp: rawDate,
        sortTime: parseSortTime(rawDate),
        badge: rec.status || t("activityTab.categories.clinical"),
        recordId: rec.id,
        patientHref: rec.patient_id
          ? `/dashboard/patients/${rec.patient_id}`
          : undefined,
      })
    }

    for (const dr of dentalRecords) {
      const rawDate = dr.updated_at || ""
      items.push({
        id: `dental-${dr.id}`,
        category: "clinical",
        title: `${dr.patient} · ${dr.record_code}`,
        description: `${dr.specialty} · ${dr.status}`,
        timestamp: rawDate,
        sortTime: parseSortTime(rawDate),
        badge: dr.status,
        patientHref: `/dashboard/patients/${dr.patient_id}`,
      })
    }

    for (const apt of upcomingAppointments) {
      const rawDate = apt.scheduled_at || ""
      const teethNote =
        apt.focus_teeth && apt.focus_teeth.length > 0
          ? ` · FDI [${apt.focus_teeth.join(", ")}]`
          : ""
      items.push({
        id: `apt-${apt.id}`,
        category: "appointments",
        title: `${apt.patient} · ${apt.service_type}`,
        description: `${apt.status}${teethNote}`,
        timestamp: rawDate,
        sortTime: parseSortTime(rawDate),
        badge: apt.status,
        patientHref: `/dashboard/patients/${apt.patient_id}`,
      })
    }

    for (const pat of data.patients) {
      const rawDate = getPatientActivityDate(pat)
      items.push({
        id: `pat-${pat.id}`,
        category: "patients",
        title: pat.full_name,
        description:
          pat.specialty || pat.status || t("activityTab.patientAssigned"),
        timestamp: rawDate,
        sortTime: parseSortTime(rawDate),
        badge: pat.status || t("activityTab.categories.patients"),
        patientHref: `/dashboard/patients/${pat.id}`,
      })
    }

    for (const tx of transactions) {
      const rawDate = tx.created_at || ""
      const amountLabel = `${tx.currency} ${Number(tx.amount || 0).toFixed(2)}`
      const methodLabel = tx.payment_method
        ? ` · ${tx.payment_method.replaceAll("_", " ")}`
        : ""

      items.push({
        id: `tx-${tx.id}`,
        category: "payments",
        title: getTxActivityTitle(tx, amountLabel),
        description: `${amountLabel}${methodLabel}`,
        timestamp: rawDate,
        sortTime: parseSortTime(rawDate),
        badge: tx.payment_status || t("activityTab.categories.payments"),
      })
    }

    return items.sort((a, b) => b.sortTime - a.sortTime)
  }, [
    specialistRecords,
    dentalRecords,
    upcomingAppointments,
    data.patients,
    transactions,
    t,
  ])

  const filteredActivity = useMemo(() => {
    if (activityFilter === "all") return activityEntries
    return activityEntries.filter((entry) => entry.category === activityFilter)
  }, [activityEntries, activityFilter])

  const displayName = user.full_name || user.name || t("defaultSpecialistName")

  const handleOpenRecordFromActivity = (recordId: string) => {
    setSelectedRecordId(recordId)
    setActiveTab("clinical")
  }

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
        <div className="flex items-center gap-2">
          {isDentalUser && (
            <span className="rounded-md bg-teal-500/10 px-2 py-0.5 font-mono text-[11px] font-medium text-teal-700 ring-1 ring-teal-500/20 dark:text-teal-300">
              DENTAL_SUITE
            </span>
          )}
          <span className="rounded-md bg-background/80 px-2 py-0.5 font-mono text-[11px] font-medium text-muted-foreground ring-1 ring-border">
            {user.specialty || user.role}
          </span>
        </div>
      </div>

      {/* Header + Quick Actions */}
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

      {/* Always-visible KPI Summary */}
      <StatsGrid kpis={data.kpis} />

      {/* Workspace Tabs */}
      <Tabs
        value={activeTab}
        onValueChange={(val) => setActiveTab(val as WorkspaceTab)}
        className="space-y-6"
      >
        <div className="overflow-x-auto pb-1">
          <TabsList className="inline-flex w-max min-w-full sm:w-auto sm:min-w-0">
            <TabsTrigger value="clinical" className="shrink-0 gap-2 px-4">
              <Stethoscope className="h-4 w-4" aria-hidden />
              <span>{t("tabs.clinicalWorkspace")}</span>
              <span className="rounded-full bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                {specialistRecords.length + dentalRecords.length}
              </span>
            </TabsTrigger>

            <TabsTrigger value="patients" className="shrink-0 gap-2 px-4">
              <Users className="h-4 w-4" aria-hidden />
              <span>{t("tabs.myPatients")}</span>
              <span className="rounded-full bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                {data.patients.length}
              </span>
            </TabsTrigger>

            <TabsTrigger value="activity" className="shrink-0 gap-2 px-4">
              <Activity className="h-4 w-4" aria-hidden />
              <span>{t("tabs.recentActivity")}</span>
              <span className="rounded-full bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                {activityEntries.length}
              </span>
            </TabsTrigger>

            <TabsTrigger value="financials" className="shrink-0 gap-2 px-4">
              <Wallet className="h-4 w-4" aria-hidden />
              <span>{t("tabs.earningsAndLedger")}</span>
              {financialsLoaded && (
                <span className="rounded-full bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                  {transactions.length}
                </span>
              )}
            </TabsTrigger>
          </TabsList>
        </div>

        {/* TAB 1: Clinical / Dental Workspace */}
        <TabsContent value="clinical" className="mt-0 space-y-6">
          <RecentClinicalRecords records={specialistRecords} />

          {dentalRecords.length > 0 && (
            <div className="space-y-3 rounded-xl border bg-card p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-base font-semibold text-foreground">
                  <Stethoscope
                    className="h-4 w-4 text-teal-600 dark:text-teal-400"
                    aria-hidden
                  />
                  Dental Records ({dentalRecords.length})
                </h3>
              </div>
              <ul className="divide-y divide-border text-xs">
                {dentalRecords.map((dr) => (
                  <li
                    key={dr.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div>
                      <p className="font-medium text-foreground">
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
                      className="inline-flex items-center gap-1 rounded-md border bg-background px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
                    >
                      <span>Open Dental Chart</span>
                      <ArrowUpRight className="h-3 w-3" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Clinical Record Summary Preview */}
          <div className="space-y-4 rounded-xl border bg-card p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-2 text-base font-semibold text-foreground">
                  <FileText
                    className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                    aria-hidden
                  />
                  {t("recordInspector.title")}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {t("recordInspector.subtitle")}
                </p>
              </div>
              {specialistRecords.length > 0 && (
                <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                  {specialistRecords.length}
                </span>
              )}
            </div>

            {specialistRecords.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                {t("recordInspector.empty")}
              </p>
            ) : (
              <div className="space-y-4">
                <div className="flex gap-2 overflow-x-auto border-b pb-3">
                  {specialistRecords.map((rec) => {
                    const isSelected = selectedRecord?.id === rec.id
                    return (
                      <button
                        key={rec.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setSelectedRecordId(rec.id)}
                        className={cn(
                          "shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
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
                  <ClinicalRecordSummaryCard record={selectedRecord} />
                ) : (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    {t("recordInspector.selectPrompt")}
                  </p>
                )}
              </div>
            )}
          </div>
        </TabsContent>

        {/* TAB 2: My Assigned Patients */}
        <TabsContent value="patients" className="mt-0">
          <PatientsListPanel
            patients={data.patients}
            title={t("myAssignedPatients")}
          />
        </TabsContent>

        {/* TAB 3: Recent Activity */}
        <TabsContent value="activity" className="mt-0">
          <div className="space-y-4 rounded-xl border bg-card p-6 shadow-xs">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="flex items-center gap-2 text-base font-semibold text-foreground">
                  <Activity
                    className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                    aria-hidden
                  />
                  {t("activityTab.title")}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {t("activityTab.subtitle")}
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ["all", t("activityTab.filters.all")],
                    ["clinical", t("activityTab.filters.clinical")],
                    ["appointments", "Appointments"],
                    ["patients", t("activityTab.filters.patients")],
                    ["payments", t("activityTab.filters.payments")],
                  ] as const
                ).map(([key, label]) => {
                  const active = activityFilter === key
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setActivityFilter(key)}
                      className={cn(
                        "rounded-lg px-2.5 py-1 text-xs font-medium transition-colors",
                        active
                          ? "bg-emerald-600 text-white shadow-2xs"
                          : "bg-muted text-muted-foreground hover:bg-muted/80 hover:text-foreground"
                      )}
                    >
                      {label}
                    </button>
                  )
                })}
              </div>
            </div>

            {filteredActivity.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                {t("activityTab.empty")}
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {filteredActivity.map((entry) => {
                  const Icon =
                    entry.category === "clinical"
                      ? FileText
                      : entry.category === "appointments"
                        ? CalendarClock
                        : entry.category === "patients"
                          ? UserCheck
                          : CreditCard

                  return (
                    <li
                      key={entry.id}
                      className="flex flex-col gap-2 py-3.5 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-start gap-3">
                        <span
                          className={cn(
                            "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                            entry.category === "clinical" &&
                              "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
                            entry.category === "appointments" &&
                              "bg-violet-500/10 text-violet-600 dark:text-violet-400",
                            entry.category === "patients" &&
                              "bg-sky-500/10 text-sky-600 dark:text-sky-400",
                            entry.category === "payments" &&
                              "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                          )}
                        >
                          <Icon className="h-4 w-4" aria-hidden />
                        </span>

                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-medium text-foreground">
                              {entry.title}
                            </p>
                            <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted-foreground">
                              {entry.badge}
                            </span>
                          </div>
                          {entry.description && (
                            <p className="text-xs text-muted-foreground">
                              {entry.description}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-3 self-end sm:self-center">
                        {entry.timestamp && (
                          <span className="text-[11px] text-muted-foreground tabular-nums">
                            {formatActivityTime(entry.timestamp)}
                          </span>
                        )}
                        {entry.recordId ? (
                          <button
                            type="button"
                            onClick={() =>
                              handleOpenRecordFromActivity(entry.recordId!)
                            }
                            className="inline-flex items-center gap-1 rounded-md border bg-background px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
                          >
                            <span>{t("activityTab.viewRecord")}</span>
                            <ArrowUpRight className="h-3 w-3" aria-hidden />
                          </button>
                        ) : entry.patientHref ? (
                          <Link
                            href={entry.patientHref}
                            className="inline-flex items-center gap-1 rounded-md border bg-background px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
                          >
                            <span>Open</span>
                            <ArrowUpRight className="h-3 w-3" aria-hidden />
                          </Link>
                        ) : null}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </TabsContent>

        {/* TAB 4: Personal Financial Ledger & Earnings */}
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
    </div>
  )
}
