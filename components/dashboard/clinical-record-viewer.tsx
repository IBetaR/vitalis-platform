"use client"

import type {
  ClinicalRecordItem,
  PsychologyReportMetadata,
  GeneralOrOdontologyMetadata,
} from "@/lib/types/dashboard"
import { PsychologyReportView } from "@/components/clinical/psychology-report-view"
import { GeneralPracticeView } from "@/components/clinical/general-practice-view"
import { OdontologyView } from "@/components/clinical/odontology-view"

interface ClinicalRecordViewerProps {
  record: ClinicalRecordItem
}

export function ClinicalRecordViewer({ record }: ClinicalRecordViewerProps) {
  return (
    <div className="space-y-6 rounded-xl border bg-card p-6 shadow-sm">
      <div className="flex items-center justify-between border-b pb-4">
        <div>
          <h3 className="text-xl font-bold tracking-tight">{record.patient}</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Specialty:{" "}
            <span className="font-semibold text-foreground uppercase">
              {record.specialty}
            </span>{" "}
            • Session #{record.session} • Date: {record.date}
          </p>
        </div>
        <span className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">
          {record.status}
        </span>
      </div>

      {record.specialty === "PSYCHOLOGY" && (
        <PsychologyReportView
          metadata={record.metadata as PsychologyReportMetadata}
          notes={record.clinical_notes}
        />
      )}

      {record.specialty === "GENERAL_PRACTICE" && (
        <GeneralPracticeView
          metadata={record.metadata as GeneralOrOdontologyMetadata}
          notes={record.clinical_notes}
        />
      )}

      {record.specialty === "ODONTOLOGY" && (
        <OdontologyView
          metadata={record.metadata as GeneralOrOdontologyMetadata}
          notes={record.clinical_notes}
        />
      )}
    </div>
  )
}
