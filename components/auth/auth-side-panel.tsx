/**
 * @file auth-side-panel.tsx
 * @description Institutional side panel for authentication screens preserving clean
 * vertical spacing, subtle grid aesthetic, and localized brand & governance highlights.
 */

import { Users, ShieldCheck, FileCheck, type LucideIcon } from "lucide-react"
import { getTranslations } from "next-intl/server"

import { BrandLogo } from "@/components/layout/brand-logo"
import { ClientRegionBadge } from "@/components/auth/client-region-badge"
import { cn } from "@/lib/utils"
import { APP_VERSION } from "@/lib/config/version"

interface Highlight {
  key: "patientManagement" | "calendarSync" | "clinicalReports"
  icon: LucideIcon
}

const HIGHLIGHTS: Highlight[] = [
  { key: "patientManagement", icon: Users },
  { key: "calendarSync", icon: ShieldCheck },
  { key: "clinicalReports", icon: FileCheck },
]

const DELAY_CLASSES = [
  "auth-highlight-delay-1",
  "auth-highlight-delay-2",
  "auth-highlight-delay-3",
] as const

export async function AuthSidePanel() {
  const t = await getTranslations("AuthPanel")
  const tBrand = await getTranslations("Brand")

  return (
    <div className="relative hidden flex-col overflow-hidden border-r bg-muted/40 p-8 lg:flex lg:p-10 xl:p-12">
      {/* Subtle grid background */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.04]"
        style={{
          backgroundImage:
            "linear-gradient(currentColor 1px, transparent 1px), linear-gradient(90deg, currentColor 1px, transparent 1px)",
          backgroundSize: "40px 40px",
        }}
      />

      {/* Top: brand — pinned */}
      <div className="relative z-10">
        <BrandLogo
          size="md"
          showSubtitle
          name={tBrand("name")}
          subtitle={tBrand("subtitle")}
        />
      </div>

      {/* Middle: narrative + highlights */}
      <div className="relative z-10 flex flex-1 flex-col justify-center py-8 xl:py-12">
        <div className="max-w-md space-y-3 lg:max-w-lg xl:max-w-xl">
          <h2 className="text-3xl leading-tight font-bold tracking-tight xl:text-4xl">
            {t("headline")}
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {t("subheadline")}
          </p>
        </div>

        <ul className="mt-8 max-w-md space-y-4 lg:max-w-lg xl:mt-10 xl:max-w-xl">
          {HIGHLIGHTS.map((h, index) => {
            const Icon = h.icon
            return (
              <li
                key={h.key}
                className={cn(
                  "auth-highlight-item flex items-start gap-3",
                  DELAY_CLASSES[index]
                )}
              >
                <div
                  className="auth-icon-breathe mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-teal-500/10 text-teal-700 dark:text-teal-300"
                  style={{ animationDelay: `${index * 400}ms` }}
                >
                  <Icon className="h-4 w-4" aria-hidden />
                </div>
                <div className="space-y-0.5">
                  <div className="text-sm leading-tight font-medium">
                    {t(`highlights.${h.key}.title`)}
                  </div>
                  <div className="text-xs leading-snug text-muted-foreground">
                    {t(`highlights.${h.key}.description`)}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      </div>

      {/* Bottom: region line — pinned */}
      <div className="relative z-10 flex items-center justify-between text-[11px] tracking-[0.15em] text-muted-foreground uppercase">
        <div className="flex items-center gap-3">
          <span
            className="h-1.5 w-1.5 animate-pulse rounded-full bg-teal-600"
            aria-hidden
          />
          <ClientRegionBadge defaultRegion={t("region")} />
        </div>
        <span className="hidden font-mono xl:inline">v{APP_VERSION}</span>
      </div>
    </div>
  )
}
