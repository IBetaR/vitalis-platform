// components/dashboard/quick-actions.tsx
"use client"

import { PlusCircle, FileText, UserPlus } from "lucide-react"
import { Button } from "@/components/ui/button"

export function QuickActions() {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" className="gap-1.5">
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
  )
}
