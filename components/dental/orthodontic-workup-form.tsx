/**
 * @file orthodontic-workup-form.tsx
 * @description Orthodontic diagnostic workup form covering facial & functional
 * analyses, Ricketts/McNamara cephalometrics, facial biotype/discrepancy, and VTO/APO.
 */

"use client"

import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useTransition,
} from "react"
import { useTranslations } from "next-intl"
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

const FIELD_CLASS =
  "w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-sm text-foreground placeholder:text-muted-foreground transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"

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
  locale,
}: {
  actual: number
  norm: string
  locale: "en" | "es"
}) {
  const status = evaluateTolerance(actual, norm)
  if (status === "unknown") return null
  if (status === "in-norm") {
    return (
      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
        {locale === "es" ? "En norma" : "In norm"}
      </span>
    )
  }
  return (
    <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
      {locale === "es" ? "Fuera de norma" : "Outside norm"}
    </span>
  )
}

/** Props for the orthodontic workup form. */
export interface OrthodonticWorkupFormProps {
  /** Parent master dental record. */
  record: DentalRecord
  /** Patient UUID. */
  patientId: string
  /** Locale (`en` or `es`). */
  locale?: "en" | "es"
  /** Optional callback after successful persistence. */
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

/**
 * Orthodontic diagnostic workspace for 1:1 facial, functional, cephalometric,
 * biotype discrepancy, and VTO/APO planning tables.
 */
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

  const safeT = (
    key: string,
    fallback: string,
    values?: Record<string, string | number>
  ) => {
    try {
      const msg = values
        ? tDental(key as never, values as never)
        : tDental(key as never)
      return typeof msg === "string" && msg.length > 0 ? msg : fallback
    } catch {
      return fallback
    }
  }

  useEffect(() => {
    if (savePulse !== "saved") return
    const timer = window.setTimeout(() => setSavePulse(null), 1400)
    return () => window.clearTimeout(timer)
  }, [savePulse])

  const initial = useMemo(() => buildInitialState(record), [record])

  const [facial, setFacial] = useState(initial.facial)
  const [functional, setFunctional] = useState(initial.functional)
  const [ricketts, setRicketts] = useState(initial.ricketts)
  const [mcnamara, setMcnamara] = useState(initial.mcnamara)
  const [facialType, setFacialType] = useState(initial.facialType)
  const [vtoPlanning, setVtoPlanning] = useState(initial.vtoPlanning)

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

  const handleSubmit = (e: React.FormEvent) => {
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
              ? "Estudio ortodontico guardado."
              : "Orthodontic workup saved."
          ),
        })
        onSaved?.()
      }
    })
  }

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
      {/* Top Toolbar: Biotype Summary + Expand Toggle + Unsaved Badge */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
            {facialType.facial_biotype}
          </span>
          <span className="rounded-md border border-border bg-muted/50 px-2.5 py-1 text-xs text-muted-foreground tabular-nums">
            VERT:{" "}
            <strong className="text-foreground">
              {Number(facialType.vert_indicator || 0).toFixed(2)}
            </strong>
          </span>
          <span className="rounded-md border border-border bg-muted/50 px-2.5 py-1 text-xs text-muted-foreground tabular-nums">
            {locale === "es" ? "Dif. Max-Mand" : "Max-Mand Diff"}:{" "}
            <strong className="text-foreground">
              {maxillomandibularDiff >= 0 ? "+" : ""}
              {maxillomandibularDiff.toFixed(1)} mm
            </strong>
          </span>
          <span className="rounded-md border border-border bg-muted/50 px-2.5 py-1 text-xs text-muted-foreground tabular-nums">
            Ricketts:{" "}
            <strong className="text-emerald-700 dark:text-emerald-300">
              {rickettsNormStats.inNorm}
            </strong>{" "}
            /{" "}
            <strong className="text-amber-700 dark:text-amber-300">
              {rickettsNormStats.outNorm}
            </strong>
          </span>
          {isDirty && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
              {locale === "es" ? "Cambios sin guardar" : "Unsaved changes"}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowExtendedCephs((prev) => !prev)}
          className="rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {showExtendedCephs
            ? locale === "es"
              ? "Ocultar medidas extendidas"
              : "Hide extended measures"
            : locale === "es"
              ? "Mostrar todas las medidas (Ricketts / McNamara / Funcional)"
              : "Show all measures (Ricketts / McNamara / Functional)"}
        </button>
      </div>

      {/* Row 1: Facial & Functional + Discrepancy & VTO/APO */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3 rounded-lg border border-t-2 border-border border-t-indigo-500 bg-background/50 p-4">
          <h4 className="text-sm font-semibold text-foreground">
            {safeT(
              "facialFunctionalTitle",
              locale === "es"
                ? "Analisis Facial y Funcional"
                : "Facial & Functional Analysis"
            )}
          </h4>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <label className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">
                {safeT(
                  "facialPatternLabel",
                  locale === "es" ? "Patron Facial" : "Facial Pattern"
                )}
              </span>
              <input
                type="text"
                value={facial.facial_pattern ?? ""}
                onChange={(e) => {
                  markDirty()
                  setFacial({ ...facial, facial_pattern: e.target.value })
                }}
                className={FIELD_CLASS}
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">
                {safeT(
                  "facialProfileLabel",
                  locale === "es" ? "Perfil Facial" : "Facial Profile"
                )}
              </span>
              <input
                type="text"
                value={facial.facial_profile ?? ""}
                onChange={(e) => {
                  markDirty()
                  setFacial({ ...facial, facial_profile: e.target.value })
                }}
                className={FIELD_CLASS}
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">
                {safeT(
                  "respirationLabel",
                  locale === "es" ? "Respiracion" : "Respiration"
                )}
              </span>
              <input
                type="text"
                value={functional.respiration ?? ""}
                onChange={(e) => {
                  markDirty()
                  setFunctional({ ...functional, respiration: e.target.value })
                }}
                className={FIELD_CLASS}
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">
                {safeT(
                  "swallowingLabel",
                  locale === "es" ? "Deglucion" : "Swallowing"
                )}
              </span>
              <input
                type="text"
                value={functional.swallowing ?? ""}
                onChange={(e) => {
                  markDirty()
                  setFunctional({ ...functional, swallowing: e.target.value })
                }}
                className={FIELD_CLASS}
              />
            </label>
          </div>

          {showExtendedCephs && (
            <div className="grid grid-cols-2 gap-3 border-t border-border/60 pt-3 text-sm">
              <label className="space-y-1">
                <span className="text-xs font-medium text-muted-foreground">
                  {locale === "es" ? "Labios en reposo" : "Lips at Rest"}
                </span>
                <input
                  type="text"
                  value={facial.lips_at_rest ?? ""}
                  onChange={(e) => {
                    markDirty()
                    setFacial({ ...facial, lips_at_rest: e.target.value })
                  }}
                  className={FIELD_CLASS}
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-medium text-muted-foreground">
                  {locale === "es" ? "Actividad lingual" : "Lingual Activity"}
                </span>
                <input
                  type="text"
                  value={functional.lingual_activity ?? ""}
                  onChange={(e) => {
                    markDirty()
                    setFunctional({
                      ...functional,
                      lingual_activity: e.target.value,
                    })
                  }}
                  className={FIELD_CLASS}
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-medium text-muted-foreground">
                  {locale === "es" ? "Habito de succion" : "Sucking Habit"}
                </span>
                <input
                  type="text"
                  value={functional.sucking_habit ?? ""}
                  onChange={(e) => {
                    markDirty()
                    setFunctional({
                      ...functional,
                      sucking_habit: e.target.value,
                    })
                  }}
                  className={FIELD_CLASS}
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-medium text-muted-foreground">
                  {locale === "es" ? "Notas funcionales" : "Functional Notes"}
                </span>
                <input
                  type="text"
                  value={functional.notes ?? ""}
                  onChange={(e) => {
                    markDirty()
                    setFunctional({ ...functional, notes: e.target.value })
                  }}
                  className={FIELD_CLASS}
                />
              </label>
            </div>
          )}
        </div>

        <div className="space-y-3 rounded-lg border border-t-2 border-border border-t-amber-500 bg-background/50 p-4">
          <h4 className="text-sm font-semibold text-foreground">
            {safeT(
              "discrepancyVtoTitle",
              locale === "es"
                ? "Discrepancia y VTO / APO"
                : "Discrepancy & VTO / APO"
            )}
          </h4>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <label className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">
                {safeT(
                  "dentalDiscrepancyLabel",
                  locale === "es"
                    ? "Discrepancia Dentaria"
                    : "Dental Discrepancy"
                )}
              </span>
              <input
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
                className={FIELD_CLASS + " tabular-nums"}
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">
                {safeT(
                  "nanceFreeSpaceLabel",
                  locale === "es"
                    ? "Espacio Libre de Nance"
                    : "Nance Free Space"
                )}
              </span>
              <input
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
                className={FIELD_CLASS + " tabular-nums"}
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">
                {safeT(
                  "cephDiscrepancyLabel",
                  locale === "es"
                    ? "Discrepancia Cefalometrica"
                    : "Ceph Discrepancy"
                )}
              </span>
              <input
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
                className={FIELD_CLASS + " tabular-nums"}
              />
            </label>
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
            <label className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">
                {safeT(
                  "vtoFacialAxisLabel",
                  locale === "es" ? "Eje Facial VTO" : "VTO Facial Axis"
                )}
              </span>
              <input
                type="text"
                value={vtoPlanning.vto_facial_axis ?? ""}
                onChange={(e) => {
                  markDirty()
                  setVtoPlanning({
                    ...vtoPlanning,
                    vto_facial_axis: e.target.value,
                  })
                }}
                className={FIELD_CLASS}
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">
                {safeT(
                  "apoNetLabel",
                  locale === "es" ? "APO Neto (mm)" : "APO Net (mm)"
                )}
              </span>
              <input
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
                className={FIELD_CLASS + " tabular-nums"}
              />
            </label>
          </div>

          {showExtendedCephs && (
            <div className="grid grid-cols-2 gap-3 border-t border-border/60 pt-3 text-sm">
              <label className="space-y-1">
                <span className="text-xs font-medium text-muted-foreground">
                  {locale === "es" ? "Biotipo facial" : "Facial Biotype"}
                </span>
                <input
                  type="text"
                  value={facialType.facial_biotype ?? ""}
                  onChange={(e) => {
                    markDirty()
                    setFacialType({
                      ...facialType,
                      facial_biotype: e.target.value,
                    })
                  }}
                  className={FIELD_CLASS}
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-medium text-muted-foreground">
                  {locale === "es" ? "Indicador VERT" : "VERT Indicator"}
                </span>
                <input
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
                  className={FIELD_CLASS + " tabular-nums"}
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-medium text-muted-foreground">
                  {locale === "es" ? "Convexidad VTO" : "VTO Convexity"}
                </span>
                <input
                  type="text"
                  value={vtoPlanning.vto_facial_convexity ?? ""}
                  onChange={(e) => {
                    markDirty()
                    setVtoPlanning({
                      ...vtoPlanning,
                      vto_facial_convexity: e.target.value,
                    })
                  }}
                  className={FIELD_CLASS}
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-medium text-muted-foreground">
                  {locale === "es"
                    ? "Labio inf. plano E VTO"
                    : "VTO Lower Lip E-Plane"}
                </span>
                <input
                  type="text"
                  value={vtoPlanning.vto_lower_lip_e_plane ?? ""}
                  onChange={(e) => {
                    markDirty()
                    setVtoPlanning({
                      ...vtoPlanning,
                      vto_lower_lip_e_plane: e.target.value,
                    })
                  }}
                  className={FIELD_CLASS}
                />
              </label>
            </div>
          )}
        </div>
      </div>

      {/* Row 2: Ricketts & McNamara */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3 rounded-lg border border-t-2 border-border border-t-sky-500 bg-background/50 p-4">
          <h4 className="text-sm font-semibold text-foreground">
            {safeT(
              "rickettsTitle",
              locale === "es"
                ? "Cefalograma de Ricketts (Valores Reales)"
                : "Ricketts Cephalogram (Actuals)"
            )}
          </h4>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <label className="space-y-1">
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-medium text-muted-foreground">
                  {safeT(
                    "rickettsFacialAxisLabel",
                    locale === "es"
                      ? `Eje Facial (${ricketts.lj_facial_axis_norm})`
                      : `Facial Axis (${ricketts.lj_facial_axis_norm})`,
                    { norm: ricketts.lj_facial_axis_norm }
                  )}
                </span>
                <NormStatusPill
                  actual={ricketts.lj_facial_axis_actual}
                  norm={ricketts.lj_facial_axis_norm}
                  locale={locale}
                />
              </div>
              <input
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
                className={FIELD_CLASS + " tabular-nums"}
              />
            </label>

            <label className="space-y-1">
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-medium text-muted-foreground">
                  {safeT(
                    "rickettsInterincisalLabel",
                    locale === "es"
                      ? `Interincisivo (${ricketts.angle_interincisal_norm})`
                      : `Interincisal (${ricketts.angle_interincisal_norm})`,
                    { norm: ricketts.angle_interincisal_norm }
                  )}
                </span>
                <NormStatusPill
                  actual={ricketts.angle_interincisal_actual}
                  norm={ricketts.angle_interincisal_norm}
                  locale={locale}
                />
              </div>
              <input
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
                className={FIELD_CLASS + " tabular-nums"}
              />
            </label>
          </div>

          {showExtendedCephs && (
            <div className="grid grid-cols-2 gap-3 border-t border-border/60 pt-3 text-sm">
              <label className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-muted-foreground">
                    Prof. Facial ({ricketts.lj_facial_profile_norm})
                  </span>
                  <NormStatusPill
                    actual={ricketts.lj_facial_profile_actual}
                    norm={ricketts.lj_facial_profile_norm}
                    locale={locale}
                  />
                </div>
                <input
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
                  className={FIELD_CLASS + " tabular-nums"}
                />
              </label>

              <label className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-muted-foreground">
                    Plano Mand. ({ricketts.lj_mandibular_plane_norm})
                  </span>
                  <NormStatusPill
                    actual={ricketts.lj_mandibular_plane_actual}
                    norm={ricketts.lj_mandibular_plane_norm}
                    locale={locale}
                  />
                </div>
                <input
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
                  className={FIELD_CLASS + " tabular-nums"}
                />
              </label>

              <label className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-muted-foreground">
                    Altura Facial Inf. ({ricketts.lj_inferior_face_height_norm})
                  </span>
                  <NormStatusPill
                    actual={ricketts.lj_inferior_face_height_actual}
                    norm={ricketts.lj_inferior_face_height_norm}
                    locale={locale}
                  />
                </div>
                <input
                  type="number"
                  step="0.1"
                  value={ricketts.lj_inferior_face_height_actual}
                  onChange={(e) => {
                    markDirty()
                    setRicketts({
                      ...ricketts,
                      lj_inferior_face_height_actual: Number(e.target.value),
                    })
                  }}
                  className={FIELD_CLASS + " tabular-nums"}
                />
              </label>

              <label className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-muted-foreground">
                    Arco Mand. ({ricketts.lj_mandibular_arc_norm})
                  </span>
                  <NormStatusPill
                    actual={ricketts.lj_mandibular_arc_actual}
                    norm={ricketts.lj_mandibular_arc_norm}
                    locale={locale}
                  />
                </div>
                <input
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
                  className={FIELD_CLASS + " tabular-nums"}
                />
              </label>

              <label className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-muted-foreground">
                    Convexidad ({ricketts.uj_facial_convexity_norm})
                  </span>
                  <NormStatusPill
                    actual={ricketts.uj_facial_convexity_actual}
                    norm={ricketts.uj_facial_convexity_norm}
                    locale={locale}
                  />
                </div>
                <input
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
                  className={FIELD_CLASS + " tabular-nums"}
                />
              </label>

              <label className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-muted-foreground">
                    1er Molar-PTV ({ricketts.first_molar_upper_ptv_norm})
                  </span>
                </div>
                <input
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
                  className={FIELD_CLASS + " tabular-nums"}
                />
              </label>
            </div>
          )}
        </div>

        <div className="space-y-3 rounded-lg border border-t-2 border-border border-t-teal-500 bg-background/50 p-4">
          <h4 className="text-sm font-semibold text-foreground">
            {safeT(
              "mcnamaraTitle",
              locale === "es"
                ? "Analisis Esqueletal de McNamara"
                : "McNamara Skeletal Analysis"
            )}
          </h4>
          <div className="grid grid-cols-3 gap-3 text-sm">
            <label className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">
                {safeT(
                  "mcnamaraMaxillaryLabel",
                  locale === "es" ? "Maxilar (mm)" : "Maxillary (mm)"
                )}
              </span>
              <input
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
                className={FIELD_CLASS + " tabular-nums"}
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">
                {safeT(
                  "mcnamaraMandibularLabel",
                  locale === "es" ? "Mandibular (mm)" : "Mandibular (mm)"
                )}
              </span>
              <input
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
                className={FIELD_CLASS + " tabular-nums"}
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">
                {safeT(
                  "mcnamaraHeightLabel",
                  locale === "es" ? "Altura (mm)" : "Height (mm)"
                )}
              </span>
              <input
                type="number"
                step="0.1"
                value={mcnamara.height}
                onChange={(e) => {
                  markDirty()
                  setMcnamara({ ...mcnamara, height: Number(e.target.value) })
                }}
                className={FIELD_CLASS + " tabular-nums"}
              />
            </label>
          </div>

          {showExtendedCephs && (
            <div className="grid grid-cols-2 gap-3 border-t border-border/60 pt-3 text-sm">
              <label className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-muted-foreground">
                    Vertical A ({mcnamara.vertical_a_norm})
                  </span>
                  <NormStatusPill
                    actual={mcnamara.vertical_a_actual}
                    norm={mcnamara.vertical_a_norm}
                    locale={locale}
                  />
                </div>
                <input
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
                  className={FIELD_CLASS + " tabular-nums"}
                />
              </label>

              <label className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-muted-foreground">
                    Vertical Po ({mcnamara.vertical_po_norm})
                  </span>
                  <NormStatusPill
                    actual={mcnamara.vertical_po_actual}
                    norm={mcnamara.vertical_po_norm}
                    locale={locale}
                  />
                </div>
                <input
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
                  className={FIELD_CLASS + " tabular-nums"}
                />
              </label>

              <label className="col-span-2 space-y-1">
                <span className="text-xs font-medium text-muted-foreground">
                  {locale === "es"
                    ? "Sintesis esqueletal"
                    : "Skeletal Synthesis"}
                </span>
                <input
                  type="text"
                  value={mcnamara.skeletal_analysis ?? ""}
                  onChange={(e) => {
                    markDirty()
                    setMcnamara({
                      ...mcnamara,
                      skeletal_analysis: e.target.value,
                    })
                  }}
                  className={FIELD_CLASS}
                />
              </label>
            </div>
          )}
        </div>
      </div>

      {feedback && (
        <p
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
          <button
            type="button"
            disabled={isPending}
            onClick={handleReset}
            className="rounded-lg border border-border bg-background px-3.5 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          >
            {locale === "es" ? "Descartar" : "Reset"}
          </button>
        )}
        <button
          type="submit"
          disabled={isPending}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-2xs transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isPending
            ? safeT(
                "savingWorkupButton",
                locale === "es" ? "Guardando..." : "Saving..."
              )
            : safeT(
                "saveWorkupButton",
                locale === "es"
                  ? "Guardar Estudio Ortodontico"
                  : "Save Orthodontic Workup"
              )}
        </button>
      </div>
    </form>
  )
}
