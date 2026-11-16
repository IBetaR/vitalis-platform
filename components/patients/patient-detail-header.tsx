/**
 * @file patient-detail-header.tsx
 * @description Client component for triggering patient record edits and creating secure clinical records from the detail header.
 */

"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Pencil, Plus } from "lucide-react"
import { PatientCreateDialog } from "@/components/patients/patient-create-dialog"
import { ClinicalRecordDialog } from "@/components/clinical/clinical-record-dialog"
import type { PatientItem } from "@/lib/types/patient"

interface PatientDetailHeaderProps {
  patient: PatientItem
}

export function PatientDetailHeader({ patient }: PatientDetailHeaderProps) {
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [isRecordOpen, setIsRecordOpen] = useState(false)
  const router = useRouter()

  return (
    <>
      <div className="flex items-center gap-2">
        {/* Botón para Nuevo Expediente Clínico */}
        <button
          onClick={() => setIsRecordOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-teal-800"
        >
          <Plus className="h-3.5 w-3.5" /> New Record
        </button>

        {/* Botón para Editar Paciente */}
        <button
          onClick={() => setIsEditOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl border bg-background px-3.5 py-1.5 text-xs font-semibold text-foreground shadow-xs transition-colors hover:bg-muted"
        >
          <Pencil className="h-3.5 w-3.5 text-primary" /> Edit Patient
        </button>
      </div>

      {/* Diálogo de Edición de Paciente */}
      <PatientCreateDialog
        isOpen={isEditOpen}
        onClose={() => {
          setIsEditOpen(false)
          router.refresh()
        }}
        patientToEdit={patient}
      />

      {/* Diálogo de Creación de Registro Clínico Cifrado */}
      <ClinicalRecordDialog
        patientId={patient.id}
        specialty={patient.specialty || "PSYCHOLOGY"}
        isOpen={isRecordOpen}
        onClose={() => {
          setIsRecordOpen(false)
          router.refresh()
        }}
      />
    </>
  )
}
