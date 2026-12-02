"use client"

/**
 * @file reports-hub-client.tsx
 * @description Unified, role- and specialty-aware directory for Medical (`clinical_records`),
 * Dental/Orthodontics/Periodontogram (`dental_reports`), and Psychology (`psychology_reports`)
 * reports. Supports Specialty Domain Tabs, Specialist filtering, Status/Payment filtering,
 * Deep-Linked Report Detail Viewer, Sterile Print/PDF, Local Download, and Zero-PHI Sharing.
 */

import { useMemo, useState } from "react"
import Link from "next/link"
import { useLocale, useTranslations } from "next-intl"
import {
  ArrowUpRight,
  Brain,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  MoreHorizontal,
  Printer,
  Search,
  Send,
  ShieldCheck,
  Smile,
  Stethoscope,
} from "lucide-react"

import {
  ReportDetailDialog,
  type ReportDialogInitialAction,
} from "@/components/reports/report-detail-dialog"
import {
  getDomainLabel,
  type ReportDomain,
  type ReportDomainTab,
  type ReportsHubItem,
  type ReportViewerKind,
} from "@/lib/reports/unified-reports-shared"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { VitalisIcon } from "@/components/ui/vitalis-icon"
import { cn } from "@/lib/utils"

export type { ReportDomain, ReportsHubItem }

interface ReportsHubClientProps {
  items: ReportsHubItem[]
  viewerKind?: ReportViewerKind
  accessibleDomains?: ReportDomain[]
  defaultDomainTab?: ReportDomainTab
  initialDomain?: ReportDomain | null
  initialReportId?: string | null
}

export function ReportsHubClient({
  items,
  viewerKind = "SPECIALIST",
  accessibleDomains = ["MEDICAL", "DENTAL", "PSYCHOLOGY"],
  defaultDomainTab = "ALL",
  initialDomain = null,
  initialReportId = null,
}: ReportsHubClientProps) {
  const locale = useLocale()
  const isEs = locale.startsWith("es")
  const t = useTranslations("ReportsHub")
  const tPsych = useTranslations("PsychologyWorkspace")

  const [domainTab, setDomainTab] = useState<ReportDomainTab>(
    initialDomain && accessibleDomains.includes(initialDomain)
      ? initialDomain
      : defaultDomainTab
  )
  const [query, setQuery] = useState("")
  const [specialistFilter, setSpecialistFilter] = useState<string>("ALL")
  const [specialtyFilter, setSpecialtyFilter] = useState<string>("ALL")
  const [statusFilter, setStatusFilter] = useState<string>("ALL")
  const [paymentFilter, setPaymentFilter] = useState<string>("ALL")

  const [dialogTarget, setDialogTarget] = useState<{
    domain: ReportDomain
    reportId: string
    initialAction?: ReportDialogInitialAction
  } | null>(() =>
    initialDomain && initialReportId
      ? {
          domain: initialDomain,
          reportId: initialReportId,
          initialAction: "VIEW",
        }
      : null
  )

  const openReportAction = (
    item: ReportsHubItem,
    initialAction: ReportDialogInitialAction = "VIEW"
  ) => {
    setDialogTarget({
      domain: item.domain,
      reportId: item.id,
      initialAction,
    })
  }

  const domainCounts = useMemo(() => {
    const counts: Record<ReportDomainTab, number> = {
      ALL: items.length,
      MEDICAL: 0,
      DENTAL: 0,
      PSYCHOLOGY: 0,
    }
    for (const item of items) {
      counts[item.domain] += 1
    }
    return counts
  }, [items])

  const domainScopedItems = useMemo(() => {
    if (domainTab === "ALL") return items
    return items.filter((it) => it.domain === domainTab)
  }, [items, domainTab])

  const specialistOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of domainScopedItems) {
      if (item.practitionerId && item.practitionerName !== "—") {
        map.set(item.practitionerId, item.practitionerName)
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }))
  }, [domainScopedItems])

  const specialtyOptions = useMemo(() => {
    const set = new Set<string>()
    for (const item of domainScopedItems) {
      set.add(item.specialty.toUpperCase())
    }
    return Array.from(set)
  }, [domainScopedItems])

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase()
    return domainScopedItems.filter((item) => {
      if (
        specialistFilter !== "ALL" &&
        item.practitionerId !== specialistFilter
      ) {
        return false
      }
      if (
        specialtyFilter !== "ALL" &&
        item.specialty.toUpperCase() !== specialtyFilter
      ) {
        return false
      }
      if (
        statusFilter !== "ALL" &&
        item.status.toUpperCase() !== statusFilter
      ) {
        return false
      }
      if (paymentFilter === "PAID" && !item.isPaid) return false
      if (paymentFilter === "PENDING" && item.isPaid) return false

      if (!q) return true
      return (
        item.patientName.toLowerCase().includes(q) ||
        item.practitionerName.toLowerCase().includes(q) ||
        item.reportCode.toLowerCase().includes(q) ||
        (item.patientDocument?.toLowerCase().includes(q) ?? false) ||
        item.specialty.toLowerCase().includes(q) ||
        item.reportType.toLowerCase().includes(q)
      )
    })
  }, [
    domainScopedItems,
    query,
    specialistFilter,
    specialtyFilter,
    statusFilter,
    paymentFilter,
  ])

  const formatStatus = (raw: string) => {
    const upper = raw.trim().toUpperCase()
    const key = `reportStatuses.${upper}` as never
    if (tPsych.has(key)) return tPsych(key)
    if (upper === "COMPLETED") return isEs ? "Completado" : "Completed"
    return raw
  }

  const formatType = (raw: string) => {
    const upper = raw.trim().toUpperCase()
    const key = `reportTypes.${upper}` as never
    if (tPsych.has(key)) return tPsych(key)
    const dentalMapEs: Record<string, string> = {
      SOAP_CLINICAL: "Evolución Clínica SOAP",
      ORTHODONTIC_PROGRESS: "Control de Ortodoncia",
      INITIAL_ASSESSMENT: "Evaluación Inicial",
      TREATMENT_COMPLETION: "Alta Odontológica",
      RADIOLOGY_NOTE: "Informe Radiográfico",
      REFERRAL_REPORT: "Informe de Derivación",
      CLINICAL_CONSULTATION: "Consulta Médica",
      THERAPIES: "Sesión Terapéutica",
    }
    const dentalMapEn: Record<string, string> = {
      SOAP_CLINICAL: "SOAP Clinical Note",
      ORTHODONTIC_PROGRESS: "Orthodontic Progress",
      INITIAL_ASSESSMENT: "Initial Assessment",
      TREATMENT_COMPLETION: "Treatment Completion",
      RADIOLOGY_NOTE: "Radiographic Note",
      REFERRAL_REPORT: "Referral Report",
      CLINICAL_CONSULTATION: "Medical Consultation",
      THERAPIES: "Therapeutic Session",
    }
    return (
      (isEs ? dentalMapEs[upper] : dentalMapEn[upper]) ??
      upper.replace(/_/g, " ")
    )
  }

  const formatSpecialty = (raw: string) => {
    const upper = raw.trim().toUpperCase()
    const mapEs: Record<string, string> = {
      GENERAL_MEDICINE: "Medicina General",
      MEDICINE: "Medicina Clínica",
      INTERNAL_MEDICINE: "Medicina Interna",
      PEDIATRICS: "Pediatría",
      CARDIOLOGY: "Cardiología",
      DENTISTRY: "Odontología",
      ODONTOLOGY: "Odontología",
      ORTHODONTICS: "Ortodoncia",
      PERIODONTICS: "Periodoncia",
      PSYCHOLOGY: "Psicología",
      PSYCHIATRY: "Psiquiatría",
      NEURODEVELOPMENT: "Neurodesarrollo",
    }
    const mapEn: Record<string, string> = {
      GENERAL_MEDICINE: "General Medicine",
      MEDICINE: "Clinical Medicine",
      INTERNAL_MEDICINE: "Internal Medicine",
      PEDIATRICS: "Pediatrics",
      CARDIOLOGY: "Cardiology",
      DENTISTRY: "Dentistry",
      ODONTOLOGY: "Odontology",
      ORTHODONTICS: "Orthodontics",
      PERIODONTICS: "Periodontics",
      PSYCHOLOGY: "Psychology",
      PSYCHIATRY: "Psychiatry",
      NEURODEVELOPMENT: "Neurodevelopment",
    }
    return (isEs ? mapEs[upper] : mapEn[upper]) ?? raw.replace(/_/g, " ")
  }

  const showDomainTabs = accessibleDomains.length > 1
  const showSpecialistColumn =
    viewerKind === "PATIENT" ||
    viewerKind === "EXECUTIVE" ||
    specialistOptions.length > 1
  const showPatientColumn = viewerKind !== "PATIENT"

  const renderDomainBadge = (domain: ReportDomain) => {
    if (domain === "DENTAL") {
      return (
        <Smile className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
      )
    }
    if (domain === "PSYCHOLOGY") {
      return (
        <Brain className="size-3.5 shrink-0 text-violet-600 dark:text-violet-400" />
      )
    }
    return (
      <Stethoscope className="size-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
    )
  }

  const renderRowActions = (item: ReportsHubItem, compact = false) => (
    <div className="flex items-center justify-end gap-1.5">
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="h-8 gap-1.5 text-xs"
        onClick={() => openReportAction(item, "VIEW")}
      >
        <Eye className="size-3.5" />
        {t("actions.viewReport")}
      </Button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className={cn("size-8 shrink-0", compact && "border")}
            aria-label={t("actions.moreActionsAria")}
          >
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem
            onClick={() => openReportAction(item, "VIEW")}
            className="gap-2 text-xs"
          >
            <Eye className="size-3.5" />
            {t("actions.viewFullDetail")}
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => openReportAction(item, "PRINT")}
            className="gap-2 text-xs"
          >
            <Printer className="size-3.5" />
            {t("actions.printPdf")}
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => openReportAction(item, "DOWNLOAD_HTML")}
            className="gap-2 text-xs"
          >
            <Download className="size-3.5" />
            {t("actions.downloadHtml")}
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => openReportAction(item, "SHARE")}
            className="gap-2 text-xs"
          >
            <Send className="size-3.5" />
            {t("actions.shareChannels")}
          </DropdownMenuItem>
          {viewerKind !== "PATIENT" && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild className="gap-2 text-xs">
                <Link href={item.href}>
                  <ArrowUpRight className="size-3.5" />
                  {t("actions.openPatientChart")}
                </Link>
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )

  return (
    <div className="space-y-4">
      {/* Multi-Specialty Domain Tabs (for Patients, Directors/Admins/Heads, and Multi-Domain Clinicians) */}
      {showDomainTabs && (
        <div
          role="tablist"
          aria-label={t("tabs.ariaLabel")}
          className="flex items-center gap-1.5 overflow-x-auto rounded-xl border bg-card p-1.5 shadow-2xs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={domainTab === "ALL"}
            onClick={() => {
              setDomainTab("ALL")
              setSpecialtyFilter("ALL")
              setSpecialistFilter("ALL")
            }}
            className={cn(
              "inline-flex min-h-9 shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
              domainTab === "ALL"
                ? "bg-teal-500/12 font-semibold text-teal-800 ring-1 ring-teal-500/30 dark:text-teal-200"
                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
            )}
          >
            <VitalisIcon name="records" size="xs" active={domainTab === "ALL"} />
            <span>{t("tabs.allDomains")}</span>
            <Badge variant="secondary" className="h-5 px-1.5 font-mono text-[10px]">
              {domainCounts.ALL}
            </Badge>
          </button>

          {accessibleDomains.includes("MEDICAL") && (
            <button
              type="button"
              role="tab"
              aria-selected={domainTab === "MEDICAL"}
              onClick={() => {
                setDomainTab("MEDICAL")
                setSpecialtyFilter("ALL")
                setSpecialistFilter("ALL")
              }}
              className={cn(
                "inline-flex min-h-9 shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                domainTab === "MEDICAL"
                  ? "bg-sky-500/12 font-semibold text-sky-800 ring-1 ring-sky-500/30 dark:text-sky-200"
                  : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
              )}
            >
              <VitalisIcon
                name="records"
                size="xs"
                active={domainTab === "MEDICAL"}
              />
              <span>{t("tabs.medicalDomain")}</span>
              <Badge
                variant="secondary"
                className="h-5 px-1.5 font-mono text-[10px]"
              >
                {domainCounts.MEDICAL}
              </Badge>
            </button>
          )}

          {accessibleDomains.includes("DENTAL") && (
            <button
              type="button"
              role="tab"
              aria-selected={domainTab === "DENTAL"}
              onClick={() => {
                setDomainTab("DENTAL")
                setSpecialtyFilter("ALL")
                setSpecialistFilter("ALL")
              }}
              className={cn(
                "inline-flex min-h-9 shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                domainTab === "DENTAL"
                  ? "bg-emerald-500/12 font-semibold text-emerald-800 ring-1 ring-emerald-500/30 dark:text-emerald-200"
                  : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
              )}
            >
              <VitalisIcon
                name="odontology"
                size="xs"
                active={domainTab === "DENTAL"}
              />
              <span>{t("tabs.dentalDomain")}</span>
              <Badge
                variant="secondary"
                className="h-5 px-1.5 font-mono text-[10px]"
              >
                {domainCounts.DENTAL}
              </Badge>
            </button>
          )}

          {accessibleDomains.includes("PSYCHOLOGY") && (
            <button
              type="button"
              role="tab"
              aria-selected={domainTab === "PSYCHOLOGY"}
              onClick={() => {
                setDomainTab("PSYCHOLOGY")
                setSpecialtyFilter("ALL")
                setSpecialistFilter("ALL")
              }}
              className={cn(
                "inline-flex min-h-9 shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                domainTab === "PSYCHOLOGY"
                  ? "bg-violet-500/12 font-semibold text-violet-800 ring-1 ring-violet-500/30 dark:text-violet-200"
                  : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
              )}
            >
              <VitalisIcon
                name="psychology"
                size="xs"
                active={domainTab === "PSYCHOLOGY"}
              />
              <span>{t("tabs.psychologyDomain")}</span>
              <Badge
                variant="secondary"
                className="h-5 px-1.5 font-mono text-[10px]"
              >
                {domainCounts.PSYCHOLOGY}
              </Badge>
            </button>
          )}
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 rounded-xl border bg-card p-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              viewerKind === "PATIENT"
                ? t("filters.searchPatientViewPlaceholder")
                : t("filters.searchClinicianPlaceholder")
            }
            className="h-9 pl-9 text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {showSpecialistColumn && specialistOptions.length > 0 && (
            <Select
              value={specialistFilter}
              onValueChange={setSpecialistFilter}
            >
              <SelectTrigger className="h-9 w-full text-xs sm:w-44">
                <SelectValue placeholder={t("filters.specialistPlaceholder")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">
                  {t("filters.allSpecialists")}
                </SelectItem>
                {specialistOptions.map((sp) => (
                  <SelectItem key={sp.id} value={sp.id}>
                    {sp.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {specialtyOptions.length > 1 && (
            <Select value={specialtyFilter} onValueChange={setSpecialtyFilter}>
              <SelectTrigger className="h-9 w-full text-xs sm:w-40">
                <SelectValue placeholder={t("filters.specialtyPlaceholder")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">
                  {t("filters.allSpecialties")}
                </SelectItem>
                {specialtyOptions.map((spec) => (
                  <SelectItem key={spec} value={spec}>
                    {formatSpecialty(spec)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {viewerKind !== "PATIENT" && (
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="h-9 w-full text-xs sm:w-36">
                <SelectValue placeholder={t("filters.statusPlaceholder")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">{t("filters.allStatuses")}</SelectItem>
                <SelectItem value="FINALIZED">
                  {t("filters.statusFinalized")}
                </SelectItem>
                <SelectItem value="COMPLETED">
                  {t("filters.statusCompleted")}
                </SelectItem>
                <SelectItem value="DRAFT">
                  {t("filters.statusDraft")}
                </SelectItem>
                <SelectItem value="AMENDED">
                  {t("filters.statusAmended")}
                </SelectItem>
              </SelectContent>
            </Select>
          )}

          <Select value={paymentFilter} onValueChange={setPaymentFilter}>
            <SelectTrigger className="h-9 w-full text-xs sm:w-36">
              <SelectValue placeholder={t("filters.paymentPlaceholder")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t("filters.allPayments")}</SelectItem>
              <SelectItem value="PAID">{t("filters.paymentPaid")}</SelectItem>
              <SelectItem value="PENDING">
                {t("filters.paymentPending")}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Empty State */}
      {filteredItems.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed bg-card/50 px-6 py-14 text-center">
          <FileText className="mb-3 size-8 text-muted-foreground/60" />
          <p className="text-sm font-medium text-foreground">
            {t("empty.title")}
          </p>
          <p className="mt-1 max-w-md text-xs text-muted-foreground">
            {viewerKind === "PATIENT"
              ? t("empty.patientSubtitle")
              : t("empty.clinicianSubtitle")}
          </p>
        </div>
      ) : (
        <>
          {/* Mobile Cards */}
          <div className="grid gap-3 md:hidden">
            {filteredItems.map((item) => {
              const isFinalized =
                item.status.toUpperCase() === "FINALIZED" ||
                item.status.toUpperCase() === "COMPLETED"
              return (
                <div
                  key={`${item.domain}-${item.id}`}
                  className="rounded-xl border bg-card p-4 shadow-2xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        {renderDomainBadge(item.domain)}
                        <button
                          type="button"
                          onClick={() => openReportAction(item, "VIEW")}
                          className="truncate font-mono text-xs font-semibold text-foreground underline-offset-2 hover:underline"
                        >
                          {item.reportCode}
                        </button>
                        {item.isSigned && (
                          <ShieldCheck className="size-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
                        )}
                      </div>

                      {showPatientColumn ? (
                        <p className="mt-1 truncate text-sm font-semibold">
                          {item.patientName}
                        </p>
                      ) : (
                        <p className="mt-1 truncate text-sm font-semibold">
                          {getDomainLabel(item.domain, isEs)}
                        </p>
                      )}

                      {showSpecialistColumn && (
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {t("table.specialist")}: {item.practitionerName}
                        </p>
                      )}
                    </div>

                    <Badge
                      variant="outline"
                      className={cn(
                        "shrink-0 text-[10px]",
                        isFinalized
                          ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          : "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                      )}
                    >
                      {formatStatus(item.status)}
                    </Badge>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <Badge variant="secondary" className="text-[10px]">
                      {formatSpecialty(item.specialty)}
                    </Badge>
                    <span>
                      {t("detail.sessionLabel", { number: item.sessionNumber })}
                    </span>
                    <span>·</span>
                    <span>{formatType(item.reportType)}</span>
                    {item.evaluationDate && (
                      <>
                        <span>·</span>
                        <span className="font-mono">{item.evaluationDate}</span>
                      </>
                    )}
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 border-t pt-2.5">
                    {item.isPaid ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="size-3.5" />
                        {item.currency && item.price !== null
                          ? `${item.currency} ${item.price.toFixed(2)}`
                          : t("filters.paymentPaid")}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <Clock className="size-3.5" />
                        {t("filters.paymentPending")}
                      </span>
                    )}

                    {renderRowActions(item, true)}
                  </div>
                </div>
              )
            })}
          </div>

          {/* Desktop / Tablet Structured Table */}
          <div className="hidden overflow-hidden rounded-xl border bg-card md:block">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead className="w-[180px]">
                    {t("table.code")}
                  </TableHead>
                  {showPatientColumn && (
                    <TableHead>{t("table.patient")}</TableHead>
                  )}
                  {showSpecialistColumn && (
                    <TableHead>{t("table.specialist")}</TableHead>
                  )}
                  <TableHead>{t("table.specialty")}</TableHead>
                  <TableHead>{t("table.sessionAndType")}</TableHead>
                  <TableHead className="w-[115px]">
                    {t("table.date")}
                  </TableHead>
                  <TableHead className="w-[125px]">
                    {t("table.status")}
                  </TableHead>
                  <TableHead className="w-[130px]">
                    {t("table.payment")}
                  </TableHead>
                  <TableHead className="w-[155px] text-right">
                    {t("table.actions")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredItems.map((item) => {
                  const isFinalized =
                    item.status.toUpperCase() === "FINALIZED" ||
                    item.status.toUpperCase() === "COMPLETED"
                  return (
                    <TableRow key={`${item.domain}-${item.id}`}>
                      <TableCell className="font-mono text-xs font-semibold">
                        <div className="flex items-center gap-1.5">
                          {renderDomainBadge(item.domain)}
                          <button
                            type="button"
                            onClick={() => openReportAction(item, "VIEW")}
                            className="truncate text-left underline-offset-2 hover:text-teal-600 hover:underline dark:hover:text-teal-400"
                          >
                            {item.reportCode}
                          </button>
                          {item.isSigned && (
                            <span title="SHA-256">
                              <ShieldCheck className="size-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
                            </span>
                          )}
                        </div>
                      </TableCell>

                      {showPatientColumn && (
                        <TableCell>
                          <div className="font-medium text-foreground">
                            {item.patientName}
                          </div>
                          {item.patientDocument && (
                            <div className="font-mono text-[11px] text-muted-foreground">
                              {item.patientDocument}
                            </div>
                          )}
                        </TableCell>
                      )}

                      {showSpecialistColumn && (
                        <TableCell>
                          <div className="text-xs font-medium text-foreground">
                            {item.practitionerName}
                          </div>
                          {item.practitionerSpecialty && (
                            <div className="text-[11px] text-muted-foreground">
                              {formatSpecialty(item.practitionerSpecialty)}
                            </div>
                          )}
                        </TableCell>
                      )}

                      <TableCell>
                        <Badge variant="secondary" className="text-[11px]">
                          {formatSpecialty(item.specialty)}
                        </Badge>
                      </TableCell>

                      <TableCell className="text-xs">
                        <div className="font-medium">
                          {t("detail.sessionLabel", {
                            number: item.sessionNumber,
                          })}
                        </div>
                        <div className="text-muted-foreground">
                          {formatType(item.reportType)}
                        </div>
                      </TableCell>

                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {item.evaluationDate || "—"}
                      </TableCell>

                      <TableCell>
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[11px]",
                            isFinalized
                              ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                              : "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                          )}
                        >
                          {formatStatus(item.status)}
                        </Badge>
                      </TableCell>

                      <TableCell className="text-xs">
                        {item.isPaid ? (
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="size-3.5" />
                            {item.currency && item.price !== null
                              ? `${item.currency} ${item.price.toFixed(2)}`
                              : t("filters.paymentPaid")}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-muted-foreground">
                            <Clock className="size-3.5" />
                            {t("filters.paymentPending")}
                          </span>
                        )}
                      </TableCell>

                      <TableCell className="text-right">
                        {renderRowActions(item)}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        </>
      )}

      <ReportDetailDialog
        open={dialogTarget !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) setDialogTarget(null)
        }}
        reportTarget={dialogTarget}
      />
    </div>
  )
}
