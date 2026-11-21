/**
 * @file orthodontic-workup-form.tsx
 * @description Orthodontic diagnostic workup form covering facial & functional
 * analyses, Ricketts/McNamara cephalometrics, facial biotype/discrepancy, and VTO/APO.
 */

"use client"

import React, { useState, useTransition } from "react"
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
  const [isPending, startTransition] = useTransition()
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err"
    msg: string
  } | null>(null)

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
    lj_facial_axis_norm: record.ricketts?.lj_facial_axis_norm ?? "90° ± 3.0°",
    lj_facial_axis_actual: record.ricketts?.lj_facial_axis_actual ?? 90,
    lj_facial_profile_norm:
      record.ricketts?.lj_facial_profile_norm ?? "87° ± 3.0°",
    lj_facial_profile_actual: record.ricketts?.lj_facial_profile_actual ?? 87,
    lj_mandibular_plane_norm:
      record.ricketts?.lj_mandibular_plane_norm ?? "26° ± 4.0°",
    lj_mandibular_plane_actual:
      record.ricketts?.lj_mandibular_plane_actual ?? 26,
    lj_inferior_face_height_norm:
      record.ricketts?.lj_inferior_face_height_norm ?? "47° ± 4.0°",
    lj_inferior_face_height_actual:
      record.ricketts?.lj_inferior_face_height_actual ?? 47,
    lj_mandibular_arc_norm:
      record.ricketts?.lj_mandibular_arc_norm ?? "26° ± 4.0°",
    lj_mandibular_arc_actual: record.ricketts?.lj_mandibular_arc_actual ?? 26,
    uj_facial_convexity_norm:
      record.ricketts?.uj_facial_convexity_norm ?? "+2 mm",
    uj_facial_convexity_actual:
      record.ricketts?.uj_facial_convexity_actual ?? 2,
    uj_maxillary_depth_norm:
      record.ricketts?.uj_maxillary_depth_norm ?? "90° ± 3.0°",
    uj_maxillary_depth_actual: record.ricketts?.uj_maxillary_depth_actual ?? 90,
    incisor_lower_a_apo_norm: record.ricketts?.incisor_lower_a_apo_norm ?? "1°",
    incisor_lower_a_apo_actual:
      record.ricketts?.incisor_lower_a_apo_actual ?? 1,
    incisor_lower_inclination_norm:
      record.ricketts?.incisor_lower_inclination_norm ?? "22° ± 4.0°",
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
      record.ricketts?.angle_interincisal_norm ?? "130° ± 10°",
    angle_interincisal_actual:
      record.ricketts?.angle_interincisal_actual ?? 130,
    lower_lip_protection_norm:
      record.ricketts?.lower_lip_protection_norm ?? "-2 ± 2 mm",
    lower_lip_protection_actual:
      record.ricketts?.lower_lip_protection_actual ?? -2,
  })

  const [mcnamara, setMcnamara] = useState<
    Omit<DentalMcNamaraAnalysis, "dental_record_id">
  >({
    vertical_a_norm: record.mcnamara?.vertical_a_norm ?? "0 mm ± 1 mm",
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
        setFeedback({ type: "err", msg: res.error ?? "Save failed" })
      } else {
        setFeedback({
          type: "ok",
          msg:
            locale === "es"
              ? "Estudio ortodóntico guardado."
              : "Orthodontic workup saved.",
        })
        onSaved?.()
      }
    })
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-6 rounded-xl border border-slate-200 bg-white p-5"
    >
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3 rounded-lg border border-slate-200 p-4">
          <h4 className="text-sm font-semibold text-slate-900">
            {locale === "es"
              ? "Análisis Facial y Funcional"
              : "Facial & Functional Analysis"}
          </h4>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <label className="space-y-1">
              <span className="text-xs text-slate-600">Facial Pattern</span>
              <input
                type="text"
                value={facial.facial_pattern ?? ""}
                onChange={(e) =>
                  setFacial({ ...facial, facial_pattern: e.target.value })
                }
                className="w-full rounded border border-slate-300 px-2.5 py-1.5"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-600">Facial Profile</span>
              <input
                type="text"
                value={facial.facial_profile ?? ""}
                onChange={(e) =>
                  setFacial({ ...facial, facial_profile: e.target.value })
                }
                className="w-full rounded border border-slate-300 px-2.5 py-1.5"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-600">Respiration</span>
              <input
                type="text"
                value={functional.respiration ?? ""}
                onChange={(e) =>
                  setFunctional({ ...functional, respiration: e.target.value })
                }
                className="w-full rounded border border-slate-300 px-2.5 py-1.5"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-600">Swallowing</span>
              <input
                type="text"
                value={functional.swallowing ?? ""}
                onChange={(e) =>
                  setFunctional({ ...functional, swallowing: e.target.value })
                }
                className="w-full rounded border border-slate-300 px-2.5 py-1.5"
              />
            </label>
          </div>
        </div>

        <div className="space-y-3 rounded-lg border border-slate-200 p-4">
          <h4 className="text-sm font-semibold text-slate-900">
            {locale === "es"
              ? "Discrepancia y VTO / APO"
              : "Discrepancy & VTO / APO"}
          </h4>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <label className="space-y-1">
              <span className="text-xs text-slate-600">Dental Discrepancy</span>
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
                className="w-full rounded border border-slate-300 px-2.5 py-1.5 tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-600">Nance Free Space</span>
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
                className="w-full rounded border border-slate-300 px-2.5 py-1.5 tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-600">Ceph Discrepancy</span>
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
                className="w-full rounded border border-slate-300 px-2.5 py-1.5 tabular-nums"
              />
            </label>
            <div className="flex flex-col justify-end rounded bg-slate-50 px-3 py-1.5">
              <span className="text-[11px] text-slate-500">
                Total Discrepancy
              </span>
              <span className="text-sm font-bold text-slate-900 tabular-nums">
                {computedTotalDiscrepancy.toFixed(2)} mm
              </span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <label className="space-y-1">
              <span className="text-xs text-slate-600">VTO Facial Axis</span>
              <input
                type="text"
                value={vtoPlanning.vto_facial_axis ?? ""}
                onChange={(e) =>
                  setVtoPlanning({
                    ...vtoPlanning,
                    vto_facial_axis: e.target.value,
                  })
                }
                className="w-full rounded border border-slate-300 px-2.5 py-1.5"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-600">APO Net (mm)</span>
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
                className="w-full rounded border border-slate-300 px-2.5 py-1.5 tabular-nums"
              />
            </label>
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3 rounded-lg border border-slate-200 p-4">
          <h4 className="text-sm font-semibold text-slate-900">
            Ricketts Cephalogram (Actuals)
          </h4>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <label className="space-y-1">
              <span className="text-xs text-slate-600">
                Facial Axis ({ricketts.lj_facial_axis_norm})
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
                className="w-full rounded border border-slate-300 px-2.5 py-1.5 tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-600">
                Interincisal ({ricketts.angle_interincisal_norm})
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
                className="w-full rounded border border-slate-300 px-2.5 py-1.5 tabular-nums"
              />
            </label>
          </div>
        </div>

        <div className="space-y-3 rounded-lg border border-slate-200 p-4">
          <h4 className="text-sm font-semibold text-slate-900">
            McNamara Skeletal Analysis
          </h4>
          <div className="grid grid-cols-3 gap-3 text-sm">
            <label className="space-y-1">
              <span className="text-xs text-slate-600">Maxillary (mm)</span>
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
                className="w-full rounded border border-slate-300 px-2.5 py-1.5 tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-600">Mandibular (mm)</span>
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
                className="w-full rounded border border-slate-300 px-2.5 py-1.5 tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-600">Height (mm)</span>
              <input
                type="number"
                step="0.1"
                value={mcnamara.height}
                onChange={(e) =>
                  setMcnamara({ ...mcnamara, height: Number(e.target.value) })
                }
                className="w-full rounded border border-slate-300 px-2.5 py-1.5 tabular-nums"
              />
            </label>
          </div>
        </div>
      </div>

      {feedback && (
        <p
          className={`text-sm font-medium ${
            feedback.type === "ok" ? "text-emerald-700" : "text-rose-600"
          }`}
        >
          {feedback.msg}
        </p>
      )}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={isPending}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {isPending
            ? locale === "es"
              ? "Guardando..."
              : "Saving..."
            : locale === "es"
              ? "Guardar Estudio Ortodóntico"
              : "Save Orthodontic Workup"}
        </button>
      </div>
    </form>
  )
}
