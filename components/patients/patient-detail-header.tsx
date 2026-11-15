/**
 * @file patient-detail-header.tsx
 * @description Client component for triggering patient record edits from the detail header.
 */

"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Pencil } from "lucide-react"
import { PatientCreateDialog } from "@/components/patients/patient-create-dialog"
import type { PatientItem } from "@/lib/types/dashboard"

interface PatientDetailHeaderProps {
  patient: PatientItem
}

export function PatientDetailHeader({ patient }: PatientDetailHeaderProps) {
  const [isEditOpen, setIsEditOpen] = useState(false)
  const router = useRouter()

  return (
    <>
      <button
        onClick={() => setIsEditOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-xl border bg-background px-3.5 py-1.5 text-xs font-semibold text-foreground shadow-xs transition-colors hover:bg-muted"
      >
        <Pencil className="h-3.5 w-3.5 text-primary" /> Edit Patient
      </button>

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
