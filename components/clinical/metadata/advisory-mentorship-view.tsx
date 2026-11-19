/**
 * @file advisory-mentorship-view.tsx
 * @description Client component for rendering B2B advisory and executive mentorship session metadata.
 */

"use client"

import type { CorporateOrConsultancyMetadata } from "@/lib/types/clinical"
import { Building2, Target, CheckCircle2 } from "lucide-react"

interface AdvisoryMentorshipViewProps {
  metadata: CorporateOrConsultancyMetadata
  notes?: string
}

export function AdvisoryMentorshipView({
  metadata,
  notes,
}: AdvisoryMentorshipViewProps) {
  const meta = metadata || {}
  const kpis = meta.kpis_or_metrics || {}

  return (
    <div className="space-y-6 text-sm">
      {/* Project & Scope Header */}
      <div className="space-y-2 rounded-xl border border-blue-500/20 bg-blue-500/5 p-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-blue-600 dark:text-blue-400">
          <Building2 className="h-4 w-4" />
          <span>
            Project: {meta.project_title || "General Corporate Advisory"}
          </span>
        </div>
        <p className="text-xs text-muted-foreground">
          <strong className="text-foreground">Service Scope:</strong>{" "}
          {meta.service_scope ||
            "Strategic guidance and operational alignment."}
        </p>
      </div>

      {/* Key Findings */}
      <div className="space-y-2">
        <h4 className="flex items-center gap-2 border-b pb-1 text-base font-semibold text-primary">
          <Target className="h-4 w-4" /> Key Findings & Discussion
        </h4>
        <p className="pl-2 whitespace-pre-wrap text-muted-foreground">
          {meta.key_findings ||
            notes ||
            "No specific findings recorded for this session."}
        </p>
      </div>

      {/* Strategic Recommendations */}
      <div className="space-y-2">
        <h4 className="flex items-center gap-2 border-b pb-1 text-base font-semibold text-primary">
          <CheckCircle2 className="h-4 w-4" /> Actionable Recommendations
        </h4>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">
          {Array.isArray(meta.strategic_recommendations) &&
          meta.strategic_recommendations.length > 0 ? (
            meta.strategic_recommendations.map((rec, index) => (
              <li key={index}>{rec}</li>
            ))
          ) : (
            <li>
              Execute agreed operational milestones for the upcoming cycle.
            </li>
          )}
        </ul>
      </div>

      {/* Key Performance Indicators (KPIs) */}
      {Object.keys(kpis).length > 0 && (
        <div className="rounded-lg border bg-muted/40 p-4">
          <h4 className="mb-2 text-xs font-bold tracking-wider text-primary uppercase">
            Tracked Metrics & KPIs
          </h4>
          <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
            {Object.entries(kpis).map(([key, val]) => (
              <div key={key} className="space-y-0.5">
                <span className="font-medium text-muted-foreground capitalize">
                  {key.replace(/_/g, " ")}:
                </span>
                <p className="font-semibold text-foreground">{val}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
