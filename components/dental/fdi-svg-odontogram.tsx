/**
 * @file fdi-svg-odontogram.tsx
 * @description Interactive ISO 3950 (FDI) SVG odontogram chart supporting
 * permanent and deciduous dentitions, surface-level selection, finding overlays,
 * localized strings, and full light/dark theme compatibility.
 */

"use client"

import React from "react"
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

  const getConditionName = (conditionId: string): string => {
    const cond = conditionMap.get(conditionId)
    if (!cond) return conditionId
    return locale === "es" ? cond.name_es : cond.name_en
  }

  const getSurfaceTitle = (surface: ToothSurface): string => {
    const match =
      toothEntries.find((e) => e.surface === surface) ??
      (surface === "WHOLE" ? wholeEntry : undefined)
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
    return "var(--color-border, #94a3b8)"
  }

  const getSurfaceStrokeWidth = (surface: ToothSurface): number =>
    isSelectedTooth && selectedSurface === surface ? 2.2 : 1.1

  const handleClick = (surface: ToothSurface) => {
    if (!readOnly && onSelectSurface) {
      onSelectSurface(fdi, surface)
    }
  }

  return (
    <div
      className={`flex flex-col items-center rounded-lg border p-1.5 transition-colors ${
        isSelectedTooth
          ? "border-primary bg-primary/10 shadow-xs ring-1 ring-primary/40"
          : "border-border bg-card hover:bg-muted/50"
      }`}
    >
      <span className="mb-0.5 text-[11px] font-semibold text-foreground tabular-nums">
        {fdi}
      </span>
      <svg
        viewBox="0 0 60 60"
        className={`h-11 w-11 ${
          readOnly ? "cursor-default" : "cursor-pointer"
        }`}
        role="img"
        aria-label={toothAriaLabel}
      >
        {/* Top surface */}
        <polygon
          points="0,0 60,0 45,15 15,15"
          fill={getSurfaceFill(orientation.top)}
          stroke={getSurfaceStroke(orientation.top)}
          strokeWidth={getSurfaceStrokeWidth(orientation.top)}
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
            stroke="var(--color-card, #ffffff)"
            strokeWidth="1.5"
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
  const conditionMap = new Map(conditions.map((c) => [c.id, c]))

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
    <div className="flex flex-wrap items-center justify-center gap-3">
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
      <div className="h-10 w-px bg-border" />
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
        <div className="space-y-2 pt-2">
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
    </div>
  )
}
