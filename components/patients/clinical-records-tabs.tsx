/**
 * @file clinical-records-tabs.tsx
 * @description Tabbed interface for navigating and filtering a patient's clinical history across specialties.
 */

"use client"

import { useState } from "react"
import { ClinicalRecordViewer } from "@/components/dashboard/clinical-record-viewer"
import type { ClinicalRecordItem } from "@/lib/types/dashboard"
import { FileText, Filter } from "lucide-react"

interface ClinicalRecordsTabsProps {
  records: ClinicalRecordItem[]
  patientId?: string
  patientName?: string
  practitionerName?: string
  canMutateDental?: boolean
}

export function ClinicalRecordsTabs({
  records,
  patientId,
  patientName,
  practitionerName,
  canMutateDental = true,
}: ClinicalRecordsTabsProps) {
  const [selectedSpecialty, setSelectedSpecialty] = useState<string>("ALL")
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

  // Extract unique specialties present for this patient
  const availableSpecialties = Array.from(
    new Set(records.map((r) => r.specialty))
  )

  const filteredRecords =
    selectedSpecialty === "ALL"
      ? records
      : records.filter((r) => r.specialty === selectedSpecialty)

  const activeRecord =
    filteredRecords.find((r) => r.id === activeId) ||
    filteredRecords[0] ||
    records[0]

  console.log("active records: ", activeRecord)

  return (
    <div className="space-y-4">
      {/* Specialty Filter Bar */}
      <div className="flex flex-wrap items-center gap-2 border-b pb-3">
        <span className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground uppercase">
          <Filter className="h-3.5 w-3.5" /> Specialty Filter:
        </span>
        <button
          onClick={() => {
            setSelectedSpecialty("ALL")
            if (records[0]) setActiveId(records[0].id)
          }}
          className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition-colors ${
            selectedSpecialty === "ALL"
              ? "bg-primary text-primary-foreground shadow-xs"
              : "bg-muted text-muted-foreground hover:bg-muted/80"
          }`}
        >
          All ({records.length})
        </button>
        {availableSpecialties.map((spec) => {
          const count = records.filter((r) => r.specialty === spec).length
          return (
            <button
              key={spec}
              onClick={() => {
                setSelectedSpecialty(spec)
                const firstMatch = records.find((r) => r.specialty === spec)
                if (firstMatch) setActiveId(firstMatch.id)
              }}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-bold uppercase transition-colors ${
                selectedSpecialty === spec
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "bg-muted text-muted-foreground hover:bg-muted/80"
              }`}
            >
              {spec.replace("_", " ")} ({count})
            </button>
          )
        })}
      </div>

      {/* Record Session Tabs (Scrollable horizontal bar) */}
      <div className="flex scrollbar-none items-center gap-2 overflow-x-auto border-b pb-2">
        {filteredRecords.map((record, index) => {
          const isActive = record.id === activeRecord?.id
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
                className={`h-2 w-2 rounded-full ${
                  isActive ? "animate-pulse bg-white" : "bg-primary/50"
                }`}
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

      {/* Selected Clinical Record Viewer */}
      {activeRecord && (
        <div className="w-full rounded-2xl border bg-card p-4 shadow-sm transition-all sm:p-6">
          <ClinicalRecordViewer
            record={activeRecord}
            patientId={patientId}
            patientName={patientName}
            practitionerName={practitionerName}
            canMutateDental={canMutateDental}
          />
        </div>
      )}
    </div>
  )
}
