/**
 * @file patient-workspace-tabs.tsx
 * @description Top-level tabbed switcher separating a patient's Multi-Specialty
 * Clinical History from the role-gated Dental & Orthodontics Suite, paired with
 * a contextual overview card, psychology workspace shortcut, specialty guardrails,
 * and persistent tab panels.
 */

"use client"

import { Suspense, useMemo, useState, useTransition } from "react"
import Link from "next/link"
import type { ClinicalRecordItem } from "@/lib/types/dashboard"
import { ClinicalRecordsTabs } from "@/components/patients/clinical-records-tabs"
import { OdontologyView } from "@/components/clinical/odontology-view"
import { WorkspacePanelSkeleton } from "@/components/patients/patient-workspace-skeleton"
import { Button } from "@/components/ui/button"
import { ArrowUpRight } from "lucide-react"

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
  /** Whether to show the dedicated longitudinal psychology & F.P.V. reports shortcut. */
  canOpenPsychologyWorkspace?: boolean
  /** Initial workspace tab (`"dental_suite"` or `"clinical_history"`). */
  defaultTab?: PatientWorkspaceTab
  locale: "en" | "es"
  clinicalHistoryTitle: string
  totalRecordsLabel: string
  dentalTitle: string
}

function TotalRecordsBadge({ label, count }: { label: string; count: number }) {
  return (
    <span className="inline-flex w-fit items-center rounded-full bg-muted px-3 py-1 text-xs font-semibold text-muted-foreground">
      {label}: <strong className="ml-1 text-foreground">{count}</strong>
    </span>
  )
}

function PsychologyWorkspaceBanner({
  patientId,
  isEs,
}: {
  patientId: string
  isEs: boolean
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet-500/25 bg-violet-500/5 px-4 py-3">
      <div className="flex items-center gap-3 text-xs sm:text-sm">
        <img
          src="/icons/module-psychology.svg"
          alt=""
          width={32}
          height={32}
          aria-hidden="true"
          className="h-8 w-8 shrink-0"
        />
        <span className="font-medium text-foreground">
          {isEs
            ? "Historia Clínica Psicológica e Informes F.P.V."
            : "Longitudinal Psychology Record & F.P.V. Reports"}
        </span>
      </div>
      <Button
        asChild
        size="sm"
        className="bg-teal-600 text-white hover:bg-teal-700"
      >
        <Link href={`/dashboard/patients/${patientId}/psychology`}>
          <span>
            {isEs ? "Abrir Espacio de Psicología" : "Open Psychology Workspace"}
          </span>
          <ArrowUpRight className="ml-1.5 h-3.5 w-3.5" aria-hidden />
        </Link>
      </Button>
    </div>
  )
}

export function PatientWorkspaceTabs({
  records,
  patientId,
  patientName,
  practitionerName,
  canViewDental,
  canMutateDental,
  canViewPsychology = true,
  canOpenPsychologyWorkspace = false,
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
  // Track if dental_suite has ever been opened so it mounts once and stays cached while switching tabs
  const [hasOpenedDental, setHasOpenedDental] = useState<boolean>(
    initialTab === "dental_suite" && canViewDental
  )
  const [, startTransition] = useTransition()

  const isEs = locale === "es"

  const handleTabChange = (nextTab: PatientWorkspaceTab) => {
    if (nextTab === activeTab) return
    if (nextTab === "dental_suite") {
      setHasOpenedDental(true)
    }
    startTransition(() => {
      setActiveTab(nextTab)
    })
  }

  const clinicalHistoryPanel = (
    <Suspense fallback={<WorkspacePanelSkeleton variant="clinical_history" />}>
      <ClinicalRecordsTabs
        records={safeRecords}
        patientId={patientId}
        patientName={patientName}
        practitionerName={practitionerName}
        canMutateDental={false}
      />
    </Suspense>
  )

  // Fast path when user does not have dental workspace access
  if (!canViewDental) {
    return (
      <div className="w-full space-y-4">
        {canOpenPsychologyWorkspace && (
          <PsychologyWorkspaceBanner patientId={patientId} isEs={isEs} />
        )}

        <div className="flex items-center justify-between px-1">
          <h2 className="flex items-center gap-2.5 text-lg font-bold text-foreground sm:text-xl">
            <img
              src="/icons/module-records.svg"
              alt=""
              width={32}
              height={32}
              aria-hidden="true"
              className="h-8 w-8 shrink-0"
            />
            <span>{clinicalHistoryTitle}</span>
          </h2>
          <TotalRecordsBadge
            label={totalRecordsLabel}
            count={safeRecords.length}
          />
        </div>
        {clinicalHistoryPanel}
      </div>
    )
  }

  const accessBadgeText = canMutateDental
    ? isEs
      ? "Edición y Registro Habilitados"
      : "Full CRUD Enabled"
    : isEs
      ? "Solo Lectura (Auditoría)"
      : "Read-Only Audit"

  const overviewContent =
    activeTab === "clinical_history"
      ? {
          title: isEs
            ? "Historial Clínico por Especialidad"
            : "Specialty Clinical History",
          description: isEs
            ? canViewPsychology
              ? "Consulta, filtra por especialidad y audita todas las evoluciones, informes psicológicos, consultas médicas y registros de facturación emitidos para este paciente."
              : "Consulta y audita las evoluciones y registros clínicos habilitados para tu especialidad en este paciente."
            : canViewPsychology
              ? "Browse, filter by specialty, and audit all session evolutions, psychological reports, medical consultations, and billing records issued for this patient."
              : "Browse and audit the session evolutions and clinical records authorized for your specialty on this patient.",
          badge: null,
        }
      : {
          title: dentalTitle,
          description: isEs
            ? "Gestiona el odontograma interactivo FDI, compara cambios entre sesiones, completa estudios cefalométricos de ortodoncia (Ricketts/McNamara/VTO) y emite consentimientos con firma SHA-256 y presupuestos."
            : "Chart the interactive FDI odontogram, compare longitudinal session deltas, complete orthodontic cephalometric workups (Ricketts/McNamara/VTO), and issue SHA-256 signed consents and treatment quotes.",
          badge: accessBadgeText,
        }

  return (
    <div className="w-full space-y-4">
      {canOpenPsychologyWorkspace && (
        <PsychologyWorkspaceBanner patientId={patientId} isEs={isEs} />
      )}

      {/* Top-Level Workspace Switcher Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border bg-card p-3 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:px-4">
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
            id="tab-clinical-history"
            type="button"
            role="tab"
            aria-selected={activeTab === "clinical_history"}
            aria-controls="panel-clinical-history"
            onClick={() => handleTabChange("clinical_history")}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors sm:text-sm ${
              activeTab === "clinical_history"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            <img
              src="/icons/module-records.svg"
              alt=""
              width={20}
              height={20}
              aria-hidden="true"
              className={`h-5 w-5 shrink-0 rounded-md ${
                activeTab === "clinical_history" ? "bg-white/90 p-0.5" : ""
              }`}
            />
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
            id="tab-dental-suite"
            type="button"
            role="tab"
            aria-selected={activeTab === "dental_suite"}
            aria-controls="panel-dental-suite"
            onClick={() => handleTabChange("dental_suite")}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors sm:text-sm ${
              activeTab === "dental_suite"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            <img
              src="/icons/module-odontology.svg"
              alt=""
              width={20}
              height={20}
              aria-hidden="true"
              className={`h-5 w-5 shrink-0 rounded-md ${
                activeTab === "dental_suite" ? "bg-white/90 p-0.5" : ""
              }`}
            />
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

        <TotalRecordsBadge
          label={totalRecordsLabel}
          count={safeRecords.length}
        />
      </div>

      {/* Contextual Overview Card */}
      <div className="flex flex-col gap-2 rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between sm:text-sm">
        <div className="flex items-start gap-3">
          <img
            src={
              activeTab === "clinical_history"
                ? "/icons/module-records.svg"
                : "/icons/module-odontology.svg"
            }
            alt=""
            width={36}
            height={36}
            aria-hidden="true"
            className="mt-0.5 h-9 w-9 shrink-0"
          />
          <div className="space-y-0.5">
            <p className="font-semibold text-foreground">
              {overviewContent.title}
            </p>
            <p className="text-muted-foreground">
              {overviewContent.description}
            </p>
          </div>
        </div>

        {overviewContent.badge && (
          <span className="ml-7 w-fit shrink-0 rounded-full border bg-background px-3 py-1 text-xs font-semibold text-foreground sm:ml-0">
            {overviewContent.badge}
          </span>
        )}
      </div>

      {/* Persistent Tab Panels (avoids remounting & duplicate server action fetches on tab switch) */}
      <div
        id="panel-clinical-history"
        role="tabpanel"
        aria-labelledby="tab-clinical-history"
        hidden={activeTab !== "clinical_history"}
        className={activeTab === "clinical_history" ? "block" : "hidden"}
      >
        {clinicalHistoryPanel}
      </div>

      {hasOpenedDental && (
        <section
          id="panel-dental-suite"
          role="tabpanel"
          aria-labelledby="tab-dental-suite"
          aria-label={dentalTitle}
          hidden={activeTab !== "dental_suite"}
          className={`w-full rounded-2xl border bg-card p-4 shadow-xs sm:p-6 ${
            activeTab === "dental_suite" ? "block" : "hidden"
          }`}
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
