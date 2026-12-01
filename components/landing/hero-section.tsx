/**
 * @file hero-section.tsx
 * @description Primary SaaS hero banner for Vitalis Platform presenting
 * multi-professional clinical governance, Zero-PHI notifications, SHA-256
 * consents, AES-256 privacy isolation, and multi-currency ledger operations.
 */

import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { getTranslations } from "next-intl/server"

import { buttonVariants } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { VitalisIcon, type VitalisIconName } from "@/components/ui/vitalis-icon"
import { cn } from "@/lib/utils"

interface HeroSectionProps {
  className?: string
  badgeIconName?: VitalisIconName
  badgeLabel?: string
  primaryCtaLabel?: string
  primaryCtaHref?: string
  secondaryCtaLabel?: string
  secondaryCtaHref?: string
}

const TRUST_ITEMS: { key: string; iconName: VitalisIconName }[] = [
  { key: "multiSpecialty", iconName: "saasPlans" },
  { key: "zeroPhiNotifications", iconName: "notifications" },
  { key: "consentsSha256", iconName: "consents" },
  { key: "securityRls", iconName: "securityLock" },
]

export async function HeroSection({
  className,
  badgeIconName = "brand",
  badgeLabel,
  primaryCtaLabel,
  primaryCtaHref = "/profile-selector",
  secondaryCtaLabel,
  secondaryCtaHref = "#plans",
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
        variant="clinical"
        className="h-auto gap-2 whitespace-normal px-3.5 py-1.5 text-center text-xs font-medium shadow-2xs sm:whitespace-nowrap sm:text-sm"
      >
        <VitalisIcon name={badgeIconName} size="xs" />
        <span>{badgeLabel ?? t("badge")}</span>
      </Badge>

      <h1 className="max-w-5xl text-3xl leading-[1.08] font-bold tracking-tight text-foreground sm:text-5xl lg:text-6xl">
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
            "h-11 gap-2 px-7 text-sm font-semibold sm:h-12 sm:text-base"
          )}
        >
          <span>{primaryCtaLabel ?? t("ctaPrimary")}</span>
          <ArrowRight className="size-4 transition-transform group-hover/button:translate-x-0.5" aria-hidden />
        </Link>

        <Link
          href={secondaryCtaHref}
          className={cn(
            buttonVariants({ size: "lg", variant: "outline" }),
            "h-11 bg-background/85 px-7 text-sm font-medium backdrop-blur-xs sm:h-12 sm:text-base"
          )}
        >
          {secondaryCtaLabel ?? t("ctaSecondary")}
        </Link>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-center gap-x-5 gap-y-2.5 border-t border-border/60 pt-5 text-xs text-muted-foreground sm:text-sm">
        {TRUST_ITEMS.map((item) => (
          <span
            key={item.key}
            className="group inline-flex items-center gap-2 rounded-lg px-2 py-1 font-medium text-foreground/85 transition-colors hover:bg-accent/50"
          >
            <VitalisIcon name={item.iconName} size="sm" interactive />
            <span>{t(`trust.${item.key}`)}</span>
          </span>
        ))}
      </div>
    </div>
  )
}
