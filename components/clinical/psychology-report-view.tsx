/**
 * @file psychology-report-view.tsx
 * @description Client component for rendering structured psychological
 * reports (U.C.V.-F.P.V. institutional template) with financial price/payment
 * status highlight badges, clinical status indicators, and compact layout.
 */

"use client"

import type { PsychologyReportMetadata } from "@/lib/types/dashboard"
import { useLocale, useTranslations } from "next-intl"
import { ClinicalReportActions } from "@/components/clinical/clinical-report-actions"
import {
  CheckCircle2,
  Clock,
  DollarSign,
  FileCheck2,
  Layers,
} from "lucide-react"

interface PsychologyReportViewProps {
  recordId?: string
  patientName?: string
  specialty?: string
  serviceType?: string
  status?: string
  price?: number | string | null
  isPaid?: boolean
  metadata: PsychologyReportMetadata
  notes?: string
}

export function PsychologyReportView({
  recordId,
  patientName,
  specialty = "PSYCHOLOGY",
  serviceType,
  status = "COMPLETED",
  price,
  isPaid,
  metadata,
  notes,
}: PsychologyReportViewProps) {
  const locale = useLocale()
  const t = useTranslations("PsychologyReport")
  const tCommon = useTranslations("ClinicalRecordForm")

  const meta = metadata || ({} as PsychologyReportMetadata)
  const generalData = meta.general_data || {}
  const psychExploration = meta.psychological_exploration || {}
  const testsResults = meta.tests_and_results || {}
  const conclusionsSuggestions = meta.conclusions_and_suggestions || {}
  const interventionAreas = meta.intervention_areas || {}
  const creds = meta.practitioner_credentials || {}

  const numericPrice =
    price !== undefined && price !== null && Number.isFinite(Number(price))
      ? Number(price)
      : null

  const formattedServiceType = serviceType
    ? serviceType.replace(/_/g, " ")
    : t("defaultServiceType")

  const isCompleted = status?.toUpperCase() === "COMPLETED"

  const reportCode =
    meta.report_code || meta.correlative_code || "INF-2026-0001"
  const evaluationDate =
    generalData.evaluation_date ||
    meta.evaluation_date ||
    new Date().toISOString().split("T")[0]
  const reportDate = generalData.report_date || evaluationDate
  const birthDate = generalData.birth_date || meta.patient_birth_date || ""
  const patientAge = generalData.age || meta.patient_age || ""

  const educationLevel =
    generalData.schooling || meta.education_level || t("notAvailable")
  const consultationReason =
    generalData.consultation_reason ||
    meta.motive_of_consultation ||
    t("notAvailable")

  const physicalAppearance =
    psychExploration.physical_appearance ||
    meta.physical_appearance ||
    t("defaultAppearance")
  const behaviorDuringEvaluation =
    psychExploration.behavior_during_evaluation ||
    meta.behavior_during_evaluation ||
    t("defaultBehavior")
  const cognitiveAffectiveAreas =
    psychExploration.cognitive_and_affective_areas ||
    (typeof meta.cognitive_affective_areas === "string"
      ? meta.cognitive_affective_areas
      : "")

  const testsSummary =
    testsResults.test_summary || meta.tests_summary || t("defaultTestsSummary")

  const primaryDiagnosis =
    meta.diagnosis?.primary || meta.primary_diagnosis || t("defaultDiagnosis")

  const generalConclusion =
    conclusionsSuggestions.general_conclusion ||
    meta.general_conclusion ||
    notes ||
    t("defaultConclusion")

  const recommendationsList =
    Array.isArray(conclusionsSuggestions.recommendations) &&
    conclusionsSuggestions.recommendations.length > 0
      ? conclusionsSuggestions.recommendations
      : Array.isArray(meta.recommendations) && meta.recommendations.length > 0
        ? meta.recommendations
        : []

  const unspecifiedText = t("unspecified")
  const cognitiveAcademic =
    interventionAreas.cognitive_academic || unspecifiedText
  const communicativeSocial =
    interventionAreas.communicative_social || unspecifiedText
  const environmentalGuidelines =
    interventionAreas.environmental_guidelines ||
    interventionAreas.environment_recommendations ||
    unspecifiedText
  const followUpAndGoals =
    interventionAreas.follow_up_and_goals ||
    interventionAreas.follow_up ||
    unspecifiedText

  const signerName =
    creds.name ||
    meta.professional_signature?.name ||
    t("unassignedPractitioner")
  const signerCredential =
    creds.fpv_number || creds.title
      ? [
          creds.title,
          creds.fpv_number
            ? t("fpvCredential", { number: creds.fpv_number })
            : undefined,
        ]
          .filter(Boolean)
          .join(" — ")
      : meta.professional_signature?.credential || t("licensePending")
  const signerLocation =
    creds.location ||
    meta.professional_signature?.location ||
    t("institutionalCenter")

  const renderExplorationMethods = (methods: unknown) => {
    if (Array.isArray(methods) && methods.length > 0) {
      return methods.join(", ")
    }
    if (typeof methods === "string" && methods.trim().length > 0) {
      return methods
    }
    return t("defaultInterview")
  }

  const explorationMethodsSource =
    Array.isArray(generalData.exploration_methods) &&
    generalData.exploration_methods.length > 0
      ? generalData.exploration_methods
      : meta.exploration_methods

  const ageBirthText = `${patientAge || t("notAvailable")}${birthDate ? ` (${birthDate})` : ""}`

  return (
    <div className="space-y-4 text-xs sm:space-y-5 sm:text-sm">
      {/* Top Highlight Header: Traceability, Price, Payment & Clinical Status */}
      <div className="flex flex-col gap-3 rounded-xl border bg-muted/40 p-3.5 sm:p-4">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-0.5">
            <div className="text-xs font-semibold text-primary">
              {t("traceabilityCode", { code: reportCode })}
            </div>
            <div className="text-xs text-muted-foreground">
              {t("evaluationDate", { date: evaluationDate })}
              {reportDate !== evaluationDate &&
                ` · ${t("reportDateSuffix", { date: reportDate })}`}
            </div>
          </div>

          {recordId && patientName && (
            <ClinicalReportActions
              recordId={recordId}
              patientName={patientName}
              specialty={specialty}
            />
          )}
        </div>

        {/* Highlight Badges Bar: Service Type, Clinical Status, Fee & Payment Settlement */}
        <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-lg border bg-background px-2.5 py-1 text-xs font-semibold text-foreground shadow-2xs">
            <Layers className="h-3.5 w-3.5 text-primary" aria-hidden />
            {formattedServiceType}
          </span>

          <span
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
              isCompleted
                ? "bg-teal-500/10 text-teal-700 ring-1 ring-teal-500/30 dark:text-teal-300"
                : "bg-amber-500/10 text-amber-700 ring-1 ring-amber-500/30 dark:text-amber-300"
            }`}
          >
            <FileCheck2 className="h-3.5 w-3.5" aria-hidden />
            {status || t("defaultStatus")}
          </span>

          {numericPrice !== null && (
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-lg bg-primary/10 px-3 py-1 text-xs font-bold text-primary tabular-nums ring-1 ring-primary/25">
                <DollarSign className="h-3.5 w-3.5" aria-hidden />
                {numericPrice.toLocaleString(locale, {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </span>

              {typeof isPaid === "boolean" && (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    isPaid
                      ? "bg-emerald-500/15 text-emerald-700 ring-1 ring-emerald-500/30 dark:text-emerald-300"
                      : "bg-rose-500/15 text-rose-700 ring-1 ring-rose-500/30 dark:text-rose-300"
                  }`}
                >
                  {isPaid ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                      {t("paidBadge")}
                    </>
                  ) : (
                    <>
                      <Clock className="h-3.5 w-3.5" aria-hidden />
                      {t("pendingPaymentBadge")}
                    </>
                  )}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Compact 2-Column General Data Grid */}
      <dl className="grid grid-cols-1 gap-x-4 gap-y-2 rounded-xl border bg-card p-3.5 text-xs sm:grid-cols-2 sm:p-4">
        <div className="min-w-0">
          <dt className="inline font-semibold text-foreground">
            {t("ageAndBirthDate")}:{" "}
          </dt>
          <dd className="inline text-muted-foreground">{ageBirthText}</dd>
        </div>
        <div className="min-w-0">
          <dt className="inline font-semibold text-foreground">
            {t("educationLevel")}:{" "}
          </dt>
          <dd className="inline text-muted-foreground">{educationLevel}</dd>
        </div>
        <div className="min-w-0 sm:col-span-2">
          <dt className="inline font-semibold text-foreground">
            {tCommon("motivatingReason")}:{" "}
          </dt>
          <dd className="inline text-muted-foreground">{consultationReason}</dd>
        </div>
        <div className="min-w-0 border-t border-border/50 pt-2 sm:col-span-2">
          <dt className="inline font-semibold text-foreground">
            {t("explorationMethods")}:{" "}
          </dt>
          <dd className="inline text-muted-foreground">
            {renderExplorationMethods(explorationMethodsSource)}
          </dd>
        </div>
      </dl>

      {/* Sections 1–4 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="space-y-1.5 rounded-xl border bg-card p-3.5 sm:p-4">
          <h4 className="border-b pb-1 text-sm font-semibold text-primary sm:text-base">
            {t("section1Title")}
          </h4>
          <div className="space-y-1.5 pt-1 text-xs sm:text-sm">
            <p>
              <span className="font-medium">{t("physicalAppearance")}:</span>{" "}
              <span className="text-muted-foreground">
                {physicalAppearance}
              </span>
            </p>
            <p>
              <span className="font-medium">
                {t("behaviorDuringEvaluation")}:
              </span>{" "}
              <span className="text-muted-foreground">
                {behaviorDuringEvaluation}
              </span>
            </p>
            {cognitiveAffectiveAreas && (
              <p>
                <span className="font-medium">
                  {t("cognitiveAffectiveAreas")}:
                </span>{" "}
                <span className="text-muted-foreground">
                  {cognitiveAffectiveAreas}
                </span>
              </p>
            )}
          </div>
        </section>

        <section className="space-y-1.5 rounded-xl border bg-card p-3.5 sm:p-4">
          <h4 className="border-b pb-1 text-sm font-semibold text-primary sm:text-base">
            {t("section3Title")}
          </h4>
          <p className="pt-1 font-medium text-foreground">{primaryDiagnosis}</p>
        </section>
      </div>

      <section className="space-y-1.5 rounded-xl border bg-card p-3.5 sm:p-4">
        <h4 className="border-b pb-1 text-sm font-semibold text-primary sm:text-base">
          {t("section2Title")}
        </h4>
        <p className="pt-1 whitespace-pre-wrap text-muted-foreground">
          {testsSummary}
        </p>
      </section>

      <section className="space-y-2 rounded-xl border bg-card p-3.5 sm:p-4">
        <h4 className="border-b pb-1 text-sm font-semibold text-primary sm:text-base">
          {t("section4Title")}
        </h4>
        <p>
          <span className="font-medium">{t("generalConclusion")}:</span>{" "}
          <span className="text-muted-foreground">{generalConclusion}</span>
        </p>
        <div className="pt-0.5">
          <span className="font-medium">{t("recommendations")}:</span>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-muted-foreground sm:text-sm">
            {recommendationsList.length > 0 ? (
              recommendationsList.map((rec, index) => (
                <li key={index}>{rec}</li>
              ))
            ) : (
              <li>{t("defaultRecommendation")}</li>
            )}
          </ul>
        </div>
      </section>

      {/* Section 5: Intervention Areas */}
      <section className="space-y-2.5 rounded-xl border bg-card p-3.5 sm:p-4">
        <h4 className="border-b pb-1 text-sm font-semibold text-primary sm:text-base">
          {t("section5Title")}
        </h4>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1 rounded-lg border bg-muted/20 p-3">
            <h5 className="text-xs font-bold text-teal-800 dark:text-teal-400">
              {t("areaCognitiveAcademic")}
            </h5>
            <p className="text-xs whitespace-pre-wrap text-muted-foreground">
              {cognitiveAcademic}
            </p>
          </div>

          <div className="space-y-1 rounded-lg border bg-muted/20 p-3">
            <h5 className="text-xs font-bold text-teal-800 dark:text-teal-400">
              {t("areaCommunicativeSocial")}
            </h5>
            <p className="text-xs whitespace-pre-wrap text-muted-foreground">
              {communicativeSocial}
            </p>
          </div>

          <div className="space-y-1 rounded-lg border bg-muted/20 p-3">
            <h5 className="text-xs font-bold text-teal-800 dark:text-teal-400">
              {t("areaEnvironmental")}
            </h5>
            <p className="text-xs whitespace-pre-wrap text-muted-foreground">
              {environmentalGuidelines}
            </p>
          </div>

          <div className="space-y-1 rounded-lg border bg-muted/20 p-3">
            <h5 className="text-xs font-bold text-teal-800 dark:text-teal-400">
              {t("areaFollowUp")}
            </h5>
            <p className="text-xs whitespace-pre-wrap text-muted-foreground">
              {followUpAndGoals}
            </p>
          </div>
        </div>
      </section>

      {/* Practitioner Signature */}
      <footer className="border-t pt-3 text-right text-xs text-muted-foreground">
        <p className="font-semibold text-foreground">{signerName}</p>
        <p className="font-mono text-primary">{signerCredential}</p>
        <p>{signerLocation}</p>
      </footer>
    </div>
  )
}
