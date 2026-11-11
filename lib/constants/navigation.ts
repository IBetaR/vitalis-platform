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

type NavTitleKey =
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
  color?: string // Light & dark mode icon accent classes
  roles?: Array<
    | "SYSTEM_ADMIN"
    | "CLINICAL_DIRECTOR"
    | "PSYCHOLOGIST"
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
        href: "/patients",
        icon: Users,
        color: "text-emerald-600 dark:text-emerald-400",
        roles: ["SYSTEM_ADMIN", "CLINICAL_DIRECTOR", "PSYCHOLOGIST"],
      },
      {
        titleKey: "appointments",
        href: "/appointments",
        icon: CalendarCheck,
        color: "text-cyan-600 dark:text-cyan-400",
        roles: ["SYSTEM_ADMIN", "CLINICAL_DIRECTOR", "PSYCHOLOGIST"],
      },
      {
        titleKey: "clinicalReports",
        href: "/reports",
        icon: FileText,
        color: "text-teal-700 dark:text-teal-300",
        roles: ["SYSTEM_ADMIN", "CLINICAL_DIRECTOR", "PSYCHOLOGIST"],
      },
      {
        titleKey: "team",
        href: "/team",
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
        href: "/analytics",
        icon: Activity,
        color: "text-violet-600 dark:text-violet-400",
        roles: ["SYSTEM_ADMIN", "CLINICAL_DIRECTOR"],
      },
    ],
  },
  {
    titleKey: "administration",
    items: [
      {
        titleKey: "clients",
        href: "/clients",
        icon: Building2,
        color: "text-slate-700 dark:text-slate-300",
        roles: ["SYSTEM_ADMIN"],
      },
      {
        titleKey: "users",
        href: "/users",
        icon: HeartPulse,
        color: "text-rose-600 dark:text-rose-400",
        roles: ["SYSTEM_ADMIN"],
      },
      {
        titleKey: "settings",
        href: "/settings",
        icon: Settings,
        color: "text-zinc-600 dark:text-zinc-400",
      },
    ],
  },
]