/**
 * @file clinical-record-viewer.tsx
 * @description Dynamic clinical record viewer component delegating to specific specialty views with integrated edit capabilities.
 */

"use client"

import type {
  ClinicalRecordItem,
  PsychologyReportMetadata,
  GeneralOrOdontologyMetadata,
} from "@/lib/types/dashboard"
import { PsychologyReportView } from "@/components/clinical/psychology-report-view"
import { GeneralPracticeView } from "@/components/clinical/general-practice-view"
import { OdontologyView } from "@/components/clinical/odontology-view"
import { ClinicalRecordDialog } from "@/components/clinical/clinical-record-dialog"
import { Stethoscope } from "lucide-react"

interface ClinicalRecordViewerProps {
  record: ClinicalRecordItem
}

export function ClinicalRecordViewer({ record }: ClinicalRecordViewerProps) {
  return (
    <div className="space-y-6 rounded-xl border bg-card p-6 shadow-sm">
      <div className="flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-xl font-bold tracking-tight text-foreground">
            {record.patient}
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Specialty:{" "}
            <span className="font-semibold text-foreground uppercase">
              {record.specialty}
            </span>{" "}
            — Session #{record.session} | Date: {record.date}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Edit Record Dialog Trigger Button */}
          <ClinicalRecordDialog
            patientId={record.patient_id || ""}
            specialty={record.specialty || "PSYCHOLOGY"}
            recordToEdit={record}
          />
          <span className="inline-flex items-center gap-1 rounded-lg border bg-muted/40 px-3 py-1 text-xs font-medium text-muted-foreground">
            <Stethoscope className="h-3.5 w-3.5 text-primary" />
            Specialist Evaluation
          </span>
          <span className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">
            {record.status}
          </span>
        </div>
      </div>

      {/* Specialty-Specific Template Rendering */}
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
