/**
 * @file patient-detail-header.tsx
 * @description Client component for triggering patient profile edits within
 * specialty-contextualized clinical workflows.
 */

"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { Pencil } from "lucide-react"
import { PatientCreateDialog } from "@/components/patients/patient-create-dialog"
import type { PatientItem } from "@/lib/types/patient"

interface PatientDetailHeaderProps {
  patient: PatientItem
  isDentalSpecialist?: boolean
  actorSpecialty?: string | null
}

export function PatientDetailHeader({ patient }: PatientDetailHeaderProps) {
  const t = useTranslations("Patients")
  const [isEditOpen, setIsEditOpen] = useState(false)
  const router = useRouter()

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => setIsEditOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl border bg-background px-3.5 py-1.5 text-xs font-semibold text-foreground shadow-xs transition-colors hover:bg-muted"
        >
          <Pencil className="h-3.5 w-3.5 text-primary" /> {t("editPatient")}
        </button>
      </div>

      <PatientCreateDialog
        isOpen={isEditOpen}
        onClose={() => {
          setIsEditOpen(false)
          router.refresh()
        }}
        patientToEdit={patient}
      />
    </>
  )
}
