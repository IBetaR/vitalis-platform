"use client"

/**
 * @file dental-odontogram-tab.tsx
 * @description Tab 1 of the Dental & Orthodontics Suite: FDI charting controls,
 * interactive SVG odontogram, localized session findings pills, session billing
 * card, and saved sessions history table.
 */

import React, { useMemo } from "react"
import { useTranslations } from "next-intl"
import { ArrowRight, X } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { VitalisIcon } from "@/components/ui/vitalis-icon"
import { FdiSvgOdontogram } from "@/components/dental/fdi-svg-odontogram"
import {
  DentalSessionBillingCard,
  type DentalSessionBillingCardProps,
} from "@/components/dental/dental-session-billing-card"
import type { SavePulseState } from "@/components/dental/dental-suite-shared"
import type {
  DentalCondition,
  DentalFindingStatus,
  DentitionType,
  OdontogramEntryInput,
  ToothSurface,
} from "@/lib/types/dental"

export interface DentalOdontogramTabProps {
  canMutate: boolean
  locale: "en" | "es"
  savePulse: SavePulseState
  isPending: boolean
  dentitionType: DentitionType
  onDentitionTypeChange: (value: DentitionType) => void
  selectedTooth: number | null
  onSelectedToothChange: (value: number | null) => void
  selectedSurface: ToothSurface | null
  conditions: DentalCondition[]
  selectedConditionId: string
  onSelectedConditionIdChange: (value: string) => void
  findingStatus: DentalFindingStatus
  onFindingStatusChange: (value: DentalFindingStatus) => void
  findingNotes: string
  onFindingNotesChange: (value: string) => void
  entries: OdontogramEntryInput[]
  onSelectSurface: (toothFdi: number, surface: ToothSurface) => void
  onApplyFinding: () => void
  onRemoveEntry: (index: number) => void
  billingCardProps: DentalSessionBillingCardProps
  sessionsCount: number
  unpaidSessionsCount: number
  onOpenSessionsTab: () => void
}

export function DentalOdontogramTab({
  canMutate,
  locale,
  savePulse,
  isPending,
  dentitionType,
  onDentitionTypeChange,
  selectedTooth,
  onSelectedToothChange,
  selectedSurface,
  conditions,
  selectedConditionId,
  onSelectedConditionIdChange,
  findingStatus,
  onFindingStatusChange,
  findingNotes,
  onFindingNotesChange,
  entries,
  onSelectSurface,
  onApplyFinding,
  onRemoveEntry,
  billingCardProps,
  sessionsCount,
  unpaidSessionsCount,
  onOpenSessionsTab,
}: DentalOdontogramTabProps) {
  const tDental = useTranslations("DentalSuite")

  const conditionMap = useMemo(
    () => new Map(conditions.map((c) => [c.id, c])),
    [conditions]
  )

  const getLocalizedFindingStatus = (status: DentalFindingStatus): string => {
    switch (status) {
      case "IN_PROGRESS":
        return tDental("statusInProgress")
      case "COMPLETED":
        return tDental("statusCompleted")
      case "DIAGNOSED":
      default:
        return tDental("statusDiagnosed")
    }
  }

  const isSavingOdontogram =
    savePulse === "saving" || (isPending && savePulse !== null)

  const odontogramBorderClass = isSavingOdontogram
    ? "rounded-xl border-2 border-teal-500/80 ring-2 ring-teal-500/25 animate-pulse transition-all duration-300"
    : savePulse === "saved"
      ? "rounded-xl border-2 border-emerald-500 ring-2 ring-emerald-500/20 transition-all duration-300"
      : savePulse === "error"
        ? "rounded-xl border-2 border-destructive ring-2 ring-destructive/20 transition-all duration-300"
        : "rounded-xl border border-teal-500/20 transition-all duration-300"

  return (
    <div className="min-w-0 space-y-4">
      {/* Charting Controls Card (Soft Teal Accent) */}
      {canMutate && (
        <Card className="border-t-2 border-t-teal-500/70 shadow-2xs">
          <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="min-w-0 space-y-1">
              <Label className="text-[11px] text-muted-foreground">
                {tDental("dentition")}
              </Label>
              <Select
                value={dentitionType}
                onValueChange={(v) => onDentitionTypeChange(v as DentitionType)}
              >
                <SelectTrigger className="h-9 w-full min-w-0 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  <SelectGroup>
                    <SelectItem value="PERMANENT">
                      {tDental("dentitionPermanent")}
                    </SelectItem>
                    <SelectItem value="DECIDUOUS">
                      {tDental("dentitionDeciduous")}
                    </SelectItem>
                    <SelectItem value="MIXED">
                      {tDental("dentitionMixed")}
                    </SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            <div className="min-w-0 space-y-1">
              <Label className="text-[11px] text-muted-foreground">
                {tDental("tooth")} / {tDental("surface")} (
                {selectedTooth ?? "-"} / {selectedSurface ?? "WHOLE"})
              </Label>
              <Input
                type="number"
                value={selectedTooth ?? ""}
                onChange={(e) =>
                  onSelectedToothChange(Number(e.target.value) || null)
                }
                placeholder={tDental("fdiPlaceholder")}
                className="h-9 text-xs tabular-nums"
              />
            </div>

            <div className="min-w-0 space-y-1">
              <Label className="text-[11px] text-muted-foreground">
                {tDental("condition")}
              </Label>
              <Select
                value={selectedConditionId}
                onValueChange={onSelectedConditionIdChange}
              >
                <SelectTrigger className="h-9 w-full min-w-0 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  <SelectGroup>
                    {conditions.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="inline-block h-2 w-2 rounded-full"
                            style={{ backgroundColor: c.color_hex }}
                          />
                          {c.code} - {locale === "es" ? c.name_es : c.name_en}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            <div className="min-w-0 space-y-1">
              <Label className="text-[11px] text-muted-foreground">
                {tDental("status")}
              </Label>
              <Select
                value={findingStatus}
                onValueChange={(v) =>
                  onFindingStatusChange(v as DentalFindingStatus)
                }
              >
                <SelectTrigger className="h-9 w-full min-w-0 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  <SelectGroup>
                    <SelectItem value="DIAGNOSED">
                      {tDental("statusDiagnosed")}
                    </SelectItem>
                    <SelectItem value="IN_PROGRESS">
                      {tDental("statusInProgress")}
                    </SelectItem>
                    <SelectItem value="COMPLETED">
                      {tDental("statusCompleted")}
                    </SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-end sm:col-span-2 lg:col-span-1">
              <Button
                type="button"
                onClick={onApplyFinding}
                className="h-9 w-full bg-teal-600 text-xs font-semibold text-white hover:bg-teal-700 dark:bg-teal-600 dark:hover:bg-teal-500"
              >
                {tDental("applyFinding")}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Interactive FDI SVG Odontogram */}
      <div className={odontogramBorderClass}>
        <FdiSvgOdontogram
          dentitionType={dentitionType}
          entries={entries}
          conditions={conditions}
          selectedTooth={canMutate ? selectedTooth : null}
          selectedSurface={canMutate ? selectedSurface : null}
          locale={locale}
          readOnly={!canMutate}
          onSelectSurface={onSelectSurface}
        />
      </div>

      {/* Active Session Findings Card (Soft Amber Accent) */}
      <Card className="border-l-2 border-l-amber-500/70 shadow-2xs">
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <VitalisIcon name="records" size="sm" />
              <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {tDental("sessionFindings")}
              </span>
              <Badge variant="secondary" className="text-[11px] tabular-nums">
                {entries.length}
              </Badge>
            </div>
            {canMutate && (
              <Input
                type="text"
                value={findingNotes}
                onChange={(e) => onFindingNotesChange(e.target.value)}
                placeholder={tDental("findingNotePlaceholder")}
                className="h-8 w-full text-xs sm:w-72"
              />
            )}
          </div>

          {entries.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {entries.map((entry, idx) => {
                const cond = conditionMap.get(entry.condition_id)
                return (
                  <Badge
                    key={`${entry.tooth_fdi}-${entry.surface}-${entry.condition_id}-${idx}`}
                    variant="outline"
                    className="gap-1.5 rounded-full bg-muted/50 py-1 pr-2 pl-2.5 text-xs font-normal"
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/15 dark:ring-white/20"
                      style={{
                        backgroundColor: cond?.color_hex ?? "#ef4444",
                      }}
                    />
                    <strong className="tabular-nums">{entry.tooth_fdi}</strong>
                    <span className="text-muted-foreground">
                      [{entry.surface}]
                    </span>
                    <span>{cond?.code ?? entry.condition_id}</span>
                    <span className="text-[10px] text-muted-foreground">
                      ({getLocalizedFindingStatus(entry.status)})
                    </span>
                    {canMutate && (
                      <button
                        type="button"
                        onClick={() => onRemoveEntry(idx)}
                        className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-destructive/15 hover:text-destructive"
                        aria-label={tDental("removeFinding")}
                      >
                        <X className="h-3 w-3" aria-hidden />
                      </button>
                    )}
                  </Badge>
                )
              })}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              {tDental("noFindingsYet")}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Session Summary & Itemized Billing Card */}
      {canMutate && <DentalSessionBillingCard {...billingCardProps} />}

      {/* Clean Shortcut Strip to Separated Sessions & Billing Tab */}
      <Card className="border-l-2 border-l-indigo-500/70 bg-muted/20 shadow-2xs">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-3.5 sm:p-4">
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <VitalisIcon name="ledger" size="sm" />
            <span className="font-semibold text-foreground">
              {tDental("savedSessionsTitle", { count: sessionsCount })}
            </span>
            {unpaidSessionsCount > 0 && (
              <Badge
                variant="outline"
                className="border-amber-500/35 bg-amber-500/12 text-xs font-semibold text-amber-700 dark:text-amber-300"
              >
                {tDental("sessionsManager.kpiUnpaidSessions", {
                  count: unpaidSessionsCount,
                })}
              </Badge>
            )}
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onOpenSessionsTab}
            className="h-8 gap-1.5 text-xs font-semibold"
          >
            <span>{tDental("sessionsManager.openSessionsTabCta")}</span>
            <ArrowRight className="size-3.5" />
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
