/**
 * @file hero-section.tsx
 * @description Primary hero banner for Vitalis Platform presenting clinical governance,
 * multi-specialty coordination, clinic inventory, SHA-256 consents, and privacy-by-design.
 */

import Link from "next/link"
import {
  ArrowRight,
  Activity,
  ShieldCheck,
  Users,
  FileCheck2,
  PackageCheck,
  type LucideIcon,
} from "lucide-react"
import { getTranslations } from "next-intl/server"

import { buttonVariants } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

interface HeroSectionProps {
  className?: string
  badgeIcon?: LucideIcon
  badgeLabel?: string
  primaryCtaLabel?: string
  primaryCtaHref?: string
  secondaryCtaLabel?: string
  secondaryCtaHref?: string
}

export async function HeroSection({
  className,
  badgeIcon: BadgeIcon = Activity,
  badgeLabel,
  primaryCtaLabel,
  primaryCtaHref = "/profile-selector",
  secondaryCtaLabel,
  secondaryCtaHref = "#features",
}: HeroSectionProps) {
  const t = await getTranslations("Landing")

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-5 text-center lg:gap-6",
        className
      )}
    >
      <Badge
        variant="secondary"
        className="border-teal-500/30 bg-teal-500/10 px-3.5 py-1 text-xs font-medium text-teal-700 sm:text-sm dark:text-teal-300"
      >
        <BadgeIcon className="mr-1.5 h-4 w-4 shrink-0" aria-hidden />
        <span>{badgeLabel ?? t("badge")}</span>
      </Badge>

      <h1 className="max-w-5xl text-3xl leading-[1.1] font-bold tracking-tight text-foreground sm:text-5xl lg:text-6xl">
        {t("headline")}
      </h1>

      <p className="max-w-3xl text-base leading-relaxed text-muted-foreground sm:text-lg lg:text-xl">
        {t("subheadline")}
      </p>

      <div className="flex w-full flex-col gap-3 pt-1 sm:w-auto sm:flex-row sm:gap-4">
        <Link
          href={primaryCtaHref}
          className={cn(
            buttonVariants({ size: "lg" }),
            "h-11 gap-2 bg-teal-600 px-7 text-sm font-medium text-white shadow-xs transition-colors hover:bg-teal-700 sm:h-12 sm:text-base"
          )}
        >
          <span>{primaryCtaLabel ?? t("ctaPrimary")}</span>
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>

        <Link
          href={secondaryCtaHref}
          className={cn(
            buttonVariants({ size: "lg", variant: "outline" }),
            "h-11 bg-background/80 px-7 text-sm font-medium backdrop-blur-xs sm:h-12 sm:text-base"
          )}
        >
          {secondaryCtaLabel ?? t("ctaSecondary")}
        </Link>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-center gap-x-6 gap-y-2.5 border-t border-border/60 pt-5 text-xs text-muted-foreground sm:text-sm">
        <span className="inline-flex items-center gap-2">
          <Users
            className="h-4 w-4 text-sky-600 dark:text-sky-400"
            aria-hidden
          />
          <span>{t("trust.multiSpecialty")}</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <PackageCheck
            className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
            aria-hidden
          />
          <span>{t("trust.inventoryCosting")}</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <FileCheck2
            className="h-4 w-4 text-violet-600 dark:text-violet-400"
            aria-hidden
          />
          <span>{t("trust.consentsSha256")}</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <ShieldCheck
            className="h-4 w-4 text-teal-600 dark:text-teal-400"
            aria-hidden
          />
          <span>{t("trust.securityRls")}</span>
        </span>
      </div>
    </div>
  )
}
