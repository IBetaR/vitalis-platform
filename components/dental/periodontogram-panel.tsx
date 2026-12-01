"use client"

/**
 * @file periodontogram-panel.tsx
 * @description Mobile-first 6-Point Periodontogram (2017 AAP/EFP Classification)
 * with live Stage I–IV / Grade A–C banner, permanent arch tooth selector,
 * touch-friendly 6-site probing depth steppers (MB/B/DB, ML/L/DL),
 * Recession -> CAL calculation, BoP/Plaque toggles, Miller Mobility (M0-M3),
 * and Glickman Furcation (F0-F4).
 */

import React, { useEffect, useMemo, useState, useTransition } from "react"
import {
  Activity,
  CheckCircle2,
  Droplets,
  Loader2,
  Minus,
  Plus,
  Save,
  ShieldAlert,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { ClinicalAcronymTooltip } from "@/components/dental/clinical-acronym-tooltip"
import {
  classifyPeriodontogram,
  createDefaultPeriodontalTooth,
  getProbingDepthSeverity,
  getToothMaxCal,
  getToothMaxPd,
  PERIODONTOGRAM_ARCHES,
} from "@/lib/dental/periodontogram"
import {
  getLatestPeriodontalChartAction,
  savePeriodontalChartAction,
} from "@/app/actions/dental-periodontogram"
import type {
  GlickmanFurcationGrade,
  MillerMobilityGrade,
  PeriodontalToothRecord,
} from "@/lib/types/dental"

export interface PeriodontogramPanelProps {
  patientId: string
  dentalRecordId?: string | null
  canMutate?: boolean
  locale?: "en" | "es"
}

const PD_COLOR_CLASSES = {
  healthy:
    "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  moderate:
    "border-amber-500/50 bg-amber-500/15 text-amber-800 dark:text-amber-300",
  deep: "border-rose-500/50 bg-rose-500/15 text-rose-800 dark:text-rose-300",
} as const

export function PeriodontogramPanel({
  patientId,
  dentalRecordId = null,
  canMutate = true,
  locale = "es",
}: PeriodontogramPanelProps) {
  const isEs = locale === "es"
  const [isPending, startTransition] = useTransition()
  const [loading, setLoading] = useState(true)
  const [selectedTooth, setSelectedTooth] = useState<number>(16)
  const [recordsMap, setRecordsMap] = useState<
    Record<number, PeriodontalToothRecord>
  >(() => ({
    16: createDefaultPeriodontalTooth(16),
  }))
  const [notes, setNotes] = useState("")
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{
    type: "success" | "error"
    message: string
  } | null>(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    getLatestPeriodontalChartAction(patientId)
      .then((chart) => {
        if (!active) return
        if (chart && chart.records.length > 0) {
          const nextMap: Record<number, PeriodontalToothRecord> = {}
          for (const rec of chart.records) {
            nextMap[rec.toothFdi] = rec
          }
          setRecordsMap(nextMap)
          setSelectedTooth(chart.records[0].toothFdi)
          setNotes(chart.notes ?? "")
          setLastSavedAt(chart.recorded_at)
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [patientId])

  const allRecords = useMemo(
    () =>
      Object.values(recordsMap).sort((a, b) => a.toothFdi - b.toothFdi),
    [recordsMap]
  )

  const summary = useMemo(
    () => classifyPeriodontogram(allRecords),
    [allRecords]
  )

  const activeRecord =
    recordsMap[selectedTooth] ?? createDefaultPeriodontalTooth(selectedTooth)

  const updateActiveTooth = (
    updater: (prev: PeriodontalToothRecord) => PeriodontalToothRecord
  ) => {
    setRecordsMap((prev) => {
      const current =
        prev[selectedTooth] ?? createDefaultPeriodontalTooth(selectedTooth)
      return { ...prev, [selectedTooth]: updater(current) }
    })
  }

  const adjustSite = (
    side: "pdBuccal" | "pdLingual",
    index: 0 | 1 | 2,
    delta: number
  ) => {
    updateActiveTooth((prev) => {
      const nextTriple: [number, number, number] = [...prev[side]] as [
        number,
        number,
        number,
      ]
      nextTriple[index] = Math.min(12, Math.max(1, nextTriple[index] + delta))
      return { ...prev, [side]: nextTriple }
    })
  }

  const handleSave = () => {
    if (!canMutate) return
    setFeedback(null)
    startTransition(async () => {
      const res = await savePeriodontalChartAction({
        patientId,
        dentalRecordId,
        notes: notes.trim() || null,
        records: allRecords,
      })
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error })
        return
      }
      setLastSavedAt(res.chart.recorded_at)
      setFeedback({
        type: "success",
        message: isEs
          ? "Periodontograma guardado y auditado (2017 AAP/EFP)."
          : "Periodontogram saved and audited (2017 AAP/EFP).",
      })
    })
  }

  const renderArchRow = (label: string, leftTeeth: readonly number[], rightTeeth: readonly number[]) => (
    <div className="space-y-1.5">
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8 lg:grid-cols-16">
        {[...leftTeeth, ...rightTeeth].map((fdi) => {
          const rec = recordsMap[fdi]
          const isSelected = selectedTooth === fdi
          const maxPd = rec ? getToothMaxPd(rec) : 0
          const severity = rec ? getProbingDepthSeverity(maxPd) : null
          return (
            <button
              key={fdi}
              type="button"
              onClick={() => {
                setSelectedTooth(fdi)
                if (!recordsMap[fdi]) {
                  setRecordsMap((prev) => ({
                    ...prev,
                    [fdi]: createDefaultPeriodontalTooth(fdi),
                  }))
                }
              }}
              className={`flex min-h-11 flex-col items-center justify-center rounded-lg border px-1 py-1 text-xs font-medium transition-all ${
                isSelected
                  ? "border-primary bg-primary/12 text-primary ring-2 ring-primary/30"
                  : severity
                    ? PD_COLOR_CLASSES[severity]
                    : "border-border/70 bg-background text-muted-foreground hover:bg-muted/60"
              }`}
            >
              <span className="font-mono font-semibold">{fdi}</span>
              <span className="text-[11px] opacity-85">
                {rec ? `${maxPd}mm` : "—"}
              </span>
              {rec && (rec.bleedingOnProbing || rec.mobilityGrade > 0) && (
                <span className="font-mono text-[10px]">
                  {rec.bleedingOnProbing ? "BoP" : ""}
                  {rec.mobilityGrade > 0 ? ` M${rec.mobilityGrade}` : ""}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )

  const stageSeverity =
    summary.maxPdMm >= 6 || summary.maxCalMm >= 5
      ? "deep"
      : summary.maxPdMm >= 4 || summary.bopPercentage >= 10
        ? "moderate"
        : "healthy"

  return (
    <div className="space-y-4">
      {/* Live 2017 AAP/EFP Classification Executive Banner */}
      <Card className={`border-t-2 shadow-2xs ${PD_COLOR_CLASSES[stageSeverity]}`}>
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                <Activity className="size-4" />
                <span>
                  {isEs ? "Periodontograma 6 Puntos" : "6-Point Periodontogram"}
                </span>
                <ClinicalAcronymTooltip acronym="AAP_EFP" className="text-xs" />
              </CardTitle>
              <CardDescription className="text-xs sm:text-sm">
                {isEs
                  ? summary.stageLabelEs
                  : summary.stageLabelEn}{" "}
                · {isEs ? "Grado" : "Grade"}: <strong>{summary.gradeLabel}</strong>
                {lastSavedAt && (
                  <span className="ml-2 font-mono text-xs opacity-80">
                    · {new Date(lastSavedAt).toLocaleDateString(isEs ? "es-AR" : "en-US")}
                  </span>
                )}
              </CardDescription>
            </div>

            {canMutate && (
              <Button
                onClick={handleSave}
                disabled={isPending || loading}
                className="min-h-10 w-full sm:w-auto"
              >
                {isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Save className="size-4" />
                )}
                {isEs ? "Guardar Periodontograma" : "Save Periodontogram"}
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          <div className="rounded-lg border border-border/60 bg-background/80 p-2.5">
            <div className="text-xs text-muted-foreground">
              Max <ClinicalAcronymTooltip acronym="PD" />
            </div>
            <div className="font-mono text-lg font-semibold">
              {summary.maxPdMm} mm
            </div>
          </div>
          <div className="rounded-lg border border-border/60 bg-background/80 p-2.5">
            <div className="text-xs text-muted-foreground">
              Max <ClinicalAcronymTooltip acronym="CAL" />
            </div>
            <div className="font-mono text-lg font-semibold">
              {summary.maxCalMm} mm
            </div>
          </div>
          <div className="rounded-lg border border-border/60 bg-background/80 p-2.5">
            <div className="text-xs text-muted-foreground">
              <ClinicalAcronymTooltip acronym="BOP" label="BoP %" />
            </div>
            <div className="font-mono text-lg font-semibold">
              {summary.bopPercentage}%
            </div>
          </div>
          <div className="rounded-lg border border-border/60 bg-background/80 p-2.5">
            <div className="text-xs text-muted-foreground">
              <ClinicalAcronymTooltip acronym="OLEARY_PI" />
            </div>
            <div className="font-mono text-lg font-semibold">
              {summary.plaquePercentage}%
            </div>
          </div>
          <div className="col-span-2 rounded-lg border border-border/60 bg-background/80 p-2.5 sm:col-span-1">
            <div className="text-xs text-muted-foreground">
              {isEs ? "Sitios ≥ 4mm" : "Sites ≥ 4mm"}
            </div>
            <div className="font-mono text-lg font-semibold">
              {summary.sitesAtOrAbove4Mm}
            </div>
          </div>
        </CardContent>
      </Card>

      {feedback && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs sm:text-sm ${
            feedback.type === "success"
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="size-4 shrink-0" />
          ) : (
            <ShieldAlert className="size-4 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Permanent Arch Selector (18-11 | 21-28, 48-41 | 31-38) */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            {isEs
              ? `Selección de Pieza Permanente (${allRecords.length} evaluadas)`
              : `Permanent Arch Selector (${allRecords.length} charted)`}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {renderArchRow(
            isEs ? "Arcada Superior (Q1 18–11 | Q2 21–28)" : "Maxillary Arch (Q1 18–11 | Q2 21–28)",
            PERIODONTOGRAM_ARCHES.upperRight,
            PERIODONTOGRAM_ARCHES.upperLeft
          )}
          {renderArchRow(
            isEs ? "Arcada Inferior (Q4 48–41 | Q3 31–38)" : "Mandibular Arch (Q4 48–41 | Q3 31–38)",
            PERIODONTOGRAM_ARCHES.lowerRight,
            PERIODONTOGRAM_ARCHES.lowerLeft
          )}
        </CardContent>
      </Card>

      {/* Active Tooth 6-Site Probing Editor */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <span>
                {isEs ? "Pieza FDI" : "Tooth FDI"}{" "}
                <span className="font-mono text-primary">{selectedTooth}</span>
              </span>
              <Badge variant="outline" className="font-mono">
                Max PD: {getToothMaxPd(activeRecord)}mm
              </Badge>
              <Badge variant="secondary" className="font-mono">
                CAL: {getToothMaxCal(activeRecord)}mm
              </Badge>
            </CardTitle>
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          {/* 6-Site Probing Depths (Buccal + Lingual) */}
          <div className="grid gap-4 md:grid-cols-2">
            {(
              [
                {
                  side: "pdBuccal" as const,
                  title: isEs ? "Vestibular / Bucal (mm)" : "Buccal / Facial (mm)",
                  labels: ["MB", "B", "DB"],
                },
                {
                  side: "pdLingual" as const,
                  title: isEs ? "Lingual / Palatino (mm)" : "Lingual / Palatal (mm)",
                  labels: ["ML", "L/P", "DL"],
                },
              ] as const
            ).map(({ side, title, labels }) => (
              <div
                key={side}
                className="space-y-2 rounded-lg border border-border/70 p-3"
              >
                <div className="text-xs font-semibold text-muted-foreground uppercase">
                  {title}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {labels.map((siteLabel, idx) => {
                    const siteIndex = idx as 0 | 1 | 2
                    const val = activeRecord[side][siteIndex]
                    const sev = getProbingDepthSeverity(val)
                    return (
                      <div
                        key={siteLabel}
                        className={`flex flex-col items-center gap-1.5 rounded-lg border p-2 ${PD_COLOR_CLASSES[sev]}`}
                      >
                        <span className="font-mono text-xs font-semibold">
                          {siteLabel}
                        </span>
                        <span className="font-mono text-lg font-bold">
                          {val}
                        </span>
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="icon-xs"
                            disabled={!canMutate || val <= 1}
                            onClick={() => adjustSite(side, siteIndex, -1)}
                            aria-label={`Decrease ${siteLabel}`}
                          >
                            <Minus className="size-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="icon-xs"
                            disabled={!canMutate || val >= 12}
                            onClick={() => adjustSite(side, siteIndex, 1)}
                            aria-label={`Increase ${siteLabel}`}
                          >
                            <Plus className="size-3.5" />
                          </Button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Recession, BoP, Plaque, Miller Mobility & Glickman Furcation */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-2 rounded-lg border border-border/70 p-3">
              <Label className="text-xs">
                {isEs ? "Recesión Gingival (0–10 mm)" : "Gingival Recession (0–10 mm)"}
              </Label>
              <div className="flex items-center justify-between gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  disabled={!canMutate || activeRecord.recessionMm <= 0}
                  onClick={() =>
                    updateActiveTooth((p) => ({
                      ...p,
                      recessionMm: Math.max(0, p.recessionMm - 1),
                    }))
                  }
                >
                  <Minus className="size-4" />
                </Button>
                <span className="font-mono text-base font-semibold">
                  {activeRecord.recessionMm} mm
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  disabled={!canMutate || activeRecord.recessionMm >= 10}
                  onClick={() =>
                    updateActiveTooth((p) => ({
                      ...p,
                      recessionMm: Math.min(10, p.recessionMm + 1),
                    }))
                  }
                >
                  <Plus className="size-4" />
                </Button>
              </div>
            </div>

            <div className="flex flex-col justify-between gap-2.5 rounded-lg border border-border/70 p-3">
              <div className="flex items-center justify-between gap-2">
                <Label className="flex items-center gap-1.5 text-xs">
                  <Droplets className="size-3.5 text-rose-500" />
                  {isEs ? "Sangrado (BoP+)" : "Bleeding (BoP+)"}
                </Label>
                <Button
                  type="button"
                  size="sm"
                  disabled={!canMutate}
                  variant={activeRecord.bleedingOnProbing ? "destructive" : "outline"}
                  aria-pressed={activeRecord.bleedingOnProbing}
                  onClick={() =>
                    updateActiveTooth((p) => ({
                      ...p,
                      bleedingOnProbing: !p.bleedingOnProbing,
                    }))
                  }
                >
                  {activeRecord.bleedingOnProbing ? "BoP+" : "No"}
                </Button>
              </div>
              <div className="flex items-center justify-between gap-2">
                <Label className="text-xs">
                  {isEs ? "Placa (O'Leary+)" : "Plaque (O'Leary+)"}
                </Label>
                <Button
                  type="button"
                  size="sm"
                  disabled={!canMutate}
                  variant={activeRecord.plaquePresent ? "default" : "outline"}
                  aria-pressed={activeRecord.plaquePresent}
                  onClick={() =>
                    updateActiveTooth((p) => ({
                      ...p,
                      plaquePresent: !p.plaquePresent,
                    }))
                  }
                >
                  {activeRecord.plaquePresent ? "PI+" : "No"}
                </Button>
              </div>
            </div>

            <div className="space-y-2 rounded-lg border border-border/70 p-3">
              <Label className="text-xs">
                <ClinicalAcronymTooltip
                  acronym="MILLER"
                  label={isEs ? "Movilidad Miller (M0–M3)" : "Miller Mobility (M0–M3)"}
                />
              </Label>
              <div className="grid grid-cols-4 gap-1">
                {([0, 1, 2, 3] as MillerMobilityGrade[]).map((grade) => (
                  <Button
                    key={grade}
                    type="button"
                    size="sm"
                    disabled={!canMutate}
                    variant={
                      activeRecord.mobilityGrade === grade
                        ? "default"
                        : "outline"
                    }
                    onClick={() =>
                      updateActiveTooth((p) => ({ ...p, mobilityGrade: grade }))
                    }
                  >
                    M{grade}
                  </Button>
                ))}
              </div>
            </div>

            <div className="space-y-2 rounded-lg border border-border/70 p-3">
              <Label className="text-xs">
                <ClinicalAcronymTooltip
                  acronym="GLICKMAN"
                  label={isEs ? "Furca Glickman (F0–F4)" : "Glickman Furcation (F0–F4)"}
                />
              </Label>
              <div className="grid grid-cols-5 gap-1">
                {([0, 1, 2, 3, 4] as GlickmanFurcationGrade[]).map((grade) => (
                  <Button
                    key={grade}
                    type="button"
                    size="sm"
                    disabled={!canMutate}
                    variant={
                      activeRecord.furcationGrade === grade
                        ? "default"
                        : "outline"
                    }
                    onClick={() =>
                      updateActiveTooth((p) => ({
                        ...p,
                        furcationGrade: grade,
                      }))
                    }
                  >
                    F{grade}
                  </Button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="perio-notes" className="text-xs sm:text-sm">
              {isEs
                ? "Notas Periodontales Clínicas (Cifradas AES-256-GCM)"
                : "Periodontal Clinical Notes (AES-256-GCM Encrypted)"}
            </Label>
            <Textarea
              id="perio-notes"
              rows={2}
              disabled={!canMutate}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                isEs
                  ? "Observaciones de raspado/alisado, recesiones localizadas o pronóstico periodontal..."
                  : "SRP observations, localized recessions, or periodontal prognosis..."
              }
            />
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
