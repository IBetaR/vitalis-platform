"use client"

/**
 * @file orthodontic-workup-form.tsx
 * @description Orthodontic diagnostic workup form covering facial & functional
 * analyses, Ricketts/McNamara cephalometrics, facial biotype/discrepancy, and VTO/APO
 * using shadcn/ui Card, Input, Label, Button, Badge, and Separator primitives.
 */

import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useTransition,
} from "react"
import { useTranslations } from "next-intl"
import { ChevronsDownUp, ChevronsUpDown, RotateCcw, Save } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { upsertOrthodonticSubAnalysesAction } from "@/app/actions/dental-records"
import type {
  DentalFacialAnalysis,
  DentalFacialType,
  DentalFunctionalAnalysis,
  DentalMcNamaraAnalysis,
  DentalRecord,
  DentalRickettsCephalogram,
  DentalVtoPlanning,
} from "@/lib/types/dental"

function evaluateTolerance(
  actual: number,
  normText: string
): "in-norm" | "out-of-norm" | "unknown" {
  const cleaned = normText.replace(/,/g, ".")
  const plusMinusMatch = cleaned.match(
    /([+-]?\d+(?:\.\d+)?)\s*(?:\+\/-|±)\s*(\d+(?:\.\d+)?)/
  )
  if (plusMinusMatch) {
    const center = Number(plusMinusMatch[1])
    const tol = Number(plusMinusMatch[2])
    if (Number.isFinite(center) && Number.isFinite(tol)) {
      return Math.abs(actual - center) <= tol + 1e-6 ? "in-norm" : "out-of-norm"
    }
  }
  const rangeMatch = cleaned.match(
    /([+-]?\d+(?:\.\d+)?)\s*(?:to|-)\s*([+-]?\d+(?:\.\d+)?)/i
  )
  if (rangeMatch) {
    const low = Math.min(Number(rangeMatch[1]), Number(rangeMatch[2]))
    const high = Math.max(Number(rangeMatch[1]), Number(rangeMatch[2]))
    if (Number.isFinite(low) && Number.isFinite(high)) {
      return actual >= low - 1e-6 && actual <= high + 1e-6
        ? "in-norm"
        : "out-of-norm"
    }
  }
  const singleMatch = cleaned.match(/([+-]?\d+(?:\.\d+)?)/)
  if (singleMatch) {
    const target = Number(singleMatch[1])
    if (Number.isFinite(target)) {
      return Math.abs(actual - target) <= 1.5 + 1e-6 ? "in-norm" : "out-of-norm"
    }
  }
  return "unknown"
}

function NormStatusPill({
  actual,
  norm,
  inNormLabel,
  outOfNormLabel,
}: {
  actual: number
  norm: string
  inNormLabel: string
  outOfNormLabel: string
}) {
  const status = evaluateTolerance(actual, norm)
  if (status === "unknown") return null
  if (status === "in-norm") {
    return (
      <Badge
        variant="secondary"
        className="h-4 rounded bg-emerald-500/15 px-1.5 py-0 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300"
      >
        {inNormLabel}
      </Badge>
    )
  }
  return (
    <Badge
      variant="secondary"
      className="h-4 rounded bg-amber-500/15 px-1.5 py-0 text-[10px] font-semibold text-amber-700 dark:text-amber-300"
    >
      {outOfNormLabel}
    </Badge>
  )
}

export interface OrthodonticWorkupFormProps {
  record: DentalRecord
  patientId: string
  locale?: "en" | "es"
  onSaved?: () => void
}

function buildInitialState(record: DentalRecord) {
  return {
    facial: {
      facial_pattern: record.facial?.facial_pattern ?? "MESOFACIAL",
      facial_profile: record.facial?.facial_profile ?? "CONVEX",
      lips_at_rest: record.facial?.lips_at_rest ?? "COMPETENT",
      notes: record.facial?.notes ?? "",
    } satisfies Omit<DentalFacialAnalysis, "dental_record_id">,
    functional: {
      respiration: record.functional?.respiration ?? "NASAL",
      swallowing: record.functional?.swallowing ?? "NORMAL",
      lingual_activity: record.functional?.lingual_activity ?? "NORMAL",
      sucking_habit: record.functional?.sucking_habit ?? "NONE",
      notes: record.functional?.notes ?? "",
    } satisfies Omit<DentalFunctionalAnalysis, "dental_record_id">,
    ricketts: {
      lj_facial_axis_norm: record.ricketts?.lj_facial_axis_norm ?? "90 +/- 3.0",
      lj_facial_axis_actual: record.ricketts?.lj_facial_axis_actual ?? 90,
      lj_facial_profile_norm:
        record.ricketts?.lj_facial_profile_norm ?? "87 +/- 3.0",
      lj_facial_profile_actual: record.ricketts?.lj_facial_profile_actual ?? 87,
      lj_mandibular_plane_norm:
        record.ricketts?.lj_mandibular_plane_norm ?? "26 +/- 4.0",
      lj_mandibular_plane_actual:
        record.ricketts?.lj_mandibular_plane_actual ?? 26,
      lj_inferior_face_height_norm:
        record.ricketts?.lj_inferior_face_height_norm ?? "47 +/- 4.0",
      lj_inferior_face_height_actual:
        record.ricketts?.lj_inferior_face_height_actual ?? 47,
      lj_mandibular_arc_norm:
        record.ricketts?.lj_mandibular_arc_norm ?? "26 +/- 4.0",
      lj_mandibular_arc_actual: record.ricketts?.lj_mandibular_arc_actual ?? 26,
      uj_facial_convexity_norm:
        record.ricketts?.uj_facial_convexity_norm ?? "+2 mm",
      uj_facial_convexity_actual:
        record.ricketts?.uj_facial_convexity_actual ?? 2,
      uj_maxillary_depth_norm:
        record.ricketts?.uj_maxillary_depth_norm ?? "90 +/- 3.0",
      uj_maxillary_depth_actual:
        record.ricketts?.uj_maxillary_depth_actual ?? 90,
      incisor_lower_a_apo_norm:
        record.ricketts?.incisor_lower_a_apo_norm ?? "1",
      incisor_lower_a_apo_actual:
        record.ricketts?.incisor_lower_a_apo_actual ?? 1,
      incisor_lower_inclination_norm:
        record.ricketts?.incisor_lower_inclination_norm ?? "22 +/- 4.0",
      incisor_lower_inclination_actual:
        record.ricketts?.incisor_lower_inclination_actual ?? 22,
      first_molar_upper_ptv_norm:
        record.ricketts?.first_molar_upper_ptv_norm ?? "Age + 3 mm",
      first_molar_upper_ptv_actual:
        record.ricketts?.first_molar_upper_ptv_actual ?? 12,
      incisor_lower_a_plo_norm:
        record.ricketts?.incisor_lower_a_plo_norm ?? "+1.25 mm",
      incisor_lower_a_plo_actual:
        record.ricketts?.incisor_lower_a_plo_actual ?? 1.25,
      angle_interincisal_norm:
        record.ricketts?.angle_interincisal_norm ?? "130 +/- 10",
      angle_interincisal_actual:
        record.ricketts?.angle_interincisal_actual ?? 130,
      lower_lip_protection_norm:
        record.ricketts?.lower_lip_protection_norm ?? "-2 +/- 2 mm",
      lower_lip_protection_actual:
        record.ricketts?.lower_lip_protection_actual ?? -2,
    } satisfies Omit<DentalRickettsCephalogram, "dental_record_id">,
    mcnamara: {
      vertical_a_norm: record.mcnamara?.vertical_a_norm ?? "0 mm +/- 1 mm",
      vertical_a_actual: record.mcnamara?.vertical_a_actual ?? 0,
      vertical_po_norm:
        record.mcnamara?.vertical_po_norm ?? "-8 to -6 / -4 to 0",
      vertical_po_actual: record.mcnamara?.vertical_po_actual ?? -2,
      maxillary_length: record.mcnamara?.maxillary_length ?? 85,
      mandibular_length: record.mcnamara?.mandibular_length ?? 112,
      height: record.mcnamara?.height ?? 52,
      skeletal_analysis: record.mcnamara?.skeletal_analysis ?? "",
    } satisfies Omit<DentalMcNamaraAnalysis, "dental_record_id">,
    facialType: {
      facial_biotype: record.facialType?.facial_biotype ?? "VERT_MESOFACIAL",
      vert_indicator: record.facialType?.vert_indicator ?? 0,
      dental_discrepancy: record.facialType?.dental_discrepancy ?? 0,
      nance_free_space: record.facialType?.nance_free_space ?? 0,
      cephalometric_discrepancy:
        record.facialType?.cephalometric_discrepancy ?? 0,
    } satisfies Omit<
      DentalFacialType,
      "dental_record_id" | "total_discrepancy"
    >,
    vtoPlanning: {
      apo_items: record.vtoPlanning?.apo_items ?? {},
      apo_total: record.vtoPlanning?.apo_total ?? 0,
      apo_net: record.vtoPlanning?.apo_net ?? 0,
      apo_hemiarch: record.vtoPlanning?.apo_hemiarch ?? 0,
      vto_facial_axis: record.vtoPlanning?.vto_facial_axis ?? "",
      vto_facial_convexity: record.vtoPlanning?.vto_facial_convexity ?? "",
      vto_incisor_lower_a_apo:
        record.vtoPlanning?.vto_incisor_lower_a_apo ?? "",
      vto_lower_lip_e_plane: record.vtoPlanning?.vto_lower_lip_e_plane ?? "",
    } satisfies Omit<DentalVtoPlanning, "dental_record_id">,
  }
}

export function OrthodonticWorkupForm({
  record,
  patientId,
  locale = "en",
  onSaved,
}: OrthodonticWorkupFormProps) {
  const tDental = useTranslations("DentalSuite")
  const [isPending, startTransition] = useTransition()
  const [showExtendedCephs, setShowExtendedCephs] = useState(false)
  const [isDirty, setIsDirty] = useState(false)
  const [savePulse, setSavePulse] = useState<"saving" | "saved" | null>(null)
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err"
    msg: string
  } | null>(null)

  const safeT = useCallback(
    (
      key: string,
      fallback: string,
      values?: Record<string, string | number>
    ) => {
      try {
        if (typeof tDental.has === "function" && !tDental.has(key as never)) {
          return fallback
        }
        const msg = values
          ? tDental(key as never, values as never)
          : tDental(key as never)
        return typeof msg === "string" && msg.length > 0 ? msg : fallback
      } catch {
        return fallback
      }
    },
    [tDental]
  )

  useEffect(() => {
    if (savePulse !== "saved") return
    const timer = window.setTimeout(() => setSavePulse(null), 1400)
    return () => window.clearTimeout(timer)
  }, [savePulse])

  useEffect(() => {
    if (!isDirty) return
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ""
    }
    window.addEventListener("beforeunload", handleBeforeUnload)
    return () => window.removeEventListener("beforeunload", handleBeforeUnload)
  }, [isDirty])

  const initial = useMemo(() => buildInitialState(record), [record])

  const [facial, setFacial] = useState(initial.facial)
  const [functional, setFunctional] = useState(initial.functional)
  const [ricketts, setRicketts] = useState(initial.ricketts)
  const [mcnamara, setMcnamara] = useState(initial.mcnamara)
  const [facialType, setFacialType] = useState(initial.facialType)
  const [vtoPlanning, setVtoPlanning] = useState(initial.vtoPlanning)

  useEffect(() => {
    if (isDirty) return
    setFacial(initial.facial)
    setFunctional(initial.functional)
    setRicketts(initial.ricketts)
    setMcnamara(initial.mcnamara)
    setFacialType(initial.facialType)
    setVtoPlanning(initial.vtoPlanning)
  }, [initial, isDirty])

  const handleReset = useCallback(() => {
    const fresh = buildInitialState(record)
    setFacial(fresh.facial)
    setFunctional(fresh.functional)
    setRicketts(fresh.ricketts)
    setMcnamara(fresh.mcnamara)
    setFacialType(fresh.facialType)
    setVtoPlanning(fresh.vtoPlanning)
    setIsDirty(false)
    setFeedback(null)
  }, [record])

  const markDirty = () => {
    setIsDirty(true)
  }

  const computedTotalDiscrepancy =
    Number(facialType.dental_discrepancy || 0) +
    Number(facialType.nance_free_space || 0) +
    Number(facialType.cephalometric_discrepancy || 0)

  const maxillomandibularDiff =
    Number(mcnamara.mandibular_length || 0) -
    Number(mcnamara.maxillary_length || 0)

  const rickettsNormStats = useMemo(() => {
    const pairs: Array<[number, string]> = [
      [ricketts.lj_facial_axis_actual, ricketts.lj_facial_axis_norm],
      [ricketts.lj_facial_profile_actual, ricketts.lj_facial_profile_norm],
      [ricketts.lj_mandibular_plane_actual, ricketts.lj_mandibular_plane_norm],
      [
        ricketts.lj_inferior_face_height_actual,
        ricketts.lj_inferior_face_height_norm,
      ],
      [ricketts.lj_mandibular_arc_actual, ricketts.lj_mandibular_arc_norm],
      [ricketts.uj_facial_convexity_actual, ricketts.uj_facial_convexity_norm],
      [ricketts.uj_maxillary_depth_actual, ricketts.uj_maxillary_depth_norm],
      [ricketts.incisor_lower_a_apo_actual, ricketts.incisor_lower_a_apo_norm],
      [
        ricketts.incisor_lower_inclination_actual,
        ricketts.incisor_lower_inclination_norm,
      ],
      [ricketts.incisor_lower_a_plo_actual, ricketts.incisor_lower_a_plo_norm],
      [ricketts.angle_interincisal_actual, ricketts.angle_interincisal_norm],
      [
        ricketts.lower_lip_protection_actual,
        ricketts.lower_lip_protection_norm,
      ],
    ]
    let inNorm = 0
    let outNorm = 0
    for (const [actual, norm] of pairs) {
      const res = evaluateTolerance(actual, norm)
      if (res === "in-norm") inNorm += 1
      else if (res === "out-of-norm") outNorm += 1
    }
    return { inNorm, outNorm }
  }, [ricketts])

  const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    setFeedback(null)
    setSavePulse("saving")
    startTransition(async () => {
      const res = await upsertOrthodonticSubAnalysesAction(
        record.id,
        patientId,
        {
          facial,
          functional,
          ricketts,
          mcnamara,
          facialType,
          vtoPlanning,
        }
      )
      if (!res.success) {
        setSavePulse(null)
        setFeedback({
          type: "err",
          msg:
            res.error ??
            safeT(
              "workupSaveFailed",
              locale === "es" ? "Error al guardar" : "Save failed"
            ),
        })
      } else {
        setIsDirty(false)
        setSavePulse("saved")
        setFeedback({
          type: "ok",
          msg: safeT(
            "workupSavedMessage",
            locale === "es"
              ? "Estudio ortodóncico guardado."
              : "Orthodontic workup saved."
          ),
        })
        onSaved?.()
      }
    })
  }

  const inNormLabel = safeT(
    "normInRange",
    locale === "es" ? "En norma" : "In norm"
  )
  const outOfNormLabel = safeT(
    "normOutOfRange",
    locale === "es" ? "Fuera de norma" : "Outside norm"
  )
  const maxMandDiffLabel = safeT(
    "maxMandDiffLabel",
    locale === "es" ? "Dif. Max-Mand" : "Max-Mand Diff"
  )
  const unsavedChangesLabel = safeT(
    "unsavedChanges",
    locale === "es" ? "Cambios sin guardar" : "Unsaved changes"
  )
  const hideExtendedLabel = safeT(
    "hideExtendedMeasures",
    locale === "es" ? "Ocultar medidas extendidas" : "Hide extended measures"
  )
  const showExtendedLabel = safeT(
    "showExtendedMeasures",
    locale === "es"
      ? "Mostrar todas las medidas (Ricketts / McNamara / Funcional)"
      : "Show all measures (Ricketts / McNamara / Functional)"
  )
  const resetLabel = safeT(
    "resetWorkupButton",
    locale === "es" ? "Descartar" : "Reset"
  )

  const formBorderClass =
    savePulse === "saving"
      ? "border-2 border-primary/80 ring-2 ring-primary/20 animate-pulse"
      : savePulse === "saved"
        ? "border-2 border-emerald-500 ring-2 ring-emerald-500/20"
        : isDirty
          ? "border-amber-500/50"
          : "border-border"

  return (
    <form
      onSubmit={handleSubmit}
      className={`space-y-6 rounded-xl border bg-card p-5 text-foreground shadow-2xs transition-all duration-300 ${formBorderClass}`}
    >
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant="secondary"
            className="rounded-md bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary"
          >
            {facialType.facial_biotype}
          </Badge>
          <Badge
            variant="outline"
            className="rounded-md bg-muted/50 px-2.5 py-1 text-xs font-normal text-muted-foreground tabular-nums"
          >
            {safeT("vertBadgePrefix", "VERT")}:{" "}
            <strong className="ml-1 text-foreground">
              {Number(facialType.vert_indicator || 0).toFixed(2)}
            </strong>
          </Badge>
          <Badge
            variant="outline"
            className="rounded-md bg-muted/50 px-2.5 py-1 text-xs font-normal text-muted-foreground tabular-nums"
          >
            {maxMandDiffLabel}:{" "}
            <strong className="ml-1 text-foreground">
              {maxillomandibularDiff >= 0 ? "+" : ""}
              {maxillomandibularDiff.toFixed(1)} mm
            </strong>
          </Badge>
          <Badge
            variant="outline"
            className="rounded-md bg-muted/50 px-2.5 py-1 text-xs font-normal text-muted-foreground tabular-nums"
          >
            {safeT("rickettsBadgePrefix", "Ricketts")}:{" "}
            <strong className="ml-1 text-emerald-700 dark:text-emerald-300">
              {rickettsNormStats.inNorm}
            </strong>{" "}
            /{" "}
            <strong className="text-amber-700 dark:text-amber-300">
              {rickettsNormStats.outNorm}
            </strong>
          </Badge>
          {isDirty && (
            <Badge
              variant="secondary"
              className="gap-1.5 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
              {unsavedChangesLabel}
            </Badge>
          )}
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setShowExtendedCephs((prev) => !prev)}
          className="gap-1.5 rounded-lg text-xs font-medium"
        >
          {showExtendedCephs ? (
            <>
              <ChevronsDownUp className="h-3.5 w-3.5" aria-hidden />
              <span>{hideExtendedLabel}</span>
            </>
          ) : (
            <>
              <ChevronsUpDown className="h-3.5 w-3.5" aria-hidden />
              <span>{showExtendedLabel}</span>
            </>
          )}
        </Button>
      </div>

      {/* Row 1: Facial & Functional + Discrepancy & VTO/APO */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="border-t-2 border-t-indigo-500 bg-background/50 shadow-2xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold text-foreground">
              {safeT(
                "facialFunctionalTitle",
                locale === "es"
                  ? "Análisis Facial y Funcional"
                  : "Facial & Functional Analysis"
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="space-y-1">
                <Label
                  htmlFor="ortho-facial-pattern"
                  className="text-xs font-medium text-muted-foreground"
                >
                  {safeT(
                    "facialPatternLabel",
                    locale === "es" ? "Patrón Facial" : "Facial Pattern"
                  )}
                </Label>
                <Input
                  id="ortho-facial-pattern"
                  type="text"
                  value={facial.facial_pattern ?? ""}
                  onChange={(e) => {
                    markDirty()
                    setFacial({ ...facial, facial_pattern: e.target.value })
                  }}
                  className="h-8 bg-background text-sm"
                />
              </div>
              <div className="space-y-1">
                <Label
                  htmlFor="ortho-facial-profile"
                  className="text-xs font-medium text-muted-foreground"
                >
                  {safeT(
                    "facialProfileLabel",
                    locale === "es" ? "Perfil Facial" : "Facial Profile"
                  )}
                </Label>
                <Input
                  id="ortho-facial-profile"
                  type="text"
                  value={facial.facial_profile ?? ""}
                  onChange={(e) => {
                    markDirty()
                    setFacial({ ...facial, facial_profile: e.target.value })
                  }}
                  className="h-8 bg-background text-sm"
                />
              </div>
              <div className="space-y-1">
                <Label
                  htmlFor="ortho-respiration"
                  className="text-xs font-medium text-muted-foreground"
                >
                  {safeT(
                    "respirationLabel",
                    locale === "es" ? "Respiración" : "Respiration"
                  )}
                </Label>
                <Input
                  id="ortho-respiration"
                  type="text"
                  value={functional.respiration ?? ""}
                  onChange={(e) => {
                    markDirty()
                    setFunctional({
                      ...functional,
                      respiration: e.target.value,
                    })
                  }}
                  className="h-8 bg-background text-sm"
                />
              </div>
              <div className="space-y-1">
                <Label
                  htmlFor="ortho-swallowing"
                  className="text-xs font-medium text-muted-foreground"
                >
                  {safeT(
                    "swallowingLabel",
                    locale === "es" ? "Deglución" : "Swallowing"
                  )}
                </Label>
                <Input
                  id="ortho-swallowing"
                  type="text"
                  value={functional.swallowing ?? ""}
                  onChange={(e) => {
                    markDirty()
                    setFunctional({ ...functional, swallowing: e.target.value })
                  }}
                  className="h-8 bg-background text-sm"
                />
              </div>
            </div>

            {showExtendedCephs && (
              <>
                <Separator />
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="space-y-1">
                    <Label
                      htmlFor="ortho-lips-rest"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      {safeT(
                        "lipsAtRestLabel",
                        locale === "es" ? "Labios en reposo" : "Lips at Rest"
                      )}
                    </Label>
                    <Input
                      id="ortho-lips-rest"
                      type="text"
                      value={facial.lips_at_rest ?? ""}
                      onChange={(e) => {
                        markDirty()
                        setFacial({ ...facial, lips_at_rest: e.target.value })
                      }}
                      className="h-8 bg-background text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label
                      htmlFor="ortho-lingual-activity"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      {safeT(
                        "lingualActivityLabel",
                        locale === "es"
                          ? "Actividad lingual"
                          : "Lingual Activity"
                      )}
                    </Label>
                    <Input
                      id="ortho-lingual-activity"
                      type="text"
                      value={functional.lingual_activity ?? ""}
                      onChange={(e) => {
                        markDirty()
                        setFunctional({
                          ...functional,
                          lingual_activity: e.target.value,
                        })
                      }}
                      className="h-8 bg-background text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label
                      htmlFor="ortho-sucking-habit"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      {safeT(
                        "suckingHabitLabel",
                        locale === "es" ? "Hábito de succión" : "Sucking Habit"
                      )}
                    </Label>
                    <Input
                      id="ortho-sucking-habit"
                      type="text"
                      value={functional.sucking_habit ?? ""}
                      onChange={(e) => {
                        markDirty()
                        setFunctional({
                          ...functional,
                          sucking_habit: e.target.value,
                        })
                      }}
                      className="h-8 bg-background text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label
                      htmlFor="ortho-functional-notes"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      {safeT(
                        "functionalNotesLabel",
                        locale === "es"
                          ? "Notas funcionales"
                          : "Functional Notes"
                      )}
                    </Label>
                    <Input
                      id="ortho-functional-notes"
                      type="text"
                      value={functional.notes ?? ""}
                      onChange={(e) => {
                        markDirty()
                        setFunctional({ ...functional, notes: e.target.value })
                      }}
                      className="h-8 bg-background text-sm"
                    />
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="border-t-2 border-t-amber-500 bg-background/50 shadow-2xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold text-foreground">
              {safeT(
                "discrepancyVtoTitle",
                locale === "es"
                  ? "Discrepancia y VTO / APO"
                  : "Discrepancy & VTO / APO"
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="space-y-1">
                <Label
                  htmlFor="ortho-dental-discrepancy"
                  className="text-xs font-medium text-muted-foreground"
                >
                  {safeT(
                    "dentalDiscrepancyLabel",
                    locale === "es"
                      ? "Discrepancia Dentaria"
                      : "Dental Discrepancy"
                  )}
                </Label>
                <Input
                  id="ortho-dental-discrepancy"
                  type="number"
                  step="0.1"
                  value={facialType.dental_discrepancy}
                  onChange={(e) => {
                    markDirty()
                    setFacialType({
                      ...facialType,
                      dental_discrepancy: Number(e.target.value),
                    })
                  }}
                  className="h-8 bg-background text-sm tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <Label
                  htmlFor="ortho-nance-space"
                  className="text-xs font-medium text-muted-foreground"
                >
                  {safeT(
                    "nanceFreeSpaceLabel",
                    locale === "es"
                      ? "Espacio Libre de Nance"
                      : "Nance Free Space"
                  )}
                </Label>
                <Input
                  id="ortho-nance-space"
                  type="number"
                  step="0.1"
                  value={facialType.nance_free_space}
                  onChange={(e) => {
                    markDirty()
                    setFacialType({
                      ...facialType,
                      nance_free_space: Number(e.target.value),
                    })
                  }}
                  className="h-8 bg-background text-sm tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <Label
                  htmlFor="ortho-ceph-discrepancy"
                  className="text-xs font-medium text-muted-foreground"
                >
                  {safeT(
                    "cephDiscrepancyLabel",
                    locale === "es"
                      ? "Discrepancia Cefalométrica"
                      : "Ceph Discrepancy"
                  )}
                </Label>
                <Input
                  id="ortho-ceph-discrepancy"
                  type="number"
                  step="0.1"
                  value={facialType.cephalometric_discrepancy}
                  onChange={(e) => {
                    markDirty()
                    setFacialType({
                      ...facialType,
                      cephalometric_discrepancy: Number(e.target.value),
                    })
                  }}
                  className="h-8 bg-background text-sm tabular-nums"
                />
              </div>
              <div className="flex flex-col justify-end rounded-md border border-border/70 bg-muted/50 px-3 py-1.5">
                <span className="text-[11px] text-muted-foreground">
                  {safeT(
                    "totalDiscrepancyLabel",
                    locale === "es" ? "Discrepancia Total" : "Total Discrepancy"
                  )}
                </span>
                <span
                  className={`text-sm font-bold tabular-nums ${
                    computedTotalDiscrepancy < 0
                      ? "text-rose-600 dark:text-rose-400"
                      : "text-emerald-700 dark:text-emerald-300"
                  }`}
                >
                  {computedTotalDiscrepancy.toFixed(2)} mm
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="space-y-1">
                <Label
                  htmlFor="ortho-vto-facial-axis"
                  className="text-xs font-medium text-muted-foreground"
                >
                  {safeT(
                    "vtoFacialAxisLabel",
                    locale === "es" ? "Eje Facial VTO" : "VTO Facial Axis"
                  )}
                </Label>
                <Input
                  id="ortho-vto-facial-axis"
                  type="text"
                  value={vtoPlanning.vto_facial_axis ?? ""}
                  onChange={(e) => {
                    markDirty()
                    setVtoPlanning({
                      ...vtoPlanning,
                      vto_facial_axis: e.target.value,
                    })
                  }}
                  className="h-8 bg-background text-sm"
                />
              </div>
              <div className="space-y-1">
                <Label
                  htmlFor="ortho-apo-net"
                  className="text-xs font-medium text-muted-foreground"
                >
                  {safeT(
                    "apoNetLabel",
                    locale === "es" ? "APO Neto (mm)" : "APO Net (mm)"
                  )}
                </Label>
                <Input
                  id="ortho-apo-net"
                  type="number"
                  step="0.1"
                  value={vtoPlanning.apo_net}
                  onChange={(e) => {
                    markDirty()
                    setVtoPlanning({
                      ...vtoPlanning,
                      apo_net: Number(e.target.value),
                    })
                  }}
                  className="h-8 bg-background text-sm tabular-nums"
                />
              </div>
            </div>

            {showExtendedCephs && (
              <>
                <Separator />
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="space-y-1">
                    <Label
                      htmlFor="ortho-facial-biotype"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      {safeT(
                        "facialBiotypeLabel",
                        locale === "es" ? "Biotipo facial" : "Facial Biotype"
                      )}
                    </Label>
                    <Input
                      id="ortho-facial-biotype"
                      type="text"
                      value={facialType.facial_biotype ?? ""}
                      onChange={(e) => {
                        markDirty()
                        setFacialType({
                          ...facialType,
                          facial_biotype: e.target.value,
                        })
                      }}
                      className="h-8 bg-background text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label
                      htmlFor="ortho-vert-indicator"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      {safeT(
                        "vertIndicatorLabel",
                        locale === "es" ? "Indicador VERT" : "VERT Indicator"
                      )}
                    </Label>
                    <Input
                      id="ortho-vert-indicator"
                      type="number"
                      step="0.01"
                      value={facialType.vert_indicator}
                      onChange={(e) => {
                        markDirty()
                        setFacialType({
                          ...facialType,
                          vert_indicator: Number(e.target.value),
                        })
                      }}
                      className="h-8 bg-background text-sm tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label
                      htmlFor="ortho-vto-convexity"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      {safeT(
                        "vtoConvexityLabel",
                        locale === "es" ? "Convexidad VTO" : "VTO Convexity"
                      )}
                    </Label>
                    <Input
                      id="ortho-vto-convexity"
                      type="text"
                      value={vtoPlanning.vto_facial_convexity ?? ""}
                      onChange={(e) => {
                        markDirty()
                        setVtoPlanning({
                          ...vtoPlanning,
                          vto_facial_convexity: e.target.value,
                        })
                      }}
                      className="h-8 bg-background text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label
                      htmlFor="ortho-vto-lower-lip"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      {safeT(
                        "vtoLowerLipEPlaneLabel",
                        locale === "es"
                          ? "Labio inf. plano E VTO"
                          : "VTO Lower Lip E-Plane"
                      )}
                    </Label>
                    <Input
                      id="ortho-vto-lower-lip"
                      type="text"
                      value={vtoPlanning.vto_lower_lip_e_plane ?? ""}
                      onChange={(e) => {
                        markDirty()
                        setVtoPlanning({
                          ...vtoPlanning,
                          vto_lower_lip_e_plane: e.target.value,
                        })
                      }}
                      className="h-8 bg-background text-sm"
                    />
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Row 2: Ricketts & McNamara */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="border-t-2 border-t-sky-500 bg-background/50 shadow-2xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold text-foreground">
              {safeT(
                "rickettsTitle",
                locale === "es"
                  ? "Cefalograma de Ricketts (Valores Reales)"
                  : "Ricketts Cephalogram (Actuals)"
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <Label
                    htmlFor="ricketts-facial-axis"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    {safeT(
                      "rickettsFacialAxisLabel",
                      locale === "es"
                        ? `Eje Facial (${ricketts.lj_facial_axis_norm})`
                        : `Facial Axis (${ricketts.lj_facial_axis_norm})`,
                      { norm: ricketts.lj_facial_axis_norm }
                    )}
                  </Label>
                  <NormStatusPill
                    actual={ricketts.lj_facial_axis_actual}
                    norm={ricketts.lj_facial_axis_norm}
                    inNormLabel={inNormLabel}
                    outOfNormLabel={outOfNormLabel}
                  />
                </div>
                <Input
                  id="ricketts-facial-axis"
                  type="number"
                  step="0.1"
                  value={ricketts.lj_facial_axis_actual}
                  onChange={(e) => {
                    markDirty()
                    setRicketts({
                      ...ricketts,
                      lj_facial_axis_actual: Number(e.target.value),
                    })
                  }}
                  className="h-8 bg-background text-sm tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <Label
                    htmlFor="ricketts-interincisal"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    {safeT(
                      "rickettsInterincisalLabel",
                      locale === "es"
                        ? `Interincisivo (${ricketts.angle_interincisal_norm})`
                        : `Interincisal (${ricketts.angle_interincisal_norm})`,
                      { norm: ricketts.angle_interincisal_norm }
                    )}
                  </Label>
                  <NormStatusPill
                    actual={ricketts.angle_interincisal_actual}
                    norm={ricketts.angle_interincisal_norm}
                    inNormLabel={inNormLabel}
                    outOfNormLabel={outOfNormLabel}
                  />
                </div>
                <Input
                  id="ricketts-interincisal"
                  type="number"
                  step="0.1"
                  value={ricketts.angle_interincisal_actual}
                  onChange={(e) => {
                    markDirty()
                    setRicketts({
                      ...ricketts,
                      angle_interincisal_actual: Number(e.target.value),
                    })
                  }}
                  className="h-8 bg-background text-sm tabular-nums"
                />
              </div>
            </div>

            {showExtendedCephs && (
              <>
                <Separator />
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <Label
                        htmlFor="ricketts-facial-profile"
                        className="text-xs font-medium text-muted-foreground"
                      >
                        {safeT(
                          "rickettsFacialProfileLabel",
                          locale === "es"
                            ? `Prof. Facial (${ricketts.lj_facial_profile_norm})`
                            : `Facial Prof. (${ricketts.lj_facial_profile_norm})`,
                          { norm: ricketts.lj_facial_profile_norm }
                        )}
                      </Label>
                      <NormStatusPill
                        actual={ricketts.lj_facial_profile_actual}
                        norm={ricketts.lj_facial_profile_norm}
                        inNormLabel={inNormLabel}
                        outOfNormLabel={outOfNormLabel}
                      />
                    </div>
                    <Input
                      id="ricketts-facial-profile"
                      type="number"
                      step="0.1"
                      value={ricketts.lj_facial_profile_actual}
                      onChange={(e) => {
                        markDirty()
                        setRicketts({
                          ...ricketts,
                          lj_facial_profile_actual: Number(e.target.value),
                        })
                      }}
                      className="h-8 bg-background text-sm tabular-nums"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <Label
                        htmlFor="ricketts-mandibular-plane"
                        className="text-xs font-medium text-muted-foreground"
                      >
                        {safeT(
                          "rickettsMandibularPlaneLabel",
                          locale === "es"
                            ? `Plano Mand. (${ricketts.lj_mandibular_plane_norm})`
                            : `Mand. Plane (${ricketts.lj_mandibular_plane_norm})`,
                          { norm: ricketts.lj_mandibular_plane_norm }
                        )}
                      </Label>
                      <NormStatusPill
                        actual={ricketts.lj_mandibular_plane_actual}
                        norm={ricketts.lj_mandibular_plane_norm}
                        inNormLabel={inNormLabel}
                        outOfNormLabel={outOfNormLabel}
                      />
                    </div>
                    <Input
                      id="ricketts-mandibular-plane"
                      type="number"
                      step="0.1"
                      value={ricketts.lj_mandibular_plane_actual}
                      onChange={(e) => {
                        markDirty()
                        setRicketts({
                          ...ricketts,
                          lj_mandibular_plane_actual: Number(e.target.value),
                        })
                      }}
                      className="h-8 bg-background text-sm tabular-nums"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <Label
                        htmlFor="ricketts-lower-face-height"
                        className="text-xs font-medium text-muted-foreground"
                      >
                        {safeT(
                          "rickettsLowerFaceHeightLabel",
                          locale === "es"
                            ? `Altura Facial Inf. (${ricketts.lj_inferior_face_height_norm})`
                            : `Lower Face Ht. (${ricketts.lj_inferior_face_height_norm})`,
                          { norm: ricketts.lj_inferior_face_height_norm }
                        )}
                      </Label>
                      <NormStatusPill
                        actual={ricketts.lj_inferior_face_height_actual}
                        norm={ricketts.lj_inferior_face_height_norm}
                        inNormLabel={inNormLabel}
                        outOfNormLabel={outOfNormLabel}
                      />
                    </div>
                    <Input
                      id="ricketts-lower-face-height"
                      type="number"
                      step="0.1"
                      value={ricketts.lj_inferior_face_height_actual}
                      onChange={(e) => {
                        markDirty()
                        setRicketts({
                          ...ricketts,
                          lj_inferior_face_height_actual: Number(
                            e.target.value
                          ),
                        })
                      }}
                      className="h-8 bg-background text-sm tabular-nums"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <Label
                        htmlFor="ricketts-mandibular-arc"
                        className="text-xs font-medium text-muted-foreground"
                      >
                        {safeT(
                          "rickettsMandibularArcLabel",
                          locale === "es"
                            ? `Arco Mand. (${ricketts.lj_mandibular_arc_norm})`
                            : `Mand. Arc (${ricketts.lj_mandibular_arc_norm})`,
                          { norm: ricketts.lj_mandibular_arc_norm }
                        )}
                      </Label>
                      <NormStatusPill
                        actual={ricketts.lj_mandibular_arc_actual}
                        norm={ricketts.lj_mandibular_arc_norm}
                        inNormLabel={inNormLabel}
                        outOfNormLabel={outOfNormLabel}
                      />
                    </div>
                    <Input
                      id="ricketts-mandibular-arc"
                      type="number"
                      step="0.1"
                      value={ricketts.lj_mandibular_arc_actual}
                      onChange={(e) => {
                        markDirty()
                        setRicketts({
                          ...ricketts,
                          lj_mandibular_arc_actual: Number(e.target.value),
                        })
                      }}
                      className="h-8 bg-background text-sm tabular-nums"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <Label
                        htmlFor="ricketts-convexity"
                        className="text-xs font-medium text-muted-foreground"
                      >
                        {safeT(
                          "rickettsConvexityLabel",
                          locale === "es"
                            ? `Convexidad (${ricketts.uj_facial_convexity_norm})`
                            : `Convexity (${ricketts.uj_facial_convexity_norm})`,
                          { norm: ricketts.uj_facial_convexity_norm }
                        )}
                      </Label>
                      <NormStatusPill
                        actual={ricketts.uj_facial_convexity_actual}
                        norm={ricketts.uj_facial_convexity_norm}
                        inNormLabel={inNormLabel}
                        outOfNormLabel={outOfNormLabel}
                      />
                    </div>
                    <Input
                      id="ricketts-convexity"
                      type="number"
                      step="0.1"
                      value={ricketts.uj_facial_convexity_actual}
                      onChange={(e) => {
                        markDirty()
                        setRicketts({
                          ...ricketts,
                          uj_facial_convexity_actual: Number(e.target.value),
                        })
                      }}
                      className="h-8 bg-background text-sm tabular-nums"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label
                      htmlFor="ricketts-upper-molar-ptv"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      {safeT(
                        "rickettsUpperMolarPtvLabel",
                        locale === "es"
                          ? `1er Molar-PTV (${ricketts.first_molar_upper_ptv_norm})`
                          : `1st Molar-PTV (${ricketts.first_molar_upper_ptv_norm})`,
                        { norm: ricketts.first_molar_upper_ptv_norm }
                      )}
                    </Label>
                    <Input
                      id="ricketts-upper-molar-ptv"
                      type="number"
                      step="0.1"
                      value={ricketts.first_molar_upper_ptv_actual}
                      onChange={(e) => {
                        markDirty()
                        setRicketts({
                          ...ricketts,
                          first_molar_upper_ptv_actual: Number(e.target.value),
                        })
                      }}
                      className="h-8 bg-background text-sm tabular-nums"
                    />
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="border-t-2 border-t-teal-500 bg-background/50 shadow-2xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold text-foreground">
              {safeT(
                "mcnamaraTitle",
                locale === "es"
                  ? "Análisis Esqueletal de McNamara"
                  : "McNamara Skeletal Analysis"
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-3 gap-3 text-sm">
              <div className="space-y-1">
                <Label
                  htmlFor="mcnamara-maxillary"
                  className="text-xs font-medium text-muted-foreground"
                >
                  {safeT(
                    "mcnamaraMaxillaryLabel",
                    locale === "es" ? "Maxilar (mm)" : "Maxillary (mm)"
                  )}
                </Label>
                <Input
                  id="mcnamara-maxillary"
                  type="number"
                  step="0.1"
                  value={mcnamara.maxillary_length}
                  onChange={(e) => {
                    markDirty()
                    setMcnamara({
                      ...mcnamara,
                      maxillary_length: Number(e.target.value),
                    })
                  }}
                  className="h-8 bg-background text-sm tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <Label
                  htmlFor="mcnamara-mandibular"
                  className="text-xs font-medium text-muted-foreground"
                >
                  {safeT(
                    "mcnamaraMandibularLabel",
                    locale === "es" ? "Mandibular (mm)" : "Mandibular (mm)"
                  )}
                </Label>
                <Input
                  id="mcnamara-mandibular"
                  type="number"
                  step="0.1"
                  value={mcnamara.mandibular_length}
                  onChange={(e) => {
                    markDirty()
                    setMcnamara({
                      ...mcnamara,
                      mandibular_length: Number(e.target.value),
                    })
                  }}
                  className="h-8 bg-background text-sm tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <Label
                  htmlFor="mcnamara-height"
                  className="text-xs font-medium text-muted-foreground"
                >
                  {safeT(
                    "mcnamaraHeightLabel",
                    locale === "es" ? "Altura (mm)" : "Height (mm)"
                  )}
                </Label>
                <Input
                  id="mcnamara-height"
                  type="number"
                  step="0.1"
                  value={mcnamara.height}
                  onChange={(e) => {
                    markDirty()
                    setMcnamara({ ...mcnamara, height: Number(e.target.value) })
                  }}
                  className="h-8 bg-background text-sm tabular-nums"
                />
              </div>
            </div>

            {showExtendedCephs && (
              <>
                <Separator />
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <Label
                        htmlFor="mcnamara-vertical-a"
                        className="text-xs font-medium text-muted-foreground"
                      >
                        {safeT(
                          "mcnamaraVerticalALabel",
                          locale === "es"
                            ? `Vertical A (${mcnamara.vertical_a_norm})`
                            : `Vertical A (${mcnamara.vertical_a_norm})`,
                          { norm: mcnamara.vertical_a_norm }
                        )}
                      </Label>
                      <NormStatusPill
                        actual={mcnamara.vertical_a_actual}
                        norm={mcnamara.vertical_a_norm}
                        inNormLabel={inNormLabel}
                        outOfNormLabel={outOfNormLabel}
                      />
                    </div>
                    <Input
                      id="mcnamara-vertical-a"
                      type="number"
                      step="0.1"
                      value={mcnamara.vertical_a_actual}
                      onChange={(e) => {
                        markDirty()
                        setMcnamara({
                          ...mcnamara,
                          vertical_a_actual: Number(e.target.value),
                        })
                      }}
                      className="h-8 bg-background text-sm tabular-nums"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <Label
                        htmlFor="mcnamara-vertical-po"
                        className="text-xs font-medium text-muted-foreground"
                      >
                        {safeT(
                          "mcnamaraVerticalPoLabel",
                          locale === "es"
                            ? `Vertical Po (${mcnamara.vertical_po_norm})`
                            : `Vertical Po (${mcnamara.vertical_po_norm})`,
                          { norm: mcnamara.vertical_po_norm }
                        )}
                      </Label>
                      <NormStatusPill
                        actual={mcnamara.vertical_po_actual}
                        norm={mcnamara.vertical_po_norm}
                        inNormLabel={inNormLabel}
                        outOfNormLabel={outOfNormLabel}
                      />
                    </div>
                    <Input
                      id="mcnamara-vertical-po"
                      type="number"
                      step="0.1"
                      value={mcnamara.vertical_po_actual}
                      onChange={(e) => {
                        markDirty()
                        setMcnamara({
                          ...mcnamara,
                          vertical_po_actual: Number(e.target.value),
                        })
                      }}
                      className="h-8 bg-background text-sm tabular-nums"
                    />
                  </div>

                  <div className="col-span-2 space-y-1">
                    <Label
                      htmlFor="mcnamara-skeletal-synthesis"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      {safeT(
                        "mcnamaraSkeletalSynthesisLabel",
                        locale === "es"
                          ? "Síntesis esqueletal"
                          : "Skeletal Synthesis"
                      )}
                    </Label>
                    <Input
                      id="mcnamara-skeletal-synthesis"
                      type="text"
                      value={mcnamara.skeletal_analysis ?? ""}
                      onChange={(e) => {
                        markDirty()
                        setMcnamara({
                          ...mcnamara,
                          skeletal_analysis: e.target.value,
                        })
                      }}
                      className="h-8 bg-background text-sm"
                    />
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {feedback && (
        <p
          role="status"
          aria-live="polite"
          className={`text-sm font-medium ${
            feedback.type === "ok"
              ? "text-emerald-600 dark:text-emerald-400"
              : "text-destructive dark:text-rose-400"
          }`}
        >
          {feedback.msg}
        </p>
      )}

      <div className="flex items-center justify-end gap-2">
        {isDirty && (
          <Button
            type="button"
            variant="outline"
            disabled={isPending}
            onClick={handleReset}
            className="gap-1.5 rounded-lg text-sm font-medium"
          >
            <RotateCcw className="h-4 w-4" aria-hidden />
            <span>{resetLabel}</span>
          </Button>
        )}
        <Button
          type="submit"
          disabled={isPending}
          className="gap-1.5 rounded-lg text-sm font-medium shadow-2xs"
        >
          <Save className="h-4 w-4" aria-hidden />
          <span>
            {isPending
              ? safeT(
                  "savingWorkupButton",
                  locale === "es" ? "Guardando..." : "Saving..."
                )
              : safeT(
                  "saveWorkupButton",
                  locale === "es"
                    ? "Guardar Estudio Ortodóncico"
                    : "Save Orthodontic Workup"
                )}
          </span>
        </Button>
      </div>
    </form>
  )
}
