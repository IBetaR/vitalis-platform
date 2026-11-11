// components/landing/hero-section.tsx
import Link from "next/link"
import { ArrowRight, Activity, type LucideIcon } from "lucide-react"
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
  primaryCtaHref = "/login",
  secondaryCtaLabel,
  secondaryCtaHref = "#features",
}: HeroSectionProps) {
  const t = await getTranslations("Landing")

  return (
    <div
      className={cn(
        "flex flex-col items-center gap-4 text-center md:gap-5",
        className
      )}
    >
      <Badge
        variant="secondary"
        className="border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
      >
        <BadgeIcon className="mr-1.5 h-3.5 w-3.5" aria-hidden />
        {badgeLabel ?? t("badge")}
      </Badge>

      <h1 className="max-w-4xl text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl lg:text-5xl xl:text-6xl">
        {t("headline")}
      </h1>

      <p className="max-w-2xl text-sm text-muted-foreground sm:text-base md:text-lg">
        {t("subheadline")}
      </p>

      <div className="flex w-full flex-col gap-2 pt-1 sm:w-auto sm:flex-row sm:gap-3">
        <Link
          href={primaryCtaHref}
          className={cn(
            buttonVariants({ size: "lg" }),
            "gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
          )}
        >
          {primaryCtaLabel ?? t("ctaPrimary")}
          <ArrowRight className="h-4 w-4" />
        </Link>
        <Link
          href={secondaryCtaHref}
          className={buttonVariants({ size: "lg", variant: "outline" })}
        >
          {secondaryCtaLabel ?? t("ctaSecondary")}
        </Link>
      </div>
    </div>
  )
}
