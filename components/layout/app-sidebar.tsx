/**
 * @file app-sidebar.tsx
 * @description Sidebar navigation component supporting role-based filtering,
 * dynamic paths, localized labels, and hydration-safe rendering.
 */

"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useTranslations } from "next-intl"

import { BrandLogo } from "@/components/layout/brand-logo"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  NAV_SECTIONS,
  canViewNavItem,
  type NavItem,
} from "@/lib/constants/navigation"
import { cn } from "@/lib/utils"

interface AppSidebarProps {
  className?: string
  onNavigate?: () => void
  userRole?: string
  userId?: string
  isDepartmentHead?: boolean
}

function isActive(pathname: string, resolvedHref: string) {
  if (resolvedHref === "/dashboard") {
    return pathname === "/dashboard"
  }
  return pathname === resolvedHref || pathname.startsWith(`${resolvedHref}/`)
}

function filterVisibleItems(
  items: NavItem[],
  userRole?: string,
  userId?: string,
  isDepartmentHead?: boolean
) {
  if (!userRole) return items
  const actor = {
    id: userId ?? "",
    role: userRole,
    is_active: true,
    is_department_head: Boolean(isDepartmentHead),
  }
  return items.filter((item) => canViewNavItem(item, actor))
}

export function AppSidebar({
  className,
  onNavigate,
  userRole,
  userId,
  isDepartmentHead,
}: AppSidebarProps) {
  const pathname = usePathname()
  const t = useTranslations("Navigation")
  const [mounted, setMounted] = useState(false)

  // Ensure complete synchronization between server and client during hydration
  useEffect(() => {
    setMounted(true)
  }, [])

  if (!mounted) {
    return (
      <aside
        className={cn(
          "flex h-full w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground",
          className
        )}
      >
        <div className="flex h-14 shrink-0 items-center border-b border-sidebar-border px-4">
          <div className="h-5 w-32 animate-pulse rounded bg-sidebar-accent/30" />
        </div>
      </aside>
    )
  }

  return (
    <aside
      className={cn(
        "flex h-full w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground",
        className
      )}
    >
      <div className="flex h-14 shrink-0 items-center border-b border-sidebar-border px-4">
        <BrandLogo size="md" href="/dashboard" />
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <nav className="flex flex-col gap-6 p-3">
          {NAV_SECTIONS.map((section, idx) => {
            const visibleItems = filterVisibleItems(
              section.items,
              userRole,
              userId,
              isDepartmentHead
            )
            if (visibleItems.length === 0) return null

            return (
              <div key={idx} className="flex flex-col gap-1">
                {section.titleKey && (
                  <div className="px-2 text-[10px] font-semibold tracking-wider text-sidebar-foreground/60 uppercase">
                    {t(section.titleKey)}
                  </div>
                )}

                {visibleItems.map((item) => {
                  const resolvedHref =
                    typeof item.href === "function"
                      ? userId
                        ? item.href(userId)
                        : "#"
                      : item.href

                  const active = isActive(pathname, resolvedHref)
                  const Icon = item.icon

                  return (
                    <Link
                      key={resolvedHref}
                      href={resolvedHref}
                      onClick={onNavigate}
                      className={cn(
                        "group flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors",
                        active
                          ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground"
                          : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground"
                      )}
                    >
                      <Icon
                        className={cn(
                          "h-4 w-4 shrink-0 transition-colors",
                          item.color || "text-sidebar-foreground/70"
                        )}
                      />
                      <span className="truncate">{t(item.titleKey)}</span>
                    </Link>
                  )
                })}
              </div>
            )
          })}
        </nav>
      </ScrollArea>
    </aside>
  )
}
