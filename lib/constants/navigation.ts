/**
 * @file navigation.ts
 * @description Centralized navigation items and section definitions with role-based,
 * specialty-aware, and department-head access control for B2B partners and clinical specialists.
 */

import {
  resolveCrudScope,
  hasExecutiveClinicalAccess,
  type ActorContext,
  type ClinicalDomain,
} from "@/lib/auth/permissions"
import type { VitalisIconName } from "@/components/ui/vitalis-icon"

export type NavTitleKey =
  | "dashboard"
  | "notifications"
  | "consulting"
  | "patients"
  | "appointments"
  | "clinicalReports"
  | "dentalReports"
  | "psychologyReports"
  | "patientReports"
  | "allSpecialtyReports"
  | "questionnaires"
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
  | "PSYCHIATRIST"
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
  iconName: VitalisIconName
  /** Soft accent styling applied when this navigation route is active. */
  activeClass?: string
  domain?: ClinicalDomain
  roles?: Array<NavRole>
}

export interface NavSection {
  titleKey?: NavTitleKey
  items: NavItem[]
}

const CLINICAL_SPECIALIST_ROLES = new Set<string>([
  "PSYCHOLOGIST",
  "PSYCHIATRIST",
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
        iconName: "dashboard",
        activeClass:
          "border-teal-500/30 bg-teal-500/12 text-teal-800 dark:text-teal-200",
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
      {
        titleKey: "notifications",
        href: "/dashboard/notifications",
        iconName: "notifications",
        activeClass:
          "border-teal-500/30 bg-teal-500/12 text-teal-800 dark:text-teal-200",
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
        iconName: "patients",
        activeClass:
          "border-indigo-500/30 bg-indigo-500/12 text-indigo-800 dark:text-indigo-200",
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
        iconName: "appointments",
        activeClass:
          "border-sky-500/30 bg-sky-500/12 text-sky-800 dark:text-sky-200",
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
        iconName: "records",
        activeClass:
          "border-teal-500/30 bg-teal-500/12 text-teal-800 dark:text-teal-200",
        domain: "CLINICAL_RECORDS",
        roles: [
          "SYSTEM_ADMIN",
          "CLINICAL_DIRECTOR",
          "AUDITOR",
          "PSYCHOLOGIST",
          "PSYCHIATRIST",
          "PHYSICIAN",
          "DENTIST",
          "ORTHODONTIST",
          "ODONTOLOGIST",
          "PATIENT",
          "CLIENT_VIEWER",
        ],
      },
      {
        titleKey: "questionnaires",
        href: "/dashboard/questionnaires",
        iconName: "questionnaires",
        activeClass:
          "border-amber-500/30 bg-amber-500/12 text-amber-800 dark:text-amber-200",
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
        ],
      },
      {
        titleKey: "invoices",
        href: "/dashboard/invoices",
        iconName: "ledger",
        activeClass:
          "border-indigo-500/30 bg-indigo-500/12 text-indigo-800 dark:text-indigo-200",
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
        iconName: "inventory",
        activeClass:
          "border-emerald-500/30 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200",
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
        iconName: "partners",
        activeClass:
          "border-sky-500/30 bg-sky-500/12 text-sky-800 dark:text-sky-200",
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
        iconName: "credentials",
        activeClass:
          "border-teal-500/30 bg-teal-500/12 text-teal-800 dark:text-teal-200",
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
        iconName: "analytics",
        activeClass:
          "border-violet-500/30 bg-violet-500/12 text-violet-800 dark:text-violet-200",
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
        iconName: "team",
        activeClass:
          "border-rose-500/30 bg-rose-500/12 text-rose-800 dark:text-rose-200",
        domain: "USERS",
        roles: ["SYSTEM_ADMIN", "CLINICAL_DIRECTOR"],
      },
      {
        titleKey: "settings",
        href: "/dashboard/settings",
        iconName: "settings",
        activeClass:
          "border-teal-500/30 bg-teal-500/12 text-teal-800 dark:text-teal-200",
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

  // PATIENT and CLIENT_VIEWER access only their scoped portal, notifications, appointments, own reports, own invoices, and account settings
  if (normalizedRole === "PATIENT" || normalizedRole === "CLIENT_VIEWER") {
    return (
      item.titleKey === "dashboard" ||
      item.titleKey === "notifications" ||
      item.titleKey === "appointments" ||
      item.titleKey === "clinicalReports" ||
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

/**
 * Resolves the context-specific Vitalis icon and localized Navigation label key
 * for the `/dashboard/reports` item based on the session actor's role & specialty.
 */
export function resolveReportsNavMeta(
  userRole?: string | null,
  userSpecialty?: string | null,
  isDepartmentHead?: boolean
): { iconName: VitalisIconName; labelKey: NavTitleKey } {
  const roleUpper = String(userRole ?? "")
    .trim()
    .toUpperCase()
  const specUpper = String(userSpecialty ?? "")
    .trim()
    .toUpperCase()

  if (roleUpper === "PATIENT" || roleUpper === "CLIENT_VIEWER") {
    return { iconName: "records", labelKey: "patientReports" }
  }

  if (
    roleUpper === "SYSTEM_ADMIN" ||
    roleUpper === "CLINICAL_DIRECTOR" ||
    roleUpper === "AUDITOR" ||
    Boolean(isDepartmentHead)
  ) {
    return { iconName: "records", labelKey: "allSpecialtyReports" }
  }

  if (roleUpper === "ORTHODONTIST" || specUpper === "ORTHODONTICS") {
    return { iconName: "orthodontics", labelKey: "dentalReports" }
  }

  if (
    roleUpper === "DENTIST" ||
    roleUpper === "ODONTOLOGIST" ||
    specUpper === "DENTISTRY" ||
    specUpper === "ODONTOLOGY" ||
    specUpper === "PERIODONTICS"
  ) {
    return { iconName: "odontology", labelKey: "dentalReports" }
  }

  if (
    roleUpper === "PSYCHOLOGIST" ||
    roleUpper === "PSYCHIATRIST" ||
    specUpper === "PSYCHOLOGY" ||
    specUpper === "PSYCHIATRY" ||
    specUpper === "NEURODEVELOPMENT"
  ) {
    return { iconName: "psychology", labelKey: "psychologyReports" }
  }

  return { iconName: "records", labelKey: "clinicalReports" }
}
