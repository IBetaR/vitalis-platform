/**
 * @file file-type-icon.tsx
 * @description Tier-2 Deterministic Inline Semantic SVGs for Vitalis Platform
 * clinical and operational document formats (PDF, HL7 FHIR R4 / JSON, DOCX,
 * XLSX, CSV, ICS, IMG). Crisp at any DPI with zero external network fetches.
 */

import { cn } from "@/lib/utils"

export type ClinicalFileFormat =
  | "pdf"
  | "fhir"
  | "json"
  | "docx"
  | "xlsx"
  | "csv"
  | "ics"
  | "img"

interface FileFormatMeta {
  shortLabel: string
  label: string
  accentHex: string
  foldHex: string
  badgeClass: string
}

export const CLINICAL_FILE_FORMAT_META: Record<
  ClinicalFileFormat,
  FileFormatMeta
> = {
  pdf: {
    shortLabel: "PDF",
    label: "PDF",
    accentHex: "#DC2626",
    foldHex: "#991B1B",
    badgeClass:
      "border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  },
  fhir: {
    shortLabel: "FHIR",
    label: "FHIR R4",
    accentHex: "#0D9488",
    foldHex: "#0F766E",
    badgeClass:
      "border-teal-500/25 bg-teal-500/10 text-teal-700 dark:text-teal-300",
  },
  json: {
    shortLabel: "JSON",
    label: "JSON",
    accentHex: "#0D9488",
    foldHex: "#0F766E",
    badgeClass:
      "border-teal-500/25 bg-teal-500/10 text-teal-700 dark:text-teal-300",
  },
  docx: {
    shortLabel: "DOC",
    label: "DOCX",
    accentHex: "#0284C7",
    foldHex: "#0369A1",
    badgeClass:
      "border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  },
  xlsx: {
    shortLabel: "XLS",
    label: "XLSX",
    accentHex: "#059669",
    foldHex: "#047857",
    badgeClass:
      "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  csv: {
    shortLabel: "CSV",
    label: "CSV",
    accentHex: "#059669",
    foldHex: "#047857",
    badgeClass:
      "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  ics: {
    shortLabel: "ICS",
    label: "ICS",
    accentHex: "#4F46E5",
    foldHex: "#3730A3",
    badgeClass:
      "border-indigo-500/25 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
  },
  img: {
    shortLabel: "IMG",
    label: "IMG",
    accentHex: "#7C3AED",
    foldHex: "#5B21B6",
    badgeClass:
      "border-violet-500/25 bg-violet-500/10 text-violet-700 dark:text-violet-300",
  },
}

const ICON_SIZES = {
  xs: "size-3.5",
  sm: "size-4",
  md: "size-5",
  lg: "size-6",
} as const

export function detectClinicalFileFormat(
  raw?: string | null
): ClinicalFileFormat {
  if (!raw) return "pdf"
  const normalized = raw.trim().toLowerCase().split("?")[0]
  if (normalized === "fhir" || normalized.includes("fhir")) return "fhir"
  if (normalized.endsWith(".json") || normalized === "json") return "json"
  if (
    normalized.endsWith(".docx") ||
    normalized.endsWith(".doc") ||
    normalized === "docx" ||
    normalized === "doc"
  ) {
    return "docx"
  }
  if (
    normalized.endsWith(".xlsx") ||
    normalized.endsWith(".xls") ||
    normalized === "xlsx" ||
    normalized === "xls"
  ) {
    return "xlsx"
  }
  if (normalized.endsWith(".csv") || normalized === "csv") return "csv"
  if (normalized.endsWith(".ics") || normalized === "ics") return "ics"
  if (
    normalized.endsWith(".png") ||
    normalized.endsWith(".jpg") ||
    normalized.endsWith(".jpeg") ||
    normalized.endsWith(".webp") ||
    normalized === "img"
  ) {
    return "img"
  }
  return "pdf"
}

export function FileTypeIcon({
  format,
  url,
  size = "sm",
  className,
}: {
  format?: ClinicalFileFormat | string | null
  url?: string | null
  size?: keyof typeof ICON_SIZES
  className?: string
}) {
  const resolved = detectClinicalFileFormat(format ?? url)
  const meta = CLINICAL_FILE_FORMAT_META[resolved]

  return (
    <svg
      viewBox="0 0 24 24"
      className={cn(ICON_SIZES[size], "shrink-0", className)}
      fill="none"
      aria-hidden="true"
    >
      {/* Document body */}
      <path
        d="M5 2.75A1.75 1.75 0 0 1 6.75 1h7.5L19 5.75v15.5A1.75 1.75 0 0 1 17.25 23h-10.5A1.75 1.75 0 0 1 5 21.25V2.75Z"
        fill={meta.accentHex}
        fillOpacity="0.14"
        stroke={meta.accentHex}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* Folded corner */}
      <path
        d="M14 1v4.25c0 .41.34.75.75.75H19"
        stroke={meta.foldHex}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* Format pill band */}
      <rect
        x="3.2"
        y="12.2"
        width="17.6"
        height="7.4"
        rx="2"
        fill={meta.accentHex}
      />
      <text
        x="12"
        y="17.4"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize={meta.shortLabel.length > 3 ? "4.6" : "5.4"}
        fontWeight="700"
        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
        letterSpacing="0.25"
      >
        {meta.shortLabel}
      </text>
    </svg>
  )
}

export function FileExtensionBadge({
  format,
  url,
  className,
}: {
  format?: ClinicalFileFormat | string | null
  url?: string | null
  className?: string
}) {
  const resolved = detectClinicalFileFormat(format ?? url)
  const meta = CLINICAL_FILE_FORMAT_META[resolved]
  return (
    <span
      className={cn(
        "inline-flex min-h-6 items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-xs font-semibold",
        meta.badgeClass,
        className
      )}
    >
      <FileTypeIcon format={resolved} size="xs" />
      <span>{meta.label}</span>
    </span>
  )
}
