/**
 * @file iso3950.ts
 * @description Pure ISO 3950:2016 (FDI) & ADA/US surface notation helpers.
 * Byte-compatible with Vitalis Android (`FdiQuadrants` & `DentalLogic.kt`).
 */

import type {
  SurfaceNotationStandard,
  ToothSurface,
  ToothSurfaceOrientation,
} from "@/lib/types/dental"

export interface Iso3950AreaDefinition {
  code: number
  displayCode: string
  labelEn: string
  labelEs: string
}

/** ISO 3950 oral cavity, arches, sextants (`00–08`) and supernumerary (`99`). */
export const ISO_3950_AREA_CODES: readonly Iso3950AreaDefinition[] = [
  { code: 0, displayCode: "00", labelEn: "00 Oral Cavity", labelEs: "00 Cavidad Oral" },
  { code: 1, displayCode: "01", labelEn: "01 Maxillary Arch", labelEs: "01 Arcada Superior" },
  { code: 2, displayCode: "02", labelEn: "02 Mandibular Arch", labelEs: "02 Arcada Inferior" },
  { code: 3, displayCode: "03", labelEn: "03 Sextant 1 (18–14)", labelEs: "03 Sextante 1 (18–14)" },
  { code: 4, displayCode: "04", labelEn: "04 Sextant 2 (13–23)", labelEs: "04 Sextante 2 (13–23)" },
  { code: 5, displayCode: "05", labelEn: "05 Sextant 3 (24–28)", labelEs: "05 Sextante 3 (24–28)" },
  { code: 6, displayCode: "06", labelEn: "06 Sextant 4 (38–34)", labelEs: "06 Sextante 4 (38–34)" },
  { code: 7, displayCode: "07", labelEn: "07 Sextant 5 (33–43)", labelEs: "07 Sextante 5 (33–43)" },
  { code: 8, displayCode: "08", labelEn: "08 Sextant 6 (44–48)", labelEs: "08 Sextante 6 (44–48)" },
  { code: 99, displayCode: "99", labelEn: "99 Supernumerary", labelEs: "99 Supernumerario" },
] as const

export const ISO_3950_VALID_CODES = new Set<number>([
  0, 1, 2, 3, 4, 5, 6, 7, 8, 99,
  11, 12, 13, 14, 15, 16, 17, 18,
  21, 22, 23, 24, 25, 26, 27, 28,
  31, 32, 33, 34, 35, 36, 37, 38,
  41, 42, 43, 44, 45, 46, 47, 48,
  51, 52, 53, 54, 55,
  61, 62, 63, 64, 65,
  71, 72, 73, 74, 75,
  81, 82, 83, 84, 85,
])

export function isIso3950AreaOrSupernumerary(fdi: number): boolean {
  return (fdi >= 0 && fdi <= 8) || fdi === 99
}

export function isValidIso3950Code(fdi: number): boolean {
  return Number.isInteger(fdi) && ISO_3950_VALID_CODES.has(fdi)
}

/** Zero-pads area/sextant codes (`0` → `"00"`, `3` → `"03"`). */
export function formatFdiCode(fdi: number): string {
  return fdi >= 0 && fdi < 10 ? `0${fdi}` : String(fdi)
}

/**
 * Translates canonical ISO surface tokens (`V`, `L`, `P`, `M`, `D`, `O`, `I`, `WHOLE`)
 * for presentation in either `ISO_FDI` or `ADA_UNIVERSAL` notation.
 * Always persist canonical ISO tokens in PostgreSQL.
 */
export function formatSurfaceCode(
  surface: ToothSurface,
  fdi: number,
  standard: SurfaceNotationStandard = "ISO_FDI"
): string {
  if (standard === "ISO_FDI") return surface
  const unit = fdi % 10
  const isAnterior = fdi >= 11 && fdi <= 85 && unit >= 1 && unit <= 3
  if (surface === "V") return isAnterior ? "F" : "B"
  if (surface === "P") return "L"
  return surface
}

/** Coerces target surface to `WHOLE` for whole-tooth conditions or ISO areas (`00–08`, `99`). */
export function coerceSurfaceForFdi(
  fdi: number,
  surface: ToothSurface,
  appliesToWholeTooth: boolean
): ToothSurface {
  if (appliesToWholeTooth || isIso3950AreaOrSupernumerary(fdi)) {
    return "WHOLE"
  }
  return surface
}

/** Returns anatomical 5-zone surface orientation for any ISO 3950 tooth or area code. */
export function getIso3950SurfaceOrientation(fdi: number): ToothSurfaceOrientation {
  if (fdi < 11 || fdi === 99) {
    return { top: "V", bottom: "L", left: "D", right: "M", center: "O" }
  }
  const quadrant = Math.floor(fdi / 10)
  const unit = fdi % 10
  const isAnterior = unit >= 1 && unit <= 3
  const isUpper = quadrant === 1 || quadrant === 2 || quadrant === 5 || quadrant === 6
  const isPatientRight = quadrant === 1 || quadrant === 4 || quadrant === 5 || quadrant === 8

  return {
    top: isUpper ? "V" : "L",
    bottom: isUpper ? "P" : "V",
    left: isPatientRight ? "D" : "M",
    right: isPatientRight ? "M" : "D",
    center: isAnterior ? "I" : "O",
  }
}
