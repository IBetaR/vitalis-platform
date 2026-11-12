"import client"
"use client"

import { useState } from "react"
import { ClinicalRecordViewer } from "@/components/dashboard/clinical-record-viewer"
import type { ClinicalRecordItem } from "@/lib/types/dashboard"
import { FileText } from "lucide-react"

interface ClinicalRecordsTabsProps {
  records: ClinicalRecordItem[]
}

export function ClinicalRecordsTabs({ records }: ClinicalRecordsTabsProps) {
  const [activeId, setActiveId] = useState<string>(records[0]?.id || "")

  if (records.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center space-y-3 rounded-2xl border bg-card py-16 text-center text-muted-foreground shadow-sm">
        <div className="rounded-full bg-muted/50 p-4">
          <FileText className="h-8 w-8 opacity-40" />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-medium text-foreground">
            No clinical records found
          </p>
          <p className="max-w-xs text-xs text-muted-foreground">
            This patient does not have any clinical evaluation records
            registered in the system yet.
          </p>
        </div>
      </div>
    )
  }

  const activeRecord = records.find((r) => r.id === activeId) || records[0]

  return (
    <div className="space-y-4">
      {/* Barra de Pestañas / Selector de Expedientes (Mobile-First scrollable) */}
      <div className="flex scrollbar-none items-center gap-2 overflow-x-auto border-b pb-2">
        {records.map((record, index) => {
          const isActive = record.id === activeId
          return (
            <button
              key={record.id}
              onClick={() => setActiveId(record.id)}
              className={`flex shrink-0 items-center gap-2.5 rounded-xl px-4 py-2.5 text-xs font-semibold whitespace-nowrap transition-all ${
                isActive
                  ? "bg-primary text-primary-foreground shadow-md"
                  : "border bg-card text-muted-foreground hover:bg-muted/50 hover:text-foreground"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${isActive ? "animate-pulse bg-white" : "bg-primary/50"}`}
              />
              <span className="font-bold tracking-wider uppercase">
                {record.specialty}
              </span>
              <span className="opacity-80">#{record.session || index + 1}</span>
              <span className="ml-1 text-[10px] opacity-70">
                ({record.date})
              </span>
            </button>
          )
        })}
      </div>

      {/* Visor del Expediente Seleccionado */}
      <div className="w-full rounded-2xl border bg-card p-4 shadow-sm transition-all sm:p-6">
        <ClinicalRecordViewer record={activeRecord} />
      </div>
    </div>
  )
}
