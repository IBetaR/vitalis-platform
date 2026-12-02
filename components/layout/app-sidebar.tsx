/**
 * @file app-sidebar.tsx
 * @description Mobile-first, responsive sidebar navigation component using the
 * unified VitalisIcon duotone SVG module system with role-based filtering,
 * dynamic routes, active module accents, and touch-friendly mobile targets.
 */

"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useTranslations } from "next-intl"

import { BrandLogo } from "@/components/layout/brand-logo"
import { ScrollArea } from "@/components/ui/scroll-area"
import { VitalisIcon, type VitalisIconName } from "@/components/ui/vitalis-icon"
import { APP_BUILD_STAGE, APP_VERSION } from "@/lib/config/version"
import {
  NAV_SECTIONS,
  canViewNavItem,
  resolveReportsNavMeta,
  type NavItem,
  type NavTitleKey,
} from "@/lib/constants/navigation"
import { cn } from "@/lib/utils"

interface AppSidebarProps {
  className?: string
  onNavigate?: () => void
  userRole?: string
  userSpecialty?: string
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

function resolveNavPresentation(
  item: NavItem,
  userRole?: string,
  userSpecialty?: string,
  isDepartmentHead?: boolean
): { iconName: VitalisIconName; labelKey: NavTitleKey } {
  const normalizedRole = String(userRole ?? "")
    .trim()
    .toUpperCase()
  if (
    item.titleKey === "dashboard" &&
    (normalizedRole === "PATIENT" || normalizedRole === "CLIENT_VIEWER")
  ) {
    return { iconName: "portal", labelKey: item.titleKey }
  }
  if (item.titleKey === "clinicalReports") {
    return resolveReportsNavMeta(userRole, userSpecialty, isDepartmentHead)
  }
  return { iconName: item.iconName, labelKey: item.titleKey }
}

export function AppSidebar({
  className,
  onNavigate,
  userRole,
  userSpecialty,
  userId,
  isDepartmentHead,
}: AppSidebarProps) {
  const pathname = usePathname()
  const t = useTranslations("Navigation")
  const tBrand = useTranslations("Brand")

  return (
    <aside
      className={cn(
        "flex h-full w-full shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground lg:w-64",
        className
      )}
    >
      <div className="flex h-14 shrink-0 items-center border-b border-sidebar-border px-4">
        <BrandLogo
          size="sm"
          href="/dashboard"
          name={tBrand("name")}
          subtitle={tBrand("subtitle")}
          className="min-w-0"
        />
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <nav aria-label="Primary" className="flex flex-col gap-5 p-3">
          {NAV_SECTIONS.map((section, idx) => {
            const visibleItems = filterVisibleItems(
              section.items,
              userRole,
              userId,
              isDepartmentHead
            )
            if (visibleItems.length === 0) return null

            return (
              <div
                key={section.titleKey ?? idx}
                className="flex flex-col gap-1"
              >
                {section.titleKey && (
                  <div className="px-2.5 pb-1 text-[10px] font-semibold tracking-wider text-sidebar-foreground/55 uppercase">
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
                  const { iconName, labelKey } = resolveNavPresentation(
                    item,
                    userRole,
                    userSpecialty,
                    isDepartmentHead
                  )

                  return (
                    <Link
                      key={resolvedHref}
                      href={resolvedHref}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group flex min-h-11 items-center gap-3 rounded-xl border border-transparent px-2.5 py-2 text-sm font-medium transition-all lg:min-h-9 lg:gap-2.5 lg:rounded-lg lg:py-1.5 lg:text-[13px]",
                        active
                          ? cn(
                              "font-semibold shadow-2xs",
                              item.activeClass ||
                                "border-sidebar-border bg-sidebar-accent text-sidebar-accent-foreground"
                            )
                          : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground"
                      )}
                    >
                      <VitalisIcon
                        name={iconName}
                        size="nav"
                        interactive
                        active={active}
                      />
                      <span className="min-w-0 flex-1 truncate">
                        {t(labelKey)}
                      </span>
                      {active && (
                        <span
                          aria-hidden="true"
                          className="h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-80"
                        />
                      )}
                    </Link>
                  )
                })}
              </div>
            )
          })}
        </nav>
      </ScrollArea>

      {/* Mobile drawer context footer (desktop header displays version/region badges) */}
      <div className="flex items-center justify-between gap-2 border-t border-sidebar-border px-4 py-2.5 text-[11px] text-sidebar-foreground/65 lg:hidden">
        <div className="flex items-center gap-1.5 font-mono">
          <VitalisIcon name="brand" size="xs" />
          <span>v{APP_VERSION}</span>
          <span
            className={cn(
              "rounded px-1 py-0.5 text-[9px] font-semibold uppercase",
              APP_BUILD_STAGE === "PROD"
                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                : APP_BUILD_STAGE === "BETA" || APP_BUILD_STAGE === "RC"
                  ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                  : APP_BUILD_STAGE === "ALPHA"
                    ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                    : "bg-sky-500/15 text-sky-700 dark:text-sky-300"
            )}
          >
            {APP_BUILD_STAGE}
          </span>
        </div>
        {userRole && (
          <span className="truncate rounded-md bg-sidebar-accent px-1.5 py-0.5 font-mono text-[10px] font-medium text-sidebar-accent-foreground">
            {userRole}
          </span>
        )}
      </div>
    </aside>
  )
}
