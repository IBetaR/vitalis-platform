"use client"

/**
 * @file client-region-badge.tsx
 * @description Detects client timezone/locale region and renders a country flag
 * badge alongside node/transport info without SSR hydration mismatches.
 */

import { useEffect, useState } from "react"

export type RegionCountryCode =
  | "AR"
  | "VE"
  | "CO"
  | "US"
  | "MX"
  | "CL"
  | "PE"
  | "UY"
  | "PY"
  | "ES"
  | "BR"
  | "LATAM"

export interface RegionInfo {
  text: string
  country: RegionCountryCode
}

const SUPPORTED_COUNTRIES = new Set<RegionCountryCode>([
  "AR",
  "VE",
  "CO",
  "US",
  "MX",
  "CL",
  "PE",
  "UY",
  "PY",
  "ES",
  "BR",
  "LATAM",
])

const TIMEZONE_TO_COUNTRY: Record<string, RegionCountryCode> = {
  "America/Argentina/Buenos_Aires": "AR",
  "America/Argentina/Cordoba": "AR",
  "America/Argentina/Salta": "AR",
  "America/Argentina/Jujuy": "AR",
  "America/Argentina/Tucuman": "AR",
  "America/Argentina/Catamarca": "AR",
  "America/Argentina/La_Rioja": "AR",
  "America/Argentina/San_Juan": "AR",
  "America/Argentina/Mendoza": "AR",
  "America/Argentina/San_Luis": "AR",
  "America/Argentina/Rio_Gallegos": "AR",
  "America/Argentina/Ushuaia": "AR",
  "America/Buenos_Aires": "AR",
  "America/Caracas": "VE",
  "America/Bogota": "CO",
  "America/New_York": "US",
  "America/Chicago": "US",
  "America/Denver": "US",
  "America/Los_Angeles": "US",
  "America/Phoenix": "US",
  "America/Anchorage": "US",
  "Pacific/Honolulu": "US",
  "America/Mexico_City": "MX",
  "America/Cancun": "MX",
  "America/Monterrey": "MX",
  "America/Tijuana": "MX",
  "America/Santiago": "CL",
  "America/Lima": "PE",
  "America/Montevideo": "UY",
  "America/Asuncion": "PY",
  "America/Sao_Paulo": "BR",
  "Europe/Madrid": "ES",
}

function normalizeCountryCode(raw?: string | null): RegionCountryCode | null {
  if (!raw) return null
  const upper = raw.trim().toUpperCase() as RegionCountryCode
  return SUPPORTED_COUNTRIES.has(upper) ? upper : null
}

function inferCountryFromLocale(): RegionCountryCode {
  if (typeof navigator === "undefined") return "LATAM"

  const candidates = [
    ...(Array.isArray(navigator.languages) ? navigator.languages : []),
    navigator.language,
  ].filter(Boolean)

  for (const tag of candidates) {
    try {
      const region = new Intl.Locale(tag).region
      const normalized = normalizeCountryCode(region)
      if (normalized) return normalized
    } catch {
      const regionPart = tag.split(/[-_]/)[1]
      const normalized = normalizeCountryCode(regionPart)
      if (normalized) return normalized
    }
  }

  return "LATAM"
}

export function detectClientRegion(defaultRegion: string): RegionInfo {
  const fallbackCountry = inferCountryFromLocale()

  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (tz) {
      const country =
        TIMEZONE_TO_COUNTRY[tz] ??
        (tz.startsWith("America/Argentina/") ? "AR" : fallbackCountry)

      const parts = tz.split("/")
      const city = parts[parts.length - 1].replace(/_/g, " ")
      const text =
        tz === "UTC" || tz === "Etc/UTC"
          ? defaultRegion
          : `${city} Node / TLS 1.3`

      return { text, country }
    }
  } catch {
    // Fallback to defaultRegion on error
  }

  return {
    text: defaultRegion,
    country: fallbackCountry,
  }
}

function RegionFlagIcon({ country }: { country: RegionCountryCode }) {
  switch (country) {
    case "AR":
      return (
        <svg
          viewBox="0 0 24 16"
          className="h-3 w-4 shrink-0 rounded-xs ring-1 ring-black/15"
          aria-hidden="true"
        >
          <rect width="24" height="16" fill="#74ACDF" />
          <rect y="5.33" width="24" height="5.34" fill="#FFFFFF" />
          <circle cx="12" cy="8" r="1.6" fill="#F6B40E" />
        </svg>
      )
    case "VE":
      return (
        <svg
          viewBox="0 0 24 16"
          className="h-3 w-4 shrink-0 rounded-xs ring-1 ring-black/15"
          aria-hidden="true"
        >
          <rect width="24" height="5.33" fill="#FFCC00" />
          <rect y="5.33" width="24" height="5.34" fill="#00247D" />
          <rect y="10.67" width="24" height="5.33" fill="#CF142B" />
          <circle cx="12" cy="7.5" r="0.65" fill="#FFFFFF" />
          <circle cx="9.8" cy="8.2" r="0.65" fill="#FFFFFF" />
          <circle cx="14.2" cy="8.2" r="0.65" fill="#FFFFFF" />
        </svg>
      )
    case "CO":
      return (
        <svg
          viewBox="0 0 24 16"
          className="h-3 w-4 shrink-0 rounded-xs ring-1 ring-black/15"
          aria-hidden="true"
        >
          <rect width="24" height="8" fill="#FCD116" />
          <rect y="8" width="24" height="4" fill="#003893" />
          <rect y="12" width="24" height="4" fill="#CE1126" />
        </svg>
      )
    case "US":
      return (
        <svg
          viewBox="0 0 24 16"
          className="h-3 w-4 shrink-0 rounded-xs ring-1 ring-black/15"
          aria-hidden="true"
        >
          <rect width="24" height="16" fill="#B22234" />
          <rect y="2.3" width="24" height="2.3" fill="#FFFFFF" />
          <rect y="6.9" width="24" height="2.3" fill="#FFFFFF" />
          <rect y="11.5" width="24" height="2.3" fill="#FFFFFF" />
          <rect width="10.5" height="9.2" fill="#3C3B6E" />
        </svg>
      )
    case "MX":
      return (
        <svg
          viewBox="0 0 24 16"
          className="h-3 w-4 shrink-0 rounded-xs ring-1 ring-black/15"
          aria-hidden="true"
        >
          <rect width="8" height="16" fill="#006847" />
          <rect x="8" width="8" height="16" fill="#FFFFFF" />
          <rect x="16" width="8" height="16" fill="#CE1126" />
          <circle cx="12" cy="8" r="1.4" fill="#8C6239" />
        </svg>
      )
    case "CL":
      return (
        <svg
          viewBox="0 0 24 16"
          className="h-3 w-4 shrink-0 rounded-xs ring-1 ring-black/15"
          aria-hidden="true"
        >
          <rect width="24" height="8" fill="#FFFFFF" />
          <rect y="8" width="24" height="8" fill="#D52B1E" />
          <rect width="8" height="8" fill="#0039A6" />
          <circle cx="4" cy="4" r="1.3" fill="#FFFFFF" />
        </svg>
      )
    case "PE":
      return (
        <svg
          viewBox="0 0 24 16"
          className="h-3 w-4 shrink-0 rounded-xs ring-1 ring-black/15"
          aria-hidden="true"
        >
          <rect width="8" height="16" fill="#D91023" />
          <rect x="8" width="8" height="16" fill="#FFFFFF" />
          <rect x="16" width="8" height="16" fill="#D91023" />
        </svg>
      )
    case "UY":
      return (
        <svg
          viewBox="0 0 24 16"
          className="h-3 w-4 shrink-0 rounded-xs ring-1 ring-black/15"
          aria-hidden="true"
        >
          <rect width="24" height="16" fill="#FFFFFF" />
          <rect y="2" width="24" height="2" fill="#0038A8" />
          <rect y="6" width="24" height="2" fill="#0038A8" />
          <rect y="10" width="24" height="2" fill="#0038A8" />
          <rect y="14" width="24" height="2" fill="#0038A8" />
          <rect width="9" height="8" fill="#FFFFFF" />
          <circle cx="4.5" cy="4" r="1.8" fill="#FCD116" />
        </svg>
      )
    case "PY":
      return (
        <svg
          viewBox="0 0 24 16"
          className="h-3 w-4 shrink-0 rounded-xs ring-1 ring-black/15"
          aria-hidden="true"
        >
          <rect width="24" height="5.33" fill="#D52B1E" />
          <rect y="5.33" width="24" height="5.34" fill="#FFFFFF" />
          <rect y="10.67" width="24" height="5.33" fill="#0038A8" />
          <circle cx="12" cy="8" r="1.5" fill="#FCD116" />
        </svg>
      )
    case "BR":
      return (
        <svg
          viewBox="0 0 24 16"
          className="h-3 w-4 shrink-0 rounded-xs ring-1 ring-black/15"
          aria-hidden="true"
        >
          <rect width="24" height="16" fill="#009C3B" />
          <polygon points="12,2 21,8 12,14 3,8" fill="#FFDF00" />
          <circle cx="12" cy="8" r="3" fill="#002776" />
        </svg>
      )
    case "ES":
      return (
        <svg
          viewBox="0 0 24 16"
          className="h-3 w-4 shrink-0 rounded-xs ring-1 ring-black/15"
          aria-hidden="true"
        >
          <rect width="24" height="4" fill="#AA151B" />
          <rect y="4" width="24" height="8" fill="#F1BF00" />
          <rect y="12" width="24" height="4" fill="#AA151B" />
        </svg>
      )
    default:
      return (
        <svg
          viewBox="0 0 24 16"
          className="h-3 w-4 shrink-0 rounded-xs ring-1 ring-black/15"
          aria-hidden="true"
        >
          <rect width="24" height="16" fill="#065F46" />
          <circle
            cx="12"
            cy="8"
            r="4.5"
            fill="none"
            stroke="#6EE7B7"
            strokeWidth="1.2"
          />
          <line
            x1="7.5"
            y1="8"
            x2="16.5"
            y2="8"
            stroke="#6EE7B7"
            strokeWidth="1"
          />
        </svg>
      )
  }
}

export function ClientRegionBadge({
  defaultRegion,
}: {
  defaultRegion: string
}) {
  const [regionInfo, setRegionInfo] = useState<RegionInfo>(() => ({
    text: defaultRegion,
    country: "LATAM",
  }))

  useEffect(() => {
    setRegionInfo(detectClientRegion(defaultRegion))
  }, [defaultRegion])

  return (
    <span className="inline-flex items-center gap-1.5">
      <RegionFlagIcon country={regionInfo.country} />
      <span>{regionInfo.text}</span>
    </span>
  )
}
