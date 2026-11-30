"use client"

/**
 * @file psychology-workspace-client.tsx
 * @description Psychologist-context client workspace for managing the patient's
 * longitudinal psychology record, creating/editing F.P.V.-structured reports,
 * settling per-report/session payments, and inspecting complete reports via
 * PsychologyReportView.
 */

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { Controller, useForm, type Resolver } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import {
  Brain,
  ChevronDown,
  Eye,
  FilePlus2,
  FileText,
  Loader2,
  Save,
  ShieldCheck,
  User,
} from "lucide-react"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

import { PsychologyReportView } from "@/components/clinical/psychology-report-view"
import { extractReportBillingSummary } from "@/components/psychology/psychology-report-payment-dialog"
import { PsychologyReportPaymentTrigger } from "@/components/psychology/psychology-report-payment-trigger"
import {
  createPsychologyReportSchema,
  PSYCHOLOGY_RECORD_STATUSES,
  PSYCHOLOGY_REPORT_STATUSES,
  PSYCHOLOGY_REPORT_TYPES,
  PSYCHOLOGY_SPECIALTIES,
  REPORT_COUNTRY_CODES,
  upsertPsychologyRecordSchema,
  type CreatePsychologyReportInput,
  type UpsertPsychologyRecordInput,
} from "@/lib/schemas/psychology"
import {
  createPsychologyReportAction,
  upsertPsychologyRecordAction,
} from "@/app/actions/psychology"
import { cn } from "@/lib/utils"
import type { CrudScope } from "@/lib/auth/permissions"
import type { PsychologyReportMetadata } from "@/lib/types/dashboard"
import type {
  PsychologyPatientSummary,
  PsychologyReport,
  PsychologyWorkspaceData,
} from "@/lib/types/psychology"

interface PsychologyWorkspaceClientProps {
  workspace: PsychologyWorkspaceData
  currentUserId: string
  scope: CrudScope
}

type WorkspaceTab = "record" | "reports" | "preview"

function splitLines(raw?: string | null): string[] {
  if (!raw) return []
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
}

function joinLines(items?: string[] | null): string {
  return Array.isArray(items) ? items.join("\n") : ""
}

function formatAreaMapLines(
  raw?: Record<string, string | undefined> | null
): string {
  if (!raw || typeof raw !== "object") return ""
  return Object.entries(raw)
    .filter(([, val]) => typeof val === "string" && val.trim().length > 0)
    .map(([key, val]) => `${key.replace(/_/g, " ")}: ${String(val).trim()}`)
    .join("\n")
}

function mapReportToViewMetadata(
  rep: PsychologyReport,
  patient: PsychologyPatientSummary,
  appliedTestsPrefix: string
): PsychologyReportMetadata {
  const cognitiveLines = formatAreaMapLines(rep.cognitive_affective_areas)
  const testsCombined = [
    rep.tests_summary?.trim(),
    rep.applied_tests.length > 0
      ? `${appliedTestsPrefix} ${rep.applied_tests.join(", ")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n")

  return {
    report_code: rep.report_code,
    evaluation_date: rep.evaluation_date,
    patient_birth_date: patient.date_of_birth ?? undefined,
    patient_age: rep.patient_age_at_eval ?? patient.computed_age ?? undefined,
    education_level: rep.education_level ?? undefined,
    motive_of_consultation: rep.motive_of_consultation ?? undefined,
    exploration_methods: rep.exploration_methods,
    physical_appearance: rep.physical_appearance ?? undefined,
    behavior_during_evaluation: rep.behavior_during_evaluation ?? undefined,
    cognitive_affective_areas: cognitiveLines || undefined,
    tests_summary: testsCombined || undefined,
    primary_diagnosis: rep.primary_diagnosis ?? undefined,
    general_conclusion: rep.general_conclusion ?? undefined,
    recommendations: rep.recommendations,
    intervention_areas: {
      cognitive_academic: rep.intervention_areas?.cognitive_academic,
      communicative_social: rep.intervention_areas?.communicative_social,
      environmental_guidelines:
        rep.intervention_areas?.environmental_guidelines,
      follow_up_and_goals: rep.intervention_areas?.follow_up_and_goals,
    },
    professional_signature: {
      name: rep.professional_signature?.name,
      credential: rep.professional_signature?.credential,
      location: rep.professional_signature?.location,
    },
    general_data: {
      evaluation_date: rep.evaluation_date,
      report_date: rep.report_date,
      birth_date: patient.date_of_birth ?? undefined,
      age: rep.patient_age_at_eval ?? patient.computed_age ?? undefined,
      schooling: rep.education_level ?? undefined,
      consultation_reason: rep.motive_of_consultation ?? undefined,
      exploration_methods: rep.exploration_methods,
    },
    psychological_exploration: {
      physical_appearance: rep.physical_appearance ?? undefined,
      behavior_during_evaluation: rep.behavior_during_evaluation ?? undefined,
      cognitive_and_affective_areas: cognitiveLines || undefined,
    },
    tests_and_results: {
      test_summary: testsCombined || undefined,
    },
    conclusions_and_suggestions: {
      general_conclusion: rep.general_conclusion ?? undefined,
      recommendations: rep.recommendations,
    },
  }
}

export function PsychologyWorkspaceClient({
  workspace,
  scope,
}: PsychologyWorkspaceClientProps) {
  const t = useTranslations("PsychologyWorkspace")
  const router = useRouter()
  const { patient, record, reports, nextSessionNumber } = workspace

  const canWrite = scope.canCreate || scope.canUpdate
  const todayIso = new Date().toISOString().slice(0, 10)

  const formatReportStatus = (rawStatus: string) => {
    const normalized = rawStatus.trim().toUpperCase()
    const key = `reportStatuses.${normalized}` as never
    return t.has(key) ? t(key) : rawStatus
  }

  const formatRecordStatus = (rawStatus: string) => {
    const normalized = rawStatus.trim().toUpperCase()
    const key = `recordStatuses.${normalized}` as never
    return t.has(key) ? t(key) : rawStatus
  }

  const formatReportType = (rawType: string) => {
    const normalized = rawType.trim().toUpperCase()
    const key = `reportTypes.${normalized}` as never
    return t.has(key) ? t(key) : rawType
  }

  const activeDraftReport = useMemo(
    () =>
      reports.find((rep) => rep.status.trim().toUpperCase() === "DRAFT") ??
      null,
    [reports]
  )

  const translateDynamic = (
    key: string,
    values?: Record<string, string | number>
  ): string | null => {
    const typedKey = key as Parameters<typeof t>[0]
    if (!t.has(typedKey)) return null
    return (t as (k: string, v?: Record<string, string | number>) => string)(
      key,
      values
    )
  }

  const getActiveDraftBlockingMessage = (draft: PsychologyReport) =>
    translateDynamic("reportForm.activeDraftBlockingAlert", {
      session: draft.session_number,
      code: draft.report_code,
    }) ??
    `Session #${draft.session_number} (${draft.report_code}) is currently a draft. Finalize it before creating a new report.`

  const getActiveDraftRailMessage = (draft: PsychologyReport) =>
    translateDynamic("reportForm.activeDraftRailHint", {
      session: draft.session_number,
    }) ??
    `Finalize draft #${draft.session_number} before starting a new report.`

  const [reportsPanelOpen, setReportsPanelOpen] = useState(reports.length === 0)
  const [activeTab, setActiveTab] = useState<WorkspaceTab>(
    record ? "reports" : "record"
  )
  const [editingReport, setEditingReport] = useState<PsychologyReport | null>(
    null
  )
  const [selectedPreviewReportId, setSelectedPreviewReportId] = useState<
    string | null
  >(reports[0]?.id ?? null)

  const activePreviewReport = useMemo(() => {
    if (reports.length === 0) return null
    return reports.find((r) => r.id === selectedPreviewReportId) ?? reports[0]
  }, [reports, selectedPreviewReportId])

  const activePreviewBilling = useMemo(() => {
    if (!activePreviewReport) return null
    return extractReportBillingSummary(activePreviewReport)
  }, [activePreviewReport])

  // --- Longitudinal Record Form ---
  const [recordSaving, setRecordSaving] = useState(false)
  const [recordMessage, setRecordMessage] = useState<{
    type: "success" | "error"
    text: string
  } | null>(null)

  const recordForm = useForm<UpsertPsychologyRecordInput>({
    resolver: zodResolver(
      upsertPsychologyRecordSchema
    ) as Resolver<UpsertPsychologyRecordInput>,
    defaultValues: {
      id: record?.id,
      patient_id: patient.id,
      specialty: record?.specialty ?? "PSYCHOLOGY",
      country_code: record?.country_code ?? "VE",
      regulatory_body: record?.regulatory_body ?? "FPV",
      motive_of_consultation: record?.motive_of_consultation ?? "",
      background_summary: record?.background_summary ?? "",
      education_level: record?.education_level ?? "",
      occupation: record?.occupation ?? "",
      therapeutic_approach: record?.therapeutic_approach ?? "",
      treatment_plan: record?.treatment_plan ?? "",
      treatment_goals: record?.treatment_goals ?? [],
      current_diagnosis: record?.current_diagnosis ?? "",
      secondary_diagnoses: record?.secondary_diagnoses ?? [],
      status: record?.status ?? "ACTIVE",
      metadata: record?.metadata ?? {},
    },
  })

  const [goalsText, setGoalsText] = useState<string>(
    joinLines(record?.treatment_goals)
  )
  const [secondaryDiagText, setSecondaryDiagText] = useState<string>(
    joinLines(record?.secondary_diagnoses)
  )

  const handleRecordSubmit = async (values: UpsertPsychologyRecordInput) => {
    if (!canWrite) return
    setRecordSaving(true)
    setRecordMessage(null)

    try {
      await upsertPsychologyRecordAction({
        ...values,
        id: record?.id,
        patient_id: patient.id,
        treatment_goals: splitLines(goalsText),
        secondary_diagnoses: splitLines(secondaryDiagText),
      })
      setRecordMessage({
        type: "success",
        text: t("recordForm.savedSuccess"),
      })
      router.refresh()
    } catch (err) {
      setRecordMessage({
        type: "error",
        text: err instanceof Error ? err.message : t("recordForm.saveError"),
      })
    } finally {
      setRecordSaving(false)
    }
  }

  // --- F.P.V. Report Form ---
  const [reportSaving, setReportSaving] = useState(false)
  const [reportMessage, setReportMessage] = useState<{
    type: "success" | "error"
    text: string
  } | null>(null)

  const buildReportDefaults = (
    target?: PsychologyReport | null
  ): CreatePsychologyReportInput => ({
    id: target?.id,
    psychology_record_id: record?.id ?? "",
    appointment_id: target?.appointment_id ?? null,
    patient_id: patient.id,
    country_code: target?.country_code ?? record?.country_code ?? "VE",
    regulatory_body:
      target?.regulatory_body ?? record?.regulatory_body ?? "FPV",
    session_number: target?.session_number ?? nextSessionNumber,
    report_type: target?.report_type ?? "SESSION_REPORT",
    evaluation_date: target?.evaluation_date?.slice(0, 10) ?? todayIso,
    evaluation_period: target?.evaluation_period ?? "",
    report_date: target?.report_date?.slice(0, 10) ?? todayIso,
    education_level: target?.education_level ?? record?.education_level ?? "",
    motive_of_consultation:
      target?.motive_of_consultation ?? record?.motive_of_consultation ?? "",
    exploration_methods: target?.exploration_methods ?? [],
    physical_appearance: target?.physical_appearance ?? "",
    behavior_during_evaluation: target?.behavior_during_evaluation ?? "",
    cognitive_affective_areas: target?.cognitive_affective_areas ?? {},
    applied_tests: target?.applied_tests ?? [],
    tests_summary: target?.tests_summary ?? "",
    primary_diagnosis:
      target?.primary_diagnosis ?? record?.current_diagnosis ?? "",
    secondary_diagnoses:
      target?.secondary_diagnoses ?? record?.secondary_diagnoses ?? [],
    general_conclusion: target?.general_conclusion ?? "",
    recommendations: target?.recommendations ?? [],
    intervention_areas: {
      cognitive_academic: target?.intervention_areas?.cognitive_academic ?? "",
      communicative_social:
        target?.intervention_areas?.communicative_social ?? "",
      environmental_guidelines:
        target?.intervention_areas?.environmental_guidelines ?? "",
      follow_up_and_goals:
        target?.intervention_areas?.follow_up_and_goals ?? "",
    },
    practice_location: target?.professional_signature?.location ?? "",
    status: target?.status ?? "DRAFT",
  })

  const reportForm = useForm<CreatePsychologyReportInput>({
    resolver: zodResolver(
      createPsychologyReportSchema
    ) as Resolver<CreatePsychologyReportInput>,
    defaultValues: buildReportDefaults(null),
  })

  const [methodsText, setMethodsText] = useState("")
  const [testsText, setTestsText] = useState("")
  const [recommendationsText, setRecommendationsText] = useState("")

  const loadReportIntoForm = (rep: PsychologyReport) => {
    setEditingReport(rep)
    reportForm.reset(buildReportDefaults(rep))
    setMethodsText(joinLines(rep.exploration_methods))
    setTestsText(joinLines(rep.applied_tests))
    setRecommendationsText(joinLines(rep.recommendations))
  }

  const handleSelectReportForEdit = (rep: PsychologyReport) => {
    setReportMessage(null)
    loadReportIntoForm(rep)
    setActiveTab("reports")
  }

  const handleOpenReportPreview = (rep: PsychologyReport) => {
    setSelectedPreviewReportId(rep.id)
    setActiveTab("preview")
  }

  const handleStartNewReport = () => {
    if (activeDraftReport) {
      loadReportIntoForm(activeDraftReport)
      setReportMessage({
        type: "error",
        text: getActiveDraftBlockingMessage(activeDraftReport),
      })
      setActiveTab("reports")
      return
    }

    setEditingReport(null)
    setReportMessage(null)
    reportForm.reset(buildReportDefaults(null))
    setMethodsText("")
    setTestsText("")
    setRecommendationsText("")
  }

  const handleReportSubmit = async (values: CreatePsychologyReportInput) => {
    if (!canWrite) return
    if (!record?.id) {
      setReportMessage({
        type: "error",
        text: t("reportForm.requireRecordFirst"),
      })
      setActiveTab("record")
      return
    }

    if (!editingReport && activeDraftReport) {
      loadReportIntoForm(activeDraftReport)
      setReportMessage({
        type: "error",
        text: getActiveDraftBlockingMessage(activeDraftReport),
      })
      return
    }

    setReportSaving(true)
    setReportMessage(null)

    try {
      const res = await createPsychologyReportAction({
        ...values,
        id: editingReport?.id,
        psychology_record_id: record.id,
        patient_id: patient.id,
        exploration_methods: splitLines(methodsText),
        applied_tests: splitLines(testsText),
        recommendations: splitLines(recommendationsText),
        intervention_areas: {
          cognitive_academic:
            values.intervention_areas?.cognitive_academic?.trim() || undefined,
          communicative_social:
            values.intervention_areas?.communicative_social?.trim() ||
            undefined,
          environmental_guidelines:
            values.intervention_areas?.environmental_guidelines?.trim() ||
            undefined,
          follow_up_and_goals:
            values.intervention_areas?.follow_up_and_goals?.trim() || undefined,
        },
      })
      if (res?.reportId) {
        setSelectedPreviewReportId(res.reportId)
      }
      setReportMessage({
        type: "success",
        text: editingReport
          ? t("reportForm.updatedSuccess")
          : t("reportForm.createdSuccess"),
      })
      setEditingReport(null)
      reportForm.reset(buildReportDefaults(null))
      setMethodsText("")
      setTestsText("")
      setRecommendationsText("")
      router.refresh()
    } catch (err) {
      setReportMessage({
        type: "error",
        text: err instanceof Error ? err.message : t("reportForm.saveError"),
      })
    } finally {
      setReportSaving(false)
    }
  }

  const defaultRegulatoryBody = t("defaults.regulatoryBody")
  const registeredReportsHeading =
    translateDynamic("reportForm.registeredReportsToggle", {
      count: reports.length,
    }) ?? `${t("reportForm.registeredReportsTitle")} (${reports.length})`

  const recordFormErrors = Object.values(recordForm.formState.errors)
    .map((e) => e?.message)
    .filter((m): m is string => Boolean(m))

  const reportFormErrors = Object.values(reportForm.formState.errors)
    .map((e) => e?.message)
    .filter((m): m is string => Boolean(m))

  return (
    <div className="flex w-full min-w-0 flex-col gap-3.5 sm:gap-4">
      {/* Compact Patient Context Header */}
      <div className="flex flex-col gap-2.5 rounded-2xl border bg-card px-4 py-3 shadow-2xs sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-600/10 text-teal-700 dark:text-teal-300">
            <Brain className="h-4 w-4" aria-hidden />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-base font-bold text-foreground sm:text-lg">
                {patient.full_name}
              </h1>
              <Badge variant="outline" className="font-mono text-[11px]">
                {patient.document_type}: {patient.document_number}
              </Badge>
              {patient.computed_age && (
                <Badge variant="secondary" className="text-[11px]">
                  <User className="mr-1 h-3 w-3" aria-hidden />
                  {patient.computed_age}
                </Badge>
              )}
            </div>
            <p className="truncate text-[11px] text-muted-foreground">
              {record
                ? t("recordSummary", {
                    code: record.record_code,
                    country: record.country_code,
                    body: record.regulatory_body ?? defaultRegulatoryBody,
                  })
                : t("noRecordYet")}
            </p>
          </div>
        </div>

        <Badge className="w-fit bg-teal-700 text-[11px] text-white hover:bg-teal-700">
          <ShieldCheck className="mr-1 h-3.5 w-3.5" aria-hidden />
          {t("suiteBadge")}
        </Badge>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as WorkspaceTab)}
        className="w-full min-w-0 space-y-3.5"
      >
        {/* Distinct, Calm Tab Palette */}
        <TabsList className="h-auto w-full justify-start gap-1.5 overflow-x-auto rounded-xl border bg-muted/40 p-1 sm:w-fit">
          <TabsTrigger
            value="record"
            className="gap-2 rounded-lg border border-transparent px-3 py-1.5 text-xs font-medium transition-colors data-[state=active]:border-indigo-500/35 data-[state=active]:bg-indigo-500/12 data-[state=active]:text-indigo-700 data-[state=active]:shadow-none dark:data-[state=active]:text-indigo-300"
          >
            <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>{t("tabs.record")}</span>
          </TabsTrigger>
          <TabsTrigger
            value="reports"
            className="gap-2 rounded-lg border border-transparent px-3 py-1.5 text-xs font-medium transition-colors data-[state=active]:border-teal-600/35 data-[state=active]:bg-teal-600/12 data-[state=active]:text-teal-700 data-[state=active]:shadow-none dark:data-[state=active]:text-teal-300"
          >
            <FilePlus2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>{t("tabs.reports", { count: reports.length })}</span>
          </TabsTrigger>
          <TabsTrigger
            value="preview"
            className="gap-2 rounded-lg border border-transparent px-3 py-1.5 text-xs font-medium transition-colors data-[state=active]:border-amber-600/35 data-[state=active]:bg-amber-500/12 data-[state=active]:text-amber-800 data-[state=active]:shadow-none dark:data-[state=active]:text-amber-300"
          >
            <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>{t("tabs.preview")}</span>
          </TabsTrigger>
        </TabsList>

        {/* --- TAB 1: LONGITUDINAL PSYCHOLOGY RECORD --- */}
        <TabsContent value="record" className="mt-0">
          <form
            onSubmit={recordForm.handleSubmit(handleRecordSubmit)}
            className="space-y-4 rounded-2xl border border-indigo-500/20 bg-card p-4 shadow-2xs sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2.5">
              <div>
                <h2 className="text-sm font-bold text-indigo-800 sm:text-base dark:text-indigo-300">
                  {t("recordForm.title")}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {t("recordForm.subtitle")}
                </p>
              </div>
              {record?.record_code && (
                <Badge
                  variant="outline"
                  className="border-indigo-500/30 font-mono text-xs text-indigo-700 dark:text-indigo-300"
                >
                  {record.record_code}
                </Badge>
              )}
            </div>

            {recordMessage && (
              <div
                role="alert"
                className={cn(
                  "rounded-lg border px-3.5 py-2 text-xs font-medium",
                  recordMessage.type === "success"
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    : "border-destructive/30 bg-destructive/10 text-destructive"
                )}
              >
                {recordMessage.text}
              </div>
            )}

            {recordFormErrors.length > 0 && (
              <div
                role="alert"
                className="rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-2 text-xs text-destructive"
              >
                {recordFormErrors.join(" · ")}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1">
                <Label className="text-xs">{t("recordForm.specialty")}</Label>
                <Controller
                  control={recordForm.control}
                  name="specialty"
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={!canWrite}
                    >
                      <SelectTrigger className="h-8 w-full text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PSYCHOLOGY_SPECIALTIES.map((sp) => (
                          <SelectItem key={sp} value={sp}>
                            {sp}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">{t("recordForm.countryCode")}</Label>
                <Controller
                  control={recordForm.control}
                  name="country_code"
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={!canWrite}
                    >
                      <SelectTrigger className="h-8 w-full text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {REPORT_COUNTRY_CODES.map((code) => (
                          <SelectItem key={code} value={code}>
                            {code}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">
                  {t("recordForm.regulatoryBody")}
                </Label>
                <Input
                  {...recordForm.register("regulatory_body")}
                  disabled={!canWrite}
                  placeholder={t("recordForm.regulatoryBodyPlaceholder")}
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">{t("recordForm.status")}</Label>
                <Controller
                  control={recordForm.control}
                  name="status"
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={!canWrite}
                    >
                      <SelectTrigger className="h-8 w-full text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PSYCHOLOGY_RECORD_STATUSES.map((st) => (
                          <SelectItem key={st} value={st}>
                            {formatRecordStatus(st)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">
                  {t("recordForm.educationLevel")}
                </Label>
                <Input
                  {...recordForm.register("education_level")}
                  disabled={!canWrite}
                  placeholder={t("recordForm.educationLevelPlaceholder")}
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">{t("recordForm.occupation")}</Label>
                <Input
                  {...recordForm.register("occupation")}
                  disabled={!canWrite}
                  placeholder={t("recordForm.occupationPlaceholder")}
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs">
                  {t("recordForm.therapeuticApproach")}
                </Label>
                <Input
                  {...recordForm.register("therapeutic_approach")}
                  disabled={!canWrite}
                  placeholder={t("recordForm.therapeuticApproachPlaceholder")}
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs">
                  {t("recordForm.motiveOfConsultation")}
                </Label>
                <Textarea
                  rows={2}
                  {...recordForm.register("motive_of_consultation")}
                  disabled={!canWrite}
                  className="text-xs"
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs">
                  {t("recordForm.backgroundSummary")}
                </Label>
                <Textarea
                  rows={2}
                  {...recordForm.register("background_summary")}
                  disabled={!canWrite}
                  className="text-xs"
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs">
                  {t("recordForm.currentDiagnosis")}
                </Label>
                <Textarea
                  rows={2}
                  {...recordForm.register("current_diagnosis")}
                  disabled={!canWrite}
                  className="text-xs"
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs">
                  {t("recordForm.treatmentPlan")}
                </Label>
                <Textarea
                  rows={2}
                  {...recordForm.register("treatment_plan")}
                  disabled={!canWrite}
                  className="text-xs"
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs">
                  {t("recordForm.treatmentGoals")}
                </Label>
                <Textarea
                  rows={2}
                  value={goalsText}
                  onChange={(e) => setGoalsText(e.target.value)}
                  disabled={!canWrite}
                  className="text-xs"
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs">
                  {t("recordForm.secondaryDiagnoses")}
                </Label>
                <Textarea
                  rows={2}
                  value={secondaryDiagText}
                  onChange={(e) => setSecondaryDiagText(e.target.value)}
                  disabled={!canWrite}
                  className="text-xs"
                />
              </div>
            </div>

            {canWrite && (
              <div className="flex justify-end border-t pt-3">
                <Button
                  type="submit"
                  size="sm"
                  disabled={recordSaving}
                  className="bg-indigo-600 text-white hover:bg-indigo-700"
                >
                  {recordSaving ? (
                    <Loader2
                      className="mr-1.5 h-3.5 w-3.5 animate-spin"
                      aria-hidden
                    />
                  ) : (
                    <Save className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                  )}
                  <span>{t("recordForm.saveButton")}</span>
                </Button>
              </div>
            )}
          </form>
        </TabsContent>

        {/* --- TAB 2: F.P.V. EVALUATION & SESSION REPORTS (SINGLE COLUMN + COLLAPSIBLE LIST) --- */}
        <TabsContent value="reports" className="mt-0 space-y-3.5">
          <Collapsible
            open={reportsPanelOpen}
            onOpenChange={setReportsPanelOpen}
            className="rounded-2xl border border-teal-600/20 bg-card px-3.5 py-2.5 shadow-2xs data-open:bg-muted/20"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CollapsibleTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="group h-8 flex-1 justify-between px-2 text-xs font-bold tracking-wide text-teal-800 uppercase hover:bg-teal-600/10 sm:flex-initial sm:gap-3 dark:text-teal-300"
                >
                  <span>{registeredReportsHeading}</span>
                  <ChevronDown
                    className="h-3.5 w-3.5 transition-transform duration-200 group-data-[state=open]:rotate-180"
                    aria-hidden
                  />
                </Button>
              </CollapsibleTrigger>

              {canWrite && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleStartNewReport}
                  className="h-7 border-teal-600/30 px-2.5 text-[11px] font-semibold text-teal-700 hover:bg-teal-600/10 dark:text-teal-300"
                >
                  {t("reportForm.newSessionButton", {
                    session: nextSessionNumber,
                  })}
                </Button>
              )}
            </div>

            {canWrite && activeDraftReport && (
              <div
                role="status"
                className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-800 dark:text-amber-300"
              >
                {getActiveDraftRailMessage(activeDraftReport)}
              </div>
            )}

            <CollapsibleContent className="pt-2.5">
              {reports.length === 0 ? (
                <p className="py-3 text-center text-xs text-muted-foreground">
                  {t("reportForm.emptyReports")}
                </p>
              ) : (
                <ul className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2 lg:grid-cols-3">
                  {reports.map((rep) => {
                    const isSelected = editingReport?.id === rep.id
                    return (
                      <li
                        key={rep.id}
                        className={cn(
                          "flex flex-col justify-between gap-2 rounded-xl border p-2.5 transition-colors",
                          isSelected
                            ? "border-teal-600/40 bg-teal-600/10"
                            : "border-border/70 bg-background hover:bg-muted/40"
                        )}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate font-mono text-[11px] font-semibold text-foreground">
                              {t("reportForm.sessionPrefix", {
                                session: rep.session_number,
                              })}{" "}
                              · {rep.report_code}
                            </span>
                            <Badge
                              variant="outline"
                              className="shrink-0 border-teal-600/25 px-1.5 py-0 text-[10px] text-teal-700 dark:text-teal-300"
                            >
                              {formatReportStatus(rep.status)}
                            </Badge>
                          </div>
                          <p className="mt-0.5 truncate text-[10px] text-muted-foreground">
                            {formatReportType(rep.report_type)} ·{" "}
                            {rep.evaluation_date?.slice(0, 10)}
                          </p>
                          {rep.general_conclusion && (
                            <p className="mt-1 line-clamp-1 text-[11px] text-foreground/80">
                              {rep.general_conclusion}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => handleOpenReportPreview(rep)}
                            className="h-6 px-2 text-[10px]"
                          >
                            <Eye className="mr-1 h-3 w-3" aria-hidden />
                            {t("reportForm.viewReportButton")}
                          </Button>
                          {canWrite && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => handleSelectReportForEdit(rep)}
                              className="h-6 px-2 text-[10px] text-teal-700 dark:text-teal-300"
                            >
                              {t("reportForm.editReportButton")}
                            </Button>
                          )}
                          {canWrite && (
                            <PsychologyReportPaymentTrigger
                              report={rep}
                              onSettled={() => router.refresh()}
                              className="h-6 rounded-lg px-2 py-0.5 text-[10px]"
                            />
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </CollapsibleContent>
          </Collapsible>

          {/* Full-Width F.P.V. Report Editor */}
          <form
            onSubmit={reportForm.handleSubmit(handleReportSubmit)}
            className="space-y-3.5 rounded-2xl border border-teal-600/20 bg-card p-4 shadow-2xs"
          >
            <div className="sticky top-0 z-10 -mx-4 -mt-4 flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border-b bg-card/95 px-4 py-2.5 backdrop-blur-xs">
              <div className="min-w-0">
                <h2 className="truncate text-sm font-bold text-teal-800 sm:text-base dark:text-teal-300">
                  {editingReport
                    ? t("reportForm.editTitle", {
                        code: editingReport.report_code,
                      })
                    : t("reportForm.createTitle", {
                        session: nextSessionNumber,
                      })}
                </h2>
                <p className="hidden text-[11px] text-muted-foreground sm:block">
                  {t("reportForm.subtitle")}
                </p>
              </div>

              {canWrite && (
                <div className="flex items-center gap-2">
                  {editingReport && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleStartNewReport}
                      className="h-7 text-xs"
                    >
                      {t("reportForm.cancelEdit")}
                    </Button>
                  )}
                  <Button
                    type="submit"
                    size="sm"
                    disabled={reportSaving}
                    className="h-7 bg-teal-700 text-xs text-white hover:bg-teal-800"
                  >
                    {reportSaving ? (
                      <Loader2
                        className="mr-1.5 h-3.5 w-3.5 animate-spin"
                        aria-hidden
                      />
                    ) : (
                      <Save className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                    )}
                    <span>
                      {editingReport
                        ? t("reportForm.updateButton")
                        : t("reportForm.createButton")}
                    </span>
                  </Button>
                </div>
              )}
            </div>

            {reportMessage && (
              <div
                role="alert"
                className={cn(
                  "rounded-lg border px-3.5 py-2 text-xs font-medium",
                  reportMessage.type === "success"
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    : "border-destructive/30 bg-destructive/10 text-destructive"
                )}
              >
                {reportMessage.text}
              </div>
            )}

            {reportFormErrors.length > 0 && (
              <div
                role="alert"
                className="rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-2 text-xs text-destructive"
              >
                {reportFormErrors.join(" · ")}
              </div>
            )}

            {/* Row 1: Session Metadata */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <div className="space-y-1">
                <Label className="text-[11px]">
                  {t("reportForm.sessionNumber")}
                </Label>
                <Input
                  type="number"
                  min={1}
                  {...reportForm.register("session_number")}
                  disabled={!canWrite}
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[11px]">
                  {t("reportForm.reportType")}
                </Label>
                <Controller
                  control={reportForm.control}
                  name="report_type"
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={!canWrite}
                    >
                      <SelectTrigger className="h-8 w-full text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PSYCHOLOGY_REPORT_TYPES.map((rt) => (
                          <SelectItem key={rt} value={rt}>
                            {formatReportType(rt)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[11px]">{t("reportForm.status")}</Label>
                <Controller
                  control={reportForm.control}
                  name="status"
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={!canWrite}
                    >
                      <SelectTrigger className="h-8 w-full text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PSYCHOLOGY_REPORT_STATUSES.map((st) => (
                          <SelectItem key={st} value={st}>
                            {formatReportStatus(st)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[11px]">
                  {t("reportForm.evaluationDate")}
                </Label>
                <Input
                  type="date"
                  {...reportForm.register("evaluation_date")}
                  disabled={!canWrite}
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[11px]">
                  {t("reportForm.reportDate")}
                </Label>
                <Input
                  type="date"
                  {...reportForm.register("report_date")}
                  disabled={!canWrite}
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[11px]">
                  {t("reportForm.practiceLocation")}
                </Label>
                <Input
                  {...reportForm.register("practice_location")}
                  disabled={!canWrite}
                  placeholder={t("reportForm.practiceLocationPlaceholder")}
                  className="h-8 text-xs"
                />
              </div>
            </div>

            {/* Row 2: Motive + Observation */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="space-y-1">
                <Label className="text-[11px]">
                  {t("reportForm.motiveOfConsultation")}
                </Label>
                <Textarea
                  rows={2}
                  {...reportForm.register("motive_of_consultation")}
                  disabled={!canWrite}
                  className="text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[11px]">
                  {t("reportForm.physicalAppearance")}
                </Label>
                <Textarea
                  rows={2}
                  {...reportForm.register("physical_appearance")}
                  disabled={!canWrite}
                  className="text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[11px]">
                  {t("reportForm.behaviorDuringEvaluation")}
                </Label>
                <Textarea
                  rows={2}
                  {...reportForm.register("behavior_during_evaluation")}
                  disabled={!canWrite}
                  className="text-xs"
                />
              </div>
            </div>

            {/* Row 3: Lists (Methods, Tests, Recommendations) */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="space-y-1">
                <Label className="text-[11px]">
                  {t("reportForm.explorationMethods")}
                </Label>
                <Textarea
                  rows={2}
                  value={methodsText}
                  onChange={(e) => setMethodsText(e.target.value)}
                  disabled={!canWrite}
                  className="text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[11px]">
                  {t("reportForm.appliedTests")}
                </Label>
                <Textarea
                  rows={2}
                  value={testsText}
                  onChange={(e) => setTestsText(e.target.value)}
                  disabled={!canWrite}
                  className="text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[11px]">
                  {t("reportForm.recommendations")}
                </Label>
                <Textarea
                  rows={2}
                  value={recommendationsText}
                  onChange={(e) => setRecommendationsText(e.target.value)}
                  disabled={!canWrite}
                  className="text-xs"
                />
              </div>
            </div>

            {/* Row 4: Tests Summary, Diagnosis, Conclusion */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="space-y-1">
                <Label className="text-[11px]">
                  {t("reportForm.testsSummary")}
                </Label>
                <Textarea
                  rows={2}
                  {...reportForm.register("tests_summary")}
                  disabled={!canWrite}
                  className="text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[11px]">
                  {t("reportForm.primaryDiagnosis")}
                </Label>
                <Textarea
                  rows={2}
                  {...reportForm.register("primary_diagnosis")}
                  disabled={!canWrite}
                  className="text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[11px]">
                  {t("reportForm.generalConclusion")}
                </Label>
                <Textarea
                  rows={2}
                  {...reportForm.register("general_conclusion")}
                  disabled={!canWrite}
                  className="text-xs"
                />
              </div>
            </div>

            {/* Section 5: 2x2 Intervention Areas */}
            <div className="space-y-2 rounded-xl border border-teal-600/20 bg-teal-600/5 p-3">
              <h3 className="text-[11px] font-bold tracking-wide text-teal-800 uppercase dark:text-teal-300">
                {t("reportForm.interventionAreasTitle")}
              </h3>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-[11px]">
                    {t("reportForm.areaCognitiveAcademic")}
                  </Label>
                  <Textarea
                    rows={2}
                    {...reportForm.register(
                      "intervention_areas.cognitive_academic"
                    )}
                    disabled={!canWrite}
                    className="bg-background text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px]">
                    {t("reportForm.areaCommunicativeSocial")}
                  </Label>
                  <Textarea
                    rows={2}
                    {...reportForm.register(
                      "intervention_areas.communicative_social"
                    )}
                    disabled={!canWrite}
                    className="bg-background text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px]">
                    {t("reportForm.areaEnvironmental")}
                  </Label>
                  <Textarea
                    rows={2}
                    {...reportForm.register(
                      "intervention_areas.environmental_guidelines"
                    )}
                    disabled={!canWrite}
                    className="bg-background text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px]">
                    {t("reportForm.areaFollowUp")}
                  </Label>
                  <Textarea
                    rows={2}
                    {...reportForm.register(
                      "intervention_areas.follow_up_and_goals"
                    )}
                    disabled={!canWrite}
                    className="bg-background text-xs"
                  />
                </div>
              </div>
            </div>
          </form>
        </TabsContent>

        {/* --- TAB 3: FULL PSYCHOLOGY REPORT PREVIEW --- */}
        <TabsContent value="preview" className="mt-0 space-y-3">
          <div className="flex flex-col gap-2.5 rounded-2xl border border-amber-600/25 bg-card px-4 py-3 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-2">
              <Eye
                className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300"
                aria-hidden
              />
              <span className="truncate text-xs font-semibold text-foreground sm:text-sm">
                {t("previewTab.selectorLabel")}
              </span>
            </div>

            {reports.length > 0 && activePreviewReport && (
              <div className="flex flex-wrap items-center gap-2">
                {canWrite && (
                  <PsychologyReportPaymentTrigger
                    report={activePreviewReport}
                    onSettled={() => router.refresh()}
                  />
                )}
                <Select
                  value={activePreviewReport.id}
                  onValueChange={(val) => setSelectedPreviewReportId(val)}
                >
                  <SelectTrigger className="h-8 w-full text-xs sm:w-80">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {reports.map((rep) => (
                      <SelectItem key={rep.id} value={rep.id}>
                        {t("reportForm.sessionPrefix", {
                          session: rep.session_number,
                        })}{" "}
                        · {rep.report_code} ({formatReportType(rep.report_type)}
                        )
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          {activePreviewReport ? (
            <div className="rounded-2xl border border-amber-600/20 bg-card p-4 shadow-2xs sm:p-5">
              <PsychologyReportView
                recordId={activePreviewReport.id}
                patientName={patient.full_name}
                specialty={record?.specialty ?? "PSYCHOLOGY"}
                serviceType={activePreviewReport.report_type}
                status={activePreviewReport.status}
                price={activePreviewBilling?.price}
                isPaid={activePreviewBilling?.is_paid}
                metadata={mapReportToViewMetadata(
                  activePreviewReport,
                  patient,
                  t("previewTab.appliedTestsPrefix")
                )}
                notes={activePreviewReport.general_conclusion ?? undefined}
              />
            </div>
          ) : (
            <div className="rounded-2xl border bg-card p-8 text-center text-sm text-muted-foreground">
              {t("previewTab.empty")}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
