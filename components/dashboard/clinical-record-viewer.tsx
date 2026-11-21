/**
 * @file clinical-record-viewer.tsx
 * @description Dynamic clinical record viewer component delegating
 * to specific specialty and service type views with integrated edit
 * and payment settlement capabilities and robust property normalization.
 */

"use client"

import type { ClinicalRecordItem, CurrencyCode } from "@/lib/types/clinical"
import { PsychologyReportView } from "@/components/clinical/psychology-report-view"
import { GeneralPracticeView } from "@/components/clinical/metadata/general-practice-view"
import { PediatricsView } from "@/components/clinical/metadata/pediatrics-view"
import { AdvisoryMentorshipView } from "@/components/clinical/metadata/advisory-mentorship-view"
import { TherapiesView } from "@/components/clinical/metadata/therapies-view"
import { RecruitmentHrView } from "@/components/clinical/metadata/recruitment-hr-view"
import { ClinicalRecordDialog } from "@/components/clinical/clinical-record-dialog"
import { RecordPaymentTrigger } from "@/components/clinical/record-payment-trigger"
import { Stethoscope } from "lucide-react"
import { OdontologyView } from "../clinical/odontology-view"

interface ClinicalRecordViewerProps {
  record: ClinicalRecordItem & {
    payment_reference?: string | null
    external_gateway_id?: string | null
  }
  patientId?: string
  patientName?: string
  practitionerName?: string
  canMutateDental?: boolean
}

export function ClinicalRecordViewer({
  record,
  patientId,
  patientName,
  practitionerName,
  canMutateDental = true,
}: ClinicalRecordViewerProps) {
  const specialtyOrService =
    record.specialty || record.service_type || "PSYCHOLOGY"
  const sessionNumber = record.session_number ?? record.session ?? 1
  const parsedPrice = Number(record.price)
  const priceValue =
    record.price !== undefined &&
    record.price !== null &&
    Number.isFinite(parsedPrice)
      ? parsedPrice
      : 0
  const currencyValue: CurrencyCode = (record.currency as CurrencyCode) || "USD"

  const normalizedMetadata =
    record.metadata ||
    (record as { custom_metadata?: unknown }).custom_metadata ||
    {}

  const normalizedRecord: ClinicalRecordItem & {
    payment_reference?: string | null
    external_gateway_id?: string | null
  } = {
    ...record,
    session_number: sessionNumber,
    session: sessionNumber,
    price: priceValue,
    currency: currencyValue,
    is_paid: Boolean(record.is_paid),
    partner_id: record.partner_id ?? null,
    service_type: record.service_type || "THERAPIES",
    diagnosis: record.diagnosis || record.diagnosis_summary,
    metadata: normalizedMetadata as Record<string, unknown>,
  }

  return (
    <div className="space-y-6 rounded-xl border bg-card p-6 shadow-sm">
      <div className="flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-xl font-bold tracking-tight text-foreground">
            {record.patient || patientName || "Patient Record"}
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Specialty / Service:{" "}
            <span className="font-semibold text-foreground uppercase">
              {specialtyOrService}
            </span>{" "}
            — Session #{sessionNumber} | Date:{" "}
            {record.date || new Date().toISOString().split("T")[0]}
            {priceValue > 0 &&
              ` | Price: ${currencyValue} ${priceValue.toFixed(2)}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Edit Record Dialog Trigger Button with Normalized Record */}
          <ClinicalRecordDialog
            patientId={record.patient_id || patientId || ""}
            specialty={record.specialty || "PSYCHOLOGY"}
            partnerId={record.partner_id ?? null}
            recordToEdit={normalizedRecord}
          />
          {/* Dedicated Payment & Billing Dialog Trigger */}
          <RecordPaymentTrigger record={normalizedRecord} />
          <span className="inline-flex items-center gap-1 rounded-lg border bg-muted/40 px-3 py-1 text-xs font-medium text-muted-foreground">
            <Stethoscope className="h-3.5 w-3.5 text-primary" />
            Specialist Evaluation
          </span>
          <span className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">
            {record.status || "COMPLETED"}
          </span>
        </div>
      </div>

      {/* Specialty and Service Type Specific Template Rendering */}
      {(specialtyOrService === "PSYCHOLOGY" ||
        specialtyOrService === "CLINICAL_REPORT") && (
        <PsychologyReportView
          recordId={record.id}
          patientName={record.patient || patientName}
          specialty={record.specialty || "PSYCHOLOGY"}
          serviceType={normalizedRecord.service_type}
          status={record.status || "COMPLETED"}
          price={priceValue}
          isPaid={Boolean(record.is_paid)}
          metadata={normalizedMetadata as never}
          notes={record.clinical_notes}
        />
      )}

      {specialtyOrService === "GENERAL_PRACTICE" && (
        <GeneralPracticeView
          metadata={normalizedMetadata as never}
          notes={record.clinical_notes}
        />
      )}

      {(specialtyOrService === "ODONTOLOGY" ||
        specialtyOrService === "DENTISTRY" ||
        specialtyOrService === "ORTHODONTICS") && (
        <OdontologyView
          metadata={normalizedMetadata as never}
          notes={record.clinical_notes}
          patientId={record.patient_id || patientId}
          patientName={record.patient || patientName}
          practitionerName={practitionerName}
          canMutate={canMutateDental}
        />
      )}

      {specialtyOrService === "PEDIATRICS" && (
        <PediatricsView
          metadata={normalizedMetadata as never}
          notes={record.clinical_notes}
        />
      )}

      {(specialtyOrService === "ADVISORY" ||
        specialtyOrService === "MENTORSHIP") && (
        <AdvisoryMentorshipView
          metadata={normalizedMetadata as never}
          notes={record.clinical_notes}
        />
      )}

      {specialtyOrService === "THERAPIES" && (
        <TherapiesView
          metadata={normalizedMetadata as never}
          notes={record.clinical_notes}
        />
      )}

      {specialtyOrService === "RECRUITMENT_HR" && (
        <RecruitmentHrView
          metadata={normalizedMetadata as never}
          notes={record.clinical_notes}
        />
      )}
    </div>
  )
}
