/**
 * @file site-footer.tsx
 * @description Institutional editorial footer for Vitalis Platform featuring
 * light/dark horizontal SVG brand lockups, live client region node badge,
 * SaaS navigation columns, security posture indicator, and channel-aware
 * SemVer build metadata (`APP_VERSION`, `APP_BUILD_STAGE`, `APP_COMMIT_HASH`).
 */

import Link from "next/link"
import { getTranslations } from "next-intl/server"
import { ArrowUpRight, ShieldCheck } from "lucide-react"

import { BrandLogo } from "@/components/layout/brand-logo"
import { ClientRegionBadge } from "@/components/dashboard/client-region-badge"
import {
  APP_BUILD_STAGE,
  APP_COMMIT_HASH,
  APP_VERSION,
} from "@/lib/config/version"
import { cn } from "@/lib/utils"

interface SiteFooterProps {
  className?: string
  hideCredit?: boolean
  variant?: "full" | "compact"
}

function stageBadgeClass() {
  if (APP_BUILD_STAGE === "PROD") {
    return "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
  }
  if (APP_BUILD_STAGE === "BETA" || APP_BUILD_STAGE === "RC") {
    return "bg-amber-500/15 text-amber-700 dark:text-amber-300"
  }
  if (APP_BUILD_STAGE === "ALPHA") {
    return "bg-rose-500/15 text-rose-700 dark:text-rose-300"
  }
  return "bg-sky-500/15 text-sky-700 dark:text-sky-300"
}

export async function SiteFooter({
  className,
  hideCredit,
  variant = "full",
}: SiteFooterProps) {
  const t = await getTranslations("SiteFooter")
  const tNav = await getTranslations("SiteHeader.nav")
  const d = await getTranslations("DeveloperTeamData")
  const tBrand = await getTranslations("Brand")
  const year = new Date().getFullYear()

  if (variant === "compact") {
    return (
      <footer
        className={cn(
          "relative mt-auto shrink-0 border-t border-border/80 bg-background/95 antialiased backdrop-blur-xs",
          className
        )}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-primary/40 to-transparent"
        />
        <div className="container mx-auto flex flex-col items-center justify-between gap-3 px-4 py-4 text-xs text-muted-foreground sm:flex-row">
          <div className="flex flex-wrap items-center justify-center gap-2.5 sm:justify-start">
            <BrandLogo
              size="sm"
              showText={false}
              href="/"
              name={tBrand("name")}
              subtitle=""
            />
            <span className="font-medium text-foreground/90">
              {t("rights", { year })}
            </span>
            <span
              title={`v${APP_VERSION} (${APP_BUILD_STAGE}) · ${APP_COMMIT_HASH}`}
              className={cn(
                "rounded px-1.5 py-0.5 font-mono text-[10px] font-medium",
                stageBadgeClass()
              )}
            >
              v{APP_VERSION}
              {APP_BUILD_STAGE !== "PROD" ? ` (${APP_BUILD_STAGE})` : ""}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 font-mono text-[11px]">
            <span className="inline-flex items-center gap-1 text-muted-foreground">
              <ShieldCheck className="size-3 text-primary" aria-hidden />
              <span>{t("securityNote")}</span>
            </span>
            {!hideCredit && (
              <>
                <span aria-hidden="true" className="opacity-40">
                  ·
                </span>
                <span className="font-sans text-xs font-medium text-foreground/80">
                  {t("developedBy")}{" "}
                  <span className="text-primary">{d("core")}</span>
                </span>
              </>
            )}
          </div>
        </div>
      </footer>
    )
  }

  return (
    <footer
      className={cn(
        "relative mt-auto shrink-0 overflow-hidden border-t border-border/80 bg-muted/45 text-foreground antialiased dark:bg-card/55",
        className
      )}
    >
      {/* Subtle Clinical Teal top specular bookend line */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-primary/45 to-transparent"
      />

      <div className="relative mx-auto max-w-360 px-4 py-12 sm:px-6 lg:px-10">
        <div className="grid gap-8 md:grid-cols-4">
          {/* Brand, description & live regional clinical node */}
          <div className="space-y-3.5 md:col-span-2">
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/"
                className="inline-flex items-center overflow-hidden rounded-lg ring-1 ring-border/70 transition-opacity hover:opacity-90"
              >
                <img
                  src="/brand/vitalis-logo-horizontal-light.svg"
                  alt={tBrand("name")}
                  width={220}
                  height={40}
                  className="h-10 w-auto dark:hidden"
                />
                <img
                  src="/brand/vitalis-logo-horizontal-dark.svg"
                  alt={tBrand("name")}
                  width={220}
                  height={40}
                  className="hidden h-10 w-auto dark:block"
                />
              </Link>
              <span className="inline-flex items-center gap-1 rounded-md border border-primary/25 bg-primary/8 px-2 py-0.5 font-mono text-[11px] font-medium text-primary">
                <ShieldCheck className="size-3" aria-hidden />
                <span>{t("securityNote")}</span>
              </span>
            </div>

            <p className="max-w-md text-sm/relaxed text-muted-foreground">
              {t("tagline")}
            </p>

            <div className="pt-1">
              <div className="inline-flex items-center rounded-lg border border-border/70 bg-background/80 px-2.5 py-1.5 text-xs font-medium text-muted-foreground shadow-2xs">
                <ClientRegionBadge defaultRegion={t("defaultRegion")} />
              </div>
            </div>
          </div>

          {/* Column 3: Clinical SaaS Platform sections */}
          <div className="space-y-3">
            <h3 className="font-mono text-xs font-semibold tracking-wider text-foreground uppercase">
              {t("platformHeading")}
            </h3>
            <ul className="space-y-2.5 text-sm text-muted-foreground">
              <li>
                <Link
                  href="/#features"
                  className="transition-colors hover:text-primary"
                >
                  {tNav("capabilities")}
                </Link>
              </li>
              <li>
                <Link
                  href="/#highlights"
                  className="transition-colors hover:text-primary"
                >
                  {tNav("specialties")}
                </Link>
              </li>
              <li>
                <Link
                  href="/#security"
                  className="transition-colors hover:text-primary"
                >
                  {tNav("security")}
                </Link>
              </li>
              <li>
                <Link
                  href="/#financials"
                  className="transition-colors hover:text-primary"
                >
                  {tNav("financials")}
                </Link>
              </li>
              <li>
                <Link
                  href="/#plans"
                  className="transition-colors hover:text-primary"
                >
                  {tNav("plans")}
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 4: Access & Portals */}
          <div className="space-y-3">
            <h3 className="font-mono text-xs font-semibold tracking-wider text-foreground uppercase">
              {t("accessHeading")}
            </h3>
            <ul className="space-y-2.5 text-sm text-muted-foreground">
              <li>
                <Link
                  href="/profile-selector"
                  className="inline-flex items-center gap-1 transition-colors hover:text-primary"
                >
                  <span>{t("links.roleWorkspaces")}</span>
                  <ArrowUpRight className="size-3.5" aria-hidden />
                </Link>
              </li>
              <li>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1 transition-colors hover:text-primary"
                >
                  <span>{t("links.signIn")}</span>
                  <ArrowUpRight className="size-3.5" aria-hidden />
                </Link>
              </li>
              <li>
                <Link
                  href="/dashboard"
                  className="inline-flex items-center gap-1 transition-colors hover:text-primary"
                >
                  <span>{t("links.clinicalDashboard")}</span>
                  <ArrowUpRight className="size-3.5" aria-hidden />
                </Link>
              </li>
              <li>
                <Link
                  href="/dashboard/notifications"
                  className="inline-flex items-center gap-1 transition-colors hover:text-primary"
                >
                  <span>{t("links.notificationsCenter")}</span>
                  <ArrowUpRight className="size-3.5" aria-hidden />
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Copyright, Attribution & SemVer Build Metadata Bar */}
        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-border/70 pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p>{t("rights", { year })}</p>
            {!hideCredit && (
              <>
                <span aria-hidden="true" className="opacity-40">
                  ·
                </span>
                <span className="font-medium text-foreground/80">
                  {t("developedBy")}{" "}
                  <span className="text-primary">{d("core")}</span>
                </span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
            <span>{t("platformNote")}</span>
            <span aria-hidden="true" className="opacity-40">
              ·
            </span>
            <span
              title={`v${APP_VERSION} (${APP_BUILD_STAGE}) · ${APP_COMMIT_HASH}`}
              className={cn(
                "rounded px-1.5 py-0.5 text-[10px] font-medium transition-opacity hover:opacity-100",
                stageBadgeClass()
              )}
            >
              v{APP_VERSION}
              {APP_BUILD_STAGE !== "PROD" ? ` (${APP_BUILD_STAGE})` : ""}
            </span>
          </div>
        </div>
      </div>
    </footer>
  )
}
