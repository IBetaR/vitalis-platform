/**
 * @file clinical-record-metadata-dispatcher.tsx
 * @description Dynamic dispatcher component that routes clinical 
 * record metadata views based on specialty or service type.
 */

"use client"

import { Specialty } from "@/lib/types/patient"
import { PsychologyReportView } from "./psychology-report-view"
import { GeneralPracticeView } from "./metadata/general-practice-view"
import { OdontologyView } from "./metadata/odontology-view"
import { PediatricsView } from "./metadata/pediatrics-view"
import { RecruitmentHrView } from "./metadata/recruitment-hr-view"
import { AdvisoryMentorshipView } from "./metadata/advisory-mentorship-view"
import { TherapiesView } from "./metadata/therapies-view"

interface ClinicalRecordMetadataDispatcherProps {
  specialty: string
  metadata: Record<string, unknown>
  notes?: string
}

export function ClinicalRecordMetadataDispatcher({
  specialty,
  metadata,
  notes,
}: ClinicalRecordMetadataDispatcherProps) {
  switch (specialty) {
    case Specialty.PSYCHOLOGY:
    case "PSYCHOLOGY":
      return <PsychologyReportView metadata={metadata as any} notes={notes} />
    case Specialty.GENERAL_PRACTICE:
    case "GENERAL_PRACTICE":
      return <GeneralPracticeView metadata={metadata as any} notes={notes} />
    case Specialty.ODONTOLOGY:
    case "ODONTOLOGY":
      return <OdontologyView metadata={metadata as any} notes={notes} />
    case Specialty.PEDIATRICS:
    case "PEDIATRICS":
      return <PediatricsView metadata={metadata as any} notes={notes} />
    case "ADVISORY":
    case "MENTORSHIP":
      return <AdvisoryMentorshipView metadata={metadata as any} notes={notes} />
    case "THERAPIES":
      return <TherapiesView metadata={metadata as any} notes={notes} />
    case "RECRUITMENT_HR":
      return <RecruitmentHrView metadata={metadata as any} notes={notes} />
    default:
      return (
        <div className="space-y-4 text-sm">
          <div className="rounded-lg border bg-muted/40 p-4">
            <h4 className="font-bold text-primary">General Session Notes</h4>
            <p className="mt-1 whitespace-pre-wrap text-muted-foreground">
              {notes || "No additional clinical notes recorded."}
            </p>
          </div>
        </div>
      )
  }
}
