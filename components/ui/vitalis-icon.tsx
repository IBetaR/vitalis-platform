/**
 * @file vitalis-icon.tsx
 * @description Reusable, mobile-first, fully responsive typed icon component for
 * all Vitalis Platform brand marks and custom duotone clinical module SVG icons.
 * Safe in both React Server Components and Client Components.
 */

import type { ImgHTMLAttributes } from "react"
import { cn } from "@/lib/utils"

export const VITALIS_ICONS = {
  brand: {
    src: "/brand/vitalis-mark.svg",
    label: "Vitalis Platform",
    accent: "teal",
  },
  dashboard: {
    src: "/icons/module-dashboard.svg",
    label: "Dashboard Overview",
    accent: "teal",
  },
  governance: {
    src: "/icons/module-governance.svg",
    label: "Clinical Governance & Security",
    accent: "teal",
  },
  appointments: {
    src: "/icons/module-appointments.svg",
    label: "Appointments & Scheduling",
    accent: "sky",
  },
  odontology: {
    src: "/icons/module-odontology.svg",
    label: "Odontology & FDI Odontogram",
    accent: "emerald",
  },
  orthodontics: {
    src: "/icons/module-orthodontics.svg",
    label: "Orthodontics & Cephalometrics",
    accent: "indigo",
  },
  comparator: {
    src: "/icons/module-comparator.svg",
    label: "Session Comparator",
    accent: "sky",
  },
  psychology: {
    src: "/icons/module-psychology.svg",
    label: "Psychology Workspace",
    accent: "violet",
  },
  consents: {
    src: "/icons/module-consents.svg",
    label: "Digital Informed Consents",
    accent: "violet",
  },
  inventory: {
    src: "/icons/module-inventory.svg",
    label: "Practices & Clinic Inventory",
    accent: "emerald",
  },
  benefits: {
    src: "/icons/module-benefits.svg",
    label: "Budgets, Discounts & Benefits",
    accent: "violet",
  },
  ledger: {
    src: "/icons/module-ledger.svg",
    label: "Financial Ledger & Invoices",
    accent: "indigo",
  },
  portal: {
    src: "/icons/module-portal.svg",
    label: "Patient Self-Service Portal",
    accent: "sky",
  },
  records: {
    src: "/icons/module-records.svg",
    label: "Clinical History & Reports",
    accent: "teal",
  },
  patients: {
    src: "/icons/module-patients.svg",
    label: "Patients & Care Directory",
    accent: "indigo",
  },
  activity: {
    src: "/icons/module-activity.svg",
    label: "Recent Activity & Timeline",
    accent: "amber",
  },
  settings: {
    src: "/icons/module-settings.svg",
    label: "Account & Security Settings",
    accent: "teal",
  },
  partners: {
    src: "/icons/module-partners.svg",
    label: "B2B Partners & Agreements",
    accent: "sky",
  },
  credentials: {
    src: "/icons/module-credentials.svg",
    label: "Licenses & Credentials",
    accent: "teal",
  },
  analytics: {
    src: "/icons/module-analytics.svg",
    label: "Clinical & Financial Analytics",
    accent: "violet",
  },
  team: {
    src: "/icons/module-team.svg",
    label: "Clinical Team & Users",
    accent: "rose",
  },
  recovery: {
    src: "/icons/module-recovery.svg",
    label: "Credential Recovery",
    accent: "teal",
  },
  securityLock: {
    src: "/icons/module-security-lock.svg",
    label: "Role-Based Access & Encryption",
    accent: "indigo",
  },
  mailVerified: {
    src: "/icons/module-mail-verified.svg",
    label: "Verified Recovery Email",
    accent: "sky",
  },
  notifications: {
    src: "/icons/module-notifications.svg",
    label: "Zero-PHI Real-Time Notifications",
    accent: "teal",
  },
  questionnaires: {
    src: "/icons/module-questionnaires.svg",
    label: "Questionnaires, CSAT & FAQ Triage",
    accent: "amber",
  },
  loyalty: {
    src: "/icons/module-loyalty.svg",
    label: "Patient Care Tiers & Vouchers",
    accent: "emerald",
  },
  saasPlans: {
    src: "/icons/module-saas-plans.svg",
    label: "Multi-Professional SaaS Plans",
    accent: "indigo",
  },
  appointmentReminder: {
    src: "/icons/module-appointment-reminder.svg",
    label: "Appointment Reminder",
    accent: "sky",
  },
} as const

export type VitalisIconName = keyof typeof VITALIS_ICONS

export type VitalisIconSize = "xs" | "sm" | "nav" | "md" | "lg" | "xl"

/**
 * Mobile-first responsive dimension presets:
 * - `nav`: 28px touch-friendly inside mobile drawers -> 24px crisp in desktop sidebars
 * - `md` / `lg` / `xl`: step up smoothly at the `sm` breakpoint
 */
const SIZE_STYLES: Record<
  VitalisIconSize,
  { className: string; px: number }
> = {
  xs: { className: "h-4 w-4", px: 16 },
  sm: { className: "h-4.5 w-4.5 sm:h-5 sm:w-5", px: 20 },
  nav: { className: "h-7 w-7 lg:h-6 lg:w-6", px: 28 },
  md: { className: "h-7 w-7 sm:h-8 sm:w-8", px: 32 },
  lg: { className: "h-9 w-9 sm:h-10 sm:w-10", px: 40 },
  xl: { className: "h-10 w-10 sm:h-11 sm:w-11", px: 44 },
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
  /** Marks icon inside an active route/tab with crisp visual emphasis. */
  active?: boolean
}

export function VitalisIcon({
  name,
  size = "md",
  decorative = true,
  label,
  interactive = false,
  active = false,
  className,
  ...imgProps
}: VitalisIconProps) {
  const meta = VITALIS_ICONS[name]
  const preset = SIZE_STYLES[size]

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
        name === "brand" && "rounded-md",
        preset.className,
        interactive &&
          "transition-transform duration-150 ease-out group-hover:scale-105",
        active && "scale-[1.03] drop-shadow-[0_1px_2px_rgba(13,148,136,0.22)]",
        className
      )}
      {...imgProps}
    />
  )
}
