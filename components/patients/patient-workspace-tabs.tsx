/**
 * @file patient-workspace-tabs.tsx
 * @description Top-level tabbed switcher separating a patient's Multi-Specialty
 * Clinical History from the role-gated Dental & Orthodontics Suite, paired with
 * a contextual overview card explaining the active workspace view.
 */

"use client"

import { useState } from "react"
import type { ClinicalRecordItem } from "@/lib/types/dashboard"
import { ClinicalRecordsTabs } from "@/components/patients/clinical-records-tabs"
import { OdontologyView } from "@/components/clinical/odontology-view"
import { FileText, Info, Smile } from "lucide-react"

type PatientWorkspaceTab = "clinical_history" | "dental_suite"

export interface PatientWorkspaceTabsProps {
  records: ClinicalRecordItem[]
  patientId: string
  patientName: string
  practitionerName: string
  canViewDental: boolean
  canMutateDental: boolean
  locale: "en" | "es"
  clinicalHistoryTitle: string
  totalRecordsLabel: string
  dentalTitle: string
}

export function PatientWorkspaceTabs({
  records,
  patientId,
  patientName,
  practitionerName,
  canViewDental,
  canMutateDental,
  locale,
  clinicalHistoryTitle,
  totalRecordsLabel,
  dentalTitle,
}: PatientWorkspaceTabsProps) {
  const [activeTab, setActiveTab] =
    useState<PatientWorkspaceTab>("clinical_history")

  const isEs = locale === "es"

  // If the user does not have dental workspace access, render Clinical History directly
  if (!canViewDental) {
    return (
      <div className="w-full space-y-4">
        <div className="flex items-center justify-between px-2">
          <h2 className="flex items-center gap-2 text-lg font-bold text-muted-foreground sm:text-xl">
            <FileText className="h-5 w-5 text-primary" /> {clinicalHistoryTitle}
          </h2>
          <span className="inline-flex items-center rounded-full bg-muted px-3 py-1 text-xs font-semibold text-muted-foreground">
            {totalRecordsLabel}:{" "}
            <strong className="ml-1 text-foreground">{records.length}</strong>
          </span>
        </div>

        <ClinicalRecordsTabs
          records={records}
          patientId={patientId}
          patientName={patientName}
          practitionerName={practitionerName}
          canMutateDental={false}
        />
      </div>
    )
  }

  return (
    <div className="w-full space-y-4">
      {/* Top-Level Workspace Switcher Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border bg-card p-3 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label={
            isEs
              ? "Vistas Clínicas del Paciente"
              : "Patient Clinical Workspaces"
          }
          className="flex flex-wrap items-center gap-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "clinical_history"}
            onClick={() => setActiveTab("clinical_history")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all sm:text-sm ${
              activeTab === "clinical_history"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            <FileText className="h-4 w-4" />
            <span>{clinicalHistoryTitle}</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                activeTab === "clinical_history"
                  ? "bg-primary-foreground/20 text-primary-foreground"
                  : "bg-background text-foreground"
              }`}
            >
              {records.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "dental_suite"}
            onClick={() => setActiveTab("dental_suite")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all sm:text-sm ${
              activeTab === "dental_suite"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            <Smile className="h-4 w-4" />
            <span>{dentalTitle}</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                activeTab === "dental_suite"
                  ? "bg-primary-foreground/20 text-primary-foreground"
                  : "bg-background text-foreground"
              }`}
            >
              {canMutateDental
                ? isEs
                  ? "CRUD"
                  : "CRUD"
                : isEs
                  ? "Lectura"
                  : "Read-Only"}
            </span>
          </button>
        </div>

        <span className="inline-flex w-fit items-center rounded-full bg-muted px-3 py-1 text-xs font-semibold text-muted-foreground">
          {totalRecordsLabel}:{" "}
          <strong className="ml-1 text-foreground">{records.length}</strong>
        </span>
      </div>

      {/* Explanatory Overview Card for the Active View */}
      <div className="flex items-start gap-3 rounded-2xl border border-primary/20 bg-primary/5 p-4 text-xs sm:text-sm">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        {activeTab === "clinical_history" ? (
          <div className="space-y-1">
            <p className="font-semibold text-foreground">
              {isEs
                ? "Historial Clínico Multi-Especialidad"
                : "Multi-Specialty Clinical History"}
            </p>
            <p className="text-muted-foreground">
              {isEs
                ? "Consulta, filtra por especialidad y audita todas las evoluciones, informes psicológicos, consultas médicas y registros de facturación emitidos para este paciente."
                : "Browse, filter by specialty, and audit all session evolutions, psychological reports, medical consultations, and billing records issued for this patient."}
            </p>
          </div>
        ) : (
          <div className="flex flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="font-semibold text-foreground">{dentalTitle}</p>
              <p className="text-muted-foreground">
                {isEs
                  ? "Gestiona el odontograma interactivo FDI, compara cambios entre sesiones, completa estudios cefalométricos de ortodoncia (Ricketts/McNamara/VTO) y emite consentimientos con firma SHA-256 y presupuestos."
                  : "Chart the interactive FDI odontogram, compare longitudinal session deltas, complete orthodontic cephalometric workups (Ricketts/McNamara/VTO), and issue SHA-256 signed consents and treatment quotes."}
              </p>
            </div>
            <span className="w-fit shrink-0 rounded-full border bg-background px-3 py-1 text-xs font-semibold text-foreground">
              {canMutateDental
                ? isEs
                  ? "Edición y Registro Habilitados"
                  : "Full CRUD Enabled"
                : isEs
                  ? "Solo Lectura (Auditoría)"
                  : "Read-Only Audit"}
            </span>
          </div>
        )}
      </div>

      {/* Active Tab Panel */}
      {activeTab === "clinical_history" ? (
        <div role="tabpanel">
          <ClinicalRecordsTabs
            records={records}
            patientId={patientId}
            patientName={patientName}
            practitionerName={practitionerName}
            canMutateDental={canMutateDental}
          />
        </div>
      ) : (
        <section
          role="tabpanel"
          aria-label={dentalTitle}
          className="w-full rounded-2xl border bg-card p-4 shadow-sm sm:p-6"
        >
          <OdontologyView
            patientId={patientId}
            patientName={patientName}
            practitionerName={practitionerName}
            canMutate={canMutateDental}
            locale={locale}
          />
        </section>
      )}
    </div>
  )
}
