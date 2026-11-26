"use client"

/**
 * @file stats-grid.tsx
 * @description KPI summary cards built with shadcn/ui Card, Badge, and Collapsible
 * featuring soft tone-matched top accents and localized multi-currency breakdowns.
 */

import { useState } from "react"
import { useTranslations } from "next-intl"
import { ChevronDown } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import { cn } from "@/lib/utils"

export type KpiTone = "positive" | "info" | "warning" | "neutral"

export interface KpiBreakdownRow {
  label: string
  value: string
}

export interface DashboardKpiItem {
  label: string
  value: string
  change: string
  tone?: KpiTone
  breakdown?: KpiBreakdownRow[]
}

const TONE_BADGE_CLASSES: Record<KpiTone, string> = {
  positive:
    "border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
  info: "border-teal-500/30 bg-teal-500/12 text-teal-800 dark:text-teal-300",
  warning:
    "border-amber-500/35 bg-amber-500/12 text-amber-800 dark:text-amber-300",
  neutral: "border-border bg-muted/60 text-muted-foreground",
}

const TONE_CARD_CLASSES: Record<KpiTone, string> = {
  positive: "border-t-2 border-t-emerald-500/70 bg-emerald-500/[0.02]",
  info: "border-t-2 border-t-teal-500/70 bg-teal-500/[0.02]",
  warning: "border-t-2 border-t-amber-500/70 bg-amber-500/[0.02]",
  neutral: "border-t-2 border-t-slate-400/50",
}

export function StatsGrid({ kpis }: { kpis: DashboardKpiItem[] }) {
  const t = useTranslations("Dashboard.statsGrid")
  const [openIdx, setOpenIdx] = useState<number | null>(null)

  return (
    <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
      {kpis.map((kpi, idx) => {
        const tone = kpi.tone ?? "neutral"
        const hasBreakdown = Boolean(kpi.breakdown && kpi.breakdown.length > 1)
        const isOpen = openIdx === idx

        return (
          <Card
            key={idx}
            className={cn(
              "flex flex-col justify-between shadow-2xs transition-shadow hover:shadow-xs",
              TONE_CARD_CLASSES[tone]
            )}
          >
            <CardContent className="flex flex-1 flex-col justify-between p-4">
              <div>
                <p className="text-xs font-medium text-muted-foreground sm:text-sm">
                  {kpi.label}
                </p>
                <div className="mt-2 flex items-baseline justify-between gap-2">
                  <h3 className="truncate text-2xl font-bold tracking-tight text-foreground tabular-nums">
                    {kpi.value}
                  </h3>
                  <Badge
                    variant="outline"
                    className={cn(
                      "shrink-0 font-mono text-[11px] font-medium",
                      TONE_BADGE_CLASSES[tone]
                    )}
                  >
                    {kpi.change}
                  </Badge>
                </div>
              </div>

              {hasBreakdown && kpi.breakdown && (
                <Collapsible
                  open={isOpen}
                  onOpenChange={(next) => setOpenIdx(next ? idx : null)}
                  className="mt-3 border-t border-border/70 pt-2"
                >
                  <CollapsibleTrigger asChild>
                    <button
                      type="button"
                      className="group flex w-full items-center justify-between text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground"
                    >
                      <span>
                        {t("currenciesCount", { count: kpi.breakdown.length })}
                      </span>
                      <ChevronDown
                        className="h-3.5 w-3.5 transition-transform duration-200 group-data-open:rotate-180"
                        aria-hidden
                      />
                    </button>
                  </CollapsibleTrigger>

                  <CollapsibleContent className="mt-1.5 space-y-1">
                    {kpi.breakdown.map((row) => (
                      <div
                        key={row.label}
                        className="flex items-center justify-between rounded-md bg-muted/45 px-2 py-1 font-mono text-[11px]"
                      >
                        <span className="text-muted-foreground">
                          {row.label}
                        </span>
                        <span className="font-semibold text-foreground tabular-nums">
                          {row.value}
                        </span>
                      </div>
                    ))}
                  </CollapsibleContent>
                </Collapsible>
              )}
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}
