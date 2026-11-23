"use client"

/**
 * @file fdi-svg-odontogram.tsx
 * @description Interactive ISO 3950 (FDI) SVG odontogram chart supporting
 * permanent and deciduous dentitions, surface-level selection, finding overlays,
 * localized strings, shadcn/ui Card/Badge/Separator primitives, and light/dark themes.
 */

import { useMemo, useState } from "react"
import { useTranslations } from "next-intl"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import {
  ODONTOGRAM_UI_COLORS,
  resolveDentalConditionColor,
} from "@/lib/dental/odontogram-palette"
import {
  FDI_QUADRANTS,
  getToothSurfaceOrientation,
  type DentalCondition,
  type DentitionType,
  type OdontogramEntryInput,
  type ToothSurface,
} from "@/lib/types/dental"

export type OdontogramPieceSize = "sm" | "md" | "lg"

const PIECE_SIZE_CLASSES: Record<
  OdontogramPieceSize,
  {
    cardPadding: string
    svgClass: string
    labelClass: string
    wholeBtnClass: string
    dividerClass: string
    rowGapClass: string
  }
> = {
  sm: {
    cardPadding: "p-1.5",
    svgClass: "h-11 w-11",
    labelClass: "mb-0.5 text-[11px]",
    wholeBtnClass: "mt-0.5 px-1 text-[9px]",
    dividerClass: "h-12",
    rowGapClass: "gap-1",
  },
  md: {
    cardPadding: "p-2",
    svgClass: "h-12 w-12 sm:h-13 sm:w-13",
    labelClass: "mb-0.5 text-xs",
    wholeBtnClass: "mt-0.5 px-1.5 py-0.5 text-[10px]",
    dividerClass: "h-14",
    rowGapClass: "gap-1",
  },
  lg: {
    cardPadding: "p-2",
    svgClass: "h-14 w-14 sm:h-[60px] sm:w-[60px]",
    labelClass: "mb-1 text-xs",
    wholeBtnClass: "mt-1 px-1.5 py-0.5 text-[10px]",
    dividerClass: "h-16",
    rowGapClass: "gap-1.5",
  },
}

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
  /** Optional initial or controlled tooth piece size (`sm` by default). */
  pieceSize?: OdontogramPieceSize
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
  pieceSize: OdontogramPieceSize
  wholeLabel: string
  toothAriaLabel: string
  formatSurfaceTitle: (
    fdi: number,
    surface: ToothSurface,
    match?: OdontogramEntryInput
  ) => string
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

function isInProgressStatus(status?: string | null): boolean {
  const normalized = String(status ?? "").toUpperCase()
  return normalized === "IN_PROGRESS" || normalized === "PROGRESS"
}

function ToothSvgCard({
  fdi,
  entries,
  conditionMap,
  isSelectedTooth,
  selectedSurface,
  readOnly,
  pieceSize,
  wholeLabel,
  toothAriaLabel,
  formatSurfaceTitle,
  onSelectSurface,
}: ToothSvgCardProps) {
  const sizeStyles = PIECE_SIZE_CLASSES[pieceSize]
  const orientation = getToothSurfaceOrientation(fdi)
  const toothEntries = useMemo(
    () => entries.filter((e) => e.tooth_fdi === fdi),
    [entries, fdi]
  )
  const wholeEntry = useMemo(
    () => toothEntries.find((e) => e.surface === "WHOLE"),
    [toothEntries]
  )
  const wholeResolved = useMemo(
    () =>
      wholeEntry
        ? resolveDentalConditionColor(
            conditionMap.get(wholeEntry.condition_id),
            wholeEntry.status
          )
        : undefined,
    [wholeEntry, conditionMap]
  )
  const sideAccent = getQuadrantSideAccent(fdi)

  const getSurfaceMatch = (surface: ToothSurface) =>
    toothEntries.find((e) => e.surface === surface) ??
    (surface === "WHOLE" ? wholeEntry : undefined)

  const getSurfaceTitle = (surface: ToothSurface): string =>
    formatSurfaceTitle(fdi, surface, getSurfaceMatch(surface))

  const getSurfaceFill = (surface: ToothSurface): string => {
    const match = toothEntries.find((e) => e.surface === surface)
    if (match) {
      return resolveDentalConditionColor(
        conditionMap.get(match.condition_id),
        match.status
      ).fillHex
    }
    return wholeResolved?.fillHex ?? ODONTOGRAM_UI_COLORS.defaultFill
  }

  const getSurfaceFillOpacity = (surface: ToothSurface): number => {
    const hasCondition =
      toothEntries.some((e) => e.surface === surface) || Boolean(wholeResolved)
    return hasCondition ? ODONTOGRAM_UI_COLORS.surfaceFillOpacity : 1
  }

  const getSurfaceStroke = (surface: ToothSurface): string => {
    if (isSelectedTooth && selectedSurface === surface) {
      return ODONTOGRAM_UI_COLORS.selectedStroke
    }
    const match = toothEntries.find((e) => e.surface === surface)
    const status = String(match?.status ?? "").toUpperCase()
    if (status === "COMPLETED") {
      return ODONTOGRAM_UI_COLORS.completedStroke
    }
    if (isInProgressStatus(status)) {
      return ODONTOGRAM_UI_COLORS.inProgressStroke
    }
    // Keep soft neutral borders on diagnosed/colored surfaces so 3+ same-color zones don't merge into one block
    return ODONTOGRAM_UI_COLORS.defaultStroke
  }

  const getSurfaceStrokeWidth = (surface: ToothSurface): number => {
    if (isSelectedTooth && selectedSurface === surface) return 2.4
    const match = toothEntries.find((e) => e.surface === surface)
    const status = String(match?.status ?? "").toUpperCase()
    if (status === "COMPLETED" || isInProgressStatus(status)) return 1.6
    return 1.25
  }

  const getSurfaceDashArray = (surface: ToothSurface): string | undefined => {
    if (isSelectedTooth && selectedSurface === surface) return undefined
    const match = toothEntries.find((e) => e.surface === surface)
    return isInProgressStatus(match?.status) ? "4 2.5" : undefined
  }

  const getWholeStroke = (status?: string | null): string => {
    const normalized = String(status ?? "").toUpperCase()
    if (normalized === "COMPLETED") {
      return ODONTOGRAM_UI_COLORS.completedStroke
    }
    if (isInProgressStatus(normalized)) {
      return ODONTOGRAM_UI_COLORS.inProgressStroke
    }
    return ODONTOGRAM_UI_COLORS.defaultFill
  }

  const handleClick = (surface: ToothSurface) => {
    if (!readOnly && onSelectSurface) {
      onSelectSurface(fdi, surface)
    }
  }

  const interactiveSurfaceClass = readOnly
    ? "cursor-default"
    : "cursor-pointer transition-opacity hover:opacity-85"

  const renderSurfaceShape = (
    surface: ToothSurface,
    shapeProps: {
      keyPrefix: string
      fill: string
      fillOpacity?: number
      stroke: string
      strokeWidth: number
      strokeDasharray?: string
      className: string
      onClick: () => void
      title: string
    }
  ) => {
    if (surface === orientation.top) {
      return (
        <polygon
          key={`${shapeProps.keyPrefix}-${surface}`}
          points="0,0 60,0 45,15 15,15"
          fill={shapeProps.fill}
          fillOpacity={shapeProps.fillOpacity}
          stroke={shapeProps.stroke}
          strokeWidth={shapeProps.strokeWidth}
          strokeDasharray={shapeProps.strokeDasharray}
          className={shapeProps.className}
          onClick={shapeProps.onClick}
        >
          <title>{shapeProps.title}</title>
        </polygon>
      )
    }
    if (surface === orientation.bottom) {
      return (
        <polygon
          key={`${shapeProps.keyPrefix}-${surface}`}
          points="15,45 45,45 60,60 0,60"
          fill={shapeProps.fill}
          fillOpacity={shapeProps.fillOpacity}
          stroke={shapeProps.stroke}
          strokeWidth={shapeProps.strokeWidth}
          strokeDasharray={shapeProps.strokeDasharray}
          className={shapeProps.className}
          onClick={shapeProps.onClick}
        >
          <title>{shapeProps.title}</title>
        </polygon>
      )
    }
    if (surface === orientation.left) {
      return (
        <polygon
          key={`${shapeProps.keyPrefix}-${surface}`}
          points="0,0 15,15 15,45 0,60"
          fill={shapeProps.fill}
          fillOpacity={shapeProps.fillOpacity}
          stroke={shapeProps.stroke}
          strokeWidth={shapeProps.strokeWidth}
          strokeDasharray={shapeProps.strokeDasharray}
          className={shapeProps.className}
          onClick={shapeProps.onClick}
        >
          <title>{shapeProps.title}</title>
        </polygon>
      )
    }
    if (surface === orientation.right) {
      return (
        <polygon
          key={`${shapeProps.keyPrefix}-${surface}`}
          points="45,15 60,0 60,60 45,45"
          fill={shapeProps.fill}
          fillOpacity={shapeProps.fillOpacity}
          stroke={shapeProps.stroke}
          strokeWidth={shapeProps.strokeWidth}
          strokeDasharray={shapeProps.strokeDasharray}
          className={shapeProps.className}
          onClick={shapeProps.onClick}
        >
          <title>{shapeProps.title}</title>
        </polygon>
      )
    }
    return (
      <rect
        key={`${shapeProps.keyPrefix}-${surface}`}
        x="15"
        y="15"
        width="30"
        height="30"
        rx="4"
        fill={shapeProps.fill}
        fillOpacity={shapeProps.fillOpacity}
        stroke={shapeProps.stroke}
        strokeWidth={shapeProps.strokeWidth}
        strokeDasharray={shapeProps.strokeDasharray}
        className={shapeProps.className}
        onClick={shapeProps.onClick}
      >
        <title>{shapeProps.title}</title>
      </rect>
    )
  }

  const orderedSurfaces: ToothSurface[] = [
    orientation.top,
    orientation.bottom,
    orientation.left,
    orientation.right,
    orientation.center,
  ]

  const inProgressSurfaces = orderedSurfaces.filter((surface) => {
    if (isSelectedTooth && selectedSurface === surface) return false
    const match = toothEntries.find((e) => e.surface === surface)
    return isInProgressStatus(match?.status)
  })

  return (
    <div
      className={`flex flex-col items-center rounded-lg border transition-all ${
        sizeStyles.cardPadding
      } ${
        isSelectedTooth
          ? ODONTOGRAM_UI_COLORS.selectedCardBorder
          : `bg-card ${sideAccent.cardBorder}`
      }`}
    >
      <span
        className={`font-semibold tabular-nums ${sizeStyles.labelClass} ${
          isSelectedTooth
            ? ODONTOGRAM_UI_COLORS.selectedToothNumber
            : sideAccent.badgeClass
        }`}
      >
        {fdi}
      </span>
      <svg
        viewBox="0 0 60 60"
        className={`overflow-hidden rounded-md ${sizeStyles.svgClass} ${
          readOnly ? "cursor-default" : "cursor-pointer"
        }`}
        role="img"
        aria-label={toothAriaLabel}
      >
        <g strokeLinejoin="round" strokeLinecap="round">
          {/* Base layer: slightly translucent fills and base borders for all surfaces */}
          {orderedSurfaces.map((surface) =>
            renderSurfaceShape(surface, {
              keyPrefix: "base",
              fill: getSurfaceFill(surface),
              fillOpacity: getSurfaceFillOpacity(surface),
              stroke: getSurfaceStroke(surface),
              strokeWidth: getSurfaceStrokeWidth(surface),
              strokeDasharray: getSurfaceDashArray(surface),
              className: interactiveSurfaceClass,
              onClick: () => handleClick(surface),
              title: getSurfaceTitle(surface),
            })
          )}

          {/* Top overlay layer: gray dashed border for IN_PROGRESS / PROGRESS surfaces */}
          {inProgressSurfaces.map((surface) =>
            renderSurfaceShape(surface, {
              keyPrefix: "progress-dash",
              fill: "none",
              fillOpacity: 0,
              stroke: ODONTOGRAM_UI_COLORS.inProgressStroke,
              strokeWidth: 2.1,
              strokeDasharray: "4 2.5",
              className: interactiveSurfaceClass,
              onClick: () => handleClick(surface),
              title: getSurfaceTitle(surface),
            })
          )}

          {/* Whole-tooth status indicator badge */}
          {wholeEntry && wholeResolved && (
            <circle
              cx="30"
              cy="30"
              r="8"
              fill={wholeResolved.fillHex}
              fillOpacity={ODONTOGRAM_UI_COLORS.wholeFillOpacity}
              stroke={getWholeStroke(wholeEntry.status)}
              strokeDasharray={
                isInProgressStatus(wholeEntry.status) ? "3.5 2" : undefined
              }
              strokeWidth="1.85"
              className={interactiveSurfaceClass}
              onClick={() => handleClick("WHOLE")}
            >
              <title>{getSurfaceTitle("WHOLE")}</title>
            </circle>
          )}
        </g>
      </svg>
      {!readOnly && (
        <button
          type="button"
          onClick={() => handleClick("WHOLE")}
          className={`rounded font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
            sizeStyles.wholeBtnClass
          } ${
            isSelectedTooth && selectedSurface === "WHOLE"
              ? "bg-green-600/15 font-semibold text-green-700 dark:text-green-300"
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
  pieceSize: initialPieceSize = "sm",
  onSelectSurface,
}: FdiSvgOdontogramProps) {
  const tDental = useTranslations("DentalSuite")
  const [pieceSize, setPieceSize] =
    useState<OdontogramPieceSize>(initialPieceSize)

  const sizeStyles = PIECE_SIZE_CLASSES[pieceSize]

  const conditionMap = useMemo(
    () => new Map(conditions.map((c) => [c.id, c])),
    [conditions]
  )

  const activeConditionStatuses = useMemo(() => {
    const statusByConditionId = new Map<string, string | undefined>()
    for (const entry of entries) {
      const prev = statusByConditionId.get(entry.condition_id)
      const current = String(entry.status ?? "").toUpperCase()
      if (!prev || prev === "COMPLETED") {
        statusByConditionId.set(entry.condition_id, current)
      }
    }
    return statusByConditionId
  }, [entries])

  const activeConditions = useMemo(() => {
    return conditions.filter((c) => activeConditionStatuses.has(c.id))
  }, [conditions, activeConditionStatuses])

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

  const chartTitle = safeT(
    "odontogramTitle",
    locale === "es" ? "Odontograma FDI (ISO 3950)" : "FDI Odontogram (ISO 3950)"
  )
  const rightSideLabel = safeT(
    "rightSideQuadrants",
    locale === "es" ? "Derecha (Q1/Q4)" : "Right Side (Q1/Q4)"
  )
  const leftSideLabel = safeT(
    "leftSideQuadrants",
    locale === "es" ? "Izquierda (Q2/Q3)" : "Left Side (Q2/Q3)"
  )
  const midlineLabel = safeT(
    "midlineLabel",
    locale === "es" ? "Línea Media" : "Midline"
  )
  const permanentMaxillaLabel = safeT(
    "permanentMaxilla",
    locale === "es"
      ? "Maxilar Permanente (18-11 | 21-28)"
      : "Permanent Maxilla (18-11 | 21-28)"
  )
  const permanentMandibleLabel = safeT(
    "permanentMandible",
    locale === "es"
      ? "Mandíbula Permanente (48-41 | 31-38)"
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
      ? "Mandíbula Temporal (85-81 | 71-75)"
      : "Deciduous Mandible (85-81 | 71-75)"
  )
  const wholeLabel = safeT("wholeTooth", locale === "es" ? "COMPLETO" : "WHOLE")
  const completedLabel = safeT(
    "statusCompleted",
    locale === "es" ? "Completado" : "Completed"
  )
  const inProgressLabel = safeT(
    "statusInProgress",
    locale === "es" ? "En progreso" : "In Progress"
  )
  const diagnosedLabel = safeT(
    "statusDiagnosed",
    locale === "es" ? "Diagnosticado" : "Diagnosed"
  )
  const pieceSizeAria = safeT(
    "pieceSizeAria",
    locale === "es" ? "Tamaño de piezas" : "Tooth size"
  )

  const formatSurfaceTitle = (
    fdi: number,
    surface: ToothSurface,
    match?: OdontogramEntryInput
  ): string => {
    if (!match) return `${fdi} - ${surface}`
    const cond = conditionMap.get(match.condition_id)
    const condName = cond
      ? locale === "es"
        ? cond.name_es
        : cond.name_en
      : match.condition_id
    return safeT(
      "surfaceFindingTitle",
      `${fdi} - ${surface}: ${condName} (${match.status})`,
      {
        fdi,
        surface,
        condition: condName,
        status: match.status,
      }
    )
  }

  const renderArchRow = (
    leftTeeth: readonly number[],
    rightTeeth: readonly number[]
  ) => (
    <div className="flex flex-wrap items-center justify-center gap-2.5">
      <div className={`flex flex-wrap ${sizeStyles.rowGapClass}`}>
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
            pieceSize={pieceSize}
            wholeLabel={wholeLabel}
            toothAriaLabel={safeT(
              "toothAriaLabel",
              locale === "es" ? `Diente FDI ${fdi}` : `FDI tooth ${fdi}`,
              { fdi }
            )}
            formatSurfaceTitle={formatSurfaceTitle}
            onSelectSurface={onSelectSurface}
          />
        ))}
      </div>

      <Separator
        orientation="vertical"
        className={sizeStyles.dividerClass}
        aria-hidden="true"
      />

      <div className={`flex flex-wrap ${sizeStyles.rowGapClass}`}>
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
            pieceSize={pieceSize}
            wholeLabel={wholeLabel}
            toothAriaLabel={safeT(
              "toothAriaLabel",
              locale === "es" ? `Diente FDI ${fdi}` : `FDI tooth ${fdi}`,
              { fdi }
            )}
            formatSurfaceTitle={formatSurfaceTitle}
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
    <Card className="border-border bg-muted/30 shadow-2xs">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
        <CardTitle className="text-sm font-semibold text-foreground">
          {chartTitle}
        </CardTitle>

        <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-medium text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-sky-500" />
            {rightSideLabel}
          </span>
          <Badge
            variant="outline"
            className="text-[10px] tracking-wider uppercase"
          >
            {midlineLabel}
          </Badge>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-violet-500" />
            {leftSideLabel}
          </span>

          <div
            role="group"
            aria-label={pieceSizeAria}
            className="inline-flex rounded-md border border-border bg-muted/60 p-0.5 text-[10px]"
          >
            {(["sm", "md", "lg"] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setPieceSize(option)}
                className={`rounded px-1.5 py-0.5 font-semibold uppercase transition-colors ${
                  pieceSize === option
                    ? "bg-background text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {option}
              </button>
            ))}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {showPermanent && (
          <div className="space-y-2">
            <div className="text-center text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              {permanentMaxillaLabel}
            </div>
            {renderArchRow(
              FDI_QUADRANTS.PERMANENT.upperRight,
              FDI_QUADRANTS.PERMANENT.upperLeft
            )}
            <Separator className="my-2 border-dashed" />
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
            <Separator className="my-2 border-dashed border-amber-500/30" />
            {renderArchRow(
              FDI_QUADRANTS.DECIDUOUS.lowerRight,
              FDI_QUADRANTS.DECIDUOUS.lowerLeft
            )}
            <div className="text-center text-xs font-semibold tracking-wider text-amber-600 uppercase dark:text-amber-400">
              {deciduousMandibleLabel}
            </div>
          </div>
        )}

        <Separator />

        {/* Compact Legend for Active Conditions & Status Rings */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] text-muted-foreground">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-xs border-[1.5px] border-emerald-700 bg-card" />
              {completedLabel}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-xs border-[1.5px] border-dashed border-slate-600 bg-card dark:border-slate-400" />
              {inProgressLabel}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-xs border border-slate-500 bg-card" />
              {diagnosedLabel}
            </span>
          </div>

          {activeConditions.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {activeConditions.map((cond) => {
                const resolved = resolveDentalConditionColor(
                  cond,
                  activeConditionStatuses.get(cond.id)
                )
                return (
                  <Badge
                    key={cond.id}
                    variant="secondary"
                    className="gap-1.5 font-normal"
                  >
                    <span
                      className="h-2 w-2 rounded-full ring-1 ring-black/15 dark:ring-white/20"
                      style={{ backgroundColor: resolved.fillHex }}
                    />
                    <span className="font-semibold text-foreground">
                      {cond.code}
                    </span>
                    <span>{locale === "es" ? cond.name_es : cond.name_en}</span>
                  </Badge>
                )
              })}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
