"use client"

/**
 * @file session-comparator.tsx
 * @description Side-by-side and delta comparison view across immutable
 * odontogram session snapshots using shadcn/ui Select, Card, Badge, Input,
 * Button, and Table primitives with full i18n coverage.
 */

import React, { useEffect, useMemo, useState } from "react"
import { useTranslations } from "next-intl"
import { ArrowLeftRight, RotateCcw, Sparkles } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { resolveDentalConditionColor } from "@/lib/dental/odontogram-palette"
import { diffOdontogramSessions } from "@/lib/types/dental"
import type {
  DentalCondition,
  OdontogramSessionRecord,
} from "@/lib/types/dental"
import { FdiSvgOdontogram } from "@/components/dental/fdi-svg-odontogram"

type ChangeFilter = "ALL" | "ADDED" | "UPDATED" | "REMOVED"

export interface SessionComparatorProps {
  sessions: OdontogramSessionRecord[]
  conditions: DentalCondition[]
  locale?: "en" | "es"
}

export function SessionComparator({
  sessions,
  conditions,
  locale = "en",
}: SessionComparatorProps) {
  const tDental = useTranslations("DentalSuite")

  const safeT = (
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
  }

  const formatSessionDate = (isoDate: string) => {
    const parsed = new Date(isoDate)
    if (Number.isNaN(parsed.getTime())) return isoDate
    return parsed.toLocaleDateString(locale === "es" ? "es-AR" : "en-US")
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
  const [blinkToken, setBlinkToken] = useState<number>(0)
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

  useEffect(() => {
    if (blinkToken === 0) return
    setBlinkActive(true)
    const timer = window.setTimeout(() => {
      setBlinkActive(false)
    }, 1500)
    return () => window.clearTimeout(timer)
  }, [blinkToken])

  useEffect(() => {
    if (!baselineId || !comparisonId) return
    setHighlightedTooth(null)
    setBlinkToken((t) => t + 1)
  }, [baselineId, comparisonId])

  const triggerDeltaBlink = (toothFdi: number | null = null) => {
    setHighlightedTooth(toothFdi)
    setBlinkToken((t) => t + 1)
  }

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

  const handleClearFilters = () => {
    setChangeFilter("ALL")
    setToothFilter("")
  }

  const getSessionSubtitle = (session: OdontogramSessionRecord): string => {
    const rec = session as OdontogramSessionRecord & {
      diagnosis_summary?: string | null
      session_notes?: string | null
    }
    return (
      rec.diagnosis_summary ||
      rec.session_notes ||
      safeT(
        "findingsCount",
        locale === "es"
          ? `${session.entries.length} hallazgos`
          : `${session.entries.length} findings`,
        { count: session.entries.length }
      )
    )
  }

  const minSessionsText = safeT(
    "comparatorMinSessions",
    locale === "es"
      ? "Se requieren al menos dos sesiones de odontograma guardadas para comparar cambios."
      : "At least two saved odontogram sessions are required to compare longitudinal changes."
  )
  const baselineSessionLabel = safeT(
    "baselineSession",
    locale === "es" ? "Sesión Base" : "Baseline Session"
  )
  const comparisonSessionLabel = safeT(
    "comparisonSession",
    locale === "es" ? "Sesión Comparada" : "Comparison Session"
  )
  const baselineShortLabel = safeT(
    "baselineShort",
    locale === "es" ? "Base" : "Baseline"
  )
  const comparisonShortLabel = safeT(
    "comparisonShort",
    locale === "es" ? "Comparación" : "Comparison"
  )
  const swapSessionsLabel = safeT(
    "swapSessions",
    locale === "es" ? "Intercambiar sesiones" : "Swap sessions"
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
  const noMatchingFilterText = safeT(
    "noMatchingDeltas",
    locale === "es"
      ? "No hay diferencias que coincidan con el filtro actual."
      : "No deltas match the current filter."
  )
  const clearFiltersLabel = safeT(
    "clearFilters",
    locale === "es" ? "Limpiar filtros" : "Clear filters"
  )
  const surfaceHeader = safeT(
    "surface",
    locale === "es" ? "Superficie" : "Surface"
  )
  const conditionHeader = safeT(
    "condition",
    locale === "es" ? "Condición" : "Condition"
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
  const pulseDiffsLabel = safeT(
    "pulseDiffs",
    locale === "es" ? "Resaltar cambios" : "Pulse diffs"
  )
  const filterFdiPlaceholder = safeT(
    "filterFdiPlaceholder",
    locale === "es" ? "FDI..." : "FDI..."
  )
  const filterFdiAria = safeT(
    "filterFdiAria",
    locale === "es" ? "Filtrar por diente FDI" : "Filter by FDI tooth"
  )

  const getChangeFilterLabel = (key: ChangeFilter): string => {
    const fallbacks: Record<ChangeFilter, string> =
      locale === "es"
        ? {
            ALL: "Todos",
            ADDED: "Agregados",
            UPDATED: "Actualizados",
            REMOVED: "Eliminados",
          }
        : {
            ALL: "All",
            ADDED: "Added",
            UPDATED: "Updated",
            REMOVED: "Removed",
          }
    return safeT(`deltaFilters.${key}`, fallbacks[key])
  }

  const getChangeBadgeLabel = (changeType: string): string => {
    const fallbacks: Record<string, string> =
      locale === "es"
        ? {
            ADDED: "AGREGADO",
            UPDATED: "ACTUALIZADO",
            REMOVED: "ELIMINADO",
          }
        : {
            ADDED: "ADDED",
            UPDATED: "UPDATED",
            REMOVED: "REMOVED",
          }
    return safeT(
      `deltaTypes.${changeType}`,
      fallbacks[changeType] ?? changeType
    )
  }

  if (sessions.length < 2) {
    return (
      <Card className="border-border bg-card shadow-2xs">
        <CardContent className="p-6 text-sm text-muted-foreground">
          {minSessionsText}
        </CardContent>
      </Card>
    )
  }

  const hasActiveFilter = changeFilter !== "ALL" || toothFilter.trim() !== ""

  return (
    <div className="space-y-6 text-foreground">
      {/* Session Selector Bar */}
      <Card className="border-border bg-card shadow-2xs">
        <CardContent className="p-4">
          <div className="grid items-end gap-4 sm:grid-cols-[1fr_auto_1fr]">
            <div className="space-y-1.5 rounded-lg border border-indigo-500/35 bg-indigo-500/5 p-3">
              <div className="flex items-center justify-between text-xs font-semibold tracking-wider text-indigo-700 uppercase dark:text-indigo-300">
                <span>{baselineSessionLabel}</span>
                <Badge
                  variant="secondary"
                  className="gap-1.5 bg-indigo-500/15 text-[10px] font-bold text-indigo-700 dark:text-indigo-300"
                >
                  <span className="h-2 w-2 rounded-full bg-indigo-500" />
                  V1
                </Badge>
              </div>
              <Select value={baselineId} onValueChange={setBaselineId}>
                <SelectTrigger className="h-9 w-full border-indigo-500/30 bg-background text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  <SelectGroup>
                    {sessions.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        #{s.session_number} - {formatSessionDate(s.recorded_at)}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              {baselineSession && (
                <p className="truncate text-xs text-muted-foreground">
                  {getSessionSubtitle(baselineSession)}
                </p>
              )}
            </div>

            <div className="flex justify-center pb-1">
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={handleSwapSessions}
                title={swapSessionsLabel}
                aria-label={swapSessionsLabel}
                className="h-9 w-9 rounded-lg"
              >
                <ArrowLeftRight className="h-4 w-4" aria-hidden />
              </Button>
            </div>

            <div className="space-y-1.5 rounded-lg border border-teal-500/35 bg-teal-500/5 p-3">
              <div className="flex items-center justify-between text-xs font-semibold tracking-wider text-teal-700 uppercase dark:text-teal-300">
                <span>{comparisonSessionLabel}</span>
                <Badge
                  variant="secondary"
                  className="gap-1.5 bg-teal-500/15 text-[10px] font-bold text-teal-700 dark:text-teal-300"
                >
                  <span className="h-2 w-2 rounded-full bg-teal-500" />
                  V2
                </Badge>
              </div>
              <Select value={comparisonId} onValueChange={setComparisonId}>
                <SelectTrigger className="h-9 w-full border-teal-500/30 bg-background text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  <SelectGroup>
                    {sessions.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        #{s.session_number} - {formatSessionDate(s.recorded_at)}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              {comparisonSession && (
                <p className="truncate text-xs text-muted-foreground">
                  {getSessionSubtitle(comparisonSession)}
                </p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Side-by-Side Odontograms */}
      {baselineSession && comparisonSession && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-2 rounded-xl border border-indigo-500/30 bg-card/70 p-3 shadow-2xs">
            <div className="flex items-center justify-between gap-2 px-1">
              <h4 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <span className="h-2.5 w-2.5 rounded-full bg-indigo-500" />
                {baselineShortLabel}: #{baselineSession.session_number}
              </h4>
              <span className="text-xs text-muted-foreground tabular-nums">
                {formatSessionDate(baselineSession.recorded_at)} ·{" "}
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
                {formatSessionDate(comparisonSession.recorded_at)} ·{" "}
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

      {/* Detected Clinical Deltas */}
      <Card className="border-border bg-card shadow-2xs">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="text-sm font-semibold text-foreground">
              {detectedDeltasLabel}{" "}
              <span className="text-muted-foreground tabular-nums">
                ({filteredDeltas.length}/{deltas.length})
              </span>
            </CardTitle>
            {deltas.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <Badge
                  variant="secondary"
                  className="bg-emerald-500/15 font-medium text-emerald-700 tabular-nums dark:text-emerald-300"
                >
                  +{deltaSummaryCounts.added}
                </Badge>
                <Badge
                  variant="secondary"
                  className="bg-amber-500/15 font-medium text-amber-700 tabular-nums dark:text-amber-300"
                >
                  ~{deltaSummaryCounts.updated}
                </Badge>
                <Badge
                  variant="secondary"
                  className="bg-rose-500/15 font-medium text-rose-700 tabular-nums dark:text-rose-300"
                >
                  -{deltaSummaryCounts.removed}
                </Badge>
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
                      {getChangeFilterLabel(filterKey)}
                    </button>
                  )
                )}
              </div>

              <Input
                type="text"
                inputMode="numeric"
                value={toothFilter}
                onChange={(e) => setToothFilter(e.target.value)}
                placeholder={filterFdiPlaceholder}
                aria-label={filterFdiAria}
                className="h-7 w-20 rounded-md bg-background px-2 text-xs tabular-nums"
              />

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => triggerDeltaBlink(highlightedTooth)}
                className="h-7 gap-1 rounded-md px-2.5 text-xs font-medium"
              >
                <Sparkles className="h-3 w-3" aria-hidden />
                {pulseDiffsLabel}
              </Button>
            </div>
          )}
        </CardHeader>

        <CardContent>
          {filteredDeltas.length === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
              <span>
                {hasActiveFilter ? noMatchingFilterText : noDeltasText}
              </span>
              {hasActiveFilter && deltas.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleClearFilters}
                  className="h-7 gap-1 text-xs"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden />
                  {clearFiltersLabel}
                </Button>
              )}
            </div>
          ) : (
            <div className="overflow-hidden rounded-lg border">
              <Table className="text-sm">
                <TableHeader className="bg-muted/50">
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="py-2 pr-3 pl-3 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                      FDI
                    </TableHead>
                    <TableHead className="py-2 pr-3 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                      {surfaceHeader}
                    </TableHead>
                    <TableHead className="py-2 pr-3 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                      {conditionHeader}
                    </TableHead>
                    <TableHead className="py-2 pr-3 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                      {changeHeader}
                    </TableHead>
                    <TableHead className="py-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                      {statusHeader}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-border/60">
                  {filteredDeltas.map((d) => {
                    const cond = conditionMap.get(d.condition_id)
                    const resolvedColor = cond
                      ? resolveDentalConditionColor(cond)
                      : null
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

                    const handleRowToggle = () => {
                      triggerDeltaBlink(
                        highlightedTooth === d.tooth_fdi ? null : d.tooth_fdi
                      )
                    }

                    return (
                      <TableRow
                        key={`${d.key}-${d.tooth_fdi}-${d.surface}-${d.change_type}`}
                        tabIndex={0}
                        onClick={handleRowToggle}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault()
                            handleRowToggle()
                          }
                        }}
                        className={`cursor-pointer transition-colors ${rowBorderClass} ${rowHighlightClass}`}
                      >
                        <TableCell className="py-2 pr-3 pl-3 font-semibold text-foreground tabular-nums">
                          <span className="inline-flex items-center gap-1.5">
                            {resolvedColor && (
                              <span
                                className="h-2 w-2 rounded-full ring-1 ring-black/15 dark:ring-white/20"
                                style={{
                                  backgroundColor: resolvedColor.fillHex,
                                }}
                              />
                            )}
                            {d.tooth_fdi}
                          </span>
                        </TableCell>
                        <TableCell className="py-2 pr-3 text-muted-foreground">
                          {d.surface}
                        </TableCell>
                        <TableCell className="py-2 pr-3 text-foreground">
                          {condLabel}
                        </TableCell>
                        <TableCell className="py-2 pr-3">
                          <Badge
                            variant="outline"
                            className={`text-xs font-semibold ${badgeStyle}`}
                          >
                            {getChangeBadgeLabel(d.change_type)}
                          </Badge>
                        </TableCell>
                        <TableCell className="py-2 text-xs text-muted-foreground">
                          {d.previous_status ? `${d.previous_status} → ` : ""}
                          {d.current_status ?? removedLabel}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
