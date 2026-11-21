/**
 * @file session-comparator.tsx
 * @description Side-by-side and delta comparison view across immutable
 * odontogram session snapshots.
 */

"use client"

import React, { useEffect, useMemo, useState } from "react"
import { useTranslations } from "next-intl"
import { diffOdontogramSessions } from "@/lib/types/dental"
import type {
  DentalCondition,
  OdontogramSessionRecord,
} from "@/lib/types/dental"
import { FdiSvgOdontogram } from "@/components/dental/fdi-svg-odontogram"

const SELECT_CLASS =
  "mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"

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
  const tDental = useTranslations("DentalSuite")

  const safeT = (key: string, fallback: string) => {
    try {
      const msg = tDental(key as never)
      return typeof msg === "string" && msg.length > 0 ? msg : fallback
    } catch {
      return fallback
    }
  }

  const [baselineId, setBaselineId] = useState<string>(
    sessions[sessions.length - 1]?.id ?? ""
  )
  const [comparisonId, setComparisonId] = useState<string>(
    sessions[0]?.id ?? ""
  )

  useEffect(() => {
    if (sessions.length === 0) return
    setBaselineId((prev) =>
      sessions.some((s) => s.id === prev)
        ? prev
        : (sessions[sessions.length - 1]?.id ?? "")
    )
    setComparisonId((prev) =>
      sessions.some((s) => s.id === prev) ? prev : (sessions[0]?.id ?? "")
    )
  }, [sessions])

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

  const minSessionsText = safeT(
    "comparatorMinSessions",
    locale === "es"
      ? "Se requieren al menos dos sesiones de odontograma guardadas para comparar cambios."
      : "At least two saved odontogram sessions are required to compare longitudinal changes."
  )
  const baselineSessionLabel = safeT(
    "baselineSession",
    locale === "es" ? "Sesion Base" : "Baseline Session"
  )
  const comparisonSessionLabel = safeT(
    "comparisonSession",
    locale === "es" ? "Sesion Comparada" : "Comparison Session"
  )
  const baselineShortLabel = safeT(
    "baselineShort",
    locale === "es" ? "Base" : "Baseline"
  )
  const comparisonShortLabel = safeT(
    "comparisonShort",
    locale === "es" ? "Comparacion" : "Comparison"
  )
  const detectedDeltasLabel = safeT(
    "detectedDeltas",
    locale === "es" ? "Diferencias Detectadas" : "Detected Clinical Deltas"
  )
  const noDeltasText = safeT(
    "noDeltasDetected",
    locale === "es"
      ? "Sin diferencias entre las sesiones seleccionadas."
      : "No differences detected between the selected sessions."
  )
  const surfaceHeader = safeT(
    "surface",
    locale === "es" ? "Superficie" : "Surface"
  )
  const conditionHeader = safeT(
    "condition",
    locale === "es" ? "Condicion" : "Condition"
  )
  const changeHeader = safeT(
    "deltaChange",
    locale === "es" ? "Cambio" : "Change"
  )
  const statusHeader = safeT("status", locale === "es" ? "Estado" : "Status")
  const removedLabel = safeT(
    "deltaRemoved",
    locale === "es" ? "ELIMINADO" : "REMOVED"
  )

  if (sessions.length < 2) {
    return (
      <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
        {minSessionsText}
      </div>
    )
  }

  return (
    <div className="space-y-6 text-foreground">
      <div className="grid gap-4 rounded-xl border border-border bg-card p-4 shadow-2xs sm:grid-cols-2">
        <div>
          <label className="block text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            {baselineSessionLabel}
          </label>
          <select
            value={baselineId}
            onChange={(e) => setBaselineId(e.target.value)}
            className={SELECT_CLASS}
          >
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                #{s.session_number} -{" "}
                {new Date(s.recorded_at).toLocaleDateString()}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            {comparisonSessionLabel}
          </label>
          <select
            value={comparisonId}
            onChange={(e) => setComparisonId(e.target.value)}
            className={SELECT_CLASS}
          >
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                #{s.session_number} -{" "}
                {new Date(s.recorded_at).toLocaleDateString()}
              </option>
            ))}
          </select>
        </div>
      </div>

      {baselineSession && comparisonSession && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-2">
            <h4 className="text-sm font-semibold text-foreground">
              {baselineShortLabel}: #{baselineSession.session_number}
            </h4>
            <FdiSvgOdontogram
              dentitionType={baselineSession.dentition_type}
              entries={baselineSession.entries}
              conditions={conditions}
              selectedTooth={null}
              selectedSurface={null}
              locale={locale}
              readOnly
            />
          </div>
          <div className="space-y-2">
            <h4 className="text-sm font-semibold text-foreground">
              {comparisonShortLabel}: #{comparisonSession.session_number}
            </h4>
            <FdiSvgOdontogram
              dentitionType={comparisonSession.dentition_type}
              entries={comparisonSession.entries}
              conditions={conditions}
              selectedTooth={null}
              selectedSurface={null}
              locale={locale}
              readOnly
            />
          </div>
        </div>
      )}

      <div className="rounded-xl border border-border bg-card p-4 shadow-2xs">
        <h4 className="mb-3 text-sm font-semibold text-foreground">
          {detectedDeltasLabel}{" "}
          <span className="text-muted-foreground tabular-nums">
            ({deltas.length})
          </span>
        </h4>
        {deltas.length === 0 ? (
          <p className="text-sm text-muted-foreground">{noDeltasText}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  <th className="py-2 pr-3">FDI</th>
                  <th className="py-2 pr-3">{surfaceHeader}</th>
                  <th className="py-2 pr-3">{conditionHeader}</th>
                  <th className="py-2 pr-3">{changeHeader}</th>
                  <th className="py-2">{statusHeader}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {deltas.map((d) => {
                  const cond = conditionMap.get(d.condition_id)
                  const condLabel = cond
                    ? locale === "es"
                      ? cond.name_es
                      : cond.name_en
                    : d.condition_id
                  const badgeStyle =
                    d.change_type === "ADDED"
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                      : d.change_type === "REMOVED"
                        ? "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30"
                        : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"

                  return (
                    <tr
                      key={d.key}
                      className="transition-colors hover:bg-muted/40"
                    >
                      <td className="py-2 pr-3 font-semibold text-foreground tabular-nums">
                        {d.tooth_fdi}
                      </td>
                      <td className="py-2 pr-3 text-muted-foreground">
                        {d.surface}
                      </td>
                      <td className="py-2 pr-3 text-foreground">{condLabel}</td>
                      <td className="py-2 pr-3">
                        <span
                          className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-semibold ${badgeStyle}`}
                        >
                          {d.change_type}
                        </span>
                      </td>
                      <td className="py-2 text-xs text-muted-foreground">
                        {d.previous_status ? `${d.previous_status} -> ` : ""}
                        {d.current_status ?? removedLabel}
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
