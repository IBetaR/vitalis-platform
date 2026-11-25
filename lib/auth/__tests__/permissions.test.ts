import { describe, expect, it } from "vitest"
import {
  resolveCrudScope,
  resolveSpecialtyCluster,
  hasExecutiveClinicalAccess,
  matchesAssistantSpecialty,
  isDentalPractitioner,
  isOrthodonticPractitioner,
  type ActorContext,
  type ClinicalDomain,
} from "@/lib/auth/permissions"

const ALL_DOMAINS: ClinicalDomain[] = [
  "USERS",
  "LICENSES",
  "PATIENTS",
  "APPOINTMENTS",
  "CLINICAL_RECORDS",
  "PSYCHOLOGY_SUITE",
  "DENTAL_SUITE",
  "ORTHODONTICS_SUITE",
  "BILLING",
  "AUDIT_LOGS",
]

describe("Multi-Specialty RBAC, Department Head & Assistant Isolation Suite", () => {
  describe("Null, inactive & whitespace normalization edge cases", () => {
    it("denies all domains when actor is null or undefined", () => {
      for (const domain of ALL_DOMAINS) {
        expect(resolveCrudScope(null, domain)).toEqual({
          canView: false,
          canCreate: false,
          canUpdate: false,
          canDelete: false,
          isReadOnlyAudit: false,
        })
        expect(resolveCrudScope(undefined, domain)).toEqual({
          canView: false,
          canCreate: false,
          canUpdate: false,
          canDelete: false,
          isReadOnlyAudit: false,
        })
      }
    })

    it("denies access even when is_department_head is true if is_active is false", () => {
      const inactiveDeptHead: ActorContext = {
        id: "u-inactive-head",
        role: "ODONTOLOGIST",
        specialty: "DENTISTRY",
        is_active: false,
        is_department_head: true,
      }

      expect(hasExecutiveClinicalAccess(inactiveDeptHead)).toBe(false)
      for (const domain of ALL_DOMAINS) {
        expect(resolveCrudScope(inactiveDeptHead, domain).canView).toBe(false)
        expect(resolveCrudScope(inactiveDeptHead, domain).canCreate).toBe(false)
        expect(resolveCrudScope(inactiveDeptHead, domain).canUpdate).toBe(false)
        expect(resolveCrudScope(inactiveDeptHead, domain).canDelete).toBe(false)
      }
    })

    it("normalizes casing and whitespace in role and specialty strings", () => {
      const messyOrtho: ActorContext = {
        id: "u-messy-ortho",
        role: "  orthodontist ",
        specialty: " orthodontics  ",
        is_active: true,
      }

      expect(isDentalPractitioner(messyOrtho)).toBe(true)
      expect(isOrthodonticPractitioner(messyOrtho)).toBe(true)
      expect(
        resolveSpecialtyCluster(messyOrtho.role, messyOrtho.specialty)
      ).toBe("DENTAL")
    })
  })

  describe("Case 1: Clinical Director & Department Head elevation", () => {
    it("elevates ODONTOLOGIST with is_department_head = true to executive clinical access without hard-delete", () => {
      const canelaHead: ActorContext = {
        id: "35578be5-6d00-4651-a6b0-220127e045f0",
        role: "ODONTOLOGIST",
        specialty: "DENTISTRY",
        is_active: true,
        is_department_head: true,
      }

      expect(hasExecutiveClinicalAccess(canelaHead)).toBe(true)
      expect(isDentalPractitioner(canelaHead)).toBe(true)
      expect(resolveCrudScope(canelaHead, "CLINICAL_RECORDS").canUpdate).toBe(
        true
      )
      expect(resolveCrudScope(canelaHead, "DENTAL_SUITE").canUpdate).toBe(true)
      expect(resolveCrudScope(canelaHead, "APPOINTMENTS").canUpdate).toBe(true)
      expect(resolveCrudScope(canelaHead, "USERS").canUpdate).toBe(true)
      expect(resolveCrudScope(canelaHead, "USERS").canDelete).toBe(false)
      expect(resolveCrudScope(canelaHead, "CLINICAL_RECORDS").canDelete).toBe(
        false
      )
    })

    it("grants SYSTEM_ADMIN hard delete while CLINICAL_DIRECTOR cannot hard delete", () => {
      const admin: ActorContext = {
        id: "u-admin",
        role: "SYSTEM_ADMIN",
        is_active: true,
      }
      const director: ActorContext = {
        id: "u-director",
        role: "CLINICAL_DIRECTOR",
        is_active: true,
      }

      expect(resolveCrudScope(admin, "USERS").canDelete).toBe(true)
      expect(resolveCrudScope(admin, "CLINICAL_RECORDS").canDelete).toBe(true)
      expect(resolveCrudScope(director, "USERS").canDelete).toBe(false)
      expect(resolveCrudScope(director, "CLINICAL_RECORDS").canDelete).toBe(
        false
      )
    })
  })

  describe("Case 2: CLINICAL_ASSISTANT specialty isolation", () => {
    it("isolates PSYCHOLOGY CLINICAL_ASSISTANT from DENTAL records and dental suite", () => {
      const psychAssistant: ActorContext = {
        id: "asst-psy-1",
        role: "CLINICAL_ASSISTANT",
        specialty: "PSYCHOLOGY",
        is_active: true,
      }

      expect(matchesAssistantSpecialty(psychAssistant, "PSYCHOLOGY")).toBe(true)
      expect(matchesAssistantSpecialty(psychAssistant, "DENTISTRY")).toBe(false)
      expect(matchesAssistantSpecialty(psychAssistant, "ORTHODONTICS")).toBe(
        false
      )

      const dentalRecordScope = resolveCrudScope(
        psychAssistant,
        "CLINICAL_RECORDS",
        {
          isAssignedToPatient: true,
          recordSpecialty: "DENTISTRY",
        }
      )
      expect(dentalRecordScope.canView).toBe(false)
      expect(dentalRecordScope.canCreate).toBe(false)

      const dentalSuiteScope = resolveCrudScope(
        psychAssistant,
        "DENTAL_SUITE",
        {
          isAssignedToPatient: true,
        }
      )
      expect(dentalSuiteScope.canView).toBe(false)

      const psychRecordScope = resolveCrudScope(
        psychAssistant,
        "CLINICAL_RECORDS",
        {
          isAssignedToPatient: true,
          recordSpecialty: "PSYCHOLOGY",
        }
      )
      expect(psychRecordScope.canView).toBe(true)
      expect(psychRecordScope.canCreate).toBe(false)
      expect(psychRecordScope.canUpdate).toBe(false)
      expect(psychRecordScope.isReadOnlyAudit).toBe(true)
    })

    it("denies unscoped or unassigned CLINICAL_ASSISTANT access to clinical records", () => {
      const unscopedAssistant: ActorContext = {
        id: "asst-unscoped",
        role: "CLINICAL_ASSISTANT",
        specialty: null,
        is_active: true,
      }
      const dentalAssistant: ActorContext = {
        id: "asst-dental",
        role: "CLINICAL_ASSISTANT",
        specialty: "DENTISTRY",
        is_active: true,
      }

      expect(matchesAssistantSpecialty(unscopedAssistant, "PSYCHOLOGY")).toBe(
        false
      )
      expect(
        resolveCrudScope(unscopedAssistant, "CLINICAL_RECORDS", {
          isAssignedToPatient: true,
          recordSpecialty: "PSYCHOLOGY",
        }).canView
      ).toBe(false)

      // Assigned dental assistant gets read-only view of dental suite, not mutation rights
      expect(
        resolveCrudScope(dentalAssistant, "DENTAL_SUITE", {
          isAssignedToPatient: true,
        })
      ).toEqual({
        canView: true,
        canCreate: false,
        canUpdate: false,
        canDelete: false,
        isReadOnlyAudit: true,
      })
    })
  })

  describe("Case 3: Appointments practitioner isolation & patient self-service", () => {
    it("prevents a specialist from viewing or mutating another practitioner's appointments for a shared patient", () => {
      const canela: ActorContext = {
        id: "pract-canela",
        role: "ODONTOLOGIST",
        specialty: "ODONTOLOGY",
        is_active: true,
      }

      // Own appointment with shared patient Ilich
      expect(
        resolveCrudScope(canela, "APPOINTMENTS", {
          ownerPractitionerId: "pract-canela",
          isAssignedToPatient: true,
        })
      ).toEqual({
        canView: true,
        canCreate: true,
        canUpdate: true,
        canDelete: true,
        isReadOnlyAudit: false,
      })

      // Maria Eugenia's psychology appointment for the same shared patient Ilich
      expect(
        resolveCrudScope(canela, "APPOINTMENTS", {
          ownerPractitionerId: "pract-maria-eugenia",
          isAssignedToPatient: true,
        })
      ).toEqual({
        canView: false,
        canCreate: true,
        canUpdate: false,
        canDelete: false,
        isReadOnlyAudit: false,
      })
    })

    it("allows a PATIENT or CLIENT_VIEWER to view and confirm/cancel only their own appointments", () => {
      const patientActor: ActorContext = {
        id: "user-ilich",
        role: "PATIENT",
        is_active: true,
      }

      expect(
        resolveCrudScope(patientActor, "APPOINTMENTS", {
          isOwnPatientRecord: true,
        })
      ).toEqual({
        canView: true,
        canCreate: false,
        canUpdate: true,
        canDelete: false,
        isReadOnlyAudit: false,
      })

      expect(
        resolveCrudScope(patientActor, "APPOINTMENTS", {
          isOwnPatientRecord: false,
        }).canView
      ).toBe(false)
    })
  })

  describe("Record ownership, billing & oversight roles", () => {
    it("enforces practitioner ownership for updating existing clinical records", () => {
      const dentist: ActorContext = {
        id: "u-dentist-1",
        role: "DENTIST",
        specialty: "DENTISTRY",
        is_active: true,
      }

      expect(
        resolveCrudScope(dentist, "CLINICAL_RECORDS", {
          ownerPractitionerId: "u-dentist-1",
        }).canUpdate
      ).toBe(true)

      expect(
        resolveCrudScope(dentist, "CLINICAL_RECORDS", {
          ownerPractitionerId: "u-dentist-2",
          isAssignedToPatient: true,
        })
      ).toMatchObject({
        canView: true,
        canUpdate: false,
        isReadOnlyAudit: true,
      })
    })

    it("scopes LICENSES strictly to the owning practitioner", () => {
      const psychologist: ActorContext = {
        id: "u-psy-1",
        role: "PSYCHOLOGIST",
        is_active: true,
      }

      expect(
        resolveCrudScope(psychologist, "LICENSES", {
          ownerPractitionerId: "u-psy-1",
        }).canUpdate
      ).toBe(true)
      expect(
        resolveCrudScope(psychologist, "LICENSES", {
          ownerPractitionerId: "u-psy-2",
        }).canView
      ).toBe(false)
    })

    it("distinguishes AUDITOR from CLIENT_VIEWER on USERS domain", () => {
      const auditor: ActorContext = {
        id: "u-auditor",
        role: "AUDITOR",
        is_active: true,
      }
      const viewer: ActorContext = {
        id: "u-viewer",
        role: "CLIENT_VIEWER",
        is_active: true,
      }

      expect(resolveCrudScope(auditor, "USERS")).toMatchObject({
        canView: true,
        canCreate: false,
        canUpdate: false,
        canDelete: false,
        isReadOnlyAudit: true,
      })
      expect(resolveCrudScope(viewer, "USERS")).toMatchObject({
        canView: false,
        canCreate: false,
        canUpdate: false,
        canDelete: false,
        isReadOnlyAudit: false,
      })
    })
  })
})
