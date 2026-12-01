/**
 * @file odontogram-palette.ts
 * @description Non-overlapping clinical dental charting colors and status/selection
 * tokens for the FDI SVG Odontogram.
 */

import type { DentalCondition } from "@/lib/types/dental"

export interface ClinicalConditionColor {
  key: string
  fillHex: string
  strokeHex: string
}

/**
 * Distinct clinical condition hues so caries, resin, endodontics, crowns,
 * implants, sealants, amalgam, and missing teeth never collide visually.
 */
export const INTERNATIONAL_DENTAL_PALETTE: Record<
  string,
  ClinicalConditionColor
> = {
  caries: {
    key: "caries",
    fillHex: "#dc2626", // Pure Red (active caries / lesion)
    strokeHex: "#b91c1c",
  },
  resin: {
    key: "resin",
    fillHex: "#2563eb", // Cobalt Blue (completed composite resin restoration)
    strokeHex: "#1d40af",
  },
  resinRequired: {
    key: "resin-required",
    fillHex: "#ea580c", // Vivid Orange (required / pending composite resin)
    strokeHex: "#c2410c",
  },
  crown: {
    key: "crown",
    fillHex: "#eab308", // Bright Gold-Yellow (crown / prosthesis)
    strokeHex: "#a16207",
  },
  crownRequired: {
    key: "crownRequired",
    fillHex: "#f59e0b", // Amber Gold (dashed crown required)
    strokeHex: "#b45309",
  },
  bridge: {
    key: "bridge",
    fillHex: "#0284c7", // Sky Blue (fixed bridge / pontic)
    strokeHex: "#0369a1",
  },
  orthoBracket: {
    key: "orthoBracket",
    fillHex: "#4f46e5", // Indigo (orthodontic bracket / archwire)
    strokeHex: "#3730a3",
  },
  impacted: {
    key: "impacted",
    fillHex: "#9333ea", // Vivid Purple (impacted / unerupted tooth)
    strokeHex: "#6b21a8",
  },
  rootRemnant: {
    key: "rootRemnant",
    fillHex: "#be123c", // Crimson Rose (retained root / fracture)
    strokeHex: "#881337",
  },
  diastema: {
    key: "diastema",
    fillHex: "#0d9488", // Teal (diastema / spacing)
    strokeHex: "#115e59",
  },
  endodontics: {
    key: "endodontics",
    fillHex: "#7e22ce", // Deep Purple-Indigo (endodontics / ENDO_REQ)
    strokeHex: "#581c87",
  },
  implant: {
    key: "implant",
    fillHex: "#0891b2", // Cyan-Teal (dental implant)
    strokeHex: "#0e7490",
  },
  sealant: {
    key: "sealant",
    fillHex: "#10b981", // Emerald (preventive sealant)
    strokeHex: "#059669",
  },
  amalgam: {
    key: "amalgam",
    fillHex: "#64748b", // Steel Slate (amalgam restoration)
    strokeHex: "#475569",
  },
  missing: {
    key: "missing",
    fillHex: "#1e293b", // Dark Graphite (missing / extracted tooth)
    strokeHex: "#0f172a",
  },
}

/**
 * Distinct UI highlight tokens:
 * - Active selection / editing: Bright Lime-Green (#22c55e) so it stands out
 *   clearly from dark emerald completed status (#047857) and condition fills.
 */
export const ODONTOGRAM_UI_COLORS = {
  selectedStroke: "#22c55e",
  selectedCardBorder:
    "border-green-500 bg-green-500/10 ring-2 ring-green-500/30",
  selectedToothNumber: "text-green-700 dark:text-green-300",
  completedStroke: "#047857",
  inProgressStroke: "#475569", // Crisp gray dashed outline for IN_PROGRESS / PROGRESS
  inProgressLegendClass: "border-slate-600 dark:border-slate-400",
  diagnosedStroke: "#475569",
  defaultStroke: "var(--color-border, #94a3b8)",
  defaultFill: "var(--color-card, #ffffff)",
  surfaceFillOpacity: 0.72,
  wholeFillOpacity: 0.86,
} as const

export function resolveDentalConditionColor(
  condition?: DentalCondition,
  status?: string | null
): ClinicalConditionColor {
  const code = String(condition?.code ?? "").toUpperCase()
  const normalizedStatus = String(status ?? "").toUpperCase()
  const rawHex = String(condition?.color_hex ?? "")
    .trim()
    .toLowerCase()

  if (
    code.includes("CAR") ||
    code.includes("DEC") ||
    code.includes("FRAC") ||
    rawHex === "#ef4444" ||
    rawHex === "#dc2626" ||
    rawHex === "#ff0000"
  ) {
    return INTERNATIONAL_DENTAL_PALETTE.caries
  }

  const isResinCondition =
    code.includes("RES") ||
    code.includes("COMP") ||
    code.includes("OBT") ||
    code.includes("REST") ||
    rawHex === "#3b82f6" ||
    rawHex === "#2563eb" ||
    rawHex === "#0000ff"

  if (isResinCondition) {
    const isRequiredOrPending =
      code.includes("REQ") ||
      code.includes("PEND") ||
      code.includes("PLAN") ||
      normalizedStatus === "DIAGNOSED" ||
      normalizedStatus === "IN_PROGRESS" ||
      normalizedStatus === "PROGRESS"

    if (isRequiredOrPending && normalizedStatus !== "COMPLETED") {
      return INTERNATIONAL_DENTAL_PALETTE.resinRequired
    }

    return INTERNATIONAL_DENTAL_PALETTE.resin
  }

  if (code.includes("ROOT_REM") || code.includes("REMNANT")) {
    return INTERNATIONAL_DENTAL_PALETTE.rootRemnant
  }

  if (code.includes("IMPACTED") || code.includes("RETEN")) {
    return INTERNATIONAL_DENTAL_PALETTE.impacted
  }

  if (code.includes("BRIDGE") || code.includes("PONTIC") || code.includes("PUENTE")) {
    return INTERNATIONAL_DENTAL_PALETTE.bridge
  }

  if (code.includes("ORTHO") || code.includes("BRK") || code.includes("BRACKET")) {
    return INTERNATIONAL_DENTAL_PALETTE.orthoBracket
  }

  if (code.includes("DIASTEMA") || code.includes("SPACING")) {
    return INTERNATIONAL_DENTAL_PALETTE.diastema
  }

  if (
    code.includes("CRN_REQ") ||
    (code.includes("CRN") && (code.includes("REQ") || code.includes("PLAN")))
  ) {
    return INTERNATIONAL_DENTAL_PALETTE.crownRequired
  }

  if (
    code.includes("ENDO") ||
    code.includes("PULP") ||
    code.includes("ROOT") ||
    rawHex === "#8b5cf6" ||
    rawHex === "#a855f7"
  ) {
    return INTERNATIONAL_DENTAL_PALETTE.endodontics
  }

  if (code.includes("IMP") || rawHex === "#06b6d4" || rawHex === "#0891b2") {
    return INTERNATIONAL_DENTAL_PALETTE.implant
  }

  if (
    code.includes("CRN") ||
    code.includes("COR") ||
    code.includes("PROST") ||
    rawHex === "#f59e0b" ||
    rawHex === "#eab308"
  ) {
    return INTERNATIONAL_DENTAL_PALETTE.crown
  }

  if (
    code.includes("SEL") ||
    code.includes("PREV") ||
    rawHex === "#10b981" ||
    rawHex === "#22c55e"
  ) {
    return INTERNATIONAL_DENTAL_PALETTE.sealant
  }

  if (code.includes("AMAL") || rawHex === "#64748b") {
    return INTERNATIONAL_DENTAL_PALETTE.amalgam
  }

  if (
    code.includes("EXT") ||
    code.includes("AUS") ||
    code.includes("MISS") ||
    rawHex === "#1e293b" ||
    rawHex === "#334155" ||
    rawHex === "#6b7280"
  ) {
    return INTERNATIONAL_DENTAL_PALETTE.missing
  }

  const validHex = /^#[0-9a-f]{6}$/i.test(rawHex) ? rawHex : "#e11d48"
  return {
    key: `custom-${validHex.slice(1)}`,
    fillHex: validHex,
    strokeHex: validHex,
  }
}
