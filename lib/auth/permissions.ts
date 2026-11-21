/**
 * @file permissions.ts
 * @description Centralized RBAC + Specialty Cluster + Department Head CRUD scope resolver.
 */

import type { UserRole } from "@/lib/types/user"

export type ClinicalDomain =
  | "USERS"
  | "LICENSES"
  | "PATIENTS"
  | "CLINICAL_RECORDS"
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
  is_active?: boolean
  is_department_head?: boolean
}

const DENTAL_ROLES = new Set(["DENTIST", "ORTHODONTIST", "ODONTOLOGIST"])
const DENTAL_SPECIALTIES = new Set(["DENTISTRY", "ORTHODONTICS", "ODONTOLOGY"])
const PSYCH_SPECIALTIES = new Set(["PSYCHOLOGY", "CLINICAL_REPORT"])

const CLINICAL_PRACTITIONER_ROLES = new Set([
  "PSYCHOLOGIST",
  "PHYSICIAN",
  "DENTIST",
  "ORTHODONTIST",
  "ODONTOLOGIST",
])
const AUDIT_ONLY_ROLES = new Set(["AUDITOR", "CLIENT_VIEWER"])

export function resolveSpecialtyCluster(
  role?: string | null,
  specialty?: string | null
): SpecialtyCluster {
  const r = (role ?? "").trim().toUpperCase()
  const s = (specialty ?? "").trim().toUpperCase()

  if (DENTAL_ROLES.has(r) || DENTAL_SPECIALTIES.has(s)) return "DENTAL"
  if (r === "PSYCHOLOGIST" || PSYCH_SPECIALTIES.has(s)) return "PSYCHOLOGY"
  if (r === "PHYSICIAN" || s === "MEDICINE" || s === "GENERAL_MEDICINE") {
    return "MEDICAL"
  }
  return "UNSCOPED"
}

export function isDentalPractitioner(actor: ActorContext): boolean {
  return resolveSpecialtyCluster(actor.role, actor.specialty) === "DENTAL"
}

export function isOrthodonticPractitioner(actor: ActorContext): boolean {
  const role = (actor.role ?? "").trim().toUpperCase()
  const specialty = (actor.specialty ?? "").trim().toUpperCase()
  return role === "ORTHODONTIST" || specialty === "ORTHODONTICS"
}

export function hasExecutiveClinicalAccess(actor: ActorContext): boolean {
  if (!actor || actor.is_active === false) return false
  const role = (actor.role ?? "").trim().toUpperCase()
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
  const actorCluster = resolveSpecialtyCluster(actor.role, actor.specialty)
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

  const role = (actor.role ?? "").trim().toUpperCase()
  const isOwner =
    Boolean(options?.ownerPractitionerId) &&
    options?.ownerPractitionerId === actor.id
  const isAssigned = Boolean(options?.isAssignedToPatient)

  if (hasExecutiveClinicalAccess(actor)) {
    return {
      canView: true,
      canCreate: true,
      canUpdate: true,
      canDelete: role === "SYSTEM_ADMIN",
      isReadOnlyAudit: false,
    }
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

    case "DENTAL_SUITE":
    case "ORTHODONTICS_SUITE": {
      if (role === "CLINICAL_ASSISTANT") {
        const allowed = isAssigned && isDentalPractitioner(actor)
        return allowed
          ? { ...deny, canView: true, isReadOnlyAudit: true }
          : deny
      }

      const hasDentalScope = isDentalPractitioner(actor)
      if (!hasDentalScope) {
        return isAssigned
          ? { ...deny, canView: true, isReadOnlyAudit: true }
          : deny
      }
      const canMutate = isOwner || isAssigned || !options?.ownerPractitionerId
      return {
        canView: true,
        canCreate: canMutate,
        canUpdate: canMutate,
        canDelete: false,
        isReadOnlyAudit: !canMutate,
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
