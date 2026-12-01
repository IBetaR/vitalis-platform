import Link from "next/link"
import { cn } from "@/lib/utils"

interface BrandLogoProps {
  className?: string
  size?: "sm" | "md" | "lg"
  showText?: boolean
  showSubtitle?: boolean
  href?: string
  name?: string
  subtitle?: string
}

export function BrandLogo({
  className,
  size = "md",
  showText = true,
  showSubtitle = true,
  href = "/",
  name = "Vitalis Platform",
  subtitle = "Clinical Governance & Comprehensive Health",
}: BrandLogoProps) {
  const containerSizes = {
    sm: "size-7 rounded-lg",
    md: "size-9 rounded-xl",
    lg: "size-11 rounded-xl",
  }

  const content = (
    <div className={cn("group flex items-center gap-2.5", className)}>
      <div
        className={cn(
          "relative flex shrink-0 items-center justify-center overflow-hidden bg-linear-to-br from-teal-400 via-teal-600 to-teal-700 text-white shadow-xs shadow-teal-600/25 ring-1 ring-inset ring-white/25 transition-all duration-150 group-hover:scale-[1.04] group-hover:shadow-sm group-hover:shadow-teal-600/35",
          containerSizes[size]
        )}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(204,251,241,0.34),transparent_68%)]"
        />
        <svg
          viewBox="0 0 64 64"
          className="relative h-[74%] w-[74%]"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M8.5 34h11l6-17 9.5 30.5 7-20.5 4.8 7h8.7"
            stroke="currentColor"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="25.5" cy="17" r="2.6" fill="#CCFBF1" />
        </svg>
      </div>
      {showText && (
        <div className="flex min-w-0 flex-col">
          <span className="truncate font-heading text-sm leading-none font-bold tracking-tight text-foreground sm:text-base">
            {name}
          </span>
          {showSubtitle && subtitle && (
            <span className="mt-0.5 truncate font-mono text-[10px] tracking-[0.11em] text-muted-foreground uppercase">
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  )

  if (!href) return content

  return (
    <Link
      href={href}
      className="rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
    >
      {content}
    </Link>
  )
}
