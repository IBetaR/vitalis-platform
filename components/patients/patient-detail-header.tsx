/**
 * @file patient-detail-header.tsx
 * @description Client component for triggering patient record edits and creating secure clinical records with partner attribution and full i18n translation support.
 */

"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { Pencil, Plus, Building2 } from "lucide-react"
import { PatientCreateDialog } from "@/components/patients/patient-create-dialog"
import { ClinicalRecordDialog } from "@/components/clinical/clinical-record-dialog"
import type { PatientItem } from "@/lib/types/patient"

interface PatientDetailHeaderProps {
  patient: PatientItem
}

export function PatientDetailHeader({ patient }: PatientDetailHeaderProps) {
  const t = useTranslations("Patients")
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [isRecordOpen, setIsRecordOpen] = useState(false)
  const router = useRouter()

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        {patient.partner_id && (
          <div className="inline-flex items-center gap-1.5 rounded-lg bg-blue-500/10 px-3 py-1.5 text-xs font-medium text-blue-600 dark:text-blue-400">
            <Building2 className="h-3.5 w-3.5" />
            <span>
              {t("partnerAffiliated", {
                code: patient.affiliation_code || t("corporateDefault"),
              })}
            </span>
          </div>
        )}

        {/* Button to create a new clinical record */}
        <button
          onClick={() => setIsRecordOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-teal-800"
        >
          <Plus className="h-3.5 w-3.5" /> {t("newRecord")}
        </button>

        {/* Button to edit patient details */}
        <button
          onClick={() => setIsEditOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl border bg-background px-3.5 py-1.5 text-xs font-semibold text-foreground shadow-xs transition-colors hover:bg-muted"
        >
          <Pencil className="h-3.5 w-3.5 text-primary" /> {t("editPatient")}
        </button>
      </div>

      {/* Patient Edit Dialog */}
      <PatientCreateDialog
        isOpen={isEditOpen}
        onClose={() => {
          setIsEditOpen(false)
          router.refresh()
        }}
        patientToEdit={patient}
      />

      {/* Encrypted Clinical Record Dialog with B2B Corporate Billing Support */}
      <ClinicalRecordDialog
        patientId={patient.id}
        specialty={patient.specialty || "PSYCHOLOGY"}
        partnerId={patient.partner_id}
        isOpen={isRecordOpen}
        onClose={() => {
          setIsRecordOpen(false)
          router.refresh()
        }}
      />
    </>
  )
}
