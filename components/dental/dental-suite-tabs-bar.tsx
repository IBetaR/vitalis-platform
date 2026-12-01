"use client"

/**
 * @file dental-suite-tabs-bar.tsx
 * @description Mobile-first, soft color-coded TabsList bar for switching between
 * the 5 modules of the Full Dental & Orthodontics Suite using VitalisIcon.
 */

import { useTranslations } from "next-intl"
import { Badge } from "@/components/ui/badge"
import { TabsList, TabsTrigger } from "@/components/ui/tabs"
import { VitalisIcon, type VitalisIconName } from "@/components/ui/vitalis-icon"
import type { SuiteTab } from "@/components/dental/dental-suite-shared"

interface DentalSuiteTabsBarProps {
  canMutate: boolean
  loadingSuite: boolean
  counts?: Partial<Record<SuiteTab, number>>
}

const SUITE_TABS: Array<{
  value: SuiteTab
  iconName: VitalisIconName
  labelKey:
    | "odontogramTab"
    | "sessionsTab"
    | "comparatorTab"
    | "orthodonticsTab"
    | "periodontogramTab"
    | "quotesTab"
    | "consentsTab"
  activeClass: string
}> = [
  {
    value: "odontogram",
    iconName: "odontology",
    labelKey: "odontogramTab",
    activeClass:
      "data-[state=active]:border-teal-500/35 data-[state=active]:bg-teal-500/12 data-[state=active]:text-teal-700 dark:data-[state=active]:text-teal-300",
  },
  {
    value: "sessions",
    iconName: "ledger",
    labelKey: "sessionsTab",
    activeClass:
      "data-[state=active]:border-amber-500/35 data-[state=active]:bg-amber-500/12 data-[state=active]:text-amber-700 dark:data-[state=active]:text-amber-300",
  },
  {
    value: "comparator",
    iconName: "comparator",
    labelKey: "comparatorTab",
    activeClass:
      "data-[state=active]:border-sky-500/35 data-[state=active]:bg-sky-500/12 data-[state=active]:text-sky-700 dark:data-[state=active]:text-sky-300",
  },
  {
    value: "orthodontics",
    iconName: "orthodontics",
    labelKey: "orthodonticsTab",
    activeClass:
      "data-[state=active]:border-indigo-500/35 data-[state=active]:bg-indigo-500/12 data-[state=active]:text-indigo-700 dark:data-[state=active]:text-indigo-300",
  },
  {
    value: "periodontogram",
    iconName: "odontology",
    labelKey: "periodontogramTab",
    activeClass:
      "data-[state=active]:border-rose-500/35 data-[state=active]:bg-rose-500/12 data-[state=active]:text-rose-700 dark:data-[state=active]:text-rose-300",
  },
  {
    value: "quotes",
    iconName: "benefits",
    labelKey: "quotesTab",
    activeClass:
      "data-[state=active]:border-emerald-500/35 data-[state=active]:bg-emerald-500/12 data-[state=active]:text-emerald-700 dark:data-[state=active]:text-emerald-300",
  },
  {
    value: "consents",
    iconName: "consents",
    labelKey: "consentsTab",
    activeClass:
      "data-[state=active]:border-violet-500/35 data-[state=active]:bg-violet-500/12 data-[state=active]:text-violet-700 dark:data-[state=active]:text-violet-300",
  },
]

export function DentalSuiteTabsBar({
  canMutate,
  loadingSuite,
  counts,
}: DentalSuiteTabsBarProps) {
  const tCommon = useTranslations("Common")
  const tDental = useTranslations("DentalSuite")

  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-border bg-card p-2 shadow-2xs sm:p-2.5">
      <TabsList
        aria-label={tDental("suiteAriaLabel")}
        className="h-auto w-full flex-wrap justify-start gap-1.5 bg-muted/50 p-1 sm:w-auto"
      >
        {SUITE_TABS.map((tab) => {
          const count = counts?.[tab.value]
          return (
            <TabsTrigger
              key={tab.value}
              value={tab.value}
              className={`group min-h-9 gap-1.5 rounded-lg border border-transparent px-3 py-1.5 text-xs font-medium transition-all data-[state=active]:shadow-2xs ${tab.activeClass}`}
            >
              <VitalisIcon name={tab.iconName} size="sm" interactive />
              <span>{tDental(tab.labelKey)}</span>
              {typeof count === "number" && count > 0 && (
                <Badge
                  variant="secondary"
                  className="ml-0.5 h-4 min-w-4 px-1 font-mono text-[10px] tabular-nums"
                >
                  {count}
                </Badge>
              )}
            </TabsTrigger>
          )
        })}
      </TabsList>

      <div className="flex items-center gap-2">
        {!canMutate && (
          <Badge
            variant="secondary"
            className="text-[11px] font-medium text-muted-foreground"
          >
            {tDental("readOnlyBadge")}
          </Badge>
        )}
        {loadingSuite && (
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="h-2 w-2 animate-pulse rounded-full bg-teal-500" />
            {tCommon("loading")}
          </span>
        )}
      </div>
    </div>
  )
}
