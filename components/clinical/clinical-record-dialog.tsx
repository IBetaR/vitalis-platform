/**
 * @file clinical-record-dialog.tsx
 * @description Reusable dialog component wrapping the clinical record
 * form for creating or editing secure health records with partner billing,
 * pricing, multi-currency selection, read-only payment status badge,
 * Sonner notifications, and Venezuelan F.P.V. report fields.
 * Payment settlement is handled in ClinicalPaymentDialog.
 */

"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Plus,
  X,
  Brain,
  Stethoscope,
  FileText,
  Pencil,
  DollarSign,
  Building2,
  Loader2,
  CheckCircle2,
  Clock,
} from "lucide-react"
import { useForm } from "react-hook-form"
import { useTranslations } from "next-intl"
import { toast } from "sonner"
import { upsertClinicalRecordAction } from "@/app/actions/clinical-records"
import type {
  ClinicalRecordItem,
  CurrencyCode,
  PsychologyReportMetadata,
} from "@/lib/types/clinical"
import type { PaymentMethodType } from "@/lib/types/financial"

interface ClinicalRecordDialogProps {
  patientId: string
  specialty: string
  partnerId?: string | null
  recordToEdit?: ClinicalRecordItem
  isOpen?: boolean
  onClose?: () => void
}

interface FormValues {
  service_type: string
  session_number: number
  price: number
  currency: CurrencyCode
  diagnosis: string
  clinical_notes: string
  educational_level?: string
  exploration_methods?: string
  motivating_reason?: string
  physical_appearance?: string
  behavioral_observation?: string
  cognitive_affective_areas?: string
  tests_applied_results?: string
  general_conclusion?: string
  recommendations?: string
  cognitive_academic_area?: string
  communicative_social_area?: string
  environmental_guidelines?: string
  follow_up_and_goals?: string
}

const CURRENCY_OPTIONS: CurrencyCode[] = [
  "USD",
  "USDT",
  "USDC",
  "ARS",
  "VES",
  "COP",
]

const cleanText = (text?: unknown): string => {
  if (!text || typeof text !== "string") return ""
  const aesPattern = /^[0-9a-fA-F]{24}:[0-9a-fA-F]{32}:[0-9a-fA-F]+$/
  if (aesPattern.test(text.trim())) {
    return "" // Clear ciphertexts if un-decrypted on server
  }
  return text
}

const parseNumericPrice = (val: unknown): number => {
  if (val === undefined || val === null || val === "") return 0
  const parsed = Number(val)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0
}

const normalizeCurrency = (val: unknown): CurrencyCode => {
  if (typeof val === "string") {
    const upper = val.trim().toUpperCase() as CurrencyCode
    if (CURRENCY_OPTIONS.includes(upper)) {
      return upper
    }
  }
  return "USD"
}

const buildInitialFormValues = (rec?: ClinicalRecordItem): FormValues => {
  const rawMeta = (rec?.metadata ||
    (rec as { custom_metadata?: unknown } | undefined)?.custom_metadata ||
    {}) as PsychologyReportMetadata & Record<string, unknown>

  const generalData = (rawMeta.general_data || {}) as Record<string, unknown>
  const psychExploration = (rawMeta.psychological_exploration || {}) as Record<
    string,
    unknown
  >
  const testsResults = (rawMeta.tests_and_results || {}) as Record<
    string,
    unknown
  >
  const conclusionsSuggestions = (rawMeta.conclusions_and_suggestions ||
    {}) as Record<string, unknown>
  const interventionAreas = (rawMeta.intervention_areas || {}) as Record<
    string,
    unknown
  >

  const rawMethods =
    rawMeta.exploration_methods ??
    generalData.exploration_methods ??
    "Entrevista clínica y observación"

  const formattedMethods = Array.isArray(rawMethods)
    ? rawMethods
        .map((m) => cleanText(m))
        .filter(Boolean)
        .join(", ")
    : cleanText(rawMethods)

  const rawRecommendations =
    rawMeta.recommendations ?? conclusionsSuggestions.recommendations ?? []

  const formattedRecommendations = Array.isArray(rawRecommendations)
    ? rawRecommendations
        .map((r) => cleanText(r))
        .filter(Boolean)
        .join("\n")
    : cleanText(rawRecommendations)

  const rawDiagnosis =
    rec?.diagnosis ||
    (rec as { diagnosis_summary?: string } | undefined)?.diagnosis_summary ||
    (typeof rawMeta.diagnosis === "object" && rawMeta.diagnosis !== null
      ? (rawMeta.diagnosis as { primary?: string }).primary
      : undefined)

  return {
    service_type: rec?.service_type || "THERAPIES",
    session_number: Number(rec?.session_number ?? rec?.session ?? 1) || 1,
    price: parseNumericPrice(rec?.price),
    currency: normalizeCurrency(rec?.currency),
    diagnosis: cleanText(rawDiagnosis),
    clinical_notes: cleanText(rec?.clinical_notes),
    educational_level: cleanText(
      rawMeta.education_level ?? generalData.schooling
    ),
    exploration_methods: formattedMethods,
    motivating_reason: cleanText(
      rawMeta.motive_of_consultation ?? generalData.consultation_reason
    ),
    physical_appearance: cleanText(
      rawMeta.physical_appearance ?? psychExploration.physical_appearance
    ),
    behavioral_observation: cleanText(
      rawMeta.behavior_during_evaluation ??
        psychExploration.behavior_during_evaluation
    ),
    cognitive_affective_areas: cleanText(
      typeof rawMeta.cognitive_affective_areas === "string"
        ? rawMeta.cognitive_affective_areas
        : psychExploration.cognitive_and_affective_areas
    ),
    tests_applied_results: cleanText(
      rawMeta.tests_summary ?? testsResults.test_summary
    ),
    general_conclusion: cleanText(
      rawMeta.general_conclusion ?? conclusionsSuggestions.general_conclusion
    ),
    recommendations: formattedRecommendations,
    cognitive_academic_area: cleanText(interventionAreas.cognitive_academic),
    communicative_social_area: cleanText(
      interventionAreas.communicative_social
    ),
    environmental_guidelines: cleanText(
      interventionAreas.environmental_guidelines ??
        interventionAreas.environment_recommendations
    ),
    follow_up_and_goals: cleanText(
      interventionAreas.follow_up_and_goals ?? interventionAreas.follow_up
    ),
  }
}

export function ClinicalRecordDialog({
  patientId,
  specialty,
  partnerId,
  recordToEdit,
  isOpen: externalIsOpen,
  onClose: externalOnClose,
}: ClinicalRecordDialogProps) {
  const t = useTranslations("ClinicalRecordForm")
  const [internalIsOpen, setInternalIsOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const router = useRouter()

  const isControlled = externalIsOpen !== undefined
  const isOpen = isControlled ? externalIsOpen : internalIsOpen
  const isPsychology = specialty === "PSYCHOLOGY"
  const isEditing = !!recordToEdit
  const isPaidReadOnly = Boolean(recordToEdit?.is_paid)
  const effectivePartnerId = partnerId ?? recordToEdit?.partner_id ?? null

  const { register, handleSubmit, reset } = useForm<FormValues>({
    defaultValues: buildInitialFormValues(recordToEdit),
  })

  const syncFormToRecord = useCallback(() => {
    reset(buildInitialFormValues(recordToEdit))
  }, [recordToEdit, reset])

  useEffect(() => {
    if (isOpen) {
      syncFormToRecord()
    }
  }, [isOpen, syncFormToRecord])

  const handleClose = () => {
    if (isControlled && externalOnClose) {
      externalOnClose()
    } else {
      setInternalIsOpen(false)
    }
  }

  const onSubmit = async (values: FormValues) => {
    setLoading(true)
    const toastId = toast.loading(
      isEditing ? t("toastUpdating") : t("toastSaving")
    )

    try {
      const existingMeta = (recordToEdit?.metadata ||
        (recordToEdit as { custom_metadata?: unknown } | undefined)
          ?.custom_metadata ||
        {}) as Record<string, unknown>

      const parsedMethods = values.exploration_methods
        ? values.exploration_methods
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : []

      const parsedRecommendations = values.recommendations
        ? values.recommendations
            .split("\n")
            .map((s) => s.trim())
            .filter(Boolean)
        : []

      const existingGeneralData =
        existingMeta.general_data &&
        typeof existingMeta.general_data === "object"
          ? (existingMeta.general_data as Record<string, unknown>)
          : null

      const existingPsychExploration =
        existingMeta.psychological_exploration &&
        typeof existingMeta.psychological_exploration === "object"
          ? (existingMeta.psychological_exploration as Record<string, unknown>)
          : null

      const existingTestsResults =
        existingMeta.tests_and_results &&
        typeof existingMeta.tests_and_results === "object"
          ? (existingMeta.tests_and_results as Record<string, unknown>)
          : null

      const existingConclusions =
        existingMeta.conclusions_and_suggestions &&
        typeof existingMeta.conclusions_and_suggestions === "object"
          ? (existingMeta.conclusions_and_suggestions as Record<
              string,
              unknown
            >)
          : null

      const existingInterventionAreas =
        existingMeta.intervention_areas &&
        typeof existingMeta.intervention_areas === "object"
          ? (existingMeta.intervention_areas as Record<string, unknown>)
          : {}

      const existingDiagnosisObj =
        existingMeta.diagnosis && typeof existingMeta.diagnosis === "object"
          ? (existingMeta.diagnosis as Record<string, unknown>)
          : null

      const normalizedPrice = parseNumericPrice(values.price)
      const normalizedSession = Math.max(1, Number(values.session_number) || 1)
      const normalizedCurrency = normalizeCurrency(values.currency)
      const preservedPaymentMethod: PaymentMethodType =
        recordToEdit?.payment_method ||
        (effectivePartnerId ? "CORPORATE_AGREEMENT" : "CASH")

      const metadata = isPsychology
        ? {
            ...existingMeta,
            report_code:
              (existingMeta.report_code as string | undefined) ||
              (existingMeta.correlative_code as string | undefined) ||
              "INF-2026-0001",
            evaluation_date:
              (existingMeta.evaluation_date as string | undefined) ||
              (existingGeneralData?.evaluation_date as string | undefined) ||
              new Date().toISOString().split("T")[0],
            education_level: values.educational_level ?? "",
            exploration_methods: parsedMethods,
            motive_of_consultation: values.motivating_reason ?? "",
            physical_appearance: values.physical_appearance ?? "",
            behavior_during_evaluation: values.behavioral_observation ?? "",
            cognitive_affective_areas: values.cognitive_affective_areas ?? "",
            tests_summary: values.tests_applied_results ?? "",
            general_conclusion: values.general_conclusion ?? "",
            recommendations: parsedRecommendations,
            intervention_areas: {
              ...existingInterventionAreas,
              cognitive_academic: values.cognitive_academic_area ?? "",
              communicative_social: values.communicative_social_area ?? "",
              environmental_guidelines: values.environmental_guidelines ?? "",
              environment_recommendations:
                values.environmental_guidelines ?? "",
              follow_up_and_goals: values.follow_up_and_goals ?? "",
              follow_up: values.follow_up_and_goals ?? "",
            },
            ...(existingDiagnosisObj
              ? {
                  diagnosis: {
                    ...existingDiagnosisObj,
                    primary: values.diagnosis,
                  },
                }
              : {}),
            ...(existingGeneralData
              ? {
                  general_data: {
                    ...existingGeneralData,
                    schooling: values.educational_level ?? "",
                    consultation_reason: values.motivating_reason ?? "",
                    exploration_methods: parsedMethods,
                  },
                }
              : {}),
            ...(existingPsychExploration
              ? {
                  psychological_exploration: {
                    ...existingPsychExploration,
                    physical_appearance: values.physical_appearance ?? "",
                    behavior_during_evaluation:
                      values.behavioral_observation ?? "",
                    cognitive_and_affective_areas:
                      values.cognitive_affective_areas ?? "",
                  },
                }
              : {}),
            ...(existingTestsResults
              ? {
                  tests_and_results: {
                    ...existingTestsResults,
                    test_summary: values.tests_applied_results ?? "",
                  },
                }
              : {}),
            ...(existingConclusions
              ? {
                  conclusions_and_suggestions: {
                    ...existingConclusions,
                    general_conclusion: values.general_conclusion ?? "",
                    recommendations: parsedRecommendations,
                  },
                }
              : {}),
          }
        : {}

      await upsertClinicalRecordAction({
        record_id: recordToEdit?.id,
        patient_id: patientId,
        specialty,
        service_type: values.service_type,
        session_number: normalizedSession,
        price: normalizedPrice,
        currency: normalizedCurrency,
        is_paid: isPaidReadOnly,
        payment_method: preservedPaymentMethod,
        partner_id: effectivePartnerId,
        diagnosis: values.diagnosis,
        clinical_notes: values.clinical_notes,
        metadata,
        custom_metadata: metadata,
      })

      toast.dismiss(toastId)
      toast.success(isEditing ? t("toastUpdated") : t("toastCreated"))

      handleClose()
      router.refresh()
    } catch (err) {
      console.error("Clinical Record Upsert Error:", err)
      toast.dismiss(toastId)
      toast.error(err instanceof Error ? err.message : t("toastError"))
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      {!isControlled &&
        (isEditing ? (
          <button
            type="button"
            onClick={() => setInternalIsOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border bg-background px-3.5 py-1.5 text-xs font-semibold text-foreground shadow-xs transition-colors hover:bg-muted"
          >
            <Pencil className="h-3.5 w-3.5 text-primary" /> {t("editRecord")}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setInternalIsOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-teal-800"
          >
            <Plus className="h-4 w-4" /> {t("newRecord")}
          </button>
        ))}

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-2 backdrop-blur-xs sm:p-4">
          <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border bg-card shadow-2xl sm:max-h-[88vh] sm:max-w-3xl lg:max-w-4xl">
            <div className="flex items-center justify-between border-b px-4 py-4 sm:px-6">
              <div className="flex items-center gap-2">
                {isPsychology ? (
                  <Brain className="h-5 w-5 text-teal-600" />
                ) : (
                  <Stethoscope className="h-5 w-5 text-primary" />
                )}
                <h3 className="text-sm font-bold text-foreground sm:text-base">
                  {isEditing ? t("titleEdit") : t("titleNew")} ({specialty})
                </h3>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleSubmit(onSubmit)}
              className="space-y-4 overflow-y-auto p-4 text-xs sm:p-6 sm:text-sm"
            >
              {effectivePartnerId && (
                <div className="flex items-center gap-2 rounded-xl bg-blue-500/10 p-3 text-xs font-medium text-blue-600 dark:text-blue-400">
                  <Building2 className="h-4 w-4" />
                  <span>{t("corporateBillingNotice")}</span>
                </div>
              )}

              {/* Read-only payment status indicator (managed in ClinicalPaymentDialog) */}
              {isEditing && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-muted/30 px-3.5 py-2.5 text-xs">
                  <span className="font-medium text-muted-foreground">
                    Payment Status
                  </span>
                  {isPaidReadOnly ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Paid
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 font-semibold text-amber-700 dark:text-amber-300">
                      <Clock className="h-3.5 w-3.5" />
                      Unpaid / Pending
                    </span>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1.5">
                  <label className="font-medium text-foreground">
                    {t("serviceType")}
                  </label>
                  <select
                    {...register("service_type")}
                    className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                  >
                    <option value="THERAPIES">{t("serviceTherapies")}</option>
                    <option value="ADVISORY">{t("serviceAdvisory")}</option>
                    <option value="MENTORSHIP">{t("serviceMentorship")}</option>
                    <option value="RECRUITMENT_HR">
                      {t("serviceRecruitmentHr")}
                    </option>
                    <option value="APPOINTMENT">
                      {t("serviceAppointment")}
                    </option>
                    <option value="CLINICAL_REPORT">
                      {t("serviceClinicalReport")}
                    </option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="font-medium text-foreground">
                    {t("sessionNumber")}
                  </label>
                  <input
                    type="number"
                    min={1}
                    {...register("session_number", { valueAsNumber: true })}
                    className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="font-medium text-foreground">
                    {t("priceLabel")}
                  </label>
                  <div className="relative">
                    <DollarSign className="absolute top-3 left-3 h-4 w-4 text-muted-foreground" />
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      {...register("price", { valueAsNumber: true })}
                      className="w-full rounded-xl border bg-background py-2.5 pr-4 pl-9 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="font-medium text-foreground">
                    Currency
                  </label>
                  <select
                    {...register("currency")}
                    className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                  >
                    {CURRENCY_OPTIONS.map((code) => (
                      <option key={code} value={code}>
                        {code}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {isPsychology && (
                <div className="space-y-1.5">
                  <label className="font-medium text-foreground">
                    {t("educationLevel")}
                  </label>
                  <input
                    type="text"
                    placeholder={t("educationLevelPlaceholder")}
                    {...register("educational_level")}
                    className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label className="font-medium text-foreground">
                  {t("diagnosisSummary")} (DSM-V / CIE) *
                </label>
                <input
                  type="text"
                  required
                  placeholder={t("diagnosisPlaceholder")}
                  {...register("diagnosis")}
                  className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                />
              </div>

              {isPsychology && (
                <div className="space-y-4 rounded-xl border bg-muted/20 p-3 sm:p-4">
                  <h4 className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-teal-700 uppercase">
                    <FileText className="h-4 w-4" /> {t("fpvTemplateTitle")}
                  </h4>

                  <div className="space-y-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-muted-foreground">
                        {t("motivatingReason")}
                      </label>
                      <textarea
                        rows={2}
                        placeholder={t("motivatingReasonPlaceholder")}
                        {...register("motivating_reason")}
                        className="w-full rounded-lg border bg-background p-2.5 text-xs focus:ring-2 focus:ring-primary focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-muted-foreground">
                          {t("explorationMethodsLabel")}
                        </label>
                        <input
                          type="text"
                          placeholder={t("explorationMethodsPlaceholder")}
                          {...register("exploration_methods")}
                          className="w-full rounded-lg border bg-background px-3 py-2 text-xs focus:ring-2 focus:ring-primary focus:outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-muted-foreground">
                          {t("physicalAppearanceLabel")}
                        </label>
                        <input
                          type="text"
                          {...register("physical_appearance")}
                          className="w-full rounded-lg border bg-background px-3 py-2 text-xs focus:ring-2 focus:ring-primary focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-muted-foreground">
                          {t("behavioralObservationLabel")}
                        </label>
                        <input
                          type="text"
                          {...register("behavioral_observation")}
                          className="w-full rounded-lg border bg-background px-3 py-2 text-xs focus:ring-2 focus:ring-primary focus:outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-muted-foreground">
                          {t("cognitiveAffectiveLabel")}
                        </label>
                        <input
                          type="text"
                          placeholder={t("cognitiveAffectivePlaceholder")}
                          {...register("cognitive_affective_areas")}
                          className="w-full rounded-lg border bg-background px-3 py-2 text-xs focus:ring-2 focus:ring-primary focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-muted-foreground">
                        {t("testsAppliedResultsLabel")}
                      </label>
                      <textarea
                        rows={2}
                        placeholder={t("testsAppliedResultsPlaceholder")}
                        {...register("tests_applied_results")}
                        className="w-full rounded-lg border bg-background p-2.5 text-xs focus:ring-2 focus:ring-primary focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-muted-foreground">
                          {t("generalConclusionLabel")}
                        </label>
                        <textarea
                          rows={2}
                          {...register("general_conclusion")}
                          className="w-full rounded-lg border bg-background p-2 text-xs focus:ring-2 focus:ring-primary focus:outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-muted-foreground">
                          {t("recommendationsLabel")}
                        </label>
                        <textarea
                          rows={2}
                          placeholder={t("recommendationsPlaceholder")}
                          {...register("recommendations")}
                          className="w-full rounded-lg border bg-background p-2 text-xs focus:ring-2 focus:ring-primary focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 border-t pt-2 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-teal-800 dark:text-teal-400">
                          {t("areaCognitiveAcademic")}
                        </label>
                        <textarea
                          rows={2}
                          placeholder={t("areaCognitiveAcademicPlaceholder")}
                          {...register("cognitive_academic_area")}
                          className="w-full rounded-lg border bg-background p-2 text-xs focus:ring-2 focus:ring-primary focus:outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-teal-800 dark:text-teal-400">
                          {t("areaCommunicativeSocial")}
                        </label>
                        <textarea
                          rows={2}
                          placeholder={t("areaCommunicativeSocialPlaceholder")}
                          {...register("communicative_social_area")}
                          className="w-full rounded-lg border bg-background p-2 text-xs focus:ring-2 focus:ring-primary focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-teal-800 dark:text-teal-400">
                          {t("areaEnvironmental")}
                        </label>
                        <textarea
                          rows={2}
                          placeholder={t("areaEnvironmentalPlaceholder")}
                          {...register("environmental_guidelines")}
                          className="w-full rounded-lg border bg-background p-2 text-xs focus:ring-2 focus:ring-primary focus:outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-teal-800 dark:text-teal-400">
                          {t("areaFollowUp")}
                        </label>
                        <textarea
                          rows={2}
                          placeholder={t("areaFollowUpPlaceholder")}
                          {...register("follow_up_and_goals")}
                          className="w-full rounded-lg border bg-background p-2 text-xs focus:ring-2 focus:ring-primary focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="font-medium text-foreground">
                  {t("clinicalNotes")} *
                </label>
                <textarea
                  required
                  rows={4}
                  placeholder={t("clinicalNotesPlaceholder")}
                  {...register("clinical_notes")}
                  className="w-full rounded-xl border bg-background p-3.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                />
              </div>

              <div className="mt-6 flex items-center justify-end gap-3 border-t pt-4">
                <button
                  type="button"
                  onClick={handleClose}
                  className="rounded-xl border px-4 py-2.5 text-xs font-semibold transition-colors hover:bg-muted"
                >
                  {t("cancel")}
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-xs font-semibold text-white shadow transition-colors hover:bg-teal-800 disabled:opacity-50"
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  {isEditing ? t("saveChanges") : t("saveAndEncrypt")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}
