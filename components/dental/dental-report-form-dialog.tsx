"use client"

/**
 * @file dental-report-form-dialog.tsx
 * @description Modal composer for creating or signing ISO 3950 / HL7 FHIR-aligned
 * dental & orthodontic reports (either tied to a specific odontogram session or standalone).
 */

import React, { useEffect, useState, useTransition } from "react"
import { FilePlus2, Loader2, ShieldCheck } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Textarea } from "@/components/ui/textarea"
import { WHO_ICD10_DENTAL_CATALOG } from "@/lib/dental/standards-catalog"
import { ClinicalAcronymTooltip } from "@/components/dental/clinical-acronym-tooltip"
import { createDentalReportAction } from "@/app/actions/dental-reports"
import {
  DENTAL_REPORT_SPECIALTIES,
  DENTAL_REPORT_TYPES,
  type DentalReportSpecialty,
  type DentalReportType,
} from "@/lib/schemas/dental-reports"
import type { OdontogramSessionRecord } from "@/lib/types/dental"

export interface DentalReportSessionSeed {
  session?: OdontogramSessionRecord | null
  sessionNumber?: number
  defaultReportType?: DentalReportType
  defaultSpecialty?: DentalReportSpecialty
  practiceId?: string | null
  appointmentId?: string | null
  practiceLocation?: string | null
}

export interface DentalReportFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  dentalRecordId: string
  patientId: string
  patientName: string
  locale?: "en" | "es"
  seed?: DentalReportSessionSeed | null
  onCreated?: (reportId: string, signatureHash: string | null) => void
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10)
}

function extractFdiTeeth(session?: OdontogramSessionRecord | null): string[] {
  if (!session?.entries?.length) return []
  const set = new Set<string>()
  for (const e of session.entries) {
    if (e.tooth_fdi !== null && e.tooth_fdi !== undefined) {
      set.add(String(e.tooth_fdi))
    }
  }
  return Array.from(set)
}

export function DentalReportFormDialog({
  open,
  onOpenChange,
  dentalRecordId,
  patientId,
  patientName,
  locale = "es",
  seed = null,
  onCreated,
}: DentalReportFormDialogProps) {
  const isEs = locale === "es"
  const [isPending, startTransition] = useTransition()
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const session = seed?.session ?? null

  const [reportType, setReportType] = useState<DentalReportType>(
    seed?.defaultReportType ?? "SOAP_SESSION"
  )
  const [specialty, setSpecialty] = useState<DentalReportSpecialty>(
    seed?.defaultSpecialty ?? "DENTISTRY"
  )
  const [sessionNumber, setSessionNumber] = useState<number>(
    seed?.sessionNumber ?? session?.session_number ?? 1
  )
  const [evaluationDate, setEvaluationDate] = useState<string>(todayIso())
  const [fdiInput, setFdiInput] = useState<string>("")
  const [icd10Input, setIcd10Input] = useState<string>("")
  const [snodentInput, setSnodentInput] = useState<string>("")
  const [chiefComplaint, setChiefComplaint] = useState<string>("")
  const [subjectiveNotes, setSubjectiveNotes] = useState<string>("")
  const [objectiveFindings, setObjectiveFindings] = useState<string>("")
  const [assessmentDiagnosis, setAssessmentDiagnosis] = useState<string>("")
  const [proceduresInput, setProceduresInput] = useState<string>("")
  const [treatmentPlan, setTreatmentPlan] = useState<string>("")
  const [prescriptionsInput, setPrescriptionsInput] = useState<string>("")
  const [recommendationsInput, setRecommendationsInput] = useState<string>("")
  const [clinicalJustification, setClinicalJustification] = useState<string>("")

  useEffect(() => {
    if (!open) return
    setErrorMsg(null)
    const s = seed?.session ?? null
    setReportType(seed?.defaultReportType ?? "SOAP_SESSION")
    setSpecialty(seed?.defaultSpecialty ?? "DENTISTRY")
    setSessionNumber(seed?.sessionNumber ?? s?.session_number ?? 1)
    setEvaluationDate(s?.recorded_at ? s.recorded_at.slice(0, 10) : todayIso())
    setFdiInput(extractFdiTeeth(s).join(", "))
    setIcd10Input("")
    setSnodentInput("")
    setChiefComplaint("")
    setSubjectiveNotes(s?.session_notes ?? "")
    setObjectiveFindings(
      s?.entries?.length
        ? s.entries
            .map(
              (e) =>
                `FDI ${e.tooth_fdi} (${e.surface}): ${e.status}${
                  e.notes ? ` — ${e.notes}` : ""
                }`
            )
            .join("\n")
        : ""
    )
    setAssessmentDiagnosis(
      s?.billing_summary?.quote_number
        ? `${isEs ? "Presupuesto" : "Quote"} ${s.billing_summary.quote_number}`
        : ""
    )
    setProceduresInput(
      s?.billing_summary?.line_items?.length
        ? s.billing_summary.line_items
            .map((line) =>
              line.tooth_fdi
                ? `${line.description} (FDI ${line.tooth_fdi})`
                : line.description
            )
            .join("\n")
        : ""
    )
    setTreatmentPlan(s?.session_notes ?? "")
    setPrescriptionsInput("")
    setRecommendationsInput("")
    setClinicalJustification("")
  }, [open, seed])

  const submitReport = (targetStatus: "DRAFT" | "FINALIZED") => {
    setErrorMsg(null)

    const fdiTeeth = fdiInput
      .split(/[,\s]+/)
      .map((t) => t.trim())
      .filter(Boolean)

    const icd10Codes = icd10Input
      .split(",")
      .map((c) => c.trim().toUpperCase())
      .filter(Boolean)

    const snodentCodes = snodentInput
      .split(",")
      .map((c) => c.trim().toUpperCase())
      .filter(Boolean)

    const proceduresPerformed = proceduresInput
      .split("\n")
      .map((p) => p.trim())
      .filter(Boolean)

    const prescriptions = prescriptionsInput
      .split("\n")
      .map((p) => p.trim())
      .filter(Boolean)

    const recommendations = recommendationsInput
      .split("\n")
      .map((r) => r.trim())
      .filter(Boolean)

    startTransition(async () => {
      try {
        const res = await createDentalReportAction({
          dental_record_id: dentalRecordId,
          odontogram_session_id: session?.id ?? null,
          appointment_id:
            seed?.appointmentId ?? session?.appointment_id ?? null,
          patient_id: patientId,
          practice_id: seed?.practiceId ?? null,
          practice_location: seed?.practiceLocation ?? null,
          country_code: "AR",
          specialty,
          report_type: reportType,
          session_number: Math.max(1, Number(sessionNumber) || 1),
          evaluation_date: evaluationDate || todayIso(),
          report_date: todayIso(),
          fdi_teeth_involved: fdiTeeth,
          icd10_codes: icd10Codes,
          snodent_codes: snodentCodes,
          chief_complaint: chiefComplaint || null,
          subjective_notes: subjectiveNotes || null,
          objective_findings: objectiveFindings || null,
          assessment_diagnosis: assessmentDiagnosis || null,
          procedures_performed: proceduresPerformed,
          treatment_plan: treatmentPlan || null,
          prescriptions,
          clinical_justification: clinicalJustification || null,
          recommendations,
          status: targetStatus,
        })

        onOpenChange(false)
        onCreated?.(res.reportId, res.signatureHash)
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : isEs
              ? "No se pudo guardar el informe."
              : "Failed to save report."
        )
      }
    })
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!isPending) onOpenChange(next)
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto text-xs sm:max-w-2xl">
        <div className="space-y-4">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-sm font-bold">
              <FilePlus2
                className="h-4 w-4 text-sky-600 dark:text-sky-400"
                aria-hidden
              />
              <span>
                {isEs
                  ? "Nuevo informe odontológico / ortodóncico"
                  : "New dental / orthodontic report"}
              </span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              {patientName}
              {session
                ? ` · ${isEs ? "Sesión" : "Session"} #${session.session_number}`
                : ""}
            </DialogDescription>
          </DialogHeader>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive"
            >
              {errorMsg}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">
                {isEs ? "Especialidad" : "Specialty"}
              </Label>
              <Select
                value={specialty}
                onValueChange={(v) => setSpecialty(v as DentalReportSpecialty)}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  <SelectGroup>
                    {DENTAL_REPORT_SPECIALTIES.map((sp) => (
                      <SelectItem key={sp} value={sp}>
                        {sp === "ORTHODONTICS"
                          ? isEs
                            ? "Ortodoncia"
                            : "Orthodontics"
                          : isEs
                            ? "Odontología"
                            : "Dentistry"}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">
                {isEs ? "Tipo de informe" : "Report type"}
              </Label>
              <Select
                value={reportType}
                onValueChange={(v) => setReportType(v as DentalReportType)}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  <SelectGroup>
                    {DENTAL_REPORT_TYPES.map((rt) => (
                      <SelectItem key={rt} value={rt}>
                        {rt.replace(/_/g, " ")}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">
                  {isEs ? "Sesión #" : "Session #"}
                </Label>
                <Input
                  type="number"
                  min={1}
                  value={sessionNumber}
                  onChange={(e) =>
                    setSessionNumber(Math.max(1, Number(e.target.value) || 1))
                  }
                  className="h-9 text-xs tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">
                  {isEs ? "Fecha" : "Date"}
                </Label>
                <Input
                  type="date"
                  value={evaluationDate}
                  onChange={(e) => setEvaluationDate(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">
                <ClinicalAcronymTooltip
                  acronym="FDI"
                  label={isEs ? "Piezas FDI (ISO 3950)" : "FDI Teeth (ISO 3950)"}
                />
              </Label>
              <Input
                value={fdiInput}
                onChange={(e) => setFdiInput(e.target.value)}
                placeholder="16, 21, 36"
                className="h-9 font-mono text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">
                <ClinicalAcronymTooltip
                  acronym="ICD10_DA"
                  label={isEs ? "Códigos CIE-10-AO (OMS)" : "WHO ICD-10-DA Codes"}
                />
              </Label>
              <Input
                value={icd10Input}
                onChange={(e) => setIcd10Input(e.target.value)}
                placeholder="K02.1, K07.2"
                className="h-9 font-mono text-xs uppercase"
              />
              <div className="flex flex-wrap gap-1 pt-0.5">
                {WHO_ICD10_DENTAL_CATALOG.slice(0, 8).map((item) => {
                  const activeCodes = icd10Input
                    .split(",")
                    .map((c) => c.trim().toUpperCase())
                    .filter(Boolean)
                  const isSelected = activeCodes.includes(item.code)
                  return (
                    <button
                      key={item.code}
                      type="button"
                      title={isEs ? item.titleEs : item.titleEn}
                      onClick={() => {
                        const next = isSelected
                          ? activeCodes.filter((c) => c !== item.code)
                          : [...activeCodes, item.code]
                        setIcd10Input(next.join(", "))
                      }}
                      className={`rounded-md border px-1.5 py-0.5 font-mono text-xs transition-colors ${
                        isSelected
                          ? "border-primary bg-primary/15 font-semibold text-primary"
                          : "border-border/70 bg-muted/40 text-muted-foreground hover:bg-muted"
                      }`}
                    >
                      {item.code}
                    </button>
                  )
                })}
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">
                <ClinicalAcronymTooltip
                  acronym="SNODENT"
                  label={isEs ? "Códigos SNODENT" : "SNODENT Codes"}
                />
              </Label>
              <Input
                value={snodentInput}
                onChange={(e) => setSnodentInput(e.target.value)}
                placeholder="147387006"
                className="h-9 font-mono text-xs uppercase"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">
                {isEs
                  ? "Motivo / Subjetivo (S)"
                  : "Chief Complaint / Subjective (S)"}
              </Label>
              <Textarea
                rows={2}
                value={subjectiveNotes}
                onChange={(e) => setSubjectiveNotes(e.target.value)}
                className="text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">
                {isEs
                  ? "Hallazgos clínicos / Objetivo (O)"
                  : "Clinical Findings / Objective (O)"}
              </Label>
              <Textarea
                rows={2}
                value={objectiveFindings}
                onChange={(e) => setObjectiveFindings(e.target.value)}
                className="text-xs"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">
                {isEs
                  ? "Diagnóstico / Evaluación (A)"
                  : "Assessment / Diagnosis (A)"}
              </Label>
              <Input
                value={assessmentDiagnosis}
                onChange={(e) => setAssessmentDiagnosis(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">
                {isEs ? "Plan / Conducta (P)" : "Treatment Plan (P)"}
              </Label>
              <Input
                value={treatmentPlan}
                onChange={(e) => setTreatmentPlan(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">
                {isEs
                  ? "Procedimientos realizados (uno por línea)"
                  : "Procedures performed (one per line)"}
              </Label>
              <Textarea
                rows={2}
                value={proceduresInput}
                onChange={(e) => setProceduresInput(e.target.value)}
                className="text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">
                {isEs
                  ? "Justificación clínica / Cobertura"
                  : "Clinical justification"}
              </Label>
              <Textarea
                rows={2}
                value={clinicalJustification}
                onChange={(e) => setClinicalJustification(e.target.value)}
                className="text-xs"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">
                {isEs
                  ? "Indicaciones / Recetas (una por línea)"
                  : "Prescriptions (one per line)"}
              </Label>
              <Textarea
                rows={2}
                value={prescriptionsInput}
                onChange={(e) => setPrescriptionsInput(e.target.value)}
                className="text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">
                {isEs
                  ? "Recomendaciones (una por línea)"
                  : "Recommendations (one per line)"}
              </Label>
              <Textarea
                rows={2}
                value={recommendationsInput}
                onChange={(e) => setRecommendationsInput(e.target.value)}
                className="text-xs"
              />
            </div>
          </div>

          <Separator />

          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isPending}
              onClick={() => onOpenChange(false)}
            >
              {isEs ? "Cancelar" : "Cancel"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isPending}
              onClick={() => submitReport("DRAFT")}
            >
              {isPending && (
                <Loader2
                  className="mr-1.5 h-3.5 w-3.5 animate-spin"
                  aria-hidden
                />
              )}
              <span>{isEs ? "Guardar borrador" : "Save draft"}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={isPending}
              onClick={() => submitReport("FINALIZED")}
              className="gap-1.5"
            >
              {isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
              )}
              <span>{isEs ? "Firmar y finalizar" : "Sign & finalize"}</span>
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  )
}
