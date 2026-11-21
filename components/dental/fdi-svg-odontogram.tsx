/**
 * @file fdi-svg-odontogram.tsx
 * @description Interactive ISO 3950 (FDI) SVG odontogram chart supporting
 * permanent and deciduous dentitions, surface-level selection, and finding overlays.
 */

"use client"

import React from "react"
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
  readOnly: boolean
  onSelectSurface?: (toothFdi: number, surface: ToothSurface) => void
}

function ToothSvgCard({
  fdi,
  entries,
  conditionMap,
  isSelectedTooth,
  selectedSurface,
  readOnly,
  onSelectSurface,
}: ToothSvgCardProps) {
  const orientation = getToothSurfaceOrientation(fdi)
  const toothEntries = entries.filter((e) => e.tooth_fdi === fdi)
  const wholeEntry = toothEntries.find((e) => e.surface === "WHOLE")
  const wholeColor = wholeEntry
    ? conditionMap.get(wholeEntry.condition_id)?.color_hex
    : undefined

  const getSurfaceFill = (surface: ToothSurface): string => {
    const match = toothEntries.find((e) => e.surface === surface)
    if (match) {
      return conditionMap.get(match.condition_id)?.color_hex ?? "#ef4444"
    }
    return wholeColor ?? "#ffffff"
  }

  const handleClick = (surface: ToothSurface) => {
    if (!readOnly && onSelectSurface) {
      onSelectSurface(fdi, surface)
    }
  }

  const ringClass = (surface: ToothSurface) =>
    isSelectedTooth && selectedSurface === surface ? "#0f172a" : "#475569"

  return (
    <div
      className={`flex flex-col items-center rounded-md border p-1 transition ${
        isSelectedTooth
          ? "border-slate-900 bg-slate-50 shadow-sm"
          : "border-slate-200 bg-white"
      }`}
    >
      <span className="mb-0.5 text-[11px] font-semibold text-slate-700 tabular-nums">
        {fdi}
      </span>
      <svg
        viewBox="0 0 60 60"
        className={`h-11 w-11 ${readOnly ? "cursor-default" : "cursor-pointer"}`}
        role="img"
        aria-label={`FDI tooth ${fdi}`}
      >
        {/* Top surface */}
        <polygon
          points="0,0 60,0 45,15 15,15"
          fill={getSurfaceFill(orientation.top)}
          stroke={ringClass(orientation.top)}
          strokeWidth={
            isSelectedTooth && selectedSurface === orientation.top ? 2 : 1
          }
          onClick={() => handleClick(orientation.top)}
        />
        {/* Bottom surface */}
        <polygon
          points="15,45 45,45 60,60 0,60"
          fill={getSurfaceFill(orientation.bottom)}
          stroke={ringClass(orientation.bottom)}
          strokeWidth={
            isSelectedTooth && selectedSurface === orientation.bottom ? 2 : 1
          }
          onClick={() => handleClick(orientation.bottom)}
        />
        {/* Left surface */}
        <polygon
          points="0,0 15,15 15,45 0,60"
          fill={getSurfaceFill(orientation.left)}
          stroke={ringClass(orientation.left)}
          strokeWidth={
            isSelectedTooth && selectedSurface === orientation.left ? 2 : 1
          }
          onClick={() => handleClick(orientation.left)}
        />
        {/* Right surface */}
        <polygon
          points="45,15 60,0 60,60 45,45"
          fill={getSurfaceFill(orientation.right)}
          stroke={ringClass(orientation.right)}
          strokeWidth={
            isSelectedTooth && selectedSurface === orientation.right ? 2 : 1
          }
          onClick={() => handleClick(orientation.right)}
        />
        {/* Center (Occlusal / Incisal) surface */}
        <rect
          x="15"
          y="15"
          width="30"
          height="30"
          fill={getSurfaceFill(orientation.center)}
          stroke={ringClass(orientation.center)}
          strokeWidth={
            isSelectedTooth && selectedSurface === orientation.center ? 2 : 1
          }
          onClick={() => handleClick(orientation.center)}
        />
        {/* Whole-tooth status indicator badge */}
        {wholeEntry && (
          <circle
            cx="30"
            cy="30"
            r="8"
            fill={wholeColor ?? "#ef4444"}
            stroke="#ffffff"
            strokeWidth="1.5"
            onClick={() => handleClick("WHOLE")}
          />
        )}
      </svg>
      {!readOnly && (
        <button
          type="button"
          onClick={() => handleClick("WHOLE")}
          className="mt-0.5 text-[9px] font-medium text-slate-500 hover:text-slate-900"
        >
          WHOLE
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
  readOnly = false,
  onSelectSurface,
}: FdiSvgOdontogramProps) {
  const conditionMap = new Map(conditions.map((c) => [c.id, c]))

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
            readOnly={readOnly}
            onSelectSurface={onSelectSurface}
          />
        ))}
      </div>
      <div className="h-10 w-px bg-slate-300" />
      <div className="flex flex-wrap gap-1">
        {rightTeeth.map((fdi) => (
          <ToothSvgCard
            key={fdi}
            fdi={fdi}
            entries={entries}
            conditionMap={conditionMap}
            isSelectedTooth={selectedTooth === fdi}
            selectedSurface={selectedTooth === fdi ? selectedSurface : null}
            readOnly={readOnly}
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
    <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
      {showPermanent && (
        <div className="space-y-2">
          <div className="text-center text-xs font-semibold tracking-wider text-slate-500 uppercase">
            Permanent Maxilla (18–11 | 21–28)
          </div>
          {renderArchRow(
            FDI_QUADRANTS.PERMANENT.upperRight,
            FDI_QUADRANTS.PERMANENT.upperLeft
          )}
          <div className="my-2 border-t border-dashed border-slate-300" />
          {renderArchRow(
            FDI_QUADRANTS.PERMANENT.lowerRight,
            FDI_QUADRANTS.PERMANENT.lowerLeft
          )}
          <div className="text-center text-xs font-semibold tracking-wider text-slate-500 uppercase">
            Permanent Mandible (48–41 | 31–38)
          </div>
        </div>
      )}

      {showDeciduous && (
        <div className="space-y-2 pt-2">
          <div className="text-center text-xs font-semibold tracking-wider text-amber-700 uppercase">
            Deciduous Maxilla (55–51 | 61–65)
          </div>
          {renderArchRow(
            FDI_QUADRANTS.DECIDUOUS.upperRight,
            FDI_QUADRANTS.DECIDUOUS.upperLeft
          )}
          <div className="my-2 border-t border-dashed border-amber-300" />
          {renderArchRow(
            FDI_QUADRANTS.DECIDUOUS.lowerRight,
            FDI_QUADRANTS.DECIDUOUS.lowerLeft
          )}
          <div className="text-center text-xs font-semibold tracking-wider text-amber-700 uppercase">
            Deciduous Mandible (85–81 | 71–75)
          </div>
        </div>
      )}
    </div>
  )
}
