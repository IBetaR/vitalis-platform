/**
 * @file navigation.ts
 * @description Centralized navigation items and section definitions with role-based access control
 * for B2B partners and clinical specialists.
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
  type LucideIcon,
} from "lucide-react"

export type NavTitleKey =
  | "dashboard"
  | "consulting"
  | "patients"
  | "appointments"
  | "clinicalReports"
  | "invoices"
  | "team"
  | "analytics"
  | "administration"
  | "clients"
  | "users"
  | "myCredentials"
  | "settings"

export interface NavItem {
  titleKey: NavTitleKey
  href: string | ((userId: string) => string)
  icon: LucideIcon
  color?: string
  roles?: Array<
    | "SYSTEM_ADMIN"
    | "CLINICAL_DIRECTOR"
    | "FINANCE_ADMIN"
    | "PSYCHOLOGIST"
    | "CLINICAL_ASSISTANT"
    | "AUDITOR"
    | "CLIENT_VIEWER"
  >
}

export interface NavSection {
  titleKey?: NavTitleKey
  items: NavItem[]
}

export const NAV_SECTIONS: NavSection[] = [
  {
    items: [
      {
        titleKey: "dashboard",
        href: "/dashboard",
        icon: LayoutDashboard,
        color: "text-teal-600 dark:text-teal-400",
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
        roles: [
          "SYSTEM_ADMIN",
          "CLINICAL_DIRECTOR",
          "PSYCHOLOGIST",
          "CLINICAL_ASSISTANT",
        ],
      },
      {
        titleKey: "appointments",
        href: "/dashboard/appointments",
        icon: CalendarCheck,
        color: "text-cyan-600 dark:text-cyan-400",
        roles: ["SYSTEM_ADMIN", "CLINICAL_DIRECTOR", "PSYCHOLOGIST"],
      },
      {
        titleKey: "clinicalReports",
        href: "/dashboard/reports",
        icon: FileText,
        color: "text-teal-700 dark:text-teal-300",
        roles: ["SYSTEM_ADMIN", "CLINICAL_DIRECTOR", "PSYCHOLOGIST"],
      },
      {
        titleKey: "invoices",
        href: "/dashboard/invoices",
        icon: ReceiptText,
        color: "text-emerald-700 dark:text-emerald-400",
        roles: [
          "SYSTEM_ADMIN",
          "CLINICAL_DIRECTOR",
          "FINANCE_ADMIN",
          "AUDITOR",
          "PSYCHOLOGIST",
        ],
      },
      {
        titleKey: "clients",
        href: "/dashboard/clients",
        icon: Building2,
        color: "text-blue-600 dark:text-blue-400",
        roles: [
          "SYSTEM_ADMIN",
          "CLINICAL_DIRECTOR",
          "PSYCHOLOGIST",
          "CLINICAL_ASSISTANT",
        ],
      },
      {
        titleKey: "myCredentials",
        href: (userId: string) => `/dashboard/users/${userId}`,
        icon: UserCheck,
        color: "text-teal-600 dark:text-teal-400",
        roles: ["PSYCHOLOGIST", "CLINICAL_ASSISTANT"],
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
        roles: ["SYSTEM_ADMIN", "CLINICAL_DIRECTOR", "AUDITOR"],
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
        roles: ["SYSTEM_ADMIN", "CLINICAL_DIRECTOR"],
      },
      {
        titleKey: "settings",
        href: "/dashboard/settings",
        icon: Settings,
        color: "text-zinc-600 dark:text-zinc-400",
        roles: ["SYSTEM_ADMIN", "CLINICAL_DIRECTOR", "PSYCHOLOGIST"],
      },
    ],
  },
]
