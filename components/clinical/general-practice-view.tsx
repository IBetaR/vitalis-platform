"use client"

import type { GeneralOrOdontologyMetadata } from "@/lib/types/dashboard"

interface GeneralPracticeViewProps {
  metadata?: GeneralOrOdontologyMetadata
  notes?: string
}

export function GeneralPracticeView({
  metadata,
  notes,
}: GeneralPracticeViewProps) {
  const data = metadata || {}
  return (
    <div className="space-y-4 text-sm">
      <div>
        <span className="font-semibold text-foreground/80">
          Chief Complaint / Anamnesis:
        </span>
        <p className="mt-1 text-muted-foreground">
          {data.chief_complaint || notes || "No chief complaint recorded."}
        </p>
      </div>
      <div>
        <span className="font-semibold text-foreground/80">
          Physical Examination & Vital Signs:
        </span>
        <p className="mt-1 text-muted-foreground">
          {data.vital_signs_or_procedures || "Standard evaluation completed."}
        </p>
      </div>
      <div>
        <span className="font-semibold text-foreground/80">
          Medical Treatment & Prescriptions:
        </span>
        <p className="mt-1 rounded-lg bg-muted/40 p-3 text-muted-foreground">
          {data.treatment_plan || "No active prescriptions."}
        </p>
      </div>
    </div>
  )
}
