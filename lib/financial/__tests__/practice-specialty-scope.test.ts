import { describe, expect, it } from "vitest"
import {
  isInventoryItemAllowedForAccess,
  isTemplateAllowedForClone,
  resolveActorInventoryAccess,
  resolveItemSpecialtyScopeForSave,
} from "@/lib/financial/practice-specialty-scope"

describe("Practice Inventory Specialty Scoping", () => {
  const orthoBracket = {
    specialty_scope: "ORTHODONTICS",
    category: "ORTHODONTICS",
  }
  const compositeResin = {
    specialty_scope: "DENTISTRY",
    category: "RESTORATIVE",
  }
  const dentalScanner = {
    specialty_scope: "DENTISTRY",
    category: "SOFTWARE_DIGITAL",
  }
  const psychTest = {
    specialty_scope: "PSYCHOLOGY",
    category: "GENERAL_CLINICAL",
  }
  const telehealthLicense = {
    specialty_scope: "PSYCHOLOGY",
    category: "SOFTWARE_DIGITAL",
  }
  const sharedEhr = {
    specialty_scope: "ALL",
    category: "GENERAL_CLINICAL",
  }

  it("restricts a PSYCHOLOGIST to psychology and shared items and excludes all dental/orthodontic stock", () => {
    const access = resolveActorInventoryAccess({
      id: "psy-1",
      role: "PSYCHOLOGIST",
      specialty: "PSYCHOLOGY",
      is_active: true,
    })

    expect(access.isUnrestricted).toBe(false)
    expect(access.hasPsychologyAccess).toBe(true)
    expect(access.hasDentalAccess).toBe(false)
    expect(access.defaultPracticeFocus).toBe("PSYCHOLOGY")
    expect(access.defaultCategory).toBe("GENERAL_CLINICAL")
    expect(access.defaultSpecialtyScope).toBe("PSYCHOLOGY")
    expect(access.allowedCategories).toEqual([
      "PPE_STERILIZATION",
      "SOFTWARE_DIGITAL",
      "GENERAL_CLINICAL",
    ])
    expect(access.allowedPracticeFocuses).toEqual([
      "MULTIDISCIPLINARY",
      "PSYCHOLOGY",
    ])

    expect(isInventoryItemAllowedForAccess(orthoBracket, access)).toBe(false)
    expect(isInventoryItemAllowedForAccess(compositeResin, access)).toBe(false)
    expect(isInventoryItemAllowedForAccess(dentalScanner, access)).toBe(false)
    expect(isInventoryItemAllowedForAccess(psychTest, access)).toBe(true)
    expect(isInventoryItemAllowedForAccess(telehealthLicense, access)).toBe(true)
    expect(isInventoryItemAllowedForAccess(sharedEhr, access)).toBe(true)

    // Defense-in-depth: even if a dental-only category was mis-tagged ALL, psychologist cannot see it
    expect(
      isInventoryItemAllowedForAccess(
        { specialty_scope: "ALL", category: "ORTHODONTICS" },
        access
      )
    ).toBe(false)

    // Saving an item as a psychologist persists PSYCHOLOGY scope, never DENTISTRY
    expect(
      resolveItemSpecialtyScopeForSave("GENERAL_CLINICAL", access, "DENTISTRY")
    ).toBe("PSYCHOLOGY")
  })

  it("restricts an ODONTOLOGIST to dental/orthodontic and shared items and excludes psychology-only stock", () => {
    const access = resolveActorInventoryAccess({
      id: "odo-1",
      role: "ODONTOLOGIST",
      specialty: "DENTISTRY",
      is_active: true,
    })

    expect(access.hasDentalAccess).toBe(true)
    expect(access.hasPsychologyAccess).toBe(false)
    expect(isInventoryItemAllowedForAccess(orthoBracket, access)).toBe(true)
    expect(isInventoryItemAllowedForAccess(compositeResin, access)).toBe(true)
    expect(isInventoryItemAllowedForAccess(dentalScanner, access)).toBe(true)
    expect(isInventoryItemAllowedForAccess(sharedEhr, access)).toBe(true)
    expect(isInventoryItemAllowedForAccess(psychTest, access)).toBe(false)
    expect(isInventoryItemAllowedForAccess(telehealthLicense, access)).toBe(
      false
    )
  })

  it("allows executives to view all items, while cloning into a PSYCHOLOGY practice only clones psychology + shared templates", () => {
    const execAccess = resolveActorInventoryAccess({
      id: "admin-1",
      role: "SYSTEM_ADMIN",
      is_active: true,
    })

    expect(execAccess.isUnrestricted).toBe(true)
    expect(isInventoryItemAllowedForAccess(orthoBracket, execAccess)).toBe(true)
    expect(isInventoryItemAllowedForAccess(psychTest, execAccess)).toBe(true)

    // Cloning into a PSYCHOLOGY practice only includes psychology + shared items
    expect(
      isTemplateAllowedForClone(orthoBracket, execAccess, "PSYCHOLOGY")
    ).toBe(false)
    expect(
      isTemplateAllowedForClone(compositeResin, execAccess, "PSYCHOLOGY")
    ).toBe(false)
    expect(isTemplateAllowedForClone(psychTest, execAccess, "PSYCHOLOGY")).toBe(
      true
    )
    expect(isTemplateAllowedForClone(sharedEhr, execAccess, "PSYCHOLOGY")).toBe(
      true
    )

    // Cloning into a MULTIDISCIPLINARY practice as executive includes all templates
    expect(
      isTemplateAllowedForClone(orthoBracket, execAccess, "MULTIDISCIPLINARY")
    ).toBe(true)
    expect(
      isTemplateAllowedForClone(psychTest, execAccess, "MULTIDISCIPLINARY")
    ).toBe(true)
  })
})
