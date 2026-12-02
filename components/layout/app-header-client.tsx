"use client"

import type { ReactNode } from "react"
import { useTranslations } from "next-intl"

import { BrandLogo } from "@/components/layout/brand-logo"
import { LanguageSwitcher } from "@/components/layout/language-switcher"
import { MobileNav } from "@/components/layout/mobile-nav"
import { ThemeToggle } from "@/components/layout/theme-toggle"
import { UserMenu } from "@/components/layout/user-menu"
import { VitalisIcon } from "@/components/ui/vitalis-icon"
import type { User } from "@/lib/types/user"
import { APP_VERSION, APP_BUILD_STAGE } from "@/lib/config/version"
import { ClientRegionBadge } from "../dashboard/client-region-badge"

interface AppHeaderClientProps {
  user: User
  notificationsSlot?: ReactNode
  defaultRegion?: string
}

export function AppHeaderClient({
  user,
  notificationsSlot,
  defaultRegion = "LATAM Node / TLS 1.3",
}: AppHeaderClientProps) {
  const tBrand = useTranslations("Brand")

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b border-border bg-background/95 px-3 backdrop-blur supports-backdrop-filter:bg-background/60 sm:gap-3 sm:px-4">
      <MobileNav
        userRole={user.role}
        userSpecialty={user.specialty ?? undefined}
        userId={user.id}
        isDepartmentHead={Boolean(user.is_department_head)}
      />

      <BrandLogo
        size="sm"
        href="/dashboard"
        name={tBrand("name")}
        showSubtitle={false}
        className="lg:hidden"
      />

      <div className="hidden items-center gap-1.5 rounded-md border bg-muted/60 px-2.5 py-1 font-mono text-[11px] font-medium text-muted-foreground md:flex">
        <VitalisIcon name="brand" size="xs" />
        <span>v{APP_VERSION}</span>
        <span
          className={
            APP_BUILD_STAGE === "PROD"
              ? "rounded bg-emerald-500/15 px-1 py-0.5 text-[9px] font-semibold text-emerald-700 uppercase dark:text-emerald-300"
              : APP_BUILD_STAGE === "BETA" || APP_BUILD_STAGE === "RC"
                ? "rounded bg-amber-500/15 px-1 py-0.5 text-[9px] font-semibold text-amber-700 uppercase dark:text-amber-300"
                : APP_BUILD_STAGE === "ALPHA"
                  ? "rounded bg-rose-500/15 px-1 py-0.5 text-[9px] font-semibold text-rose-700 uppercase dark:text-rose-300"
                  : "rounded bg-sky-500/15 px-1 py-0.5 text-[9px] font-semibold text-sky-700 uppercase dark:text-sky-300"
          }
        >
          {APP_BUILD_STAGE}
        </span>
      </div>

      <div className="hidden items-center rounded-md border bg-muted/40 px-2.5 py-1 text-[11px] font-medium text-muted-foreground lg:flex">
        <ClientRegionBadge defaultRegion={defaultRegion} />
      </div>

      <div className="flex-1" />

      {notificationsSlot}

      <ThemeToggle />

      <LanguageSwitcher />

      <UserMenu user={user} />
    </header>
  )
}
