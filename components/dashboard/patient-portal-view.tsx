"use client"

/**
 * @file patient-portal-view.tsx
 * @description Scoped shadcn/ui dashboard view for PATIENT / CLIENT_VIEWER showing:
 * 1) Welcome header with quick links to full Appointments & Invoices routes
 * 2) Color-coded KPI summary strip (Appointments, Informed Consents, Treatment Budgets, Invoices)
 * 3) Soft color-differentiated Tabs:
 *    - Appointments & Assigned Care Team (Sky / Teal)
 *    - Two-Party Digital Informed Consents (Violet)
 *    - Dental Treatment Budgets / Quotes (Emerald)
 *    - Own Invoices with line items & discounts/vouchers/donations (Indigo)
 *    - My Profile & Partner Coverage (Teal / Emerald)
 */

import React, { useEffect, useMemo, useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useLocale, useTranslations } from "next-intl"
import {
  ArrowUpRight,
  Building2,
  Calendar,
  CheckCircle2,
  FileText,
  Save,
  XCircle,
} from "lucide-react"
import { updateAppointmentAction } from "@/app/actions/appointments"
import { updateOwnPatientProfileAction } from "@/app/actions/patient-profile"
import { AppointmentCancelAlertDialog } from "@/components/appointments/appointment-cancel-alert-dialog"
import { PatientConsentsPanel } from "@/components/dashboard/patient-consents-panel"
import { PatientQuotesPanel } from "@/components/dental/patient-quotes-panel"
import { PatientFeedbackHub } from "@/components/questionnaire/patient-feedback-hub"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { VitalisIcon } from "@/components/ui/vitalis-icon"
import type { PatientPortalData } from "@/lib/api/patient-portal-server"
import type { User } from "@/lib/types/user"

interface PatientPortalViewProps {
  user: User
  portal: PatientPortalData
}

type PortalTabKey =
  | "appointments"
  | "consents"
  | "quotes"
  | "invoices"
  | "feedback"
  | "profile"

const HASH_TO_TAB: Record<string, PortalTabKey> = {
  "#portal-appointments": "appointments",
  "#portal-specialists": "appointments",
  "#portal-consents": "consents",
  "#portal-quotes": "quotes",
  "#portal-invoices": "invoices",
  "#portal-feedback": "feedback",
  "#portal-profile": "profile",
}

function getAppointmentStatusBadgeClass(status: string) {
  switch (status.toUpperCase()) {
    case "CONFIRMED":
      return "border-emerald-500/35 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
    case "SCHEDULED":
      return "border-sky-500/35 bg-sky-500/15 text-sky-700 dark:text-sky-300"
    case "COMPLETED":
      return "border-teal-500/35 bg-teal-500/15 text-teal-700 dark:text-teal-300"
    case "CANCELLED":
    case "NO_SHOW":
      return "border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300"
    default:
      return "border-border bg-muted text-muted-foreground"
  }
}

export function PatientPortalView({ user, portal }: PatientPortalViewProps) {
  const t = useTranslations("PatientPortal")
  const locale = useLocale()
  const router = useRouter()

  const [activeTab, setActiveTab] = useState<PortalTabKey>("appointments")
  const [feedbackPresetSlug, setFeedbackPresetSlug] = useState<string | null>(
    null
  )
  const [feedbackAppointmentId, setFeedbackAppointmentId] = useState<
    string | null
  >(null)
  const [fullName, setFullName] = useState(
    user.full_name || portal.patientFullName || ""
  )
  const [phone, setPhone] = useState(user.phone ?? portal.patientPhone ?? "")
  const [appointments, setAppointments] = useState(portal.appointments)
  const [isPending, startTransition] = useTransition()
  const [isAptPending, startAptTransition] = useTransition()
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err"
    msg: string
  } | null>(null)
  const [aptFeedback, setAptFeedback] = useState<{
    type: "ok" | "err"
    msg: string
  } | null>(null)

  useEffect(() => {
    const applyHash = () => {
      const mapped = HASH_TO_TAB[window.location.hash]
      if (mapped) {
        setActiveTab(mapped)
      }
      const sp = new URLSearchParams(window.location.search)
      const presetParam = sp.get("preset")
      const aptParam = sp.get("appointment")
      if (presetParam) setFeedbackPresetSlug(presetParam)
      if (aptParam) setFeedbackAppointmentId(aptParam)
      if (presetParam || aptParam) {
        setActiveTab("feedback")
      }
    }
    applyHash()
    window.addEventListener("hashchange", applyHash)
    return () => window.removeEventListener("hashchange", applyHash)
  }, [])

  const dateTimeFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale === "es" ? "es-AR" : "en-US", {
        dateStyle: "medium",
        timeStyle: "short",
      }),
    [locale]
  )

  const dateFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale === "es" ? "es-AR" : "en-US", {
        dateStyle: "medium",
      }),
    [locale]
  )

  const scheduledAppointmentsCount = useMemo(
    () => appointments.filter((a) => a.status === "SCHEDULED").length,
    [appointments]
  )

  const pendingConsentsCount = useMemo(
    () =>
      portal.consents.filter((c) => {
        if (c.status) return c.status === "PENDING_PATIENT_SIGNATURE"
        return !c.give_consent && !c.signed_at && !c.signature_hash
      }).length,
    [portal.consents]
  )

  const proposedQuotesCount = useMemo(
    () => portal.quotes.filter((q) => q.status === "PROPOSED").length,
    [portal.quotes]
  )

  const handleProfileSave = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setFeedback(null)
    startTransition(async () => {
      const res = await updateOwnPatientProfileAction({ fullName, phone })
      if (!res.success) {
        setFeedback({
          type: "err",
          msg: res.error ?? t("profile.updateError"),
        })
      } else {
        setFeedback({ type: "ok", msg: t("profile.updatedSuccess") })
      }
    })
  }

  const [cancelTargetApt, setCancelTargetApt] = useState<
    PatientPortalData["appointments"][number] | null
  >(null)

  const handleAppointmentDecision = (
    appointmentId: string,
    status: "CONFIRMED" | "CANCELLED"
  ) => {
    setAptFeedback(null)
    startAptTransition(async () => {
      const res = await updateAppointmentAction({
        id: appointmentId,
        status,
      })
      if (!res.success) {
        setAptFeedback({
          type: "err",
          msg: res.error ?? t("appointments.actionError"),
        })
        return
      }
      const isCancelled = status === "CANCELLED"
      setAppointments((prev) =>
        prev.map((item) =>
          item.id === appointmentId
            ? {
                ...item,
                status,
                price: isCancelled ? 0 : item.price,
                isPaid: isCancelled ? false : item.isPaid,
              }
            : item
        )
      )
      setCancelTargetApt(null)
      setAptFeedback({
        type: "ok",
        msg:
          status === "CONFIRMED"
            ? t("appointments.confirmedSuccess")
            : t("appointments.cancelledSuccess"),
      })
      router.refresh()
    })
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Top Welcome Header */}
      <Card className="border-t-2 border-t-sky-500/70 bg-linear-to-br from-sky-500/6 via-card to-card shadow-2xs">
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5">
            <img
              src="/icons/module-portal.svg"
              alt=""
              width={44}
              height={44}
              aria-hidden="true"
              className="h-11 w-11 shrink-0"
            />
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                  {fullName || t("defaultTitle")}
                </h1>
                <Badge
                  variant="outline"
                  className="border-sky-500/35 bg-sky-500/10 font-mono text-[10px] font-semibold text-sky-700 dark:text-sky-300"
                >
                  {user.role}
                </Badge>
                {portal.partner && (
                  <Badge
                    variant="outline"
                    className="gap-1 border-emerald-500/35 bg-emerald-500/10 text-[10px] font-medium text-emerald-700 dark:text-emerald-300"
                  >
                    <Building2 className="h-3 w-3" aria-hidden />
                    <span>{portal.partner.name}</span>
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground sm:text-sm">
                {user.email}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 rounded-lg border-sky-500/30 bg-background/80 text-xs font-medium text-sky-700 hover:bg-sky-500/10 dark:text-sky-300"
            >
              <Link href="/dashboard/appointments">
                <Calendar className="h-3.5 w-3.5" aria-hidden />
                <span>{t("actions.openAppointmentsPage")}</span>
                <ArrowUpRight className="h-3 w-3 opacity-70" aria-hidden />
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 rounded-lg border-indigo-500/30 bg-background/80 text-xs font-medium text-indigo-700 hover:bg-indigo-500/10 dark:text-indigo-300"
            >
              <Link href="/dashboard/invoices">
                <FileText className="h-3.5 w-3.5" aria-hidden />
                <span>{t("actions.openInvoicesPage")}</span>
                <ArrowUpRight className="h-3 w-3 opacity-70" aria-hidden />
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 rounded-lg border-primary/30 bg-background/80 text-xs font-medium text-primary hover:bg-primary/10"
            >
              <Link href="/dashboard/notifications">
                <VitalisIcon name="notifications" size="xs" />
                <span>{t("actions.openNotificationsPage")}</span>
                <ArrowUpRight className="h-3 w-3 opacity-70" aria-hidden />
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Interactive KPI Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => setActiveTab("appointments")}
          className="text-left focus-visible:outline-none"
        >
          <Card
            className={`h-full border-t-2 border-t-sky-500/70 shadow-2xs transition-all hover:bg-sky-500/3 ${
              activeTab === "appointments" ? "ring-1 ring-sky-500/40" : ""
            }`}
          >
            <CardContent className="flex items-start justify-between gap-3 p-4">
              <div className="space-y-1">
                <p className="text-[11px] font-medium text-muted-foreground uppercase">
                  {t("kpis.appointmentsLabel")}
                </p>
                <p className="text-2xl font-bold text-foreground tabular-nums">
                  {appointments.length}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {scheduledAppointmentsCount > 0
                    ? t("kpis.appointmentsScheduled", {
                        count: scheduledAppointmentsCount,
                      })
                    : t("kpis.appointmentsAllSettled")}
                </p>
              </div>
              <img
                src="/icons/module-appointments.svg"
                alt=""
                width={36}
                height={36}
                aria-hidden="true"
                className="h-9 w-9 shrink-0"
              />
            </CardContent>
          </Card>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("consents")}
          className="text-left focus-visible:outline-none"
        >
          <Card
            className={`h-full border-t-2 border-t-violet-500/70 shadow-2xs transition-all hover:bg-violet-500/3 ${
              activeTab === "consents" ? "ring-1 ring-violet-500/40" : ""
            }`}
          >
            <CardContent className="flex items-start justify-between gap-3 p-4">
              <div className="space-y-1">
                <p className="text-[11px] font-medium text-muted-foreground uppercase">
                  {t("kpis.consentsLabel")}
                </p>
                <p className="text-2xl font-bold text-foreground tabular-nums">
                  {portal.consents.length}
                </p>
                <p
                  className={
                    pendingConsentsCount > 0
                      ? "text-[11px] font-semibold text-amber-700 dark:text-amber-300"
                      : "text-[11px] text-muted-foreground"
                  }
                >
                  {pendingConsentsCount > 0
                    ? t("consents.pendingBanner", {
                        count: pendingConsentsCount,
                      })
                    : t("kpis.consentsAllSigned")}
                </p>
              </div>
              <img
                src="/icons/module-consents.svg"
                alt=""
                width={36}
                height={36}
                aria-hidden="true"
                className="h-9 w-9 shrink-0"
              />
            </CardContent>
          </Card>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("quotes")}
          className="text-left focus-visible:outline-none"
        >
          <Card
            className={`h-full border-t-2 border-t-emerald-500/70 shadow-2xs transition-all hover:bg-emerald-500/3 ${
              activeTab === "quotes" ? "ring-1 ring-emerald-500/40" : ""
            }`}
          >
            <CardContent className="flex items-start justify-between gap-3 p-4">
              <div className="space-y-1">
                <p className="text-[11px] font-medium text-muted-foreground uppercase">
                  {t("kpis.quotesLabel")}
                </p>
                <p className="text-2xl font-bold text-foreground tabular-nums">
                  {portal.quotes.length}
                </p>
                <p
                  className={
                    proposedQuotesCount > 0
                      ? "text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
                      : "text-[11px] text-muted-foreground"
                  }
                >
                  {proposedQuotesCount > 0
                    ? t("kpis.quotesProposed", { count: proposedQuotesCount })
                    : t("kpis.quotesNonePending")}
                </p>
              </div>
              <img
                src="/icons/module-benefits.svg"
                alt=""
                width={36}
                height={36}
                aria-hidden="true"
                className="h-9 w-9 shrink-0"
              />
            </CardContent>
          </Card>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("invoices")}
          className="text-left focus-visible:outline-none"
        >
          <Card
            className={`h-full border-t-2 border-t-indigo-500/70 shadow-2xs transition-all hover:bg-indigo-500/3 ${
              activeTab === "invoices" ? "ring-1 ring-indigo-500/40" : ""
            }`}
          >
            <CardContent className="flex items-start justify-between gap-3 p-4">
              <div className="space-y-1">
                <p className="text-[11px] font-medium text-muted-foreground uppercase">
                  {t("kpis.invoicesLabel")}
                </p>
                <p className="text-2xl font-bold text-foreground tabular-nums">
                  {portal.invoices.length}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {t("kpis.invoicesSub")}
                </p>
              </div>
              <img
                src="/icons/module-ledger.svg"
                alt=""
                width={36}
                height={36}
                aria-hidden="true"
                className="h-9 w-9 shrink-0"
              />
            </CardContent>
          </Card>
        </button>
      </div>

      {/* Color-Coded Portal Sections Tabs */}
      <Tabs
        value={activeTab}
        onValueChange={(val) => setActiveTab(val as PortalTabKey)}
        className="space-y-4"
      >
        <TabsList
          aria-label={t("sectionsNavAria")}
          className="flex h-auto w-full flex-wrap justify-start gap-1.5 rounded-xl border border-border/70 bg-muted/40 p-1.5"
        >
          <TabsTrigger
            value="appointments"
            className="gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors data-[state=active]:border-sky-500/30 data-[state=active]:bg-sky-500/15 data-[state=active]:text-sky-700 data-[state=active]:shadow-none dark:data-[state=active]:text-sky-300"
          >
            <img
              src="/icons/module-appointments.svg"
              alt=""
              width={18}
              height={18}
              aria-hidden="true"
              className="h-4.5 w-4.5 shrink-0"
            />
            <span>{t("tabs.appointments")}</span>
            <Badge
              variant="secondary"
              className="ml-0.5 h-4 min-w-4 px-1 text-[10px] tabular-nums"
            >
              {appointments.length}
            </Badge>
          </TabsTrigger>

          <TabsTrigger
            value="consents"
            className="gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors data-[state=active]:border-violet-500/30 data-[state=active]:bg-violet-500/15 data-[state=active]:text-violet-700 data-[state=active]:shadow-none dark:data-[state=active]:text-violet-300"
          >
            <img
              src="/icons/module-consents.svg"
              alt=""
              width={18}
              height={18}
              aria-hidden="true"
              className="h-4.5 w-4.5 shrink-0"
            />
            <span>{t("tabs.consents")}</span>
            {pendingConsentsCount > 0 ? (
              <Badge
                variant="outline"
                className="ml-0.5 h-4 min-w-4 border-amber-500/40 bg-amber-500/15 px-1 text-[10px] font-semibold text-amber-800 tabular-nums dark:text-amber-300"
              >
                {pendingConsentsCount}
              </Badge>
            ) : (
              <Badge
                variant="secondary"
                className="ml-0.5 h-4 min-w-4 px-1 text-[10px] tabular-nums"
              >
                {portal.consents.length}
              </Badge>
            )}
          </TabsTrigger>

          <TabsTrigger
            value="quotes"
            className="gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors data-[state=active]:border-emerald-500/30 data-[state=active]:bg-emerald-500/15 data-[state=active]:text-emerald-700 data-[state=active]:shadow-none dark:data-[state=active]:text-emerald-300"
          >
            <img
              src="/icons/module-benefits.svg"
              alt=""
              width={18}
              height={18}
              aria-hidden="true"
              className="h-4.5 w-4.5 shrink-0"
            />
            <span>{t("tabs.quotes")}</span>
            {proposedQuotesCount > 0 ? (
              <Badge
                variant="outline"
                className="ml-0.5 h-4 min-w-4 border-amber-500/40 bg-amber-500/15 px-1 text-[10px] font-semibold text-amber-800 tabular-nums dark:text-amber-300"
              >
                {proposedQuotesCount}
              </Badge>
            ) : (
              <Badge
                variant="secondary"
                className="ml-0.5 h-4 min-w-4 px-1 text-[10px] tabular-nums"
              >
                {portal.quotes.length}
              </Badge>
            )}
          </TabsTrigger>

          <TabsTrigger
            value="invoices"
            className="gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors data-[state=active]:border-indigo-500/30 data-[state=active]:bg-indigo-500/15 data-[state=active]:text-indigo-700 data-[state=active]:shadow-none dark:data-[state=active]:text-indigo-300"
          >
            <img
              src="/icons/module-ledger.svg"
              alt=""
              width={18}
              height={18}
              aria-hidden="true"
              className="h-4.5 w-4.5 shrink-0"
            />
            <span>{t("tabs.invoices")}</span>
            <Badge
              variant="secondary"
              className="ml-0.5 h-4 min-w-4 px-1 text-[10px] tabular-nums"
            >
              {portal.invoices.length}
            </Badge>
          </TabsTrigger>

          <TabsTrigger
            value="feedback"
            className="gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors data-[state=active]:border-amber-500/30 data-[state=active]:bg-amber-500/15 data-[state=active]:text-amber-800 data-[state=active]:shadow-none dark:data-[state=active]:text-amber-300"
          >
            <img
              src="/icons/module-activity.svg"
              alt=""
              width={18}
              height={18}
              aria-hidden="true"
              className="h-4.5 w-4.5 shrink-0"
            />
            <span>{t("tabs.feedback")}</span>
          </TabsTrigger>

          <TabsTrigger
            value="profile"
            className="gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors data-[state=active]:border-teal-500/30 data-[state=active]:bg-teal-500/15 data-[state=active]:text-teal-700 data-[state=active]:shadow-none dark:data-[state=active]:text-teal-300"
          >
            <img
              src="/icons/module-settings.svg"
              alt=""
              width={18}
              height={18}
              aria-hidden="true"
              className="h-4.5 w-4.5 shrink-0"
            />
            <span>{t("tabs.profile")}</span>
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Appointments & Assigned Care Team */}
        <TabsContent value="appointments" className="mt-0">
          <div className="grid gap-6 lg:grid-cols-3">
            {/* Related Appointments */}
            <Card
              id="portal-appointments"
              className="scroll-mt-20 border-t-2 border-t-sky-500/70 shadow-2xs lg:col-span-2"
            >
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
                <CardTitle className="flex items-center gap-2.5 text-sm font-semibold">
                  <img
                    src="/icons/module-appointments.svg"
                    alt=""
                    width={28}
                    height={28}
                    aria-hidden="true"
                    className="h-7 w-7 shrink-0"
                  />
                  <span>
                    {t("appointments.title", { count: appointments.length })}
                  </span>
                </CardTitle>
                <Button
                  asChild
                  variant="ghost"
                  size="sm"
                  className="h-7 gap-1 px-2 text-xs text-sky-700 hover:bg-sky-500/10 hover:text-sky-800 dark:text-sky-300"
                >
                  <Link href="/dashboard/appointments">
                    <span>{t("actions.openAppointmentsPage")}</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                  </Link>
                </Button>
              </CardHeader>

              <CardContent className="space-y-3">
                {aptFeedback && (
                  <Alert
                    className={
                      aptFeedback.type === "ok"
                        ? "border-emerald-500/30 bg-emerald-500/10 py-2.5 text-emerald-700 dark:text-emerald-300"
                        : "border-destructive/30 bg-destructive/10 py-2.5 text-destructive"
                    }
                  >
                    <AlertDescription className="text-xs font-medium">
                      {aptFeedback.msg}
                    </AlertDescription>
                  </Alert>
                )}

                {appointments.length === 0 ? (
                  <p className="py-8 text-center text-xs text-muted-foreground">
                    {t("appointments.empty")}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {appointments.map((apt) => {
                      const parsedDate = Date.parse(apt.scheduledAt)
                      const formattedSchedule = Number.isNaN(parsedDate)
                        ? apt.scheduledAt
                        : dateTimeFormatter.format(new Date(parsedDate))
                      const summary = apt.billingSummary
                      const canRespond = apt.status === "SCHEDULED"

                      return (
                        <div
                          key={apt.id}
                          className="space-y-2.5 rounded-xl border border-border/70 bg-muted/20 p-3.5 text-xs transition-colors hover:bg-muted/35"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="font-semibold text-foreground">
                                  {formattedSchedule} · {apt.practitionerName}
                                </p>
                                <Badge
                                  variant="outline"
                                  className={`text-[10px] font-semibold ${getAppointmentStatusBadgeClass(apt.status)}`}
                                >
                                  {apt.status}
                                </Badge>
                              </div>
                              <p className="text-muted-foreground">
                                {t("appointments.meta", {
                                  serviceType: apt.serviceType,
                                  status: apt.status,
                                })}
                                {apt.partnerName
                                  ? t("appointments.partnerSuffix", {
                                      partnerName: apt.partnerName,
                                    })
                                  : ""}
                              </p>
                            </div>
                            <div className="text-right tabular-nums">
                              {apt.status === "CANCELLED" ? (
                                <>
                                  <p className="font-medium text-muted-foreground line-through">
                                    0.00 {apt.currency}
                                  </p>
                                  <Badge
                                    variant="outline"
                                    className="mt-0.5 border-rose-500/35 bg-rose-500/10 text-[10px] text-rose-700 dark:text-rose-300"
                                  >
                                    {t("appointments.cancelled")}
                                  </Badge>
                                </>
                              ) : (
                                <>
                                  <p className="font-semibold text-foreground">
                                    {apt.price.toFixed(2)} {apt.currency}
                                  </p>
                                  <Badge
                                    variant="outline"
                                    className={
                                      apt.isPaid
                                        ? "mt-0.5 border-emerald-500/30 bg-emerald-500/10 text-[10px] text-emerald-700 dark:text-emerald-300"
                                        : "mt-0.5 border-amber-500/35 bg-amber-500/10 text-[10px] text-amber-700 dark:text-amber-300"
                                    }
                                  >
                                    {apt.isPaid
                                      ? t("appointments.paid")
                                      : t("appointments.unpaid")}
                                  </Badge>
                                </>
                              )}
                            </div>
                          </div>

                          {summary &&
                            (summary.line_items.length > 0 ||
                              summary.appointment_base_price > 0) && (
                              <div className="space-y-1 rounded-lg border border-border/60 bg-background/70 p-2.5 text-[11px]">
                                <p className="font-semibold text-foreground">
                                  {t("appointments.breakdownTitle")}
                                </p>
                                {summary.appointment_base_price > 0 && (
                                  <div className="flex justify-between text-muted-foreground tabular-nums">
                                    <span>
                                      {t("appointments.appointmentBaseLabel")}
                                    </span>
                                    <span>
                                      {summary.appointment_base_price.toFixed(
                                        2
                                      )}{" "}
                                      {summary.currency}
                                    </span>
                                  </div>
                                )}
                                {summary.line_items
                                  .filter(
                                    (item) => item.source !== "APPOINTMENT_BASE"
                                  )
                                  .map((item, idx) => (
                                    <div
                                      key={item.id ?? `${apt.id}-item-${idx}`}
                                      className="flex justify-between text-muted-foreground tabular-nums"
                                    >
                                      <span>
                                        {item.code} · {item.description} ×{" "}
                                        {item.quantity}
                                      </span>
                                      <span>
                                        {Number(item.line_total ?? 0).toFixed(
                                          2
                                        )}{" "}
                                        {summary.currency}
                                      </span>
                                    </div>
                                  ))}
                                {summary.partner_coverage_amount > 0 && (
                                  <div className="flex flex-wrap justify-between gap-2 border-t border-border/50 pt-1 text-[11px] tabular-nums">
                                    <span className="text-emerald-700 dark:text-emerald-400">
                                      {t("appointments.partnerCoverageShort")}:{" "}
                                      {summary.partner_coverage_amount.toFixed(
                                        2
                                      )}{" "}
                                      {summary.currency}
                                    </span>
                                    <span className="font-semibold text-foreground">
                                      {t("appointments.patientCopayShort")}:{" "}
                                      {summary.patient_copay_amount.toFixed(2)}{" "}
                                      {summary.currency}
                                    </span>
                                  </div>
                                )}
                              </div>
                            )}

                          {canRespond && (
                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                              <Button
                                type="button"
                                size="sm"
                                disabled={isAptPending}
                                onClick={() =>
                                  handleAppointmentDecision(apt.id, "CONFIRMED")
                                }
                                className="h-7 gap-1 bg-emerald-600 px-2.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
                              >
                                <CheckCircle2
                                  className="h-3.5 w-3.5"
                                  aria-hidden
                                />
                                <span>{t("appointments.confirmButton")}</span>
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={isAptPending}
                                onClick={() => setCancelTargetApt(apt)}
                                className="h-7 gap-1 border-destructive/40 px-2.5 text-[11px] font-medium text-destructive hover:bg-destructive/10"
                              >
                                <XCircle className="h-3.5 w-3.5" aria-hidden />
                                <span>{t("appointments.cancelButton")}</span>
                              </Button>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Assigned Care Team / Specialists */}
            <Card
              id="portal-specialists"
              className="scroll-mt-20 border-t-2 border-t-teal-500/70 shadow-2xs"
            >
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2.5 text-sm font-semibold">
                  <img
                    src="/icons/module-patients.svg"
                    alt=""
                    width={28}
                    height={28}
                    aria-hidden="true"
                    className="h-7 w-7 shrink-0"
                  />
                  <span>
                    {t("specialists.title", {
                      count: portal.assignments.length,
                    })}
                  </span>
                </CardTitle>
              </CardHeader>

              <CardContent>
                {portal.assignments.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    {t("specialists.empty")}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {portal.assignments.map((item) => (
                      <div
                        key={item.assignmentId}
                        className="space-y-1.5 rounded-xl border border-border/70 bg-muted/20 p-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <p className="font-semibold text-foreground">
                            {item.fullName}
                          </p>
                          <Badge
                            variant="outline"
                            className="border-teal-500/30 bg-teal-500/10 text-[10px] font-medium text-teal-700 dark:text-teal-300"
                          >
                            {item.specialty}
                          </Badge>
                        </div>
                        {item.licenseNumbers.length > 0 && (
                          <p className="font-mono text-[11px] text-muted-foreground">
                            {t("specialists.licensePrefix", {
                              licenses: item.licenseNumbers.join(", "),
                            })}
                          </p>
                        )}
                        {(item.phone || item.email) && (
                          <p className="text-[11px] text-muted-foreground">
                            {item.phone || item.email}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Tab 2: Two-Party Digital Informed Consents */}
        <TabsContent value="consents" className="mt-0">
          <PatientConsentsPanel
            consents={portal.consents}
            defaultFullName={fullName || portal.patientFullName || ""}
            defaultDocumentNumber={portal.patientDocumentNumber ?? ""}
          />
        </TabsContent>

        {/* Tab 3: Dental Treatment Budgets / Quotes */}
        <TabsContent value="quotes" className="mt-0">
          <PatientQuotesPanel quotes={portal.quotes} />
        </TabsContent>

        {/* Tab 4: Own Invoices */}
        <TabsContent value="invoices" className="mt-0">
          <Card
            id="portal-invoices"
            className="scroll-mt-20 border-t-2 border-t-indigo-500/70 shadow-2xs"
          >
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
              <CardTitle className="flex items-center gap-2.5 text-sm font-semibold">
                <img
                  src="/icons/module-ledger.svg"
                  alt=""
                  width={28}
                  height={28}
                  aria-hidden="true"
                  className="h-7 w-7 shrink-0"
                />
                <span>
                  {t("invoices.title", { count: portal.invoices.length })}
                </span>
              </CardTitle>
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="h-7 gap-1 px-2 text-xs text-indigo-700 hover:bg-indigo-500/10 hover:text-indigo-800 dark:text-indigo-300"
              >
                <Link href="/dashboard/invoices">
                  <span>{t("actions.openInvoicesPage")}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
              </Button>
            </CardHeader>

            <CardContent>
              {portal.invoices.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  {t("invoices.empty")}
                </p>
              ) : (
                <div className="space-y-3">
                  {portal.invoices.map((inv) => {
                    const parsedIssued = Date.parse(inv.issuedAt)
                    const formattedIssued = Number.isNaN(parsedIssued)
                      ? inv.issuedAt
                      : dateFormatter.format(new Date(parsedIssued))

                    return (
                      <div
                        key={inv.id}
                        className="space-y-2 rounded-xl border border-border/70 bg-muted/20 p-4 text-xs"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono font-semibold text-foreground">
                                {inv.invoiceNumber}
                              </span>
                              <Badge
                                variant="secondary"
                                className="text-[10px] font-medium"
                              >
                                {inv.status}
                              </Badge>
                              {inv.isNonMonetary && (
                                <Badge
                                  variant="outline"
                                  className="border-emerald-500/35 bg-emerald-500/15 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300"
                                >
                                  {t("invoices.nonMonetaryBadge")}
                                </Badge>
                              )}
                            </div>
                            <p className="text-muted-foreground">
                              {t("invoices.subtitle", {
                                concept:
                                  inv.concept || t("invoices.defaultConcept"),
                                practitionerName: inv.practitionerName,
                              })}
                            </p>
                          </div>
                          <div className="text-right tabular-nums">
                            <p className="text-sm font-bold text-foreground">
                              {inv.totalAmount.toFixed(2)} {inv.currency}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {formattedIssued}
                            </p>
                          </div>
                        </div>

                        {inv.adjustments.length > 0 && (
                          <div className="space-y-0.5 rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-3 py-2 text-[11px]">
                            <p className="font-medium text-emerald-700 dark:text-emerald-400">
                              {t("invoices.adjustmentsLabel")}
                            </p>
                            {inv.adjustments.map((adj, idx) => (
                              <div
                                key={`${inv.id}-adj-${idx}`}
                                className="flex justify-between gap-2 text-emerald-700 tabular-nums dark:text-emerald-300"
                              >
                                <span className="truncate">
                                  {adj.label}
                                  {adj.code ? ` (${adj.code})` : ""}
                                </span>
                                <span className="font-semibold">
                                  -{Number(adj.amount_deducted ?? 0).toFixed(2)}{" "}
                                  {inv.currency}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        {inv.lineItems.length > 0 && (
                          <div className="space-y-1 rounded-lg border border-border/60 bg-background/70 px-3 py-2 text-[11px]">
                            <p className="font-medium text-muted-foreground">
                              {t("invoices.itemsLabel")}
                            </p>
                            {inv.lineItems.map((line, idx) => (
                              <div
                                key={`${inv.id}-line-${idx}`}
                                className="flex justify-between gap-2 text-muted-foreground tabular-nums"
                              >
                                <span className="truncate">
                                  {line.description} × {line.quantity}
                                </span>
                                <span className="font-medium text-foreground">
                                  {Number(line.line_total ?? 0).toFixed(2)}{" "}
                                  {inv.currency}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 5: My Profile & Partner Organization */}
        <TabsContent value="profile" className="mt-0">
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Update Own Main Profile Data */}
            <Card
              id="portal-profile"
              className="scroll-mt-20 border-t-2 border-t-teal-500/70 shadow-2xs"
            >
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2.5 text-sm font-semibold">
                  <img
                    src="/icons/module-settings.svg"
                    alt=""
                    width={28}
                    height={28}
                    aria-hidden="true"
                    className="h-7 w-7 shrink-0"
                  />
                  <span>{t("profile.title")}</span>
                </CardTitle>
                <CardDescription className="text-xs">
                  {t("profile.description")}
                </CardDescription>
              </CardHeader>

              <CardContent>
                <form onSubmit={handleProfileSave} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label
                      htmlFor="patient-profile-fullname"
                      className="text-xs"
                    >
                      {t("profile.fullNameLabel")}
                    </Label>
                    <Input
                      id="patient-profile-fullname"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="h-9 text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="patient-profile-phone" className="text-xs">
                      {t("profile.phoneLabel")}
                    </Label>
                    <Input
                      id="patient-profile-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder={t("profile.phonePlaceholder")}
                      className="h-9 text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="patient-profile-email" className="text-xs">
                      {t("profile.emailLabel")}
                    </Label>
                    <Input
                      id="patient-profile-email"
                      type="email"
                      disabled
                      value={user.email}
                      className="h-9 bg-muted/50 text-sm text-muted-foreground"
                    />
                    <p className="text-[11px] text-muted-foreground">
                      {t("profile.emailReadOnlyHint")}
                    </p>
                  </div>

                  {feedback && (
                    <Alert
                      className={
                        feedback.type === "ok"
                          ? "border-emerald-500/30 bg-emerald-500/10 py-2.5 text-emerald-700 dark:text-emerald-300"
                          : "border-destructive/30 bg-destructive/10 py-2.5 text-destructive"
                      }
                    >
                      <AlertDescription className="text-xs font-medium">
                        {feedback.msg}
                      </AlertDescription>
                    </Alert>
                  )}

                  <Separator />

                  <Button
                    type="submit"
                    disabled={isPending}
                    size="sm"
                    className="gap-1.5 bg-teal-700 text-xs font-semibold text-white hover:bg-teal-800"
                  >
                    <Save className="h-3.5 w-3.5" aria-hidden />
                    <span>
                      {isPending
                        ? t("profile.savingButton")
                        : t("profile.saveButton")}
                    </span>
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* Partner Organization (shown if linked) */}
            {portal.partner && (
              <Card className="border-t-2 border-t-emerald-500/70 shadow-2xs">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2.5 text-sm font-semibold">
                    <img
                      src="/icons/module-governance.svg"
                      alt=""
                      width={28}
                      height={28}
                      aria-hidden="true"
                      className="h-7 w-7 shrink-0"
                    />
                    <span>{t("partner.title")}</span>
                  </CardTitle>
                </CardHeader>

                <CardContent>
                  <div className="grid gap-4 text-xs sm:grid-cols-2">
                    <div className="rounded-lg border border-border/60 bg-muted/20 p-3">
                      <span className="text-[11px] text-muted-foreground">
                        {t("partner.organization")}
                      </span>
                      <p className="mt-1 font-semibold text-foreground">
                        {portal.partner.name}
                      </p>
                    </div>
                    <div className="rounded-lg border border-border/60 bg-muted/20 p-3">
                      <span className="text-[11px] text-muted-foreground">
                        {t("partner.entityType")}
                      </span>
                      <p className="mt-1 font-medium text-foreground">
                        {portal.partner.entityType}
                      </p>
                    </div>
                    <div className="rounded-lg border border-border/60 bg-muted/20 p-3">
                      <span className="text-[11px] text-muted-foreground">
                        {t("partner.affiliationCode")}
                      </span>
                      <p className="mt-1 font-mono font-medium text-foreground">
                        {portal.partner.affiliationCode || "—"}
                      </p>
                    </div>
                    <div className="rounded-lg border border-border/60 bg-muted/20 p-3">
                      <span className="text-[11px] text-muted-foreground">
                        {t("partner.contact")}
                      </span>
                      <p className="mt-1 font-medium text-foreground">
                        {portal.partner.contactEmail ||
                          portal.partner.contactPhone ||
                          portal.partner.taxId ||
                          "—"}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>

        {/* Tab: Feedback, CSAT & Guided FAQ */}
        <TabsContent value="feedback" className="mt-0">
          <PatientFeedbackHub
            patientId={portal.patientId ?? undefined}
            primaryPractitionerId={portal.assignments[0]?.practitionerId}
            loyalty={portal.loyalty}
            initialPresetSlug={feedbackPresetSlug}
            linkedAppointmentId={feedbackAppointmentId}
          />
        </TabsContent>
      </Tabs>

      <AppointmentCancelAlertDialog
        open={Boolean(cancelTargetApt)}
        onOpenChange={(next) => {
          if (!next) setCancelTargetApt(null)
        }}
        onConfirm={() => {
          if (!cancelTargetApt) return
          handleAppointmentDecision(cancelTargetApt.id, "CANCELLED")
        }}
        isPending={isAptPending}
        actorKind="patient"
        counterpartName={cancelTargetApt?.practitionerName}
        scheduledAt={cancelTargetApt?.scheduledAt}
        currentPrice={cancelTargetApt?.price ?? 0}
        currency={cancelTargetApt?.currency ?? "USD"}
      />
    </div>
  )
}
