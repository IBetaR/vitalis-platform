/**
 * @file practice-specialty-scope.ts
 * @description Centralized specialty-scoping rules for Clinical Practices,
 * practice inventory consumables/software fees, catalog cloning, and UI dropdowns.
 * Ensures specialists (e.g., PSYCHOLOGIST vs DENTIST/ODONTOLOGIST vs PHYSICIAN)
 * only view, create, and seed consumables inherent to their clinical specialty.
 */

import {
  DENTAL_ROLES,
  DENTAL_SPECIALTIES,
  PSYCH_ROLES,
  PSYCH_SPECIALTIES,
  hasExecutiveClinicalAccess,
  type ActorContext,
} from "@/lib/auth/permissions"
import type { InventoryCategory } from "@/lib/types/practice"

export const ALL_INVENTORY_CATEGORIES: InventoryCategory[] = [
  "ORTHODONTICS",
  "RESTORATIVE",
  "ENDODONTICS",
  "SURGERY_IMPLANTOLOGY",
  "PROSTHODONTICS",
  "PREVENTIVE_HYGIENE",
  "PPE_STERILIZATION",
  "DIAGNOSTICS_IMAGING",
  "SOFTWARE_DIGITAL",
  "GENERAL_CLINICAL",
]

export const ALL_PRACTICE_SPECIALTY_FOCUSES = [
  "ODONTOLOGY",
  "MULTIDISCIPLINARY",
  "PSYCHOLOGY",
  "GENERAL_MEDICINE",
] as const

export const DENTAL_ONLY_CATEGORIES = new Set<InventoryCategory>([
  "ORTHODONTICS",
  "RESTORATIVE",
  "ENDODONTICS",
  "SURGERY_IMPLANTOLOGY",
  "PROSTHODONTICS",
  "PREVENTIVE_HYGIENE",
])

const DENTAL_SCOPE_VALUES = ["DENTISTRY", "ORTHODONTICS", "ODONTOLOGY"] as const
const PSYCH_SCOPE_VALUES = [
  "PSYCHOLOGY",
  "PSYCHIATRY",
  "NEURODEVELOPMENT",
] as const
const MEDICAL_SCOPE_VALUES = [
  "GENERAL_MEDICINE",
  "MEDICINE",
  "PEDIATRICS",
] as const

const SHARED_SCOPES = new Set(["ALL", "MULTIDISCIPLINARY"])

export interface ActorInventoryAccess {
  isUnrestricted: boolean
  hasDentalAccess: boolean
  hasPsychologyAccess: boolean
  hasMedicalAccess: boolean
  /** Allowed `practice_inventory_items.specialty_scope` values, or `null` when unrestricted. */
  allowedScopes: string[] | null
  allowedCategories: InventoryCategory[]
  allowedPracticeFocuses: string[]
  defaultPracticeFocus: string
  defaultCategory: InventoryCategory
  defaultSpecialtyScope: string
}

function normalizeToken(value: string | null | undefined): string {
  return String(value ?? "")
    .trim()
    .toUpperCase()
}

export function resolveActorInventoryAccess(
  actor: ActorContext
): ActorInventoryAccess {
  const role = normalizeToken(actor.role)
  const isUnrestricted =
    hasExecutiveClinicalAccess(actor) ||
    role === "FINANCE_ADMIN" ||
    role === "AUDITOR"

  if (isUnrestricted) {
    return {
      isUnrestricted: true,
      hasDentalAccess: true,
      hasPsychologyAccess: true,
      hasMedicalAccess: true,
      allowedScopes: null,
      allowedCategories: [...ALL_INVENTORY_CATEGORIES],
      allowedPracticeFocuses: [...ALL_PRACTICE_SPECIALTY_FOCUSES],
      defaultPracticeFocus: "MULTIDISCIPLINARY",
      defaultCategory: "RESTORATIVE",
      defaultSpecialtyScope: "DENTISTRY",
    }
  }

  const specialties = [actor.specialty, ...(actor.specialties ?? [])]
    .map(normalizeToken)
    .filter(Boolean)

  const hasDentalAccess =
    DENTAL_ROLES.has(role) || specialties.some((s) => DENTAL_SPECIALTIES.has(s))
  const hasPsychologyAccess =
    PSYCH_ROLES.has(role) || specialties.some((s) => PSYCH_SPECIALTIES.has(s))
  const hasMedicalAccess =
    role === "PHYSICIAN" ||
    specialties.some((s) =>
      (MEDICAL_SCOPE_VALUES as readonly string[]).includes(s)
    )

  const scopeSet = new Set<string>(["ALL"])
  const categorySet = new Set<InventoryCategory>([
    "GENERAL_CLINICAL",
    "SOFTWARE_DIGITAL",
  ])
  const focusSet = new Set<string>()

  if (hasDentalAccess) {
    for (const s of DENTAL_SCOPE_VALUES) scopeSet.add(s)
    for (const c of ALL_INVENTORY_CATEGORIES) categorySet.add(c)
    focusSet.add("ODONTOLOGY")
  }
  if (hasPsychologyAccess) {
    for (const s of PSYCH_SCOPE_VALUES) scopeSet.add(s)
    categorySet.add("PPE_STERILIZATION")
    focusSet.add("PSYCHOLOGY")
  }
  if (hasMedicalAccess) {
    for (const s of MEDICAL_SCOPE_VALUES) scopeSet.add(s)
    categorySet.add("PPE_STERILIZATION")
    categorySet.add("DIAGNOSTICS_IMAGING")
    focusSet.add("GENERAL_MEDICINE")
  }

  focusSet.add("MULTIDISCIPLINARY")

  const allowedCategories = ALL_INVENTORY_CATEGORIES.filter((c) =>
    categorySet.has(c)
  )
  const allowedPracticeFocuses = ALL_PRACTICE_SPECIALTY_FOCUSES.filter((f) =>
    focusSet.has(f)
  )

  const isOrthodontist =
    role === "ORTHODONTIST" || specialties.includes("ORTHODONTICS")

  let defaultPracticeFocus = "MULTIDISCIPLINARY"
  let defaultCategory: InventoryCategory = "GENERAL_CLINICAL"
  let defaultSpecialtyScope = "ALL"

  if (hasPsychologyAccess && !hasDentalAccess && !hasMedicalAccess) {
    defaultPracticeFocus = "PSYCHOLOGY"
    defaultCategory = "GENERAL_CLINICAL"
    defaultSpecialtyScope = "PSYCHOLOGY"
  } else if (hasMedicalAccess && !hasDentalAccess && !hasPsychologyAccess) {
    defaultPracticeFocus = "GENERAL_MEDICINE"
    defaultCategory = "GENERAL_CLINICAL"
    defaultSpecialtyScope = "GENERAL_MEDICINE"
  } else if (hasDentalAccess) {
    defaultPracticeFocus = "ODONTOLOGY"
    defaultCategory = isOrthodontist ? "ORTHODONTICS" : "RESTORATIVE"
    defaultSpecialtyScope = isOrthodontist ? "ORTHODONTICS" : "DENTISTRY"
  }

  return {
    isUnrestricted: false,
    hasDentalAccess,
    hasPsychologyAccess,
    hasMedicalAccess,
    allowedScopes: Array.from(scopeSet),
    allowedCategories,
    allowedPracticeFocuses,
    defaultPracticeFocus,
    defaultCategory,
    defaultSpecialtyScope,
  }
}

/**
 * Returns the allowed `specialty_scope` values for a practice's `specialty_focus`,
 * or `null` when the practice is `MULTIDISCIPLINARY`.
 */
export function resolveScopesForPracticeFocus(
  specialtyFocus: string | null | undefined
): string[] | null {
  const focus = normalizeToken(specialtyFocus)
  if (!focus || focus === "MULTIDISCIPLINARY" || focus === "ALL") {
    return null
  }
  if (DENTAL_SPECIALTIES.has(focus)) {
    return [...DENTAL_SCOPE_VALUES, "ALL"]
  }
  if (PSYCH_SPECIALTIES.has(focus)) {
    return [...PSYCH_SCOPE_VALUES, "ALL"]
  }
  if ((MEDICAL_SCOPE_VALUES as readonly string[]).includes(focus)) {
    return [...MEDICAL_SCOPE_VALUES, "ALL"]
  }
  return [focus, "ALL"]
}

/**
 * Checks whether an inventory item is visible to the actor based on their specialty scopes
 * and category boundaries (defense-in-depth so dental-only categories never leak to non-dental roles).
 */
export function isInventoryItemAllowedForAccess(
  item: { specialty_scope?: string | null; category?: string | null },
  access: ActorInventoryAccess
): boolean {
  if (access.isUnrestricted || !access.allowedScopes) return true

  const category = normalizeToken(item.category) as InventoryCategory
  if (!access.hasDentalAccess && DENTAL_ONLY_CATEGORIES.has(category)) {
    return false
  }

  const scope = normalizeToken(item.specialty_scope)
  if (!scope || SHARED_SCOPES.has(scope)) {
    return true
  }

  return access.allowedScopes.includes(scope)
}

/**
 * Determines whether a global catalog template should be cloned into a practice
 * given both the practice's `specialty_focus` and the acting user's specialty access.
 */
export function isTemplateAllowedForClone(
  item: { specialty_scope?: string | null; category?: string | null },
  access: ActorInventoryAccess,
  practiceSpecialtyFocus?: string | null
): boolean {
  if (!isInventoryItemAllowedForAccess(item, access)) {
    return false
  }

  const practiceScopes = resolveScopesForPracticeFocus(practiceSpecialtyFocus)
  if (!practiceScopes) {
    return true
  }

  const scope = normalizeToken(item.specialty_scope)
  if (!scope || SHARED_SCOPES.has(scope)) {
    // Prevent dental-only categories from being cloned into non-dental practices even if mis-tagged
    const category = normalizeToken(item.category) as InventoryCategory
    const focus = normalizeToken(practiceSpecialtyFocus)
    if (!DENTAL_SPECIALTIES.has(focus) && DENTAL_ONLY_CATEGORIES.has(category)) {
      return false
    }
    return true
  }

  return practiceScopes.includes(scope)
}

/**
 * Resolves the canonical `specialty_scope` to persist when a user creates/updates an item.
 */
export function resolveItemSpecialtyScopeForSave(
  category: InventoryCategory,
  access: ActorInventoryAccess,
  requestedScope?: string | null
): string {
  const normalizedRequested = normalizeToken(requestedScope)

  if (access.isUnrestricted) {
    if (normalizedRequested) return normalizedRequested
    if (category === "ORTHODONTICS") return "ORTHODONTICS"
    if (DENTAL_ONLY_CATEGORIES.has(category)) return "DENTISTRY"
    return "ALL"
  }

  if (category === "ORTHODONTICS" && access.hasDentalAccess) {
    return "ORTHODONTICS"
  }
  if (DENTAL_ONLY_CATEGORIES.has(category) && access.hasDentalAccess) {
    return "DENTISTRY"
  }
  if (
    normalizedRequested &&
    access.allowedScopes?.includes(normalizedRequested)
  ) {
    return normalizedRequested
  }
  return access.defaultSpecialtyScope
}
