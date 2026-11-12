import {
  Activity,
  CalendarCheck,
  FileText,
  LayoutDashboard,
  Settings,
  Users,
  Building2,
  Brain,
  HeartPulse,
  type LucideIcon,
} from "lucide-react"

export type NavTitleKey =
  | "dashboard"
  | "consulting"
  | "patients"
  | "appointments"
  | "clinicalReports"
  | "team"
  | "analytics"
  | "administration"
  | "clients"
  | "users"
  | "settings"

export interface NavItem {
  titleKey: NavTitleKey
  href: string
  icon: LucideIcon
  color?: string
  roles?: Array<
    | "SYSTEM_ADMIN"
    | "CLINICAL_DIRECTOR"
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
        titleKey: "team",
        href: "/dashboard/team",
        icon: Brain,
        color: "text-sky-600 dark:text-sky-400",
        roles: ["SYSTEM_ADMIN", "CLINICAL_DIRECTOR"],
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
        titleKey: "clients",
        href: "/dashboard/clients",
        icon: Building2,
        color: "text-slate-700 dark:text-slate-300",
        roles: ["SYSTEM_ADMIN"],
      },
      {
        titleKey: "users",
        href: "/dashboard/users",
        icon: HeartPulse,
        color: "text-rose-600 dark:text-rose-400",
        roles: ["SYSTEM_ADMIN"],
      },
      {
        titleKey: "settings",
        href: "/dashboard/settings",
        icon: Settings,
        color: "text-zinc-600 dark:text-zinc-400",
        roles: ["SYSTEM_ADMIN"],
      },
    ],
  },
]
