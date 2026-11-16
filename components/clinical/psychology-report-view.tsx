/**
 * @file psychology-report-view.tsx
 * @description Client component for rendering structured psychological reports (U.C.V.-F.P.V. institutional template) with internationalization and safe metadata resolution.
 */

"use client"

import type { PsychologyReportMetadata } from "@/lib/types/dashboard"
import { useTranslations } from "next-intl"

interface PsychologyReportViewProps {
  metadata: PsychologyReportMetadata
  notes?: string
}

export function PsychologyReportView({
  metadata,
  notes,
}: PsychologyReportViewProps) {
  const t = useTranslations("ClinicalRecordForm")
  const meta = metadata || ({} as PsychologyReportMetadata)

  const renderExplorationMethods = (methods: unknown) => {
    if (Array.isArray(methods)) {
      return methods.join(", ")
    }
    if (typeof methods === "string" && methods.trim().length > 0) {
      return methods
    }
    return "Clinical Interview & Observation"
  }

  return (
    <div className="space-y-6 text-sm">
      {/* Report Header Metadata */}
      <div className="space-y-2 rounded-lg border bg-muted/40 p-4">
        <div className="flex items-center justify-between text-xs font-semibold text-primary">
          <span>TRACEABILITY CODE: {meta.report_code || "INF-2026-0001"}</span>
          <span>
            EVALUATION DATE:{" "}
            {meta.evaluation_date || new Date().toISOString().split("T")[0]}
          </span>
        </div>
        <div className="grid grid-cols-1 gap-2 border-t pt-2 text-xs sm:grid-cols-2">
          <div>
            <span className="font-medium">Education Level:</span>{" "}
            {meta.education_level || "N/A"}
          </div>
          <div>
            <span className="font-medium">{t("motivatingReason")}:</span>{" "}
            {meta.motive_of_consultation || "N/A"}
          </div>
        </div>
        <div className="pt-1 text-xs">
          <span className="font-medium">Exploration Methods:</span>{" "}
          {renderExplorationMethods(meta.exploration_methods)}
        </div>
      </div>

      {/* 1. Psychological Exploration */}
      <div className="space-y-2">
        <h4 className="border-b pb-1 text-base font-semibold text-primary">
          1. Psychological Exploration
        </h4>
        <div className="grid gap-2 pl-2">
          <p>
            <span className="font-medium">
              Physical Appearance & Presentation:
            </span>{" "}
            {meta.physical_appearance ||
              "Well-groomed, appropriate presentation."}
          </p>
          <p>
            <span className="font-medium">Behavior During Evaluation:</span>{" "}
            {meta.behavior_during_evaluation || "Collaborative and attentive."}
          </p>
        </div>
      </div>

      {/* 2. Applied Tests and Results */}
      <div className="space-y-2">
        <h4 className="border-b pb-1 text-base font-semibold text-primary">
          2. Applied Tests and Results
        </h4>
        <p className="pl-2 whitespace-pre-wrap text-muted-foreground">
          {meta.tests_summary ||
            "No standardized tests applied in this session."}
        </p>
      </div>

      {/* 3. Diagnosis */}
      <div className="space-y-2">
        <h4 className="border-b pb-1 text-base font-semibold text-primary">
          3. Diagnosis (DSM-5 / ICD)
        </h4>
        <p className="pl-2 font-medium text-foreground">
          {meta.primary_diagnosis || "Under clinical evaluation"}
        </p>
      </div>

      {/* 4. Conclusions and Suggestions */}
      <div className="space-y-2">
        <h4 className="border-b pb-1 text-base font-semibold text-primary">
          4. Conclusions and Suggestions
        </h4>
        <p className="pl-2">
          <span className="font-medium">General Conclusion:</span>{" "}
          {meta.general_conclusion ||
            notes ||
            "Patient shows positive therapeutic engagement."}
        </p>
        <div className="pt-1 pl-2">
          <span className="font-medium">Recommendations:</span>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">
            {Array.isArray(meta.recommendations) &&
            meta.recommendations.length > 0 ? (
              meta.recommendations.map((rec, index) => (
                <li key={index}>{rec}</li>
              ))
            ) : (
              <li>Continue regular therapeutic sessions and follow-up.</li>
            )}
          </ul>
        </div>
      </div>

      {/* Professional Signature Section */}
      <div className="mt-8 border-t pt-4 text-right text-xs text-muted-foreground">
        <p className="font-semibold text-foreground">
          {meta.professional_signature?.name ||
            "Unassigned Practitioner (Requires Update)"}
        </p>
        <p className="font-mono text-primary">
          {meta.professional_signature?.credential ||
            "License pending verification"}
        </p>
        <p>
          {meta.professional_signature?.location ||
            "Institutional Clinical Center"}
        </p>
      </div>
    </div>
  )
}
