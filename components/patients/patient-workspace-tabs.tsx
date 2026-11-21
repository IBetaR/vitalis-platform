/**
 * @file patient-workspace-tabs.tsx
 * @description Top-level tabbed switcher separating a patient's Multi-Specialty
 * Clinical History from the role-gated Dental & Orthodontics Suite, paired with
 * a contextual overview card, specialty guardrails, and Suspense/skeleton
 * loading states.
 */

"use client"

import { Suspense, useMemo, useState, useTransition } from "react"
import type { ClinicalRecordItem } from "@/lib/types/dashboard"
import { ClinicalRecordsTabs } from "@/components/patients/clinical-records-tabs"
import { OdontologyView } from "@/components/clinical/odontology-view"
import { WorkspacePanelSkeleton } from "@/components/patients/patient-workspace-skeleton"
import { FileText, Info, Smile } from "lucide-react"

type PatientWorkspaceTab = "clinical_history" | "dental_suite"

export interface PatientWorkspaceTabsProps {
  records: ClinicalRecordItem[]
  patientId: string
  patientName: string
  practitionerName: string
  canViewDental: boolean
  canMutateDental: boolean
  /** Whether psychology records may be displayed (false for non-admin odontologists). */
  canViewPsychology?: boolean
  /** Initial workspace tab (`"dental_suite"` or `"clinical_history"`). */
  defaultTab?: PatientWorkspaceTab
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
  canViewPsychology = true,
  defaultTab,
  locale,
  clinicalHistoryTitle,
  totalRecordsLabel,
  dentalTitle,
}: PatientWorkspaceTabsProps) {
  const safeRecords = useMemo(() => {
    if (canViewPsychology) return records
    return records.filter(
      (r) => String(r.specialty ?? "").toUpperCase() !== "PSYCHOLOGY"
    )
  }, [records, canViewPsychology])

  const initialTab: PatientWorkspaceTab =
    defaultTab ??
    (canViewDental && !canViewPsychology ? "dental_suite" : "clinical_history")

  const [activeTab, setActiveTab] = useState<PatientWorkspaceTab>(initialTab)
  const [isPending, startTransition] = useTransition()

  const isEs = locale === "es"

  const handleTabChange = (nextTab: PatientWorkspaceTab) => {
    if (nextTab === activeTab) return
    startTransition(() => {
      setActiveTab(nextTab)
    })
  }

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
            <strong className="ml-1 text-foreground">
              {safeRecords.length}
            </strong>
          </span>
        </div>

        <Suspense
          fallback={<WorkspacePanelSkeleton variant="clinical_history" />}
        >
          <ClinicalRecordsTabs
            records={safeRecords}
            patientId={patientId}
            patientName={patientName}
            practitionerName={practitionerName}
            canMutateDental={false}
          />
        </Suspense>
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
              ? "Vistas Clinicas del Paciente"
              : "Patient Clinical Workspaces"
          }
          className="flex flex-wrap items-center gap-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "clinical_history"}
            onClick={() => handleTabChange("clinical_history")}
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
              {safeRecords.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "dental_suite"}
            onClick={() => handleTabChange("dental_suite")}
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
              {canMutateDental ? "CRUD" : isEs ? "Lectura" : "Read-Only"}
            </span>
          </button>
        </div>

        <span className="inline-flex w-fit items-center rounded-full bg-muted px-3 py-1 text-xs font-semibold text-muted-foreground">
          {totalRecordsLabel}:{" "}
          <strong className="ml-1 text-foreground">{safeRecords.length}</strong>
        </span>
      </div>

      {/* Explanatory Overview Card for the Active View */}
      <div className="flex items-start gap-3 rounded-2xl border border-primary/20 bg-primary/5 p-4 text-xs sm:text-sm">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        {activeTab === "clinical_history" ? (
          <div className="space-y-1">
            <p className="font-semibold text-foreground">
              {isEs
                ? "Historial Clinico por Especialidad"
                : "Specialty Clinical History"}
            </p>
            <p className="text-muted-foreground">
              {isEs
                ? canViewPsychology
                  ? "Consulta, filtra por especialidad y audita todas las evoluciones, informes psicologicos, consultas medicas y registros de facturacion emitidos para este paciente."
                  : "Consulta y audita las evoluciones y registros clinicos habilitados para tu especialidad en este paciente."
                : canViewPsychology
                  ? "Browse, filter by specialty, and audit all session evolutions, psychological reports, medical consultations, and billing records issued for this patient."
                  : "Browse and audit the session evolutions and clinical records authorized for your specialty on this patient."}
            </p>
          </div>
        ) : (
          <div className="flex flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="font-semibold text-foreground">{dentalTitle}</p>
              <p className="text-muted-foreground">
                {isEs
                  ? "Gestiona el odontograma interactivo FDI, compara cambios entre sesiones, completa estudios cefalometricos de ortodoncia (Ricketts/McNamara/VTO) y emite consentimientos con firma SHA-256 y presupuestos."
                  : "Chart the interactive FDI odontogram, compare longitudinal session deltas, complete orthodontic cephalometric workups (Ricketts/McNamara/VTO), and issue SHA-256 signed consents and treatment quotes."}
              </p>
            </div>
            <span className="w-fit shrink-0 rounded-full border bg-background px-3 py-1 text-xs font-semibold text-foreground">
              {canMutateDental
                ? isEs
                  ? "Edicion y Registro Habilitados"
                  : "Full CRUD Enabled"
                : isEs
                  ? "Solo Lectura (Auditoria)"
                  : "Read-Only Audit"}
            </span>
          </div>
        )}
      </div>

      {/* Active Tab Panel */}
      {isPending ? (
        <WorkspacePanelSkeleton variant={activeTab} />
      ) : activeTab === "clinical_history" ? (
        <div role="tabpanel">
          <Suspense
            fallback={<WorkspacePanelSkeleton variant="clinical_history" />}
          >
            <ClinicalRecordsTabs
              records={safeRecords}
              patientId={patientId}
              patientName={patientName}
              practitionerName={practitionerName}
              canMutateDental={canMutateDental}
            />
          </Suspense>
        </div>
      ) : (
        <section
          role="tabpanel"
          aria-label={dentalTitle}
          className="w-full rounded-2xl border bg-card p-4 shadow-sm sm:p-6"
        >
          <Suspense
            fallback={<WorkspacePanelSkeleton variant="dental_suite" />}
          >
            <OdontologyView
              patientId={patientId}
              patientName={patientName}
              practitionerName={practitionerName}
              canMutate={canMutateDental}
              locale={locale}
            />
          </Suspense>
        </section>
      )}
    </div>
  )
}
