/**
 * @file therapies-view.tsx
 * @description Client component for rendering clinical therapy session progress, goals, and behavioral tracking.
 */

"use client"

interface TherapiesMetadata {
  therapeutic_modality?: string // e.g. "Cognitive Behavioral", "Systemic"
  session_focus?: string
  patient_response?: string
  homework_assigned?: string
  next_session_goals?: string
}

interface TherapiesViewProps {
  metadata: TherapiesMetadata
  notes?: string
}

export function TherapiesView({ metadata, notes }: TherapiesViewProps) {
  const meta = metadata || {}

  return (
    <div className="space-y-6 text-sm">
      <div className="grid grid-cols-1 gap-4 rounded-lg border bg-muted/40 p-4 text-xs sm:grid-cols-2">
        <div>
          <span className="font-medium text-muted-foreground">
            Therapeutic Modality:
          </span>
          <p className="font-semibold text-foreground">
            {meta.therapeutic_modality || "Integrative Psychotherapy"}
          </p>
        </div>
        <div>
          <span className="font-medium text-muted-foreground">
            Session Focus:
          </span>
          <p className="font-semibold text-foreground">
            {meta.session_focus || "Emotional Regulation & Coping Mechanisms"}
          </p>
        </div>
      </div>

      <div className="space-y-2">
        <h4 className="border-b pb-1 font-semibold text-primary">
          Session Notes & Observations
        </h4>
        <p className="whitespace-pre-wrap text-muted-foreground">
          {notes ||
            meta.patient_response ||
            "Patient demonstrated positive engagement and openness during therapeutic exercises."}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
        <div className="space-y-1 rounded-xl border bg-card p-4">
          <h5 className="text-xs font-semibold text-primary uppercase">
            Assigned Practice / Homework
          </h5>
          <p className="text-xs text-muted-foreground">
            {meta.homework_assigned ||
              "Journaling triggers of anxiety throughout the week."}
          </p>
        </div>
        <div className="space-y-1 rounded-xl border bg-card p-4">
          <h5 className="text-xs font-semibold text-teal-600 uppercase">
            Next Session Goals
          </h5>
          <p className="text-xs text-muted-foreground">
            {meta.next_session_goals ||
              "Review thought records and practice grounding techniques."}
          </p>
        </div>
      </div>
    </div>
  )
}
