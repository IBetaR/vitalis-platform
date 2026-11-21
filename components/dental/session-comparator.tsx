/**
 * @file session-comparator.tsx
 * @description Side-by-side and delta comparison view across immutable
 * odontogram session snapshots.
 */

"use client"

import React, { useMemo, useState } from "react"
import { diffOdontogramSessions } from "@/lib/types/dental"
import type {
  DentalCondition,
  OdontogramSessionRecord,
} from "@/lib/types/dental"
import { FdiSvgOdontogram } from "@/components/dental/fdi-svg-odontogram"

/** Props for the odontogram session comparator component. */
export interface SessionComparatorProps {
  /** Available session snapshots ordered by session number. */
  sessions: OdontogramSessionRecord[]
  /** Catalog of dental conditions for label and color resolution. */
  conditions: DentalCondition[]
  /** Active UI locale (`en` or `es`). */
  locale?: "en" | "es"
}

/**
 * Compares a baseline odontogram session against a later session snapshot.
 */
export function SessionComparator({
  sessions,
  conditions,
  locale = "en",
}: SessionComparatorProps) {
  const [baselineId, setBaselineId] = useState<string>(
    sessions[sessions.length - 1]?.id ?? ""
  )
  const [comparisonId, setComparisonId] = useState<string>(
    sessions[0]?.id ?? ""
  )

  const conditionMap = useMemo(
    () => new Map(conditions.map((c) => [c.id, c])),
    [conditions]
  )

  const baselineSession = sessions.find((s) => s.id === baselineId) ?? null
  const comparisonSession = sessions.find((s) => s.id === comparisonId) ?? null

  const deltas = useMemo(() => {
    if (!baselineSession || !comparisonSession) return []
    return diffOdontogramSessions(
      baselineSession.entries,
      comparisonSession.entries
    )
  }, [baselineSession, comparisonSession])

  if (sessions.length < 2) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
        {locale === "es"
          ? "Se requieren al menos dos sesiones de odontograma guardadas para comparar cambios."
          : "At least two saved odontogram sessions are required to compare longitudinal changes."}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-semibold text-slate-500 uppercase">
            {locale === "es" ? "Sesión Base" : "Baseline Session"}
          </label>
          <select
            value={baselineId}
            onChange={(e) => setBaselineId(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                #{s.session_number} —{" "}
                {new Date(s.recorded_at).toLocaleDateString()}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-500 uppercase">
            {locale === "es" ? "Sesión Comparada" : "Comparison Session"}
          </label>
          <select
            value={comparisonId}
            onChange={(e) => setComparisonId(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                #{s.session_number} —{" "}
                {new Date(s.recorded_at).toLocaleDateString()}
              </option>
            ))}
          </select>
        </div>
      </div>

      {baselineSession && comparisonSession && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-2">
            <h4 className="text-sm font-semibold text-slate-800">
              {locale === "es" ? "Base" : "Baseline"}: #
              {baselineSession.session_number}
            </h4>
            <FdiSvgOdontogram
              dentitionType={baselineSession.dentition_type}
              entries={baselineSession.entries}
              conditions={conditions}
              selectedTooth={null}
              selectedSurface={null}
              readOnly
            />
          </div>
          <div className="space-y-2">
            <h4 className="text-sm font-semibold text-slate-800">
              {locale === "es" ? "Comparación" : "Comparison"}: #
              {comparisonSession.session_number}
            </h4>
            <FdiSvgOdontogram
              dentitionType={comparisonSession.dentition_type}
              entries={comparisonSession.entries}
              conditions={conditions}
              selectedTooth={null}
              selectedSurface={null}
              readOnly
            />
          </div>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <h4 className="mb-3 text-sm font-semibold text-slate-800">
          {locale === "es"
            ? "Diferencias Detectadas"
            : "Detected Clinical Deltas"}{" "}
          ({deltas.length})
        </h4>
        {deltas.length === 0 ? (
          <p className="text-sm text-slate-500">
            {locale === "es"
              ? "Sin diferencias entre las sesiones seleccionadas."
              : "No differences detected between the selected sessions."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500 uppercase">
                  <th className="py-2 pr-3">FDI</th>
                  <th className="py-2 pr-3">
                    {locale === "es" ? "Superficie" : "Surface"}
                  </th>
                  <th className="py-2 pr-3">
                    {locale === "es" ? "Condición" : "Condition"}
                  </th>
                  <th className="py-2 pr-3">
                    {locale === "es" ? "Cambio" : "Change"}
                  </th>
                  <th className="py-2">
                    {locale === "es" ? "Estado" : "Status"}
                  </th>
                </tr>
              </thead>
              <tbody>
                {deltas.map((d) => {
                  const cond = conditionMap.get(d.condition_id)
                  const condLabel = cond
                    ? locale === "es"
                      ? cond.name_es
                      : cond.name_en
                    : d.condition_id
                  return (
                    <tr key={d.key} className="border-b border-slate-100">
                      <td className="py-2 pr-3 font-semibold tabular-nums">
                        {d.tooth_fdi}
                      </td>
                      <td className="py-2 pr-3">{d.surface}</td>
                      <td className="py-2 pr-3">{condLabel}</td>
                      <td className="py-2 pr-3 font-medium">{d.change_type}</td>
                      <td className="py-2 text-xs text-slate-600">
                        {d.previous_status ? `${d.previous_status} -> ` : ""}
                        {d.current_status ?? "REMOVED"}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
