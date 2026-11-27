"use client"

/**
 * @file dental-context-strip.tsx
 * @description Quick clinical context summary strip rendered above the
 * Full Dental & Orthodontics Suite showing Target Tooth, Procedure Type, and Notes/Plan.
 */

import { useTranslations } from "next-intl"
import { Card, CardContent } from "@/components/ui/card"
import { VitalisIcon } from "@/components/ui/vitalis-icon"

export interface DentalContextStripProps {
  targetTooth: number | string | null | undefined
  procedureType?: string | null
  notesAndPlan?: string | null
}

export function DentalContextStrip({
  targetTooth,
  procedureType,
  notesAndPlan,
}: DentalContextStripProps) {
  const tDental = useTranslations("DentalSuite")
  const resolvedNotes = notesAndPlan || tDental("noObservations")

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
      <Card className="border-l-2 border-l-teal-500/75 bg-teal-500/3 shadow-2xs lg:col-span-3">
        <CardContent className="flex items-start gap-3 p-3.5">
          <VitalisIcon name="odontology" size="lg" />
          <div className="min-w-0">
            <span className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
              {tDental("targetToothLabel")}
            </span>
            <p className="mt-0.5 truncate font-semibold text-foreground tabular-nums">
              {targetTooth ?? tDental("generalInspection")}
            </p>
          </div>
        </CardContent>
      </Card>

      <Card className="border-l-2 border-l-sky-500/75 bg-sky-500/3 shadow-2xs lg:col-span-3">
        <CardContent className="flex items-start gap-3 p-3.5">
          <VitalisIcon name="appointments" size="lg" />
          <div className="min-w-0">
            <span className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
              {tDental("procedureTypeLabel")}
            </span>
            <p className="mt-0.5 truncate font-semibold text-foreground">
              {procedureType || tDental("routineCheckup")}
            </p>
          </div>
        </CardContent>
      </Card>

      <Card className="border-l-2 border-l-slate-400/70 bg-muted/25 shadow-2xs sm:col-span-2 lg:col-span-6">
        <CardContent className="flex items-start gap-3 p-3.5">
          <VitalisIcon name="records" size="lg" />
          <div className="min-w-0">
            <span className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
              {tDental("notesAndPlanLabel")}
            </span>
            <p
              className="mt-0.5 line-clamp-2 text-foreground/90"
              title={resolvedNotes}
            >
              {resolvedNotes}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
