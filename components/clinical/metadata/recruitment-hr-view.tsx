/**
 * @file recruitment-hr-view.tsx
 * @description Client component for rendering HR recruitment, Assessment Center, and competency evaluation reports.
 */

"use client"

import type { CorporateOrConsultancyMetadata } from "@/lib/types/clinical"
import { Users, Award } from "lucide-react"

interface RecruitmentHrViewProps {
  metadata: CorporateOrConsultancyMetadata
  notes?: string
}

export function RecruitmentHrView({ metadata, notes }: RecruitmentHrViewProps) {
  const meta = metadata || {}
  const competencies = meta.competency_evaluations || []

  return (
    <div className="space-y-6 text-sm">
      {/* Assessment Header */}
      <div className="space-y-2 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
          <Users className="h-4 w-4" />
          <span>
            Assessment Type:{" "}
            {meta.assessment_type || "Assessment Center & Competency Interview"}
          </span>
        </div>
        <p className="text-xs text-muted-foreground">
          <strong className="text-foreground">Target Position / Scope:</strong>{" "}
          {meta.service_scope || "Executive / Technical Role Profiling"}
        </p>
      </div>

      {/* Competency Evaluations Table */}
      {competencies.length > 0 && (
        <div className="space-y-3">
          <h4 className="flex items-center gap-2 border-b pb-1 text-base font-semibold text-primary">
            <Award className="h-4 w-4" /> Competency Scoring Matrix (Scale 1-5)
          </h4>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-left text-xs">
              <thead className="border-b bg-muted/50">
                <tr>
                  <th className="p-2.5 font-semibold">Competency</th>
                  <th className="p-2.5 text-center font-semibold">Score</th>
                  <th className="p-2.5 font-semibold">
                    Behavioral Observation
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {competencies.map((comp, idx) => (
                  <tr key={idx} className="hover:bg-muted/20">
                    <td className="p-2.5 font-medium text-foreground">
                      {comp.competency}
                    </td>
                    <td className="p-2.5 text-center font-bold text-primary">
                      {comp.score} / 5
                    </td>
                    <td className="p-2.5 text-muted-foreground">
                      {comp.observation}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Evaluator Conclusion / Notes */}
      <div className="space-y-2">
        <h4 className="border-b pb-1 font-semibold text-primary">
          Final HR Evaluation Summary
        </h4>
        <p className="pl-2 whitespace-pre-wrap text-muted-foreground">
          {meta.key_findings ||
            notes ||
            "Candidate meets standard requirements for organizational fit."}
        </p>
      </div>
    </div>
  )
}
