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
    sm: "h-7 w-7 rounded-md",
    md: "h-9 w-9 rounded-lg",
    lg: "h-11 w-11 rounded-xl",
  }

  const content = (
    <div className={cn("group flex items-center gap-2.5", className)}>
      <div
        className={cn(
          "flex shrink-0 items-center justify-center bg-linear-to-br from-teal-500 to-teal-700 text-white shadow-sm transition-transform group-hover:scale-105",
          containerSizes[size]
        )}
      >
        <svg
          viewBox="0 0 64 64"
          className="h-[72%] w-[72%]"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M8 34h11l6-17 10 32 7-21 5 6h9"
            stroke="currentColor"
            strokeWidth="5.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      {showText && (
        <div className="flex flex-col">
          <span className="text-sm leading-none font-bold tracking-tight text-foreground sm:text-base">
            {name}
          </span>
          {showSubtitle && subtitle && (
            <span className="mt-0.5 text-[10px] tracking-wider text-muted-foreground uppercase">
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
      className="rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
    >
      {content}
    </Link>
  )
}
