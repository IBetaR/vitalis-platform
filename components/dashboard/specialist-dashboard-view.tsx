/**
 * @file specialist-dashboard-view.tsx
 * @description Tabbed specialist clinical workspace built with shadcn/ui Card,
 * Tabs, Button, and Badge primitives, featuring soft color-coded tabs and
 * section accents (Teal Clinical, Indigo Patients, Amber Activity, Emerald Financials).
 */

"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useLocale, useTranslations } from "next-intl"
import {
  ArrowUpRight,
  CalendarClock,
  CreditCard,
  FileText,
  UserCheck,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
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

function formatActivityTime(raw: string, locale: string): string {
  const ts = Date.parse(raw)
  if (Number.isNaN(ts)) return raw
  return new Intl.DateTimeFormat(locale === "es" ? "es-AR" : "en-US", {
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
  const locale = useLocale()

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

    void loadSpecialistFinancials()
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
          ? ` · ${t("specialistSection.fdiTeethNote", {
              teeth: apt.focus_teeth.join(", "),
            })}`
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
    <div className="flex w-full flex-col gap-4">
      {/* Compact Welcome Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal-500/25 bg-teal-500/6 px-4 py-2.5 text-xs">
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
          {isDentalUser && (
            <Badge
              variant="outline"
              className="border-teal-600/35 bg-teal-500/15 font-mono text-[10px] font-semibold text-teal-800 dark:text-teal-200"
            >
              {t("specialistSection.dentalSuiteBadge")}
            </Badge>
          )}
          <Badge variant="secondary" className="font-mono text-[10px]">
            {user.specialty || user.role}
          </Badge>
        </div>
      </div>

      {/* Header + Quick Actions */}
      <Card className="shadow-2xs">
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src={
                isDentalUser
                  ? "/icons/module-odontology.svg"
                  : "/icons/module-records.svg"
              }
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
                {t("specialistSubtitle", { name: displayName })}
              </p>
            </div>
          </div>
          <QuickActions />
        </CardContent>
      </Card>

      {/* Always-visible KPI Summary */}
      <StatsGrid kpis={data.kpis} />

      {/* Color-Coded Workspace Tabs */}
      <Tabs
        value={activeTab}
        onValueChange={(val) => setActiveTab(val as WorkspaceTab)}
        className="w-full space-y-4"
      >
        <div className="rounded-xl border border-border bg-card p-1.5 shadow-2xs sm:w-fit">
          <TabsList className="h-auto w-full justify-start gap-1.5 overflow-x-auto bg-muted/45 p-1 sm:w-fit">
            <TabsTrigger
              value="clinical"
              className="group shrink-0 gap-2 rounded-lg border border-transparent px-3 py-1.5 text-xs font-medium transition-all data-[state=active]:border-teal-500/35 data-[state=active]:bg-teal-500/12 data-[state=active]:text-teal-700 data-[state=active]:shadow-2xs dark:data-[state=active]:text-teal-300"
            >
              <img
                src={
                  isDentalUser
                    ? "/icons/module-odontology.svg"
                    : "/icons/module-records.svg"
                }
                alt=""
                width={18}
                height={18}
                aria-hidden="true"
                className="h-4.5 w-4.5 shrink-0"
              />
              <span>{t("tabs.clinicalWorkspace")}</span>
              <span className="rounded-full bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground group-data-[state=active]:bg-teal-500/15 group-data-[state=active]:text-teal-800 dark:group-data-[state=active]:text-teal-200">
                {specialistRecords.length + dentalRecords.length}
              </span>
            </TabsTrigger>

            <TabsTrigger
              value="patients"
              className="group shrink-0 gap-2 rounded-lg border border-transparent px-3 py-1.5 text-xs font-medium transition-all data-[state=active]:border-indigo-500/35 data-[state=active]:bg-indigo-500/12 data-[state=active]:text-indigo-700 data-[state=active]:shadow-2xs dark:data-[state=active]:text-indigo-300"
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
                {data.patients.length}
              </span>
            </TabsTrigger>

            <TabsTrigger
              value="activity"
              className="group shrink-0 gap-2 rounded-lg border border-transparent px-3 py-1.5 text-xs font-medium transition-all data-[state=active]:border-amber-500/35 data-[state=active]:bg-amber-500/12 data-[state=active]:text-amber-800 data-[state=active]:shadow-2xs dark:data-[state=active]:text-amber-300"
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
                {activityEntries.length}
              </span>
            </TabsTrigger>

            <TabsTrigger
              value="financials"
              className="group shrink-0 gap-2 rounded-lg border border-transparent px-3 py-1.5 text-xs font-medium transition-all data-[state=active]:border-emerald-500/35 data-[state=active]:bg-emerald-500/12 data-[state=active]:text-emerald-700 data-[state=active]:shadow-2xs dark:data-[state=active]:text-emerald-300"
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
              {financialsLoaded && (
                <span className="rounded-full bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground group-data-[state=active]:bg-emerald-500/15 group-data-[state=active]:text-emerald-800 dark:group-data-[state=active]:text-emerald-200">
                  {transactions.length}
                </span>
              )}
            </TabsTrigger>
          </TabsList>
        </div>

        {/* TAB 1: Clinical / Dental Workspace */}
        <TabsContent value="clinical" className="mt-0 space-y-4">
          <RecentClinicalRecords records={specialistRecords} />

          {dentalRecords.length > 0 && (
            <Card className="border-t-2 border-t-teal-500/70 shadow-2xs">
              <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
                <CardTitle className="flex items-center gap-2.5 text-sm font-semibold text-teal-800 sm:text-base dark:text-teal-300">
                  <img
                    src="/icons/module-odontology.svg"
                    alt=""
                    width={28}
                    height={28}
                    aria-hidden="true"
                    className="h-7 w-7 shrink-0"
                  />
                  {t("specialistSection.dentalRecordsTitle", {
                    count: dentalRecords.length,
                  })}
                </CardTitle>
                <Badge
                  variant="outline"
                  className="border-teal-500/35 bg-teal-500/10 font-mono text-[11px] text-teal-700 dark:text-teal-300"
                >
                  {dentalRecords.length}
                </Badge>
              </CardHeader>
              <CardContent className="pt-0">
                <ul className="max-h-[48vh] divide-y divide-border/70 overflow-y-auto pr-1 text-xs">
                  {dentalRecords.map((dr) => (
                    <li
                      key={dr.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-2.5 transition-colors hover:bg-teal-500/4"
                    >
                      <div>
                        <p className="font-semibold text-foreground">
                          {dr.patient}{" "}
                          <Badge
                            variant="secondary"
                            className="ml-1 font-mono text-[10px]"
                          >
                            {dr.record_code}
                          </Badge>
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {dr.specialty} · {dr.status}
                        </p>
                      </div>
                      <Button
                        asChild
                        variant="outline"
                        size="sm"
                        className="h-7 gap-1 border-teal-500/35 text-[11px] font-medium text-teal-700 hover:bg-teal-500/10 dark:text-teal-300"
                      >
                        <Link href={`/dashboard/patients/${dr.patient_id}`}>
                          <span>{t("specialistSection.openDentalChart")}</span>
                          <ArrowUpRight className="h-3 w-3" aria-hidden />
                        </Link>
                      </Button>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          {/* Clinical Record Summary Preview (Soft Sky Accent) */}
          <Card className="border-t-2 border-t-sky-500/70 shadow-2xs">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
              <div className="flex items-center gap-2.5">
                <img
                  src="/icons/module-records.svg"
                  alt=""
                  width={28}
                  height={28}
                  aria-hidden="true"
                  className="h-7 w-7 shrink-0"
                />
                <div>
                  <CardTitle className="text-sm font-semibold text-foreground sm:text-base">
                    {t("recordInspector.title")}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {t("recordInspector.subtitle")}
                  </CardDescription>
                </div>
              </div>
              {specialistRecords.length > 0 && (
                <Badge
                  variant="outline"
                  className="border-sky-500/35 bg-sky-500/10 font-mono text-[11px] text-sky-700 dark:text-sky-300"
                >
                  {specialistRecords.length}
                </Badge>
              )}
            </CardHeader>

            <CardContent className="space-y-3.5 pt-0">
              {specialistRecords.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  {t("recordInspector.empty")}
                </p>
              ) : (
                <>
                  <div className="flex gap-2 overflow-x-auto border-b border-border/70 pb-3">
                    {specialistRecords.map((rec) => {
                      const isSelected = selectedRecord?.id === rec.id
                      return (
                        <Button
                          key={rec.id}
                          type="button"
                          size="sm"
                          variant={isSelected ? "default" : "outline"}
                          aria-pressed={isSelected}
                          onClick={() => setSelectedRecordId(rec.id)}
                          className={cn(
                            "h-8 shrink-0 text-xs font-medium",
                            isSelected
                              ? "bg-sky-600 text-white hover:bg-sky-700 dark:bg-sky-600 dark:hover:bg-sky-500"
                              : "bg-background text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {t("sessionBadge", {
                            patient: rec.patient,
                            session: rec.session,
                          })}
                        </Button>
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
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: My Assigned Patients */}
        <TabsContent value="patients" className="mt-0">
          <PatientsListPanel
            patients={data.patients}
            title={t("myAssignedPatients")}
          />
        </TabsContent>

        {/* TAB 3: Recent Activity (Soft Amber Accent) */}
        <TabsContent value="activity" className="mt-0">
          <Card className="border-t-2 border-t-amber-500/70 shadow-2xs">
            <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5">
                <img
                  src="/icons/module-activity.svg"
                  alt=""
                  width={28}
                  height={28}
                  aria-hidden="true"
                  className="h-7 w-7 shrink-0"
                />
                <div>
                  <CardTitle className="text-sm font-semibold text-amber-800 sm:text-base dark:text-amber-300">
                    {t("activityTab.title")}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {t("activityTab.subtitle")}
                  </CardDescription>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ["all", t("activityTab.filters.all")],
                    ["clinical", t("activityTab.filters.clinical")],
                    ["appointments", t("activityTab.filters.appointments")],
                    ["patients", t("activityTab.filters.patients")],
                    ["payments", t("activityTab.filters.payments")],
                  ] as const
                ).map(([key, label]) => {
                  const active = activityFilter === key
                  return (
                    <Button
                      key={key}
                      type="button"
                      size="sm"
                      variant={active ? "default" : "outline"}
                      aria-pressed={active}
                      onClick={() => setActivityFilter(key)}
                      className={cn(
                        "h-7 px-2.5 text-xs font-medium",
                        active
                          ? "bg-amber-600 text-white hover:bg-amber-700"
                          : "bg-background text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {label}
                    </Button>
                  )
                })}
              </div>
            </CardHeader>

            <CardContent className="pt-0">
              {filteredActivity.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  {t("activityTab.empty")}
                </p>
              ) : (
                <ul className="max-h-[60vh] divide-y divide-border/70 overflow-y-auto pr-1">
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
                        className="flex flex-col gap-2 rounded-lg px-2 py-3 transition-colors hover:bg-muted/30 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex items-start gap-3">
                          <span
                            className={cn(
                              "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                              entry.category === "clinical" &&
                                "bg-teal-500/12 text-teal-700 dark:text-teal-300",
                              entry.category === "appointments" &&
                                "bg-amber-500/12 text-amber-700 dark:text-amber-300",
                              entry.category === "patients" &&
                                "bg-indigo-500/12 text-indigo-700 dark:text-indigo-300",
                              entry.category === "payments" &&
                                "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                            )}
                          >
                            <Icon className="h-4 w-4" aria-hidden />
                          </span>

                          <div className="space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-medium text-foreground">
                                {entry.title}
                              </p>
                              <Badge
                                variant="secondary"
                                className="font-mono text-[10px] font-medium"
                              >
                                {entry.badge}
                              </Badge>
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
                              {formatActivityTime(entry.timestamp, locale)}
                            </span>
                          )}
                          {entry.recordId ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                handleOpenRecordFromActivity(entry.recordId!)
                              }
                              className="h-7 gap-1 text-[11px]"
                            >
                              <span>{t("activityTab.viewRecord")}</span>
                              <ArrowUpRight className="h-3 w-3" aria-hidden />
                            </Button>
                          ) : entry.patientHref ? (
                            <Button
                              asChild
                              variant="outline"
                              size="sm"
                              className="h-7 gap-1 text-[11px]"
                            >
                              <Link href={entry.patientHref}>
                                <span>{t("activityTab.openItem")}</span>
                                <ArrowUpRight className="h-3 w-3" aria-hidden />
                              </Link>
                            </Button>
                          ) : null}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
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
