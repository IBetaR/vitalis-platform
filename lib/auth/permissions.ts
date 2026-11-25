/**
 * @file permissions.ts
 * @description Centralized RBAC + Specialty Cluster + Department Head CRUD scope resolver.
 */

import type { UserRole } from "@/lib/types/user"

export type ClinicalDomain =
  | "USERS"
  | "LICENSES"
  | "PATIENTS"
  | "APPOINTMENTS"
  | "CLINICAL_RECORDS"
  | "PSYCHOLOGY_SUITE"
  | "DENTAL_SUITE"
  | "ORTHODONTICS_SUITE"
  | "BILLING"
  | "AUDIT_LOGS"

export type SpecialtyCluster = "DENTAL" | "PSYCHOLOGY" | "MEDICAL" | "UNSCOPED"

export interface CrudScope {
  canView: boolean
  canCreate: boolean
  canUpdate: boolean
  canDelete: boolean
  isReadOnlyAudit: boolean
}

export interface ActorContext {
  id: string
  email?: string | null
  role: UserRole | string
  specialty?: string | null
  specialties?: string[]
  is_active?: boolean
  is_department_head?: boolean
}

export const DENTAL_ROLES = new Set(["DENTIST", "ORTHODONTIST", "ODONTOLOGIST"])
export const DENTAL_SPECIALTIES = new Set([
  "DENTISTRY",
  "ORTHODONTICS",
  "ODONTOLOGY",
])

export const PSYCH_ROLES = new Set(["PSYCHOLOGIST", "PSYCHIATRIST"])
export const PSYCH_SPECIALTIES = new Set([
  "PSYCHOLOGY",
  "NEURODEVELOPMENT",
  "PSYCHIATRY",
  "CLINICAL_REPORT",
])

const CLINICAL_PRACTITIONER_ROLES = new Set([
  "PSYCHOLOGIST",
  "PSYCHIATRIST",
  "PHYSICIAN",
  "DENTIST",
  "ORTHODONTIST",
  "ODONTOLOGIST",
])
const AUDIT_ONLY_ROLES = new Set(["AUDITOR", "CLIENT_VIEWER"])
const PATIENT_PORTAL_ROLES = new Set(["PATIENT", "CLIENT_VIEWER"])

function collectSpecialties(
  actor: Pick<ActorContext, "specialty" | "specialties"> & {
    primarySpecialty?: string | null
    additionalSpecialties?: Array<string | null | undefined>
  }
): string[] {
  return [
    actor.primarySpecialty,
    actor.specialty,
    ...(actor.specialties ?? []),
    ...(actor.additionalSpecialties ?? []),
  ]
    .map((s) =>
      String(s ?? "")
        .trim()
        .toUpperCase()
    )
    .filter(Boolean)
}

export function resolveSpecialtyCluster(
  role?: string | null,
  specialty?: string | null,
  additionalSpecialties?: Array<string | null | undefined>
): SpecialtyCluster {
  const r = String(role ?? "")
    .trim()
    .toUpperCase()
  const candidates = [
    String(specialty ?? "")
      .trim()
      .toUpperCase(),
    ...(additionalSpecialties ?? [])
      .map((s) =>
        String(s ?? "")
          .trim()
          .toUpperCase()
      )
      .filter(Boolean),
  ]

  if (
    DENTAL_ROLES.has(r) ||
    candidates.some((s) => DENTAL_SPECIALTIES.has(s))
  ) {
    return "DENTAL"
  }
  if (PSYCH_ROLES.has(r) || candidates.some((s) => PSYCH_SPECIALTIES.has(s))) {
    return "PSYCHOLOGY"
  }
  if (
    r === "PHYSICIAN" ||
    candidates.some((s) => s === "MEDICINE" || s === "GENERAL_MEDICINE")
  ) {
    return "MEDICAL"
  }
  return "UNSCOPED"
}

export function isDentalSpecialist(
  actor: Pick<ActorContext, "role" | "specialty" | "specialties"> & {
    primarySpecialty?: string | null
    additionalSpecialties?: Array<string | null | undefined>
  }
): boolean {
  const roleUpper = String(actor.role ?? "")
    .trim()
    .toUpperCase()
  if (DENTAL_ROLES.has(roleUpper)) return true

  return collectSpecialties(actor).some((s) => DENTAL_SPECIALTIES.has(s))
}

export function isPsychologySpecialist(
  actor: Pick<ActorContext, "role" | "specialty" | "specialties"> & {
    primarySpecialty?: string | null
    additionalSpecialties?: Array<string | null | undefined>
  }
): boolean {
  const roleUpper = String(actor.role ?? "")
    .trim()
    .toUpperCase()
  if (PSYCH_ROLES.has(roleUpper)) return true

  return collectSpecialties(actor).some((s) => PSYCH_SPECIALTIES.has(s))
}

export function isDentalPractitioner(actor: ActorContext): boolean {
  return (
    resolveSpecialtyCluster(actor.role, actor.specialty, actor.specialties) ===
    "DENTAL"
  )
}

export function isPsychologyPractitioner(actor: ActorContext): boolean {
  return (
    resolveSpecialtyCluster(actor.role, actor.specialty, actor.specialties) ===
    "PSYCHOLOGY"
  )
}

export function isOrthodonticPractitioner(actor: ActorContext): boolean {
  const role = String(actor.role ?? "")
    .trim()
    .toUpperCase()
  const allSpecs = collectSpecialties(actor)
  return role === "ORTHODONTIST" || allSpecs.includes("ORTHODONTICS")
}

export function hasExecutiveClinicalAccess(actor: ActorContext): boolean {
  if (!actor || actor.is_active === false) return false
  const role = String(actor.role ?? "")
    .trim()
    .toUpperCase()
  return (
    role === "SYSTEM_ADMIN" ||
    role === "CLINICAL_DIRECTOR" ||
    actor.is_department_head === true
  )
}

export function matchesAssistantSpecialty(
  actor: ActorContext,
  targetSpecialty?: string | null
): boolean {
  const actorCluster = resolveSpecialtyCluster(
    actor.role,
    actor.specialty,
    actor.specialties
  )
  if (actorCluster === "UNSCOPED") return false

  const recordCluster = resolveSpecialtyCluster(null, targetSpecialty)
  if (recordCluster === "UNSCOPED") return true
  return actorCluster === recordCluster
}

export function resolveCrudScope(
  actor: ActorContext | null | undefined,
  domain: ClinicalDomain,
  options?: {
    ownerPractitionerId?: string | null
    isAssignedToPatient?: boolean
    recordSpecialty?: string | null
    isOwnPatientRecord?: boolean
  }
): CrudScope {
  const deny: CrudScope = {
    canView: false,
    canCreate: false,
    canUpdate: false,
    canDelete: false,
    isReadOnlyAudit: false,
  }

  if (!actor || actor.is_active === false) return deny

  const role = String(actor.role ?? "")
    .trim()
    .toUpperCase()
  const isOwner =
    Boolean(options?.ownerPractitionerId) &&
    options?.ownerPractitionerId === actor.id
  const isAssigned = Boolean(options?.isAssignedToPatient)
  const isOwnPatient = Boolean(options?.isOwnPatientRecord)

  if (hasExecutiveClinicalAccess(actor)) {
    return {
      canView: true,
      canCreate: true,
      canUpdate: true,
      canDelete: role === "SYSTEM_ADMIN",
      isReadOnlyAudit: false,
    }
  }

  if (domain === "APPOINTMENTS") {
    if (role === "AUDITOR") {
      return {
        canView: true,
        canCreate: false,
        canUpdate: false,
        canDelete: false,
        isReadOnlyAudit: true,
      }
    }
    if (PATIENT_PORTAL_ROLES.has(role)) {
      return {
        canView: isOwnPatient,
        canCreate: false,
        canUpdate: isOwnPatient, // DB guard restricts patients to CONFIRMED / CANCELLED only
        canDelete: false,
        isReadOnlyAudit: false,
      }
    }
    if (CLINICAL_PRACTITIONER_ROLES.has(role)) {
      const ownsRow = isOwner || !options?.ownerPractitionerId
      return {
        canView: ownsRow,
        canCreate: isAssigned || ownsRow,
        canUpdate: ownsRow,
        canDelete: ownsRow,
        isReadOnlyAudit: false,
      }
    }
    if (role === "CLINICAL_ASSISTANT") {
      const allowed =
        isOwner && matchesAssistantSpecialty(actor, options?.recordSpecialty)
      return allowed
        ? {
            canView: true,
            canCreate: true,
            canUpdate: true,
            canDelete: false,
            isReadOnlyAudit: false,
          }
        : deny
    }
    return deny
  }

  if (AUDIT_ONLY_ROLES.has(role)) {
    const canInspect = domain !== "USERS" || role === "AUDITOR"
    return {
      canView: canInspect,
      canCreate: false,
      canUpdate: false,
      canDelete: false,
      isReadOnlyAudit: canInspect,
    }
  }

  switch (domain) {
    case "USERS":
      return deny

    case "LICENSES":
      return {
        canView: isOwner,
        canCreate: isOwner,
        canUpdate: isOwner,
        canDelete: isOwner,
        isReadOnlyAudit: false,
      }

    case "PSYCHOLOGY_SUITE": {
      if (role === "CLINICAL_ASSISTANT") {
        const allowed = isAssigned && isPsychologySpecialist(actor)
        return allowed
          ? { ...deny, canView: true, isReadOnlyAudit: true }
          : deny
      }

      if (!isPsychologySpecialist(actor)) {
        return deny
      }

      const canMutate = isOwner || isAssigned || !options?.ownerPractitionerId
      return {
        canView: isOwner || isAssigned || !options?.ownerPractitionerId,
        canCreate: canMutate,
        canUpdate: canMutate,
        canDelete: false,
        isReadOnlyAudit: !canMutate,
      }
    }

    case "DENTAL_SUITE":
    case "ORTHODONTICS_SUITE": {
      if (role === "CLINICAL_ASSISTANT") {
        const allowed = isAssigned && isDentalSpecialist(actor)
        return allowed
          ? { ...deny, canView: true, isReadOnlyAudit: true }
          : deny
      }

      if (!isDentalSpecialist(actor)) {
        return deny
      }

      const canAccess = isOwner || isAssigned || !options?.ownerPractitionerId
      return {
        canView: canAccess,
        canCreate: canAccess,
        canUpdate: canAccess,
        canDelete: false,
        isReadOnlyAudit: !canAccess,
      }
    }

    case "CLINICAL_RECORDS": {
      if (CLINICAL_PRACTITIONER_ROLES.has(role)) {
        const canMutate = isOwner || !options?.ownerPractitionerId
        return {
          canView: isOwner || isAssigned,
          canCreate: true,
          canUpdate: canMutate,
          canDelete: false,
          isReadOnlyAudit: !canMutate && isAssigned,
        }
      }
      if (role === "CLINICAL_ASSISTANT") {
        const allowed =
          isAssigned &&
          matchesAssistantSpecialty(actor, options?.recordSpecialty)
        return allowed
          ? { ...deny, canView: true, isReadOnlyAudit: true }
          : deny
      }
      return deny
    }

    case "BILLING": {
      if (role === "FINANCE_ADMIN") {
        return {
          canView: true,
          canCreate: true,
          canUpdate: true,
          canDelete: false,
          isReadOnlyAudit: false,
        }
      }
      if (CLINICAL_PRACTITIONER_ROLES.has(role)) {
        return {
          canView: isOwner || isAssigned,
          canCreate: true,
          canUpdate: false,
          canDelete: false,
          isReadOnlyAudit: false,
        }
      }
      if (role === "CLINICAL_ASSISTANT") {
        const allowed =
          isAssigned &&
          matchesAssistantSpecialty(actor, options?.recordSpecialty)
        return allowed
          ? {
              canView: true,
              canCreate: true,
              canUpdate: false,
              canDelete: false,
              isReadOnlyAudit: false,
            }
          : deny
      }
      return deny
    }

    case "PATIENTS": {
      if (CLINICAL_PRACTITIONER_ROLES.has(role)) {
        return {
          canView: true,
          canCreate: true,
          canUpdate: true,
          canDelete: false,
          isReadOnlyAudit: false,
        }
      }
      if (role === "CLINICAL_ASSISTANT") {
        const allowed = matchesAssistantSpecialty(
          actor,
          options?.recordSpecialty
        )
        return allowed
          ? {
              canView: true,
              canCreate: true,
              canUpdate: true,
              canDelete: false,
              isReadOnlyAudit: false,
            }
          : deny
      }
      if (role === "FINANCE_ADMIN") {
        return {
          canView: true,
          canCreate: false,
          canUpdate: false,
          canDelete: false,
          isReadOnlyAudit: true,
        }
      }
      return deny
    }

    case "AUDIT_LOGS":
      return deny
  }
}
