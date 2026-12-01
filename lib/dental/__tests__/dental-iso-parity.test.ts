/**
 * @file dental-iso-parity.test.ts
 * @description Unit tests verifying ISO 3950:2016, ADA surface notation,
 * 15-symbol clinical palette, 2017 AAP/EFP Periodontogram staging/grading,
 * Orthodontics VERT/McNamara/Ricketts, WHO ICD-10-DA catalog, and HL7 FHIR R4 Bundle export.
 */

import { describe, expect, it } from "vitest"
import {
  coerceSurfaceForFdi,
  formatFdiCode,
  formatSurfaceCode,
  getIso3950SurfaceOrientation,
  isIso3950AreaOrSupernumerary,
  isValidIso3950Code,
} from "@/lib/dental/iso3950"
import {
  INTERNATIONAL_DENTAL_PALETTE,
  resolveDentalConditionColor,
} from "@/lib/dental/odontogram-palette"
import {
  classifyPeriodontogram,
  createDefaultPeriodontalTooth,
  getProbingDepthSeverity,
} from "@/lib/dental/periodontogram"
import {
  computeMcNamaraDiff,
  computeTotalArchDiscrepancy,
  computeVertBiotype,
  evaluateRickettsCephalogram,
} from "@/lib/dental/orthodontics"
import {
  findDefaultIcd10ForCondition,
  WHO_ICD10_DENTAL_CATALOG,
} from "@/lib/dental/standards-catalog"
import { buildFhirR4PatientBundle } from "@/lib/dental/fhir-r4-export"

describe("ISO 3950 & ADA surface notation parity", () => {
  it("validates permanent, deciduous, area/sextant (00-08), and supernumerary (99) codes", () => {
    expect(isValidIso3950Code(0)).toBe(true)
    expect(isValidIso3950Code(8)).toBe(true)
    expect(isValidIso3950Code(11)).toBe(true)
    expect(isValidIso3950Code(85)).toBe(true)
    expect(isValidIso3950Code(99)).toBe(true)
    expect(isValidIso3950Code(19)).toBe(false)
    expect(isValidIso3950Code(56)).toBe(false)
    expect(isIso3950AreaOrSupernumerary(3)).toBe(true)
    expect(isIso3950AreaOrSupernumerary(99)).toBe(true)
    expect(isIso3950AreaOrSupernumerary(16)).toBe(false)
  })

  it("zero-pads area codes and translates ISO surfaces to ADA notation", () => {
    expect(formatFdiCode(0)).toBe("00")
    expect(formatFdiCode(4)).toBe("04")
    expect(formatFdiCode(16)).toBe("16")
    expect(formatFdiCode(99)).toBe("99")

    expect(formatSurfaceCode("V", 11, "ADA_UNIVERSAL")).toBe("F")
    expect(formatSurfaceCode("V", 16, "ADA_UNIVERSAL")).toBe("B")
    expect(formatSurfaceCode("P", 26, "ADA_UNIVERSAL")).toBe("L")
    expect(formatSurfaceCode("V", 11, "ISO_FDI")).toBe("V")
  })

  it("coerces areas and whole-tooth conditions to WHOLE and computes anatomical orientation", () => {
    expect(coerceSurfaceForFdi(0, "V", false)).toBe("WHOLE")
    expect(coerceSurfaceForFdi(99, "O", false)).toBe("WHOLE")
    expect(coerceSurfaceForFdi(16, "O", true)).toBe("WHOLE")
    expect(coerceSurfaceForFdi(16, "O", false)).toBe("O")

    expect(getIso3950SurfaceOrientation(11)).toEqual({
      top: "V",
      bottom: "P",
      left: "D",
      right: "M",
      center: "I",
    })
    expect(getIso3950SurfaceOrientation(36)).toEqual({
      top: "L",
      bottom: "V",
      left: "M",
      right: "D",
      center: "O",
    })
  })
})

describe("15-symbol clinical palette & WHO ICD-10-DA catalog", () => {
  it("resolves all 15 clinical palette entries and RES status override", () => {
    expect(Object.keys(INTERNATIONAL_DENTAL_PALETTE).length).toBe(15)
    expect(
      resolveDentalConditionColor(
        { id: "1", code: "RES", name_en: "", name_es: "", category: "", color_hex: "", applies_to_surface: true, is_active: true },
        "DIAGNOSED"
      ).fillHex
    ).toBe("#ea580c")
    expect(
      resolveDentalConditionColor(
        { id: "1", code: "RES", name_en: "", name_es: "", category: "", color_hex: "", applies_to_surface: true, is_active: true },
        "COMPLETED"
      ).fillHex
    ).toBe("#2563eb")
    expect(
      resolveDentalConditionColor({ id: "2", code: "BRIDGE", name_en: "", name_es: "", category: "", color_hex: "", applies_to_surface: false, is_active: true }).fillHex
    ).toBe("#0284c7")
    expect(
      resolveDentalConditionColor({ id: "3", code: "ORTHO_BRK", name_en: "", name_es: "", category: "", color_hex: "", applies_to_surface: false, is_active: true }).fillHex
    ).toBe("#4f46e5")
  })

  it("maps 12 WHO ICD-10-DA dental codes cleanly", () => {
    expect(WHO_ICD10_DENTAL_CATALOG).toHaveLength(12)
    expect(findDefaultIcd10ForCondition("CAR")).toBe("K02.1")
    expect(findDefaultIcd10ForCondition("ENDO")).toBe("K04.0")
    expect(findDefaultIcd10ForCondition("ROOT_REM")).toBe("K08.3")
    expect(findDefaultIcd10ForCondition("CRN_REQ")).toBe("S02.5")
  })
})

describe("2017 AAP/EFP Periodontogram staging & grading", () => {
  it("classifies Periodontal Health, Gingivitis, and Stages I–IV accurately", () => {
    expect(classifyPeriodontogram([]).stageLabelEn).toBe("Periodontal Health")

    const healthy = createDefaultPeriodontalTooth(16)
    expect(classifyPeriodontogram([healthy]).stageLabelEn).toBe("Periodontal Health")
    expect(classifyPeriodontogram([healthy]).gradeLabel).toBe("—")

    const gingivitis = { ...createDefaultPeriodontalTooth(16), bleedingOnProbing: true }
    expect(classifyPeriodontogram([gingivitis]).stageLabelEn).toBe("Gingivitis (BoP ≥ 10%)")

    const stage2 = { ...createDefaultPeriodontalTooth(16), pdBuccal: [4, 4, 3] as [number, number, number] }
    const s2 = classifyPeriodontogram([stage2])
    expect(s2.stageLabelEn).toBe("Stage II Periodontitis")
    expect(s2.sitesAtOrAbove4Mm).toBe(2)

    const stage3 = { ...createDefaultPeriodontalTooth(16), pdBuccal: [6, 4, 3] as [number, number, number] }
    expect(classifyPeriodontogram([stage3]).stageLabelEn).toBe("Stage III Periodontitis")
    expect(classifyPeriodontogram([stage3]).gradeLabel).toBe("Grade C (Rapid)")

    const stage4 = {
      ...createDefaultPeriodontalTooth(16),
      pdBuccal: [5, 5, 4] as [number, number, number],
      recessionMm: 1,
      mobilityGrade: 2 as const,
    }
    expect(classifyPeriodontogram([stage4]).stageLabelEn).toBe("Stage IV Periodontitis")

    expect(getProbingDepthSeverity(3)).toBe("healthy")
    expect(getProbingDepthSeverity(5)).toBe("moderate")
    expect(getProbingDepthSeverity(7)).toBe("deep")
  })
})

describe("Orthodontics formulas & HL7 FHIR R4 Bundle export", () => {
  it("computes VERT biotype, McNamara diff, total discrepancy, and Ricketts ±SD norms", () => {
    expect(computeVertBiotype(0.5)).toBe("Brachyfacial")
    expect(computeVertBiotype(-0.5)).toBe("Dolichofacial")
    expect(computeVertBiotype(0.0)).toBe("Mesofacial")
    expect(computeMcNamaraDiff(118, 91)).toBe(27)
    expect(computeTotalArchDiscrepancy(-4.5, 2.0, -1.5)).toBe(-4)

    const evalRes = evaluateRickettsCephalogram({
      lj_facial_axis_actual: 84, // norm 90 ± 3 -> out of norm
      lj_facial_profile_actual: 87,
    })
    expect(evalRes.total).toBe(11)
    expect(evalRes.outOfNormCount).toBe(1)
  })

  it("builds a compliant HL7 FHIR R4 Bundle with Patient, Condition, Observations, and Consent", () => {
    const bundle = buildFhirR4PatientBundle({
      patient: { id: "pat-1", full_name: "Ana Perez", identification_number: "V-123456" },
      conditions: [{ id: "c1", icd10Code: "K02.1", display: "Caries of dentine" }],
      odontogramEntries: [{ tooth_fdi: 16, surface: "O", condition_code: "CAR", status: "DIAGNOSED", icd10_code: "K02.1" }],
      periodontalRecords: [createDefaultPeriodontalTooth(16)],
      orthodontics: { molarClassRight: "CLASS_I", molarClassLeft: "CLASS_II_DIV_1", vertIndicator: 0.6, totalDiscrepancyMm: -3 },
      consents: [{ id: "con-1", status: "SIGNED", signed_at: "2026-12-01T10:00:00Z", signature_hash: "abc123" }],
    })

    expect(bundle.resourceType).toBe("Bundle")
    expect(bundle.type).toBe("collection")
    expect(bundle.total).toBe(6)
    const types = bundle.entry.map((e) => e.resource.resourceType)
    expect(types).toEqual([
      "Patient",
      "Condition",
      "Observation",
      "Observation",
      "Observation",
      "Consent",
    ])
  })
})
