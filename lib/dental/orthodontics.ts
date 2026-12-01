/**
 * @file orthodontics.ts
 * @description Pure orthodontic calculation helpers (VERT biotype, McNamara skeletal diff,
 * total arch discrepancy, and Ricketts ±SD norm evaluation).
 */

import type { DentalRickettsCephalogram, FacialBiotype } from "@/lib/types/dental"
import { RICKETTS_11_CORE_NORMS } from "@/lib/dental/standards-catalog"

export function computeVertBiotype(vertIndicator: number): FacialBiotype {
  if (vertIndicator >= 0.5) return "Brachyfacial"
  if (vertIndicator <= -0.5) return "Dolichofacial"
  return "Mesofacial"
}

export function computeMcNamaraDiff(
  mandibularLengthCoGn: number,
  maxillaryLengthCoA: number
): number {
  return Number((mandibularLengthCoGn - maxillaryLengthCoA).toFixed(2))
}

export function computeTotalArchDiscrepancy(
  dentalDiscrepancyMm: number,
  nanceLeewaySpaceMm: number,
  cephalometricDiscrepancyMm: number
): number {
  return Number(
    (
      dentalDiscrepancyMm +
      nanceLeewaySpaceMm +
      cephalometricDiscrepancyMm
    ).toFixed(2)
  )
}

export interface RickettsEvaluationItem {
  key: string
  labelEn: string
  labelEs: string
  unit: "°" | "mm"
  normValue: number
  tolerance: number
  actualValue: number
  deviation: number
  isWithinNorm: boolean
}

export function evaluateRickettsCephalogram(
  ceph: Partial<DentalRickettsCephalogram>
): { items: RickettsEvaluationItem[]; outOfNormCount: number; total: number } {
  const record = ceph as Record<string, unknown>
  const items: RickettsEvaluationItem[] = RICKETTS_11_CORE_NORMS.map((norm) => {
    const raw = Number(record[norm.dbField])
    const actualValue = Number.isFinite(raw) ? raw : norm.normValue
    const deviation = Number((actualValue - norm.normValue).toFixed(2))
    const isWithinNorm = Math.abs(deviation) <= norm.tolerance
    return {
      key: norm.key,
      labelEn: norm.labelEn,
      labelEs: norm.labelEs,
      unit: norm.unit,
      normValue: norm.normValue,
      tolerance: norm.tolerance,
      actualValue,
      deviation,
      isWithinNorm,
    }
  })

  const outOfNormCount = items.filter((item) => !item.isWithinNorm).length
  return { items, outOfNormCount, total: items.length }
}
