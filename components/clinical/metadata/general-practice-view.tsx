"use client"

import type { GeneralPracticeMetadata } from "@/lib/types/clinical"

interface GeneralPracticeViewProps {
  metadata: GeneralPracticeMetadata
  notes?: string
}

export function GeneralPracticeView({
  metadata,
  notes,
}: GeneralPracticeViewProps) {
  const meta = metadata || {}
  const vitals = meta.vital_signs || {}

  return (
    <div className="space-y-6 text-sm">
      <div className="rounded-lg border bg-muted/40 p-4">
        <h4 className="mb-2 font-bold text-primary">
          Vital Signs & Biometrics
        </h4>
        <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
          <div>
            <span className="font-medium">BP:</span>{" "}
            {vitals.blood_pressure || "N/A"}
          </div>
          <div>
            <span className="font-medium">HR:</span>{" "}
            {vitals.heart_rate || "N/A"} bpm
          </div>
          <div>
            <span className="font-medium">Temp:</span>{" "}
            {vitals.temperature || "N/A"} °C
          </div>
          <div>
            <span className="font-medium">SpO2:</span>{" "}
            {vitals.oxygen_saturation || "N/A"}%
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <h4 className="border-b pb-1 font-semibold text-primary">
          Chief Complaint & Examination
        </h4>
        <p className="text-muted-foreground">
          {meta.chief_complaint || notes || "General medical consultation."}
        </p>
        <p className="mt-2 font-medium">Physical Examination:</p>
        <p className="text-muted-foreground">
          {meta.physical_examination || "Normal systemic examination."}
        </p>
      </div>

      {Array.isArray(meta.prescriptions) && meta.prescriptions.length > 0 && (
        <div className="space-y-2">
          <h4 className="border-b pb-1 font-semibold text-primary">
            Prescriptions & Rx
          </h4>
          <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
            {meta.prescriptions.map((rx, idx) => (
              <li key={idx}>
                <strong className="text-foreground">{rx.medication}</strong> -{" "}
                {rx.dosage}, {rx.frequency} ({rx.duration})
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
