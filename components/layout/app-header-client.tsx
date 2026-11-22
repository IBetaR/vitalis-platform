"use client"

import type { ReactNode } from "react"
import { Activity } from "lucide-react"

import { LanguageSwitcher } from "@/components/layout/language-switcher"
import { MobileNav } from "@/components/layout/mobile-nav"
import { UserMenu } from "@/components/layout/user-menu"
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
  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-3 border-b border-border bg-background/95 px-4 backdrop-blur supports-backdrop-filter:bg-background/60">
      <MobileNav
        userRole={user.role}
        userId={user.id}
        isDepartmentHead={Boolean(user.is_department_head)}
      />

      <div className="hidden items-center gap-1.5 rounded-md border bg-muted/60 px-2.5 py-1 font-mono text-[11px] font-medium text-muted-foreground md:flex">
        <Activity className="h-3 w-3 text-primary" />
        <span>v{APP_VERSION}</span>
        <span className="text-[9px] uppercase opacity-75">
          [{APP_BUILD_STAGE}]
        </span>
      </div>

      <div className="hidden items-center rounded-md border bg-muted/40 px-2.5 py-1 text-[11px] font-medium text-muted-foreground lg:flex">
        <ClientRegionBadge defaultRegion={defaultRegion} />
      </div>

      <div className="flex-1" />

      {notificationsSlot}

      <LanguageSwitcher />

      <UserMenu user={user} />
    </header>
  )
}
