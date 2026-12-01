"use client"

import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { useTranslations } from "next-intl"

import { buttonVariants } from "@/components/ui/button"
import { BrandLogo } from "@/components/layout/brand-logo"
import { LanguageSwitcher } from "@/components/layout/language-switcher"
import { ThemeToggle } from "@/components/layout/theme-toggle"
import { cn } from "@/lib/utils"

interface SiteHeaderProps {
  className?: string
  actions?: React.ReactNode
  showNav?: boolean
}

const NAV_ANCHORS = [
  { key: "capabilities", href: "/#features" },
  { key: "specialties", href: "/#highlights" },
  { key: "security", href: "/#security" },
  { key: "financials", href: "/#financials" },
  { key: "plans", href: "/#plans" },
] as const

export function SiteHeader({
  className,
  actions,
  showNav = true,
}: SiteHeaderProps) {
  const t = useTranslations("SiteHeader")
  const tBrand = useTranslations("Brand")

  return (
    <header
      className={cn(
        "sticky top-0 z-50 w-full shrink-0 border-b border-border/80 bg-background/95 backdrop-blur supports-backdrop-filter:bg-background/70",
        className
      )}
    >
      <div className="container mx-auto flex h-16 items-center justify-between gap-4 px-4 md:px-6">
        <BrandLogo
          size="md"
          name={tBrand("name")}
          subtitle={tBrand("subtitle")}
        />

        {showNav && (
          <nav
            aria-label={t("nav.ariaLabel")}
            className="hidden items-center gap-1 lg:flex"
          >
            {NAV_ANCHORS.map((item) => (
              <Link
                key={item.key}
                href={item.href}
                className="rounded-lg px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent/65 hover:text-foreground"
              >
                {t(`nav.${item.key}`)}
              </Link>
            ))}
          </nav>
        )}

        <div className="flex items-center gap-2 md:gap-2.5">
          <ThemeToggle />

          <LanguageSwitcher />

          {actions ?? (
            <>
              <Link
                href="/login"
                className={buttonVariants({ variant: "ghost", size: "sm" })}
              >
                {t("signIn")}
              </Link>
              <Link
                href="/profile-selector"
                className={cn(buttonVariants({ size: "sm" }), "gap-1.5")}
              >
                <span>{t("getStarted")}</span>
                <ArrowRight className="size-3.5 transition-transform group-hover/button:translate-x-0.5" aria-hidden />
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
