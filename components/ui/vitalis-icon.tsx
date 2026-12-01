/**
 * @file vitalis-icon.tsx
 * @description Tier-1 Bespoke Clinical Brand & Module Icon System for Vitalis Platform.
 * Wraps the 29 custom duotone SVGs inside precision-engineered, accent-aware
 * rounded ringed tiles (`ring-1`, light/dark adaptive depth, active clinical glow,
 * and mobile-first responsive dimensions). Safe in both Server and Client Components.
 */

import type { ImgHTMLAttributes } from "react"
import { cn } from "@/lib/utils"

export type VitalisAccent =
  | "teal"
  | "sky"
  | "emerald"
  | "indigo"
  | "violet"
  | "amber"
  | "rose"

export const VITALIS_ICONS = {
  brand: {
    src: "/brand/vitalis-mark.svg",
    label: "Vitalis Platform",
    accent: "teal" as VitalisAccent,
  },
  dashboard: {
    src: "/icons/module-dashboard.svg",
    label: "Dashboard Overview",
    accent: "teal" as VitalisAccent,
  },
  governance: {
    src: "/icons/module-governance.svg",
    label: "Clinical Governance & Security",
    accent: "teal" as VitalisAccent,
  },
  appointments: {
    src: "/icons/module-appointments.svg",
    label: "Appointments & Scheduling",
    accent: "sky" as VitalisAccent,
  },
  odontology: {
    src: "/icons/module-odontology.svg",
    label: "Odontology & FDI Odontogram",
    accent: "emerald" as VitalisAccent,
  },
  orthodontics: {
    src: "/icons/module-orthodontics.svg",
    label: "Orthodontics & Cephalometrics",
    accent: "indigo" as VitalisAccent,
  },
  comparator: {
    src: "/icons/module-comparator.svg",
    label: "Session Comparator",
    accent: "sky" as VitalisAccent,
  },
  psychology: {
    src: "/icons/module-psychology.svg",
    label: "Psychology Workspace",
    accent: "violet" as VitalisAccent,
  },
  consents: {
    src: "/icons/module-consents.svg",
    label: "Digital Informed Consents",
    accent: "violet" as VitalisAccent,
  },
  inventory: {
    src: "/icons/module-inventory.svg",
    label: "Practices & Clinic Inventory",
    accent: "emerald" as VitalisAccent,
  },
  benefits: {
    src: "/icons/module-benefits.svg",
    label: "Budgets, Discounts & Benefits",
    accent: "violet" as VitalisAccent,
  },
  ledger: {
    src: "/icons/module-ledger.svg",
    label: "Financial Ledger & Invoices",
    accent: "indigo" as VitalisAccent,
  },
  portal: {
    src: "/icons/module-portal.svg",
    label: "Patient Self-Service Portal",
    accent: "sky" as VitalisAccent,
  },
  records: {
    src: "/icons/module-records.svg",
    label: "Clinical History & Reports",
    accent: "teal" as VitalisAccent,
  },
  patients: {
    src: "/icons/module-patients.svg",
    label: "Patients & Care Directory",
    accent: "indigo" as VitalisAccent,
  },
  activity: {
    src: "/icons/module-activity.svg",
    label: "Recent Activity & Timeline",
    accent: "amber" as VitalisAccent,
  },
  settings: {
    src: "/icons/module-settings.svg",
    label: "Account & Security Settings",
    accent: "teal" as VitalisAccent,
  },
  partners: {
    src: "/icons/module-partners.svg",
    label: "B2B Partners & Agreements",
    accent: "sky" as VitalisAccent,
  },
  credentials: {
    src: "/icons/module-credentials.svg",
    label: "Licenses & Credentials",
    accent: "teal" as VitalisAccent,
  },
  analytics: {
    src: "/icons/module-analytics.svg",
    label: "Clinical & Financial Analytics",
    accent: "violet" as VitalisAccent,
  },
  team: {
    src: "/icons/module-team.svg",
    label: "Clinical Team & Users",
    accent: "rose" as VitalisAccent,
  },
  recovery: {
    src: "/icons/module-recovery.svg",
    label: "Credential Recovery",
    accent: "teal" as VitalisAccent,
  },
  securityLock: {
    src: "/icons/module-security-lock.svg",
    label: "Role-Based Access & Encryption",
    accent: "indigo" as VitalisAccent,
  },
  mailVerified: {
    src: "/icons/module-mail-verified.svg",
    label: "Verified Recovery Email",
    accent: "sky" as VitalisAccent,
  },
  notifications: {
    src: "/icons/module-notifications.svg",
    label: "Zero-PHI Real-Time Notifications",
    accent: "teal" as VitalisAccent,
  },
  questionnaires: {
    src: "/icons/module-questionnaires.svg",
    label: "Questionnaires, CSAT & FAQ Triage",
    accent: "amber" as VitalisAccent,
  },
  loyalty: {
    src: "/icons/module-loyalty.svg",
    label: "Patient Care Tiers & Vouchers",
    accent: "emerald" as VitalisAccent,
  },
  saasPlans: {
    src: "/icons/module-saas-plans.svg",
    label: "Multi-Professional SaaS Plans",
    accent: "indigo" as VitalisAccent,
  },
  appointmentReminder: {
    src: "/icons/module-appointment-reminder.svg",
    label: "Appointment Reminder",
    accent: "sky" as VitalisAccent,
  },
} as const

export type VitalisIconName = keyof typeof VITALIS_ICONS

export type VitalisIconSize = "xs" | "sm" | "nav" | "md" | "lg" | "xl"

/**
 * Mobile-first responsive dimension presets aligned to Vitalis's 3-tier scale:
 * - `xs`: 20px (inline badges & compact metadata)
 * - `sm`: 24px (compact headers, tabs, trust pills)
 * - `nav`: 28px touch-friendly in mobile drawers -> 24px crisp in desktop sidebars
 * - `md`: 32px (card headers, dialogs, financial pillars)
 * - `lg`: 36px -> 40px (landing feature cards & page headers)
 * - `xl`: 44px (executive headers & hero callouts)
 */
const SIZE_STYLES: Record<
  VitalisIconSize,
  { boxClass: string; px: number }
> = {
  xs: { boxClass: "size-5 rounded-md", px: 20 },
  sm: { boxClass: "size-6 rounded-md", px: 24 },
  nav: { boxClass: "size-7 rounded-lg lg:size-6 lg:rounded-md", px: 28 },
  md: { boxClass: "size-8 rounded-lg", px: 32 },
  lg: { boxClass: "size-9 rounded-xl sm:size-10", px: 40 },
  xl: { boxClass: "size-11 rounded-xl", px: 44 },
}

const ACCENT_ACTIVE_STYLES: Record<VitalisAccent, string> = {
  teal: "ring-teal-500/75 shadow-[0_0_0_2px_rgba(13,148,136,0.18)] dark:ring-teal-400/75",
  sky: "ring-sky-500/75 shadow-[0_0_0_2px_rgba(2,132,199,0.18)] dark:ring-sky-400/75",
  emerald:
    "ring-emerald-500/75 shadow-[0_0_0_2px_rgba(5,150,105,0.18)] dark:ring-emerald-400/75",
  indigo:
    "ring-indigo-500/75 shadow-[0_0_0_2px_rgba(79,70,229,0.18)] dark:ring-indigo-400/75",
  violet:
    "ring-violet-500/75 shadow-[0_0_0_2px_rgba(124,58,237,0.18)] dark:ring-violet-400/75",
  amber:
    "ring-amber-500/75 shadow-[0_0_0_2px_rgba(217,119,6,0.18)] dark:ring-amber-400/75",
  rose: "ring-rose-500/75 shadow-[0_0_0_2px_rgba(225,29,72,0.18)] dark:ring-rose-400/75",
}

const ACCENT_HOVER_RING: Record<VitalisAccent, string> = {
  teal: "group-hover:ring-teal-500/45",
  sky: "group-hover:ring-sky-500/45",
  emerald: "group-hover:ring-emerald-500/45",
  indigo: "group-hover:ring-indigo-500/45",
  violet: "group-hover:ring-violet-500/45",
  amber: "group-hover:ring-amber-500/45",
  rose: "group-hover:ring-rose-500/45",
}

export interface VitalisIconProps
  extends Omit<
    ImgHTMLAttributes<HTMLImageElement>,
    "src" | "alt" | "width" | "height"
  > {
  name: VitalisIconName
  /** Mobile-first responsive size preset (defaults to `"md"`). */
  size?: VitalisIconSize
  /**
   * When `true` (default), renders as decorative (`alt=""`, `aria-hidden="true"`),
   * ideal next to visible text labels. Set `false` for standalone icon controls.
   */
  decorative?: boolean
  /** Accessible label override when `decorative={false}`. */
  label?: string
  /** Adds subtle hover/active motion & ring highlight for interactive triggers. */
  interactive?: boolean
  /** Marks icon inside an active route/tab with crisp accent glow. */
  active?: boolean
  /** Renders the raw SVG without the ringed tile surface (rarely needed). */
  bare?: boolean
}

export function VitalisIcon({
  name,
  size = "md",
  decorative = true,
  label,
  interactive = false,
  active = false,
  bare = false,
  className,
  ...imgProps
}: VitalisIconProps) {
  const meta = VITALIS_ICONS[name]
  const preset = SIZE_STYLES[size]

  if (bare) {
    return (
      <img
        src={meta.src}
        alt={decorative ? "" : (label ?? meta.label)}
        width={preset.px}
        height={preset.px}
        aria-hidden={decorative ? "true" : undefined}
        decoding="async"
        draggable={false}
        className={cn(
          "shrink-0 select-none object-contain",
          preset.boxClass,
          interactive &&
            "transition-transform duration-150 ease-out group-hover:scale-105",
          className
        )}
        {...imgProps}
      />
    )
  }

  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden bg-background/95 ring-1 transition-all duration-150 ease-out dark:bg-card/90",
        preset.boxClass,
        active
          ? ACCENT_ACTIVE_STYLES[meta.accent]
          : "ring-black/10 shadow-2xs dark:ring-white/15",
        interactive && [
          "group-hover:scale-105",
          !active && "opacity-90 group-hover:opacity-100",
          !active && ACCENT_HOVER_RING[meta.accent],
        ],
        className
      )}
    >
      <img
        src={meta.src}
        alt={decorative ? "" : (label ?? meta.label)}
        width={preset.px}
        height={preset.px}
        aria-hidden={decorative ? "true" : undefined}
        decoding="async"
        draggable={false}
        className="size-full select-none object-cover dark:brightness-110 dark:contrast-105"
        {...imgProps}
      />
    </span>
  )
}
