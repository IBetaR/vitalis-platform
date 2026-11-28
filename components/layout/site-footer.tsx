/**
 * @file site-footer.tsx
 * @description Institutional footer displaying brand copyright, build version,
 * security posture badge, and development attribution.
 */

import { getTranslations } from "next-intl/server"
import { ShieldCheck } from "lucide-react"

import { BrandLogo } from "@/components/layout/brand-logo"
import { cn } from "@/lib/utils"
import { APP_BUILD_STAGE, APP_VERSION } from "@/lib/config/version"

interface SiteFooterProps {
  className?: string
  hideCredit?: boolean
}

export async function SiteFooter({ className, hideCredit }: SiteFooterProps) {
  const t = await getTranslations("SiteFooter")
  const d = await getTranslations("DeveloperTeamData")
  const tBrand = await getTranslations("Brand")
  const currentYear = new Date().getFullYear()

  return (
    <footer
      className={cn(
        "mt-auto shrink-0 border-t bg-background/95 backdrop-blur-xs",
        className
      )}
    >
      <div className="container mx-auto flex flex-col items-center justify-between gap-4 px-4 py-6 text-xs text-muted-foreground lg:flex-row lg:py-4">
        <div className="flex flex-wrap items-center justify-center gap-2.5 sm:justify-start">
          <BrandLogo
            size="sm"
            showText={false}
            href={undefined}
            name={tBrand("name")}
            subtitle=""
          />
          <span className="font-medium text-foreground/90">
            © {currentYear} {tBrand("name")}
          </span>
          <span
            className={cn(
              "rounded px-1.5 py-0.5 font-mono text-[10px] font-medium",
              APP_BUILD_STAGE === "PROD"
                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                : APP_BUILD_STAGE === "BETA" || APP_BUILD_STAGE === "RC"
                  ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                  : APP_BUILD_STAGE === "ALPHA"
                    ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                    : "bg-sky-500/15 text-sky-700 dark:text-sky-300"
            )}
          >
            v{APP_VERSION}
            {APP_BUILD_STAGE !== "PROD" ? ` (${APP_BUILD_STAGE})` : ""}
          </span>
          <span className="inline-flex items-center gap-1 rounded border border-border/60 bg-muted/40 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            <ShieldCheck
              className="h-3 w-3 text-emerald-600 dark:text-emerald-400"
              aria-hidden
            />
            RBAC · RLS
          </span>
        </div>

        <p className="max-w-lg text-center leading-relaxed">{t("tagline")}</p>

        {!hideCredit && (
          <div className="flex shrink-0 items-center gap-1.5 font-medium text-foreground/80">
            <span>{t("developedBy")}</span>
            <span className="text-emerald-600 dark:text-emerald-400">
              {d("core")}
            </span>
          </div>
        )}
      </div>
    </footer>
  )
}
