/**
 * @file periodontogram.ts
 * @description Pure 2017 AAP/EFP Periodontal Classification engine & 6-site probing helpers.
 * Byte-identical to Vitalis Android `classifyPeriodontogram`.
 */

import type {
  PeriodontalSummaryClassification,
  PeriodontalToothRecord,
} from "@/lib/types/dental"

export const PERIODONTOGRAM_ARCHES = {
  upperRight: [18, 17, 16, 15, 14, 13, 12, 11],
  upperLeft: [21, 22, 23, 24, 25, 26, 27, 28],
  lowerRight: [48, 47, 46, 45, 44, 43, 42, 41],
  lowerLeft: [31, 32, 33, 34, 35, 36, 37, 38],
} as const

export const ALL_PERMANENT_FDI_TEETH: readonly number[] = [
  ...PERIODONTOGRAM_ARCHES.upperRight,
  ...PERIODONTOGRAM_ARCHES.upperLeft,
  ...PERIODONTOGRAM_ARCHES.lowerRight,
  ...PERIODONTOGRAM_ARCHES.lowerLeft,
]

export type ProbingDepthSeverity = "healthy" | "moderate" | "deep"

/** 1–3 mm = healthy (green), 4–5 mm = moderate pocket (amber), 6–12 mm = deep pocket (red). */
export function getProbingDepthSeverity(pdMm: number): ProbingDepthSeverity {
  if (pdMm >= 6) return "deep"
  if (pdMm >= 4) return "moderate"
  return "healthy"
}

export function createDefaultPeriodontalTooth(
  toothFdi: number
): PeriodontalToothRecord {
  return {
    toothFdi,
    pdBuccal: [2, 2, 2],
    pdLingual: [2, 2, 2],
    recessionMm: 0,
    bleedingOnProbing: false,
    plaquePresent: false,
    mobilityGrade: 0,
    furcationGrade: 0,
  }
}

export function getToothMaxPd(record: PeriodontalToothRecord): number {
  return Math.max(...record.pdBuccal, ...record.pdLingual)
}

export function getToothMaxCal(record: PeriodontalToothRecord): number {
  return getToothMaxPd(record) + record.recessionMm
}

/** Deterministic 2017 AAP/EFP World Workshop Staging & Grading classifier. */
export function classifyPeriodontogram(
  records: PeriodontalToothRecord[]
): PeriodontalSummaryClassification {
  if (records.length === 0) {
    return {
      stageLabelEn: "Periodontal Health",
      stageLabelEs: "Salud Periodontal",
      gradeLabel: "—",
      maxPdMm: 0,
      maxCalMm: 0,
      bopPercentage: 0,
      plaquePercentage: 0,
      sitesAtOrAbove4Mm: 0,
    }
  }

  let maxPdMm = 0
  let maxCalMm = 0
  let bopCount = 0
  let plaqueCount = 0
  let sitesAtOrAbove4Mm = 0
  let severeMobilityOrFurcation = false

  for (const r of records) {
    const sites = [...r.pdBuccal, ...r.pdLingual]
    const toothMaxPd = Math.max(...sites)
    const toothMaxCal = toothMaxPd + r.recessionMm
    if (toothMaxPd > maxPdMm) maxPdMm = toothMaxPd
    if (toothMaxCal > maxCalMm) maxCalMm = toothMaxCal
    if (r.bleedingOnProbing) bopCount += 1
    if (r.plaquePresent) plaqueCount += 1
    if (r.mobilityGrade >= 2 || r.furcationGrade >= 2) {
      severeMobilityOrFurcation = true
    }
    sitesAtOrAbove4Mm += sites.filter((s) => s >= 4).length
  }

  const bopPercentage = Math.trunc((bopCount * 100) / records.length)
  const plaquePercentage = Math.trunc((plaqueCount * 100) / records.length)

  let stageLabelEn: string
  let stageLabelEs: string
  if (maxPdMm <= 3 && maxCalMm <= 3 && bopPercentage < 10) {
    stageLabelEn = "Periodontal Health"
    stageLabelEs = "Salud Periodontal"
  } else if (maxPdMm <= 3 && maxCalMm <= 3 && bopPercentage >= 10) {
    stageLabelEn = "Gingivitis (BoP ≥ 10%)"
    stageLabelEs = "Gingivitis (BoP ≥ 10%)"
  } else if (maxCalMm >= 5 && (severeMobilityOrFurcation || maxPdMm >= 7)) {
    stageLabelEn = "Stage IV Periodontitis"
    stageLabelEs = "Periodontitis Estadio IV"
  } else if (maxCalMm >= 5 || maxPdMm >= 6) {
    stageLabelEn = "Stage III Periodontitis"
    stageLabelEs = "Periodontitis Estadio III"
  } else if ((maxCalMm >= 3 && maxCalMm <= 4) || maxPdMm === 5) {
    stageLabelEn = "Stage II Periodontitis"
    stageLabelEs = "Periodontitis Estadio II"
  } else {
    stageLabelEn = "Stage I Periodontitis"
    stageLabelEs = "Periodontitis Estadio I"
  }

  let gradeLabel: string
  if (maxPdMm <= 3 && maxCalMm <= 3) {
    gradeLabel = "—"
  } else if (maxCalMm >= 6 || bopPercentage >= 40) {
    gradeLabel = "Grade C (Rapid)"
  } else if (maxCalMm >= 4 || bopPercentage >= 20) {
    gradeLabel = "Grade B (Moderate)"
  } else {
    gradeLabel = "Grade A (Slow)"
  }

  return {
    stageLabelEn,
    stageLabelEs,
    gradeLabel,
    maxPdMm,
    maxCalMm,
    bopPercentage,
    plaquePercentage,
    sitesAtOrAbove4Mm,
  }
}
