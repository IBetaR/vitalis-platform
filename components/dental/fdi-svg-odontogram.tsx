/**
 * @file fdi-svg-odontogram.tsx
 * @description Interactive ISO 3950 (FDI) SVG odontogram chart supporting
 * permanent and deciduous dentitions, surface-level selection, finding overlays,
 * localized strings, and full light/dark theme compatibility.
 */

"use client"

import { useMemo } from "react"
import { useTranslations } from "next-intl"
import {
  FDI_QUADRANTS,
  getToothSurfaceOrientation,
  type DentalCondition,
  type DentitionType,
  type OdontogramEntryInput,
  type ToothSurface,
} from "@/lib/types/dental"

/** Props for the interactive FDI SVG odontogram component. */
export interface FdiSvgOdontogramProps {
  /** Active dentition view (`PERMANENT`, `DECIDUOUS`, or `MIXED`). */
  dentitionType: DentitionType
  /** Currently recorded odontogram entries for the active session. */
  entries: OdontogramEntryInput[]
  /** Catalog of dental conditions keyed or matched by `id`. */
  conditions: DentalCondition[]
  /** Currently selected FDI tooth number. */
  selectedTooth: number | null
  /** Currently selected surface on the active tooth. */
  selectedSurface: ToothSurface | null
  /** Locale for tooltips and quadrant labels (`en` or `es`). */
  locale?: "en" | "es"
  /** Read-only mode for historical session comparison views. */
  readOnly?: boolean
  /** Callback when a tooth surface or whole-tooth area is selected. */
  onSelectSurface?: (toothFdi: number, surface: ToothSurface) => void
}

interface ToothSvgCardProps {
  fdi: number
  entries: OdontogramEntryInput[]
  conditionMap: Map<string, DentalCondition>
  isSelectedTooth: boolean
  selectedSurface: ToothSurface | null
  locale: "en" | "es"
  readOnly: boolean
  wholeLabel: string
  toothAriaLabel: string
  onSelectSurface?: (toothFdi: number, surface: ToothSurface) => void
}

function getQuadrantSideAccent(fdi: number): {
  cardBorder: string
  badgeClass: string
} {
  const tens = Math.floor(fdi / 10)
  // Right side of patient (Q1=1, Q4=4, Deciduous Q5=5, Q8=8)
  if (tens === 1 || tens === 4 || tens === 5 || tens === 8) {
    return {
      cardBorder: "border-sky-500/35 hover:border-sky-500/65",
      badgeClass: "text-sky-700 dark:text-sky-300",
    }
  }
  // Left side of patient (Q2=2, Q3=3, Deciduous Q6=6, Q7=7)
  return {
    cardBorder: "border-violet-500/35 hover:border-violet-500/65",
    badgeClass: "text-violet-700 dark:text-violet-300",
  }
}

function ToothSvgCard({
  fdi,
  entries,
  conditionMap,
  isSelectedTooth,
  selectedSurface,
  locale,
  readOnly,
  wholeLabel,
  toothAriaLabel,
  onSelectSurface,
}: ToothSvgCardProps) {
  const orientation = getToothSurfaceOrientation(fdi)
  const toothEntries = entries.filter((e) => e.tooth_fdi === fdi)
  const wholeEntry = toothEntries.find((e) => e.surface === "WHOLE")
  const wholeColor = wholeEntry
    ? conditionMap.get(wholeEntry.condition_id)?.color_hex
    : undefined
  const sideAccent = getQuadrantSideAccent(fdi)

  const getConditionName = (conditionId: string): string => {
    const cond = conditionMap.get(conditionId)
    if (!cond) return conditionId
    return locale === "es" ? cond.name_es : cond.name_en
  }

  const getSurfaceMatch = (surface: ToothSurface) =>
    toothEntries.find((e) => e.surface === surface) ??
    (surface === "WHOLE" ? wholeEntry : undefined)

  const getSurfaceTitle = (surface: ToothSurface): string => {
    const match = getSurfaceMatch(surface)
    if (!match) return `${fdi} - ${surface}`
    return `${fdi} - ${surface}: ${getConditionName(match.condition_id)} (${match.status})`
  }

  const getSurfaceFill = (surface: ToothSurface): string => {
    const match = toothEntries.find((e) => e.surface === surface)
    if (match) {
      return conditionMap.get(match.condition_id)?.color_hex ?? "#ef4444"
    }
    return wholeColor ?? "var(--color-card, #ffffff)"
  }

  const getSurfaceStroke = (surface: ToothSurface): string => {
    if (isSelectedTooth && selectedSurface === surface) {
      return "var(--color-primary, #2563eb)"
    }
    const match = toothEntries.find((e) => e.surface === surface)
    if (match?.status === "COMPLETED") {
      return "#059669"
    }
    if (match?.status === "IN_PROGRESS") {
      return "#d97706"
    }
    return "var(--color-border, #94a3b8)"
  }

  const getSurfaceStrokeWidth = (surface: ToothSurface): number => {
    if (isSelectedTooth && selectedSurface === surface) return 2.3
    const match = toothEntries.find((e) => e.surface === surface)
    if (match) return 1.75
    return 1.1
  }

  const getSurfaceDashArray = (surface: ToothSurface): string | undefined => {
    if (isSelectedTooth && selectedSurface === surface) return undefined
    const match = toothEntries.find((e) => e.surface === surface)
    return match?.status === "IN_PROGRESS" ? "3 2" : undefined
  }

  const handleClick = (surface: ToothSurface) => {
    if (!readOnly && onSelectSurface) {
      onSelectSurface(fdi, surface)
    }
  }

  const interactiveSurfaceClass = readOnly
    ? "cursor-default"
    : "cursor-pointer transition-opacity hover:opacity-85"

  return (
    <div
      className={`flex flex-col items-center rounded-lg border p-1.5 transition-all ${
        isSelectedTooth
          ? "border-primary bg-primary/10 shadow-xs ring-2 ring-primary/35"
          : `bg-card ${sideAccent.cardBorder}`
      }`}
    >
      <span
        className={`mb-0.5 text-[11px] font-semibold tabular-nums ${
          isSelectedTooth ? "text-primary" : sideAccent.badgeClass
        }`}
      >
        {fdi}
      </span>
      <svg
        viewBox="0 0 60 60"
        className={`h-11 w-11 ${readOnly ? "cursor-default" : "cursor-pointer"}`}
        role="img"
        aria-label={toothAriaLabel}
      >
        {/* Top surface */}
        <polygon
          points="0,0 60,0 45,15 15,15"
          fill={getSurfaceFill(orientation.top)}
          stroke={getSurfaceStroke(orientation.top)}
          strokeWidth={getSurfaceStrokeWidth(orientation.top)}
          strokeDasharray={getSurfaceDashArray(orientation.top)}
          className={interactiveSurfaceClass}
          onClick={() => handleClick(orientation.top)}
        >
          <title>{getSurfaceTitle(orientation.top)}</title>
        </polygon>
        {/* Bottom surface */}
        <polygon
          points="15,45 45,45 60,60 0,60"
          fill={getSurfaceFill(orientation.bottom)}
          stroke={getSurfaceStroke(orientation.bottom)}
          strokeWidth={getSurfaceStrokeWidth(orientation.bottom)}
          strokeDasharray={getSurfaceDashArray(orientation.bottom)}
          className={interactiveSurfaceClass}
          onClick={() => handleClick(orientation.bottom)}
        >
          <title>{getSurfaceTitle(orientation.bottom)}</title>
        </polygon>
        {/* Left surface */}
        <polygon
          points="0,0 15,15 15,45 0,60"
          fill={getSurfaceFill(orientation.left)}
          stroke={getSurfaceStroke(orientation.left)}
          strokeWidth={getSurfaceStrokeWidth(orientation.left)}
          strokeDasharray={getSurfaceDashArray(orientation.left)}
          className={interactiveSurfaceClass}
          onClick={() => handleClick(orientation.left)}
        >
          <title>{getSurfaceTitle(orientation.left)}</title>
        </polygon>
        {/* Right surface */}
        <polygon
          points="45,15 60,0 60,60 45,45"
          fill={getSurfaceFill(orientation.right)}
          stroke={getSurfaceStroke(orientation.right)}
          strokeWidth={getSurfaceStrokeWidth(orientation.right)}
          strokeDasharray={getSurfaceDashArray(orientation.right)}
          className={interactiveSurfaceClass}
          onClick={() => handleClick(orientation.right)}
        >
          <title>{getSurfaceTitle(orientation.right)}</title>
        </polygon>
        {/* Center (Occlusal / Incisal) surface */}
        <rect
          x="15"
          y="15"
          width="30"
          height="30"
          fill={getSurfaceFill(orientation.center)}
          stroke={getSurfaceStroke(orientation.center)}
          strokeWidth={getSurfaceStrokeWidth(orientation.center)}
          strokeDasharray={getSurfaceDashArray(orientation.center)}
          className={interactiveSurfaceClass}
          onClick={() => handleClick(orientation.center)}
        >
          <title>{getSurfaceTitle(orientation.center)}</title>
        </rect>
        {/* Whole-tooth status indicator badge */}
        {wholeEntry && (
          <circle
            cx="30"
            cy="30"
            r="8"
            fill={wholeColor ?? "#ef4444"}
            stroke={
              wholeEntry.status === "COMPLETED"
                ? "#059669"
                : wholeEntry.status === "IN_PROGRESS"
                  ? "#d97706"
                  : "var(--color-card, #ffffff)"
            }
            strokeWidth="1.75"
            className={interactiveSurfaceClass}
            onClick={() => handleClick("WHOLE")}
          >
            <title>{getSurfaceTitle("WHOLE")}</title>
          </circle>
        )}
      </svg>
      {!readOnly && (
        <button
          type="button"
          onClick={() => handleClick("WHOLE")}
          className={`mt-0.5 rounded px-1 text-[9px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
            isSelectedTooth && selectedSurface === "WHOLE"
              ? "bg-primary/15 text-primary"
              : "text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          {wholeLabel}
        </button>
      )}
    </div>
  )
}

/**
 * Interactive FDI SVG Odontogram supporting permanent, deciduous, and mixed dentitions.
 */
export function FdiSvgOdontogram({
  dentitionType,
  entries,
  conditions,
  selectedTooth,
  selectedSurface,
  locale = "en",
  readOnly = false,
  onSelectSurface,
}: FdiSvgOdontogramProps) {
  const tDental = useTranslations("DentalSuite")
  const conditionMap = useMemo(
    () => new Map(conditions.map((c) => [c.id, c])),
    [conditions]
  )

  const activeConditions = useMemo(() => {
    const usedIds = new Set(entries.map((e) => e.condition_id))
    return conditions.filter((c) => usedIds.has(c.id))
  }, [entries, conditions])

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

  const permanentMaxillaLabel = safeT(
    "permanentMaxilla",
    locale === "es"
      ? "Maxilar Permanente (18-11 | 21-28)"
      : "Permanent Maxilla (18-11 | 21-28)"
  )
  const permanentMandibleLabel = safeT(
    "permanentMandible",
    locale === "es"
      ? "Mandibula Permanente (48-41 | 31-38)"
      : "Permanent Mandible (48-41 | 31-38)"
  )
  const deciduousMaxillaLabel = safeT(
    "deciduousMaxilla",
    locale === "es"
      ? "Maxilar Temporal (55-51 | 61-65)"
      : "Deciduous Maxilla (55-51 | 61-65)"
  )
  const deciduousMandibleLabel = safeT(
    "deciduousMandible",
    locale === "es"
      ? "Mandibula Temporal (85-81 | 71-75)"
      : "Deciduous Mandible (85-81 | 71-75)"
  )
  const wholeLabel = safeT("wholeTooth", locale === "es" ? "COMPLETO" : "WHOLE")

  const renderArchRow = (
    leftTeeth: readonly number[],
    rightTeeth: readonly number[]
  ) => (
    <div className="flex flex-wrap items-center justify-center gap-2.5">
      <div className="flex flex-wrap gap-1">
        {leftTeeth.map((fdi) => (
          <ToothSvgCard
            key={fdi}
            fdi={fdi}
            entries={entries}
            conditionMap={conditionMap}
            isSelectedTooth={selectedTooth === fdi}
            selectedSurface={selectedTooth === fdi ? selectedSurface : null}
            locale={locale}
            readOnly={readOnly}
            wholeLabel={wholeLabel}
            toothAriaLabel={safeT(
              "toothAriaLabel",
              locale === "es" ? `Diente FDI ${fdi}` : `FDI tooth ${fdi}`,
              { fdi }
            )}
            onSelectSurface={onSelectSurface}
          />
        ))}
      </div>

      <div
        aria-hidden="true"
        className="flex h-12 flex-col items-center justify-center px-0.5"
      >
        <span className="h-full w-0.5 rounded-full bg-border" />
      </div>

      <div className="flex flex-wrap gap-1">
        {rightTeeth.map((fdi) => (
          <ToothSvgCard
            key={fdi}
            fdi={fdi}
            entries={entries}
            conditionMap={conditionMap}
            isSelectedTooth={selectedTooth === fdi}
            selectedSurface={selectedTooth === fdi ? selectedSurface : null}
            locale={locale}
            readOnly={readOnly}
            wholeLabel={wholeLabel}
            toothAriaLabel={safeT(
              "toothAriaLabel",
              locale === "es" ? `Diente FDI ${fdi}` : `FDI tooth ${fdi}`,
              { fdi }
            )}
            onSelectSurface={onSelectSurface}
          />
        ))}
      </div>
    </div>
  )

  const showPermanent =
    dentitionType === "PERMANENT" || dentitionType === "MIXED"
  const showDeciduous =
    dentitionType === "DECIDUOUS" || dentitionType === "MIXED"

  return (
    <div className="space-y-4 rounded-xl border border-border bg-muted/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-sky-500" />
          {locale === "es" ? "Derecha (Q1/Q4)" : "Right Side (Q1/Q4)"}
        </span>
        <span className="rounded bg-background/80 px-2 py-0.5 text-[10px] font-semibold tracking-wider uppercase ring-1 ring-border">
          {locale === "es" ? "Linea Media" : "Midline"}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-violet-500" />
          {locale === "es" ? "Izquierda (Q2/Q3)" : "Left Side (Q2/Q3)"}
        </span>
      </div>

      {showPermanent && (
        <div className="space-y-2">
          <div className="text-center text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            {permanentMaxillaLabel}
          </div>
          {renderArchRow(
            FDI_QUADRANTS.PERMANENT.upperRight,
            FDI_QUADRANTS.PERMANENT.upperLeft
          )}
          <div className="my-2 border-t border-dashed border-border" />
          {renderArchRow(
            FDI_QUADRANTS.PERMANENT.lowerRight,
            FDI_QUADRANTS.PERMANENT.lowerLeft
          )}
          <div className="text-center text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            {permanentMandibleLabel}
          </div>
        </div>
      )}

      {showDeciduous && (
        <div className="space-y-2 border-t border-border/70 pt-3">
          <div className="text-center text-xs font-semibold tracking-wider text-amber-600 uppercase dark:text-amber-400">
            {deciduousMaxillaLabel}
          </div>
          {renderArchRow(
            FDI_QUADRANTS.DECIDUOUS.upperRight,
            FDI_QUADRANTS.DECIDUOUS.upperLeft
          )}
          <div className="my-2 border-t border-dashed border-amber-500/30" />
          {renderArchRow(
            FDI_QUADRANTS.DECIDUOUS.lowerRight,
            FDI_QUADRANTS.DECIDUOUS.lowerLeft
          )}
          <div className="text-center text-xs font-semibold tracking-wider text-amber-600 uppercase dark:text-amber-400">
            {deciduousMandibleLabel}
          </div>
        </div>
      )}

      {/* Compact Legend for Active Conditions & Status Rings */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-3 text-[11px] text-muted-foreground">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-xs border-[1.5px] border-emerald-600 bg-card" />
            COMPLETED
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-xs border-[1.5px] border-dashed border-amber-600 bg-card" />
            IN_PROGRESS
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-xs border border-border bg-card" />
            DIAGNOSED
          </span>
        </div>

        {activeConditions.length > 0 && (
          <div className="flex flex-wrap items-center gap-2.5">
            {activeConditions.map((cond) => (
              <span key={cond.id} className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-full ring-1 ring-black/15 dark:ring-white/20"
                  style={{ backgroundColor: cond.color_hex ?? "#ef4444" }}
                />
                <span className="font-medium text-foreground">{cond.code}</span>
                <span>{locale === "es" ? cond.name_es : cond.name_en}</span>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
