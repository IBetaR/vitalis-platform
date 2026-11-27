/**
 * @file theme-presets.ts
 * @description Multi-specialty clinical accent presets for Vitalis Platform.
 * Allows swapping visual accents per clinical specialty or governance module
 * without duplicating base OKLCH tokens in `app/globals.css`.
 */

export type ClinicalVerticalKey =
  | "CLINICAL_GOVERNANCE"
  | "ODONTOLOGY"
  | "ORTHODONTICS"
  | "PSYCHOLOGY"
  | "GENERAL_PRACTICE"
  | "PATIENT_PORTAL"
  | "FINANCE_BILLING"
  | "OPERATIONS_ACTIVITY"
  | "SECURITY_ESCALATION"

export interface ClinicalThemePreset {
  key: ClinicalVerticalKey
  accentHex: string
  borderTopClass: string
  badgeClass: string
  surfaceTintClass: string
  activeNavClass: string
}

export const CLINICAL_THEME_PRESETS: Record<
  ClinicalVerticalKey,
  ClinicalThemePreset
> = {
  CLINICAL_GOVERNANCE: {
    key: "CLINICAL_GOVERNANCE",
    accentHex: "#0D9488",
    borderTopClass: "border-t-2 border-t-teal-500/70",
    badgeClass:
      "border-teal-500/35 bg-teal-500/10 text-teal-800 dark:text-teal-300",
    surfaceTintClass: "bg-teal-500/5",
    activeNavClass:
      "border-teal-500/30 bg-teal-500/12 text-teal-800 dark:text-teal-200",
  },
  ODONTOLOGY: {
    key: "ODONTOLOGY",
    accentHex: "#059669",
    borderTopClass: "border-t-2 border-t-emerald-500/70",
    badgeClass:
      "border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300",
    surfaceTintClass: "bg-emerald-500/5",
    activeNavClass:
      "border-emerald-500/30 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200",
  },
  ORTHODONTICS: {
    key: "ORTHODONTICS",
    accentHex: "#4F46E5",
    borderTopClass: "border-t-2 border-t-indigo-500/70",
    badgeClass:
      "border-indigo-500/35 bg-indigo-500/10 text-indigo-800 dark:text-indigo-300",
    surfaceTintClass: "bg-indigo-500/5",
    activeNavClass:
      "border-indigo-500/30 bg-indigo-500/12 text-indigo-800 dark:text-indigo-200",
  },
  PSYCHOLOGY: {
    key: "PSYCHOLOGY",
    accentHex: "#7C3AED",
    borderTopClass: "border-t-2 border-t-violet-500/70",
    badgeClass:
      "border-violet-500/35 bg-violet-500/10 text-violet-800 dark:text-violet-300",
    surfaceTintClass: "bg-violet-500/5",
    activeNavClass:
      "border-violet-500/30 bg-violet-500/12 text-violet-800 dark:text-violet-200",
  },
  GENERAL_PRACTICE: {
    key: "GENERAL_PRACTICE",
    accentHex: "#0284C7",
    borderTopClass: "border-t-2 border-t-sky-500/70",
    badgeClass:
      "border-sky-500/35 bg-sky-500/10 text-sky-800 dark:text-sky-300",
    surfaceTintClass: "bg-sky-500/5",
    activeNavClass:
      "border-sky-500/30 bg-sky-500/12 text-sky-800 dark:text-sky-200",
  },
  PATIENT_PORTAL: {
    key: "PATIENT_PORTAL",
    accentHex: "#0284C7",
    borderTopClass: "border-t-2 border-t-sky-500/70",
    badgeClass:
      "border-sky-500/35 bg-sky-500/10 text-sky-800 dark:text-sky-300",
    surfaceTintClass: "bg-sky-500/5",
    activeNavClass:
      "border-sky-500/30 bg-sky-500/12 text-sky-800 dark:text-sky-200",
  },
  FINANCE_BILLING: {
    key: "FINANCE_BILLING",
    accentHex: "#4F46E5",
    borderTopClass: "border-t-2 border-t-indigo-500/70",
    badgeClass:
      "border-indigo-500/35 bg-indigo-500/10 text-indigo-800 dark:text-indigo-300",
    surfaceTintClass: "bg-indigo-500/5",
    activeNavClass:
      "border-indigo-500/30 bg-indigo-500/12 text-indigo-800 dark:text-indigo-200",
  },
  OPERATIONS_ACTIVITY: {
    key: "OPERATIONS_ACTIVITY",
    accentHex: "#D97706",
    borderTopClass: "border-t-2 border-t-amber-500/70",
    badgeClass:
      "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300",
    surfaceTintClass: "bg-amber-500/5",
    activeNavClass:
      "border-amber-500/30 bg-amber-500/12 text-amber-800 dark:text-amber-200",
  },
  SECURITY_ESCALATION: {
    key: "SECURITY_ESCALATION",
    accentHex: "#E11D48",
    borderTopClass: "border-t-2 border-t-rose-500/70",
    badgeClass:
      "border-rose-500/35 bg-rose-500/10 text-rose-800 dark:text-rose-300",
    surfaceTintClass: "bg-rose-500/5",
    activeNavClass:
      "border-rose-500/30 bg-rose-500/12 text-rose-800 dark:text-rose-200",
  },
}

/**
 * Resolves a specialty string (e.g., `DENTIST`, `ORTHODONTICS`, `PSYCHOLOGY`)
 * to its matching Vitalis clinical accent preset.
 */
export function resolveClinicalThemePreset(
  specialtyOrDomain?: string | null
): ClinicalThemePreset {
  const normalized = String(specialtyOrDomain ?? "")
    .trim()
    .toUpperCase()

  if (normalized.includes("ORTHO")) {
    return CLINICAL_THEME_PRESETS.ORTHODONTICS
  }
  if (normalized.includes("DENT") || normalized.includes("ODONTO")) {
    return CLINICAL_THEME_PRESETS.ODONTOLOGY
  }
  if (normalized.includes("PSYCH")) {
    return CLINICAL_THEME_PRESETS.PSYCHOLOGY
  }
  if (normalized.includes("FINANC") || normalized.includes("BILLING")) {
    return CLINICAL_THEME_PRESETS.FINANCE_BILLING
  }
  if (normalized.includes("PATIENT") || normalized.includes("PORTAL")) {
    return CLINICAL_THEME_PRESETS.PATIENT_PORTAL
  }
  if (normalized.includes("PHYSICIAN") || normalized.includes("MEDIC")) {
    return CLINICAL_THEME_PRESETS.GENERAL_PRACTICE
  }
  return CLINICAL_THEME_PRESETS.CLINICAL_GOVERNANCE
}
