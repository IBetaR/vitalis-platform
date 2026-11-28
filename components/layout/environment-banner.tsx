"use client"

/**
 * @file environment-banner.tsx
 * @description Non-intrusive top clinical environment safety banner displayed
 * automatically on pre-production channels (`ALPHA`, `BETA`, `RC`, or local
 * `DEV` when `NEXT_PUBLIC_SHOW_ENV_BANNER=true`) so staff and beta clinics
 * never mistake staging data for live production clinical records.
 */

import { useTranslations } from "next-intl"
import { FlaskConical, ShieldAlert } from "lucide-react"
import {
  APP_BUILD_STAGE,
  APP_COMMIT_HASH,
  APP_ENV,
  APP_IS_PRODUCTION,
  APP_VERSION,
} from "@/lib/config/version"
import { cn } from "@/lib/utils"

const STAGE_STYLES: Record<string, string> = {
  ALPHA:
    "border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-200",
  BETA:
    "border-amber-500/35 bg-amber-500/12 text-amber-900 dark:text-amber-200",
  RC:
    "border-violet-500/35 bg-violet-500/12 text-violet-900 dark:text-violet-200",
  STAGING:
    "border-sky-500/35 bg-sky-500/12 text-sky-900 dark:text-sky-200",
  DEV:
    "border-sky-500/30 bg-sky-500/10 text-sky-900 dark:text-sky-200",
}

export function EnvironmentBanner({ className }: { className?: string }) {
  const t = useTranslations("EnvironmentBanner")

  const showInDev =
    APP_ENV === "development" &&
    process.env.NEXT_PUBLIC_SHOW_ENV_BANNER === "true"

  if (APP_IS_PRODUCTION || (APP_ENV === "development" && !showInDev)) {
    return null
  }

  const stageKey = APP_BUILD_STAGE in STAGE_STYLES ? APP_BUILD_STAGE : "BETA"
  const Icon = APP_BUILD_STAGE === "ALPHA" ? ShieldAlert : FlaskConical

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex shrink-0 flex-wrap items-center justify-center gap-x-2.5 gap-y-1 border-b px-3 py-1.5 text-center text-[11px] font-medium",
        STAGE_STYLES[stageKey],
        className
      )}
    >
      <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold tracking-wider uppercase">
        <Icon className="size-3.5 shrink-0" aria-hidden />
        <span>
          {APP_BUILD_STAGE} · v{APP_VERSION} ({APP_COMMIT_HASH})
        </span>
      </span>
      <span className="opacity-90">{t("nonProductionNotice")}</span>
    </div>
  )
}
