/**
 * @file currency-badge.tsx
 * @description Tier-2 Deterministic Inline Semantic SVGs for Vitalis Platform's
 * multi-currency healthcare financial rails (USD, USDT, USDC, ARS, VES, COP, EUR).
 * Zero external network fetches, crisp at any DPI, and immune to OS emoji drift.
 */

import { cn } from "@/lib/utils"

export const VITALIS_CURRENCIES = [
  "USD",
  "USDT",
  "USDC",
  "ARS",
  "VES",
  "COP",
] as const

export type VitalisCurrencyCode =
  | (typeof VITALIS_CURRENCIES)[number]
  | "EUR"

const STABLECOIN_CURRENCIES = new Set<VitalisCurrencyCode>(["USDT", "USDC"])

export function isKnownCurrency(
  code?: string | null
): code is VitalisCurrencyCode {
  if (!code) return false
  const upper = code.trim().toUpperCase()
  return (
    upper === "USD" ||
    upper === "USDT" ||
    upper === "USDC" ||
    upper === "ARS" ||
    upper === "VES" ||
    upper === "COP" ||
    upper === "EUR"
  )
}

export function CurrencyIcon({
  code,
  className,
}: {
  code: VitalisCurrencyCode
  className?: string
}) {
  switch (code) {
    case "USDT":
      return (
        <svg
          viewBox="0 0 24 24"
          className={cn("size-3.5 shrink-0", className)}
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="11" fill="#26A17B" />
          <path
            d="M13.2 10.6V8.8h4.1V6.5H6.7v2.3h4.1v1.8c-2.8.15-4.9.75-4.9 1.45s2.1 1.3 4.9 1.45v4.5h2.4v-4.5c2.8-.15 4.9-.75 4.9-1.45s-2.1-1.3-4.9-1.45zm0 2.45c-.4.02-.8.04-1.2.04s-.8-.02-1.2-.04c-2.2-.12-3.8-.52-3.8-.95s1.6-.83 3.8-.95v1.3c.4.02.8.03 1.2.03s.8-.01 1.2-.03v-1.3c2.2.12 3.8.52 3.8.95s-1.6.83-3.8.95z"
            fill="#FFFFFF"
          />
        </svg>
      )

    case "USDC":
      return (
        <svg
          viewBox="0 0 24 24"
          className={cn("size-3.5 shrink-0", className)}
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="11" fill="#2775CA" />
          <path
            d="M12.75 6.2v1.35c1.45.22 2.35 1.05 2.45 2.25h-1.45c-.1-.65-.65-1.1-1.5-1.1-.95 0-1.55.48-1.55 1.18 0 .68.52 1.02 1.72 1.28 1.85.4 2.88 1.05 2.88 2.48 0 1.32-.98 2.22-2.55 2.44v1.32h-1.3v-1.3c-1.58-.22-2.6-1.12-2.7-2.42h1.45c.12.75.75 1.24 1.75 1.24 1.05 0 1.7-.48 1.7-1.22 0-.7-.5-1.06-1.78-1.34-1.82-.4-2.82-1.02-2.82-2.42 0-1.24.95-2.12 2.4-2.34V6.2h1.3z"
            fill="#FFFFFF"
          />
        </svg>
      )

    case "USD":
      return (
        <svg
          viewBox="0 0 24 16"
          className={cn(
            "h-3.5 w-5 shrink-0 rounded-xs ring-1 ring-black/10 dark:ring-white/15",
            className
          )}
          aria-hidden="true"
        >
          <rect width="24" height="16" fill="#B22234" />
          <rect y="2.3" width="24" height="2.3" fill="#FFFFFF" />
          <rect y="6.9" width="24" height="2.3" fill="#FFFFFF" />
          <rect y="11.5" width="24" height="2.3" fill="#FFFFFF" />
          <rect width="10.5" height="9.2" fill="#3C3B6E" />
        </svg>
      )

    case "ARS":
      return (
        <svg
          viewBox="0 0 24 16"
          className={cn(
            "h-3.5 w-5 shrink-0 rounded-xs ring-1 ring-black/10 dark:ring-white/15",
            className
          )}
          aria-hidden="true"
        >
          <rect width="24" height="16" fill="#74ACDF" />
          <rect y="5.33" width="24" height="5.34" fill="#FFFFFF" />
          <circle cx="12" cy="8" r="1.6" fill="#F6B40E" />
        </svg>
      )

    case "VES":
      return (
        <svg
          viewBox="0 0 24 16"
          className={cn(
            "h-3.5 w-5 shrink-0 rounded-xs ring-1 ring-black/10 dark:ring-white/15",
            className
          )}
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

    case "COP":
      return (
        <svg
          viewBox="0 0 24 16"
          className={cn(
            "h-3.5 w-5 shrink-0 rounded-xs ring-1 ring-black/10 dark:ring-white/15",
            className
          )}
          aria-hidden="true"
        >
          <rect width="24" height="8" fill="#FCD116" />
          <rect y="8" width="24" height="4" fill="#003893" />
          <rect y="12" width="24" height="4" fill="#CE1126" />
        </svg>
      )

    case "EUR":
      return (
        <svg
          viewBox="0 0 24 16"
          className={cn(
            "h-3.5 w-5 shrink-0 rounded-xs ring-1 ring-black/10 dark:ring-white/15",
            className
          )}
          aria-hidden="true"
        >
          <rect width="24" height="16" fill="#003399" />
          <circle cx="12" cy="3.6" r="0.65" fill="#FFCC00" />
          <circle cx="14.2" cy="4.2" r="0.65" fill="#FFCC00" />
          <circle cx="15.8" cy="5.8" r="0.65" fill="#FFCC00" />
          <circle cx="16.4" cy="8" r="0.65" fill="#FFCC00" />
          <circle cx="15.8" cy="10.2" r="0.65" fill="#FFCC00" />
          <circle cx="14.2" cy="11.8" r="0.65" fill="#FFCC00" />
          <circle cx="12" cy="12.4" r="0.65" fill="#FFCC00" />
          <circle cx="9.8" cy="11.8" r="0.65" fill="#FFCC00" />
          <circle cx="8.2" cy="10.2" r="0.65" fill="#FFCC00" />
          <circle cx="7.6" cy="8" r="0.65" fill="#FFCC00" />
          <circle cx="8.2" cy="5.8" r="0.65" fill="#FFCC00" />
          <circle cx="9.8" cy="4.2" r="0.65" fill="#FFCC00" />
        </svg>
      )
  }
}

export function CurrencyPill({
  code,
  size = "sm",
  className,
}: {
  code: VitalisCurrencyCode
  size?: "xs" | "sm"
  className?: string
}) {
  const isStablecoin = STABLECOIN_CURRENCIES.has(code)
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg bg-background/95 font-mono font-semibold ring-1 shadow-2xs dark:bg-card/85",
        size === "xs"
          ? "px-2 py-0.5 text-[11px]"
          : "min-h-6 px-2.5 py-1 text-xs",
        isStablecoin
          ? "text-primary ring-primary/30"
          : "text-foreground/85 ring-border",
        className
      )}
    >
      <CurrencyIcon code={code} />
      <span>{code}</span>
    </span>
  )
}

export function CurrencyBadgeRow({
  currencies = VITALIS_CURRENCIES,
  size = "sm",
  className,
}: {
  currencies?: readonly VitalisCurrencyCode[]
  size?: "xs" | "sm"
  className?: string
}) {
  return (
    <div className={cn("flex flex-wrap items-center gap-1.5", className)}>
      {currencies.map((code) => (
        <CurrencyPill key={code} code={code} size={size} />
      ))}
    </div>
  )
}
