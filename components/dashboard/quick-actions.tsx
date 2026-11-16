/**
 * @file quick-actions.tsx
 * @description Quick actions toolbar with integrated patient creation dialog.
 */

"use client"

import { useState } from "react"
import { PlusCircle, FileText, UserPlus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PatientCreateDialog } from "@/components/patients/patient-create-dialog"

export function QuickActions() {
  const [isPatientDialogOpen, setIsPatientDialogOpen] = useState(false)

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          className="gap-1.5"
          onClick={() => setIsPatientDialogOpen(true)}
        >
          <UserPlus className="h-4 w-4" />
          Nuevo Paciente
        </Button>
        <Button size="sm" variant="outline" className="gap-1.5">
          <PlusCircle className="h-4 w-4" />
          Nuevo Expediente
        </Button>
        <Button size="sm" variant="outline" className="gap-1.5">
          <FileText className="h-4 w-4" />
          Generar Informe FPV
        </Button>
      </div>

      {/* Modal de Registro de Paciente */}
      <PatientCreateDialog
        isOpen={isPatientDialogOpen}
        onClose={() => setIsPatientDialogOpen(false)}
      />
    </>
  )
}
