"use client"

import type { GeneralOrOdontologyMetadata } from "@/lib/types/dashboard"

interface OdontologyViewProps {
  metadata?: GeneralOrOdontologyMetadata
  notes?: string
}

export function OdontologyView({ metadata, notes }: OdontologyViewProps) {
  const data = metadata || {}
  return (
    <div className="space-y-4 text-sm">
      <div className="grid grid-cols-2 gap-4">
        <div>
          <span className="font-semibold text-foreground/80">
            Target Tooth / Quadrant:
          </span>
          <p className="mt-1 text-muted-foreground">
            {data.tooth_number ?? "General Inspection"}
          </p>
        </div>
        <div>
          <span className="font-semibold text-foreground/80">
            Procedure Type:
          </span>
          <p className="mt-1 text-muted-foreground">
            {data.procedure_type || "Routine Checkup"}
          </p>
        </div>
      </div>
      <div>
        <span className="font-semibold text-foreground/80">
          Odontological Notes & Treatment:
        </span>
        <p className="mt-1 rounded-lg bg-muted/40 p-3 text-muted-foreground">
          {data.treatment_plan || notes || "No specific dental observations."}
        </p>
      </div>
    </div>
  )
}
