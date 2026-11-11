// components/layout/site-header.tsx
"use client"

import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { useTranslations } from "next-intl"

import { buttonVariants } from "@/components/ui/button"
import { BrandLogo } from "@/components/layout/brand-logo"
import { LanguageSwitcher } from "@/components/layout/language-switcher"
import { cn } from "@/lib/utils"

interface SiteHeaderProps {
  className?: string
  actions?: React.ReactNode
}

export function SiteHeader({ className, actions }: SiteHeaderProps) {
  const t = useTranslations("SiteHeader")
  const tBrand = useTranslations("Brand")

  return (
    <header
      className={cn(
        "sticky top-0 z-50 w-full shrink-0 border-b bg-background/95 backdrop-blur supports-backdrop-filter:bg-background/60 lg:relative",
        className
      )}
    >
      <div className="container mx-auto flex h-16 items-center justify-between px-4 md:px-6">
        <BrandLogo
          size="md"
          name={tBrand("name")}
          subtitle={tBrand("subtitle")}
        />

        <div className="flex items-center gap-2 md:gap-3">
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
                href="/login"
                className={cn(
                  buttonVariants({ size: "sm" }),
                  "gap-1 bg-emerald-600 text-white hover:bg-emerald-700"
                )}
              >
                {t("getStarted")}
                <ArrowRight className="ml-1 h-3.5 w-3.5" />
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
