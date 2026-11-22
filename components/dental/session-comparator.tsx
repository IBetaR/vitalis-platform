"use client"

/**
 * @file session-comparator.tsx
 * @description Side-by-side and delta comparison view across immutable
 * odontogram session snapshots.
 */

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

type ChangeFilter = "ALL" | "ADDED" | "UPDATED" | "REMOVED"

/** Props for the odontogram session comparator component. */
export interface SessionComparatorProps {
  /** Available session snapshots ordered by session number. */
  sessions: OdontogramSessionRecord[]
  /** Catalog of dental conditions for label and color resolution. */
  conditions: DentalCondition[]
  /** Active UI locale (`en` or `es`). */
  locale?: "en" | "es"
}

function getSessionSubtitle(session: OdontogramSessionRecord): string {
  const rec = session as OdontogramSessionRecord & {
    diagnosis_summary?: string | null
    session_notes?: string | null
  }
  return (
    rec.diagnosis_summary ||
    rec.session_notes ||
    `${session.entries.length} findings`
  )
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
  const [changeFilter, setChangeFilter] = useState<ChangeFilter>("ALL")
  const [toothFilter, setToothFilter] = useState<string>("")
  const [highlightedTooth, setHighlightedTooth] = useState<number | null>(null)
  const [blinkActive, setBlinkActive] = useState<boolean>(false)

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

  const triggerDeltaBlink = (toothFdi: number | null = null) => {
    setHighlightedTooth(toothFdi)
    setBlinkActive(false)
    window.requestAnimationFrame(() => {
      setBlinkActive(true)
    })
  }

  useEffect(() => {
    if (!blinkActive) return
    const timer = window.setTimeout(() => {
      setBlinkActive(false)
    }, 1600)
    return () => window.clearTimeout(timer)
  }, [blinkActive])

  useEffect(() => {
    if (!baselineId || !comparisonId) return
    setHighlightedTooth(null)
    setBlinkActive(true)
    const timer = window.setTimeout(() => {
      setBlinkActive(false)
    }, 1200)
    return () => window.clearTimeout(timer)
  }, [baselineId, comparisonId])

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

  const filteredDeltas = useMemo(() => {
    const trimmedTooth = toothFilter.trim()
    return deltas.filter((d) => {
      if (changeFilter !== "ALL" && d.change_type !== changeFilter) {
        return false
      }
      if (trimmedTooth && !String(d.tooth_fdi).includes(trimmedTooth)) {
        return false
      }
      return true
    })
  }, [deltas, changeFilter, toothFilter])

  const deltaSummaryCounts = useMemo(() => {
    let added = 0
    let updated = 0
    let removed = 0
    for (const d of deltas) {
      if (d.change_type === "ADDED") added += 1
      else if (d.change_type === "REMOVED") removed += 1
      else updated += 1
    }
    return { added, updated, removed }
  }, [deltas])

  const handleSwapSessions = () => {
    if (!baselineId || !comparisonId) return
    setBaselineId(comparisonId)
    setComparisonId(baselineId)
  }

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
      {/* Session Selector Bar with Distinct Version Colors */}
      <div className="rounded-xl border border-border bg-card p-4 shadow-2xs">
        <div className="grid items-end gap-4 sm:grid-cols-[1fr_auto_1fr]">
          <div className="rounded-lg border border-indigo-500/35 bg-indigo-500/5 p-3">
            <label className="flex items-center justify-between text-xs font-semibold tracking-wider text-indigo-700 uppercase dark:text-indigo-300">
              <span>{baselineSessionLabel}</span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 px-2 py-0.5 text-[10px] font-bold">
                <span className="h-2 w-2 rounded-full bg-indigo-500" />
                V1
              </span>
            </label>
            <select
              value={baselineId}
              onChange={(e) => setBaselineId(e.target.value)}
              className={SELECT_CLASS + " border-indigo-500/30"}
            >
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  #{s.session_number} -{" "}
                  {new Date(s.recorded_at).toLocaleDateString()}
                </option>
              ))}
            </select>
            {baselineSession && (
              <p className="mt-1.5 truncate text-xs text-muted-foreground">
                {getSessionSubtitle(baselineSession)}
              </p>
            )}
          </div>

          <div className="flex justify-center pb-1">
            <button
              type="button"
              onClick={handleSwapSessions}
              title={
                locale === "es" ? "Intercambiar sesiones" : "Swap sessions"
              }
              aria-label={
                locale === "es" ? "Intercambiar sesiones" : "Swap sessions"
              }
              className="rounded-lg border border-border bg-muted/70 px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              ⇄
            </button>
          </div>

          <div className="rounded-lg border border-teal-500/35 bg-teal-500/5 p-3">
            <label className="flex items-center justify-between text-xs font-semibold tracking-wider text-teal-700 uppercase dark:text-teal-300">
              <span>{comparisonSessionLabel}</span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-500/15 px-2 py-0.5 text-[10px] font-bold">
                <span className="h-2 w-2 rounded-full bg-teal-500" />
                V2
              </span>
            </label>
            <select
              value={comparisonId}
              onChange={(e) => setComparisonId(e.target.value)}
              className={SELECT_CLASS + " border-teal-500/30"}
            >
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  #{s.session_number} -{" "}
                  {new Date(s.recorded_at).toLocaleDateString()}
                </option>
              ))}
            </select>
            {comparisonSession && (
              <p className="mt-1.5 truncate text-xs text-muted-foreground">
                {getSessionSubtitle(comparisonSession)}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Side-by-Side Color-Coded Odontograms */}
      {baselineSession && comparisonSession && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-2 rounded-xl border border-indigo-500/30 bg-card/70 p-3 shadow-2xs">
            <div className="flex items-center justify-between gap-2 px-1">
              <h4 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <span className="h-2.5 w-2.5 rounded-full bg-indigo-500" />
                {baselineShortLabel}: #{baselineSession.session_number}
              </h4>
              <span className="text-xs text-muted-foreground tabular-nums">
                {new Date(baselineSession.recorded_at).toLocaleDateString()} ·{" "}
                {baselineSession.entries.length}
              </span>
            </div>
            <FdiSvgOdontogram
              dentitionType={baselineSession.dentition_type}
              entries={baselineSession.entries}
              conditions={conditions}
              selectedTooth={highlightedTooth}
              selectedSurface={null}
              locale={locale}
              readOnly
            />
          </div>

          <div className="space-y-2 rounded-xl border border-teal-500/30 bg-card/70 p-3 shadow-2xs">
            <div className="flex items-center justify-between gap-2 px-1">
              <h4 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <span className="h-2.5 w-2.5 rounded-full bg-teal-500" />
                {comparisonShortLabel}: #{comparisonSession.session_number}
              </h4>
              <span className="text-xs text-muted-foreground tabular-nums">
                {new Date(comparisonSession.recorded_at).toLocaleDateString()} ·{" "}
                {comparisonSession.entries.length}
              </span>
            </div>
            <FdiSvgOdontogram
              dentitionType={comparisonSession.dentition_type}
              entries={comparisonSession.entries}
              conditions={conditions}
              selectedTooth={highlightedTooth}
              selectedSurface={null}
              locale={locale}
              readOnly
            />
          </div>
        </div>
      )}

      {/* Detected Clinical Deltas with Blink Highlight & Filters */}
      <div className="rounded-xl border border-border bg-card p-4 shadow-2xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-sm font-semibold text-foreground">
              {detectedDeltasLabel}{" "}
              <span className="text-muted-foreground tabular-nums">
                ({filteredDeltas.length}/{deltas.length})
              </span>
            </h4>
            {deltas.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-medium text-emerald-700 tabular-nums dark:text-emerald-300">
                  +{deltaSummaryCounts.added}
                </span>
                <span className="rounded-md bg-amber-500/15 px-2 py-0.5 font-medium text-amber-700 tabular-nums dark:text-amber-300">
                  ~{deltaSummaryCounts.updated}
                </span>
                <span className="rounded-md bg-rose-500/15 px-2 py-0.5 font-medium text-rose-700 tabular-nums dark:text-rose-300">
                  -{deltaSummaryCounts.removed}
                </span>
              </div>
            )}
          </div>

          {deltas.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-border bg-muted/50 p-0.5 text-xs">
                {(["ALL", "ADDED", "UPDATED", "REMOVED"] as const).map(
                  (filterKey) => (
                    <button
                      key={filterKey}
                      type="button"
                      onClick={() => setChangeFilter(filterKey)}
                      className={`rounded-md px-2 py-1 font-medium transition-colors ${
                        changeFilter === filterKey
                          ? "bg-background text-foreground shadow-2xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {filterKey}
                    </button>
                  )
                )}
              </div>

              <input
                type="text"
                inputMode="numeric"
                value={toothFilter}
                onChange={(e) => setToothFilter(e.target.value)}
                placeholder="FDI..."
                aria-label="Filter by FDI tooth"
                className="w-20 rounded-md border border-input bg-background px-2 py-1 text-xs text-foreground tabular-nums focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              />

              <button
                type="button"
                onClick={() => triggerDeltaBlink(highlightedTooth)}
                className="rounded-md border border-border bg-muted/60 px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                {locale === "es" ? "Resaltar cambios" : "Pulse diffs"}
              </button>
            </div>
          )}
        </div>

        {filteredDeltas.length === 0 ? (
          <p className="text-sm text-muted-foreground">{noDeltasText}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  <th className="py-2 pr-3 pl-3">FDI</th>
                  <th className="py-2 pr-3">{surfaceHeader}</th>
                  <th className="py-2 pr-3">{conditionHeader}</th>
                  <th className="py-2 pr-3">{changeHeader}</th>
                  <th className="py-2">{statusHeader}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {filteredDeltas.map((d) => {
                  const cond = conditionMap.get(d.condition_id)
                  const condLabel = cond
                    ? locale === "es"
                      ? cond.name_es
                      : cond.name_en
                    : d.condition_id
                  const isRowHighlighted = highlightedTooth === d.tooth_fdi
                  const shouldBlink =
                    blinkActive &&
                    (highlightedTooth === null || isRowHighlighted)

                  const rowBorderClass =
                    d.change_type === "ADDED"
                      ? "border-l-4 border-l-emerald-500"
                      : d.change_type === "REMOVED"
                        ? "border-l-4 border-l-rose-500"
                        : "border-l-4 border-l-amber-500"

                  const badgeStyle =
                    d.change_type === "ADDED"
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                      : d.change_type === "REMOVED"
                        ? "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30"
                        : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"

                  const rowHighlightClass = shouldBlink
                    ? d.change_type === "ADDED"
                      ? "animate-pulse bg-emerald-500/15"
                      : d.change_type === "REMOVED"
                        ? "animate-pulse bg-rose-500/15"
                        : "animate-pulse bg-amber-500/15"
                    : isRowHighlighted
                      ? "bg-muted/70 ring-1 ring-inset ring-primary/40"
                      : "hover:bg-muted/40"

                  return (
                    <tr
                      key={d.key}
                      onClick={() =>
                        triggerDeltaBlink(
                          highlightedTooth === d.tooth_fdi ? null : d.tooth_fdi
                        )
                      }
                      className={`cursor-pointer transition-colors ${rowBorderClass} ${rowHighlightClass}`}
                    >
                      <td className="py-2 pr-3 pl-3 font-semibold text-foreground tabular-nums">
                        <span className="inline-flex items-center gap-1.5">
                          {cond?.color_hex && (
                            <span
                              className="h-2 w-2 rounded-full ring-1 ring-black/15 dark:ring-white/20"
                              style={{ backgroundColor: cond.color_hex }}
                            />
                          )}
                          {d.tooth_fdi}
                        </span>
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
