/**
 * @file orthodontic-workup-form.tsx
 * @description Orthodontic diagnostic workup form covering facial & functional
 * analyses, Ricketts/McNamara cephalometrics, facial biotype/discrepancy, and VTO/APO.
 */

"use client"

import React, { useState, useTransition } from "react"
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

  const [facial, setFacial] = useState<
    Omit<DentalFacialAnalysis, "dental_record_id">
  >({
    facial_pattern: record.facial?.facial_pattern ?? "MESOFACIAL",
    facial_profile: record.facial?.facial_profile ?? "CONVEX",
    lips_at_rest: record.facial?.lips_at_rest ?? "COMPETENT",
    notes: record.facial?.notes ?? "",
  })

  const [functional, setFunctional] = useState<
    Omit<DentalFunctionalAnalysis, "dental_record_id">
  >({
    respiration: record.functional?.respiration ?? "NASAL",
    swallowing: record.functional?.swallowing ?? "NORMAL",
    lingual_activity: record.functional?.lingual_activity ?? "NORMAL",
    sucking_habit: record.functional?.sucking_habit ?? "NONE",
    notes: record.functional?.notes ?? "",
  })

  const [ricketts, setRicketts] = useState<
    Omit<DentalRickettsCephalogram, "dental_record_id">
  >({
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
    uj_maxillary_depth_actual: record.ricketts?.uj_maxillary_depth_actual ?? 90,
    incisor_lower_a_apo_norm: record.ricketts?.incisor_lower_a_apo_norm ?? "1",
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
  })

  const [mcnamara, setMcnamara] = useState<
    Omit<DentalMcNamaraAnalysis, "dental_record_id">
  >({
    vertical_a_norm: record.mcnamara?.vertical_a_norm ?? "0 mm +/- 1 mm",
    vertical_a_actual: record.mcnamara?.vertical_a_actual ?? 0,
    vertical_po_norm: record.mcnamara?.vertical_po_norm ?? "-8 to -6 / -4 to 0",
    vertical_po_actual: record.mcnamara?.vertical_po_actual ?? -2,
    maxillary_length: record.mcnamara?.maxillary_length ?? 85,
    mandibular_length: record.mcnamara?.mandibular_length ?? 112,
    height: record.mcnamara?.height ?? 52,
    skeletal_analysis: record.mcnamara?.skeletal_analysis ?? "",
  })

  const [facialType, setFacialType] = useState<
    Omit<DentalFacialType, "dental_record_id" | "total_discrepancy">
  >({
    facial_biotype: record.facialType?.facial_biotype ?? "VERT_MESOFACIAL",
    vert_indicator: record.facialType?.vert_indicator ?? 0,
    dental_discrepancy: record.facialType?.dental_discrepancy ?? 0,
    nance_free_space: record.facialType?.nance_free_space ?? 0,
    cephalometric_discrepancy:
      record.facialType?.cephalometric_discrepancy ?? 0,
  })

  const [vtoPlanning, setVtoPlanning] = useState<
    Omit<DentalVtoPlanning, "dental_record_id">
  >({
    apo_items: record.vtoPlanning?.apo_items ?? {},
    apo_total: record.vtoPlanning?.apo_total ?? 0,
    apo_net: record.vtoPlanning?.apo_net ?? 0,
    apo_hemiarch: record.vtoPlanning?.apo_hemiarch ?? 0,
    vto_facial_axis: record.vtoPlanning?.vto_facial_axis ?? "",
    vto_facial_convexity: record.vtoPlanning?.vto_facial_convexity ?? "",
    vto_incisor_lower_a_apo: record.vtoPlanning?.vto_incisor_lower_a_apo ?? "",
    vto_lower_lip_e_plane: record.vtoPlanning?.vto_lower_lip_e_plane ?? "",
  })

  const computedTotalDiscrepancy =
    Number(facialType.dental_discrepancy || 0) +
    Number(facialType.nance_free_space || 0) +
    Number(facialType.cephalometric_discrepancy || 0)

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setFeedback(null)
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

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-6 rounded-xl border border-border bg-card p-5 text-foreground shadow-2xs"
    >
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3 rounded-lg border border-border bg-background/50 p-4">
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
                onChange={(e) =>
                  setFacial({ ...facial, facial_pattern: e.target.value })
                }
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
                onChange={(e) =>
                  setFacial({ ...facial, facial_profile: e.target.value })
                }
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
                onChange={(e) =>
                  setFunctional({ ...functional, respiration: e.target.value })
                }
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
                onChange={(e) =>
                  setFunctional({ ...functional, swallowing: e.target.value })
                }
                className={FIELD_CLASS}
              />
            </label>
          </div>
        </div>

        <div className="space-y-3 rounded-lg border border-border bg-background/50 p-4">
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
                onChange={(e) =>
                  setFacialType({
                    ...facialType,
                    dental_discrepancy: Number(e.target.value),
                  })
                }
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
                onChange={(e) =>
                  setFacialType({
                    ...facialType,
                    nance_free_space: Number(e.target.value),
                  })
                }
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
                onChange={(e) =>
                  setFacialType({
                    ...facialType,
                    cephalometric_discrepancy: Number(e.target.value),
                  })
                }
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
              <span className="text-sm font-bold text-foreground tabular-nums">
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
                onChange={(e) =>
                  setVtoPlanning({
                    ...vtoPlanning,
                    vto_facial_axis: e.target.value,
                  })
                }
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
                onChange={(e) =>
                  setVtoPlanning({
                    ...vtoPlanning,
                    apo_net: Number(e.target.value),
                  })
                }
                className={FIELD_CLASS + " tabular-nums"}
              />
            </label>
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3 rounded-lg border border-border bg-background/50 p-4">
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
              <span className="text-xs font-medium text-muted-foreground">
                {safeT(
                  "rickettsFacialAxisLabel",
                  locale === "es"
                    ? `Eje Facial (${ricketts.lj_facial_axis_norm})`
                    : `Facial Axis (${ricketts.lj_facial_axis_norm})`,
                  { norm: ricketts.lj_facial_axis_norm }
                )}
              </span>
              <input
                type="number"
                step="0.1"
                value={ricketts.lj_facial_axis_actual}
                onChange={(e) =>
                  setRicketts({
                    ...ricketts,
                    lj_facial_axis_actual: Number(e.target.value),
                  })
                }
                className={FIELD_CLASS + " tabular-nums"}
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">
                {safeT(
                  "rickettsInterincisalLabel",
                  locale === "es"
                    ? `Interincisivo (${ricketts.angle_interincisal_norm})`
                    : `Interincisal (${ricketts.angle_interincisal_norm})`,
                  { norm: ricketts.angle_interincisal_norm }
                )}
              </span>
              <input
                type="number"
                step="0.1"
                value={ricketts.angle_interincisal_actual}
                onChange={(e) =>
                  setRicketts({
                    ...ricketts,
                    angle_interincisal_actual: Number(e.target.value),
                  })
                }
                className={FIELD_CLASS + " tabular-nums"}
              />
            </label>
          </div>
        </div>

        <div className="space-y-3 rounded-lg border border-border bg-background/50 p-4">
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
                onChange={(e) =>
                  setMcnamara({
                    ...mcnamara,
                    maxillary_length: Number(e.target.value),
                  })
                }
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
                onChange={(e) =>
                  setMcnamara({
                    ...mcnamara,
                    mandibular_length: Number(e.target.value),
                  })
                }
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
                onChange={(e) =>
                  setMcnamara({ ...mcnamara, height: Number(e.target.value) })
                }
                className={FIELD_CLASS + " tabular-nums"}
              />
            </label>
          </div>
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

      <div className="flex justify-end">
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
