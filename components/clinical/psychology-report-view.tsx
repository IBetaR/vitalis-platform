"use client"

import type { PsychologyReportMetadata } from "@/lib/types/dashboard"

interface PsychologyReportViewProps {
  metadata: PsychologyReportMetadata
  notes?: string
}

export function PsychologyReportView({
  metadata,
  notes,
}: PsychologyReportViewProps) {
  const meta = metadata || ({} as PsychologyReportMetadata)

  return (
    <div className="space-y-6 text-sm">
      <div className="space-y-2 rounded-lg border bg-muted/40 p-4">
        <div className="flex items-center justify-between text-xs font-semibold text-primary">
          <span>TRACEABILITY CODE: {meta.report_code || "INF-2026-0001"}</span>
          <span>EVALUATION DATE: {meta.evaluation_date || "N/A"}</span>
        </div>
        <div className="grid grid-cols-1 gap-2 border-t pt-2 text-xs sm:grid-cols-2">
          <div>
            <span className="font-medium">Birth Date:</span>{" "}
            {meta.patient_birth_date || "N/A"}
          </div>
          <div>
            <span className="font-medium">Age:</span>{" "}
            {meta.patient_age || "N/A"}
          </div>
          <div>
            <span className="font-medium">Education Level:</span>{" "}
            {meta.education_level || "N/A"}
          </div>
          <div>
            <span className="font-medium">Motive:</span>{" "}
            {meta.motive_of_consultation || notes || "N/A"}
          </div>
        </div>
        <div className="pt-1 text-xs">
          <span className="font-medium">Exploration Methods:</span>{" "}
          {meta.exploration_methods?.join(", ") ||
            "Clinical Interview & Observation"}
        </div>
      </div>

      <div className="space-y-2">
        <h4 className="border-b pb-1 text-base font-semibold text-primary">
          1. Psychological Exploration
        </h4>
        <div className="grid gap-2 pl-2">
          <p>
            <span className="font-medium">Physical Appearance:</span>{" "}
            {meta.physical_appearance ||
              "Well-groomed, appropriate presentation."}
          </p>
          <p>
            <span className="font-medium">Behavior During Evaluation:</span>{" "}
            {meta.behavior_during_evaluation || "Collaborative and attentive."}
          </p>
          {meta.cognitive_affective_areas && (
            <div className="mt-2 space-y-1 rounded-md bg-secondary/20 p-3">
              <p className="text-xs font-semibold tracking-wide text-secondary-foreground uppercase">
                Cognitive & Affective Areas:
              </p>
              <div className="grid grid-cols-1 gap-1 text-xs sm:grid-cols-2">
                <p>
                  • <strong>Orientation:</strong>{" "}
                  {meta.cognitive_affective_areas.orientation}
                </p>
                <p>
                  • <strong>Mood:</strong> {meta.cognitive_affective_areas.mood}
                </p>
                <p>
                  • <strong>Memory:</strong>{" "}
                  {meta.cognitive_affective_areas.memory}
                </p>
                <p>
                  • <strong>Language:</strong>{" "}
                  {meta.cognitive_affective_areas.language}
                </p>
                <p>
                  • <strong>Sensory Perception:</strong>{" "}
                  {meta.cognitive_affective_areas.sensory_perception}
                </p>
                <p>
                  • <strong>Psychomotricity:</strong>{" "}
                  {meta.cognitive_affective_areas.psychomotricity}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <h4 className="border-b pb-1 text-base font-semibold text-primary">
          2. Applied Tests and Results
        </h4>
        <p className="pl-2 text-muted-foreground">
          {meta.tests_summary ||
            "No standardized tests applied in this session."}
        </p>
      </div>

      <div className="space-y-2">
        <h4 className="border-b pb-1 text-base font-semibold text-primary">
          3. Diagnosis (DSM-5 / ICD)
        </h4>
        <ul className="list-decimal space-y-1 pl-4 text-muted-foreground">
          <li className="font-medium text-foreground">
            {meta.primary_diagnosis || "Under clinical observation"}
          </li>
          {meta.secondary_diagnoses?.map((diag, index) => (
            <li key={index}>{diag}</li>
          ))}
        </ul>
      </div>

      <div className="space-y-2">
        <h4 className="border-b pb-1 text-base font-semibold text-primary">
          4. Conclusions and Suggestions
        </h4>
        <p className="pl-2">
          <span className="font-medium">General Conclusion:</span>{" "}
          {meta.general_conclusion ||
            notes ||
            "Patient shows positive engagement."}
        </p>
        <div className="pt-1 pl-2">
          <span className="font-medium">Recommendations:</span>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">
            {meta.recommendations?.map((rec, index) => (
              <li key={index}>{rec}</li>
            )) || <li>Continue regular therapeutic sessions.</li>}
          </ul>
        </div>
      </div>

      <div className="space-y-2">
        <h4 className="border-b pb-1 text-base font-semibold text-primary">
          5. Intervention Areas and Strategies
        </h4>
        <div className="grid gap-2 pl-2 text-xs sm:text-sm">
          <p>
            <strong>A) Cognitive & Academic Area:</strong>{" "}
            {meta.intervention_areas?.cognitive_academic || "N/A"}
          </p>
          <p>
            <strong>B) Communicative / Social Area:</strong>{" "}
            {meta.intervention_areas?.communicative_social || "N/A"}
          </p>
          <p>
            <strong>C) Environmental Guidelines:</strong>{" "}
            {meta.intervention_areas?.environmental_guidelines || "N/A"}
          </p>
          <p>
            <strong>D) Follow-up & Evaluation Goals:</strong>{" "}
            {meta.intervention_areas?.follow_up_and_goals || "Quarterly review"}
          </p>
        </div>
      </div>

      <div className="mt-8 border-t pt-4 text-right text-xs text-muted-foreground">
        <p className="font-semibold text-foreground">
          {meta.professional_signature?.name || "María E. Betancourt"}
        </p>
        <p>
          {meta.professional_signature?.credential ||
            "Psicóloga U.C.V. - F.P.V. N° 7.040"}
        </p>
        <p>
          {meta.professional_signature?.location ||
            "Consultorio Psicológico Club de Leones, Barinas"}
        </p>
      </div>
    </div>
  )
}
