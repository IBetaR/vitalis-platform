"use client"

import { useState } from "react"
import { ChevronDown } from "lucide-react"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"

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

const TONE_CLASSES: Record<KpiTone, string> = {
  positive: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  info: "bg-teal-600/10 text-teal-800 dark:text-teal-300",
  warning: "bg-amber-500/12 text-amber-800 dark:text-amber-300",
  neutral: "bg-muted text-muted-foreground",
}

export function StatsGrid({ kpis }: { kpis: DashboardKpiItem[] }) {
  const [openIdx, setOpenIdx] = useState<number | null>(null)

  return (
    <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
      {kpis.map((kpi, idx) => {
        const tone = kpi.tone ?? "neutral"
        const hasBreakdown = Boolean(kpi.breakdown && kpi.breakdown.length > 1)
        const isOpen = openIdx === idx

        return (
          <div
            key={idx}
            className="flex flex-col justify-between rounded-2xl border bg-card p-4 shadow-2xs"
          >
            <div>
              <p className="text-xs font-medium text-muted-foreground sm:text-sm">
                {kpi.label}
              </p>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <h3 className="truncate text-2xl font-bold tracking-tight text-foreground">
                  {kpi.value}
                </h3>
                <span
                  className={`shrink-0 rounded-md px-2 py-0.5 font-mono text-[11px] font-medium ${TONE_CLASSES[tone]}`}
                >
                  {kpi.change}
                </span>
              </div>
            </div>

            {hasBreakdown && kpi.breakdown && (
              <Collapsible
                open={isOpen}
                onOpenChange={(next) => setOpenIdx(next ? idx : null)}
                className="mt-2.5 border-t pt-2"
              >
                <CollapsibleTrigger asChild>
                  <button
                    type="button"
                    className="group flex w-full items-center justify-between text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground"
                  >
                    <span>{kpi.breakdown.length} currencies</span>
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
                      className="flex items-center justify-between rounded-md bg-muted/40 px-2 py-1 font-mono text-[11px]"
                    >
                      <span className="text-muted-foreground">{row.label}</span>
                      <span className="font-semibold text-foreground tabular-nums">
                        {row.value}
                      </span>
                    </div>
                  ))}
                </CollapsibleContent>
              </Collapsible>
            )}
          </div>
        )
      })}
    </div>
  )
}
