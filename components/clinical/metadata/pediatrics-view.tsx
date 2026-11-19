"use client"

import type { PediatricsMetadata } from "@/lib/types/clinical"

interface PediatricsViewProps {
  metadata: PediatricsMetadata
  notes?: string
}

export function PediatricsView({ metadata, notes }: PediatricsViewProps) {
  const meta = metadata || {}
  const growth = meta.growth_metrics || {}

  return (
    <div className="space-y-6 text-sm">
      <div className="rounded-lg border bg-muted/40 p-4">
        <h4 className="mb-2 font-bold text-primary">Growth & Biometrics</h4>
        <div className="grid grid-cols-3 gap-3 text-xs">
          <div>
            <span className="font-medium">Weight:</span>{" "}
            {growth.weight_kg || "N/A"} kg
          </div>
          <div>
            <span className="font-medium">Height:</span>{" "}
            {growth.height_cm || "N/A"} cm
          </div>
          <div>
            <span className="font-medium">Percentile:</span>{" "}
            {growth.percentile || "Normal"}
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <h4 className="border-b pb-1 font-semibold text-primary">
          Developmental Milestones
        </h4>
        <p className="text-muted-foreground">
          {meta.developmental_milestones ||
            notes ||
            "Appropriate for chronological age."}
        </p>
      </div>
    </div>
  )
}
