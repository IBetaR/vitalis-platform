/**
 * @file navigation.ts
 * @description Centralized navigation items and section definitions with role-based,
 * specialty-aware, and department-head access control for B2B partners and clinical specialists.
 */

import {
  Activity,
  CalendarCheck,
  FileText,
  ReceiptText,
  LayoutDashboard,
  Settings,
  Users,
  Building2,
  HeartPulse,
  UserCheck,
  PackageCheck,
  type LucideIcon,
} from "lucide-react"
import {
  resolveCrudScope,
  hasExecutiveClinicalAccess,
  type ActorContext,
  type ClinicalDomain,
} from "@/lib/auth/permissions"

export type NavTitleKey =
  | "dashboard"
  | "consulting"
  | "patients"
  | "appointments"
  | "clinicalReports"
  | "invoices"
  | "practices"
  | "team"
  | "analytics"
  | "administration"
  | "clients"
  | "users"
  | "myCredentials"
  | "settings"

export type NavRole =
  | "SYSTEM_ADMIN"
  | "CLINICAL_DIRECTOR"
  | "FINANCE_ADMIN"
  | "PSYCHOLOGIST"
  | "PHYSICIAN"
  | "DENTIST"
  | "ORTHODONTIST"
  | "ODONTOLOGIST"
  | "CLINICAL_ASSISTANT"
  | "AUDITOR"
  | "CLIENT_VIEWER"
  | "PATIENT"

export interface NavItem {
  titleKey: NavTitleKey
  href: string | ((userId: string) => string)
  icon: LucideIcon
  color?: string
  domain?: ClinicalDomain
  roles?: Array<NavRole>
}

export interface NavSection {
  titleKey?: NavTitleKey
  items: NavItem[]
}

const CLINICAL_SPECIALIST_ROLES = new Set<string>([
  "PSYCHOLOGIST",
  "PHYSICIAN",
  "DENTIST",
  "ORTHODONTIST",
  "ODONTOLOGIST",
])

export const NAV_SECTIONS: NavSection[] = [
  {
    items: [
      {
        titleKey: "dashboard",
        href: "/dashboard",
        icon: LayoutDashboard,
        color: "text-teal-600 dark:text-teal-400",
        roles: [
          "SYSTEM_ADMIN",
          "CLINICAL_DIRECTOR",
          "FINANCE_ADMIN",
          "PSYCHOLOGIST",
          "PHYSICIAN",
          "DENTIST",
          "ORTHODONTIST",
          "ODONTOLOGIST",
          "CLINICAL_ASSISTANT",
          "AUDITOR",
          "CLIENT_VIEWER",
          "PATIENT",
        ],
      },
    ],
  },
  {
    titleKey: "consulting",
    items: [
      {
        titleKey: "patients",
        href: "/dashboard/patients",
        icon: Users,
        color: "text-emerald-600 dark:text-emerald-400",
        domain: "PATIENTS",
        roles: [
          "SYSTEM_ADMIN",
          "CLINICAL_DIRECTOR",
          "PSYCHOLOGIST",
          "PHYSICIAN",
          "DENTIST",
          "ORTHODONTIST",
          "ODONTOLOGIST",
          "CLINICAL_ASSISTANT",
        ],
      },
      {
        titleKey: "appointments",
        href: "/dashboard/appointments",
        icon: CalendarCheck,
        color: "text-cyan-600 dark:text-cyan-400",
        domain: "APPOINTMENTS",
        roles: [
          "SYSTEM_ADMIN",
          "CLINICAL_DIRECTOR",
          "PSYCHOLOGIST",
          "PHYSICIAN",
          "DENTIST",
          "ORTHODONTIST",
          "ODONTOLOGIST",
          "PATIENT",
          "CLIENT_VIEWER",
        ],
      },
      {
        titleKey: "clinicalReports",
        href: "/dashboard/reports",
        icon: FileText,
        color: "text-teal-700 dark:text-teal-300",
        domain: "CLINICAL_RECORDS",
        roles: [
          "SYSTEM_ADMIN",
          "CLINICAL_DIRECTOR",
          "PSYCHOLOGIST",
          "PHYSICIAN",
          "DENTIST",
          "ORTHODONTIST",
          "ODONTOLOGIST",
        ],
      },
      {
        titleKey: "invoices",
        href: "/dashboard/invoices",
        icon: ReceiptText,
        color: "text-emerald-700 dark:text-emerald-400",
        domain: "BILLING",
        roles: [
          "SYSTEM_ADMIN",
          "CLINICAL_DIRECTOR",
          "FINANCE_ADMIN",
          "AUDITOR",
          "PSYCHOLOGIST",
          "PHYSICIAN",
          "DENTIST",
          "ORTHODONTIST",
          "ODONTOLOGIST",
          "PATIENT",
          "CLIENT_VIEWER",
        ],
      },
      {
        titleKey: "practices",
        href: "/dashboard/practices",
        icon: PackageCheck,
        color: "text-amber-600 dark:text-amber-400",
        domain: "BILLING",
        roles: [
          "SYSTEM_ADMIN",
          "CLINICAL_DIRECTOR",
          "FINANCE_ADMIN",
          "PSYCHOLOGIST",
          "PHYSICIAN",
          "DENTIST",
          "ORTHODONTIST",
          "ODONTOLOGIST",
          "CLINICAL_ASSISTANT",
        ],
      },
      {
        titleKey: "clients",
        href: "/dashboard/clients",
        icon: Building2,
        color: "text-blue-600 dark:text-blue-400",
        domain: "BILLING",
        roles: [
          "SYSTEM_ADMIN",
          "CLINICAL_DIRECTOR",
          "FINANCE_ADMIN",
          "PSYCHOLOGIST",
          "PHYSICIAN",
          "DENTIST",
          "ORTHODONTIST",
          "ODONTOLOGIST",
          "CLINICAL_ASSISTANT",
        ],
      },
      {
        titleKey: "myCredentials",
        href: (userId: string) => `/dashboard/users/${userId}`,
        icon: UserCheck,
        color: "text-teal-600 dark:text-teal-400",
        domain: "LICENSES",
        roles: [
          "PSYCHOLOGIST",
          "PHYSICIAN",
          "DENTIST",
          "ORTHODONTIST",
          "ODONTOLOGIST",
          "CLINICAL_ASSISTANT",
        ],
      },
    ],
  },
  {
    titleKey: "analytics",
    items: [
      {
        titleKey: "analytics",
        href: "/dashboard/analytics",
        icon: Activity,
        color: "text-violet-600 dark:text-violet-400",
        roles: [
          "SYSTEM_ADMIN",
          "CLINICAL_DIRECTOR",
          "FINANCE_ADMIN",
          "AUDITOR",
        ],
      },
    ],
  },
  {
    titleKey: "administration",
    items: [
      {
        titleKey: "users",
        href: "/dashboard/users",
        icon: HeartPulse,
        color: "text-rose-600 dark:text-rose-400",
        domain: "USERS",
        roles: ["SYSTEM_ADMIN", "CLINICAL_DIRECTOR"],
      },
      {
        titleKey: "settings",
        href: "/dashboard/settings",
        icon: Settings,
        color: "text-zinc-600 dark:text-zinc-400",
        roles: [
          "SYSTEM_ADMIN",
          "CLINICAL_DIRECTOR",
          "FINANCE_ADMIN",
          "AUDITOR",
          "PSYCHOLOGIST",
          "PHYSICIAN",
          "DENTIST",
          "ORTHODONTIST",
          "ODONTOLOGIST",
          "CLINICAL_ASSISTANT",
          "CLIENT_VIEWER",
          "PATIENT",
        ],
      },
    ],
  },
]

/**
 * Determines whether a sidebar navigation item should be visible to the actor,
 * accounting for active status, executive / department-head elevation, and role lists.
 */
export function canViewNavItem(
  item: NavItem,
  actor: ActorContext | null | undefined
): boolean {
  if (!actor || actor.is_active === false) return false

  const normalizedRole = String(actor.role ?? "")
    .trim()
    .toUpperCase()

  // PATIENT and CLIENT_VIEWER access only their scoped portal, appointments, own invoices, and account settings
  if (normalizedRole === "PATIENT" || normalizedRole === "CLIENT_VIEWER") {
    return (
      item.titleKey === "dashboard" ||
      item.titleKey === "appointments" ||
      item.titleKey === "invoices" ||
      item.titleKey === "settings"
    )
  }

  if (!item.roles || item.roles.length === 0) return true

  const isExecutive = hasExecutiveClinicalAccess(actor)

  if (item.titleKey === "users") {
    return isExecutive || resolveCrudScope(actor, "USERS").canView
  }

  if (item.titleKey === "analytics") {
    return (
      isExecutive ||
      normalizedRole === "FINANCE_ADMIN" ||
      normalizedRole === "AUDITOR"
    )
  }

  if (isExecutive && normalizedRole !== "SYSTEM_ADMIN") {
    // Department heads / clinical directors see clinical, billing, analytics & user administration
    return true
  }

  if (item.roles.includes(normalizedRole as NavRole)) {
    return true
  }

  if (
    CLINICAL_SPECIALIST_ROLES.has(normalizedRole) &&
    item.titleKey === "settings"
  ) {
    return true
  }

  return false
}
