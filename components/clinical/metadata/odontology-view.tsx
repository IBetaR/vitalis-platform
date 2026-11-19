"use client"

import type { OdontologyMetadata } from "@/lib/types/clinical"

interface OdontologyViewProps {
  metadata: OdontologyMetadata
  notes?: string
}

export function OdontologyView({ metadata, notes }: OdontologyViewProps) {
  const meta = metadata || {}

  return (
    <div className="space-y-6 text-sm">
      <div className="grid grid-cols-2 gap-4 rounded-lg border bg-muted/40 p-4 text-xs">
        <div>
          <span className="font-medium">Tooth / Quadrant:</span>{" "}
          {meta.tooth_number || "General"}
        </div>
        <div>
          <span className="font-medium">Procedure:</span>{" "}
          {meta.procedure_type || "Routine Checkup"}
        </div>
        <div className="col-span-2">
          <span className="font-medium">Surface:</span> {meta.surface || "N/A"}
        </div>
      </div>

      <div className="space-y-2">
        <h4 className="border-b pb-1 font-semibold text-primary">
          Clinical Findings
        </h4>
        <p className="text-muted-foreground">
          {meta.clinical_findings || notes || "No acute pathologies noted."}
        </p>
      </div>
    </div>
  )
}
