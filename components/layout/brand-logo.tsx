import Link from "next/link"
import { Activity } from "lucide-react"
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
  name = "Vitalis",
  subtitle = "Platform",
}: BrandLogoProps) {
  const iconSizes = {
    sm: "h-4 w-4",
    md: "h-5 w-5",
    lg: "h-6 w-6",
  }

  const containerSizes = {
    sm: "h-7 w-7 rounded-md",
    md: "h-9 w-9 rounded-lg",
    lg: "h-11 w-11 rounded-xl",
  }

  const content = (
    <div className={cn("group flex items-center gap-2.5", className)}>
      <div
        className={cn(
          "flex items-center justify-center bg-teal-600 text-white shadow-sm transition-transform group-hover:scale-105",
          containerSizes[size]
        )}
      >
        <Activity className={iconSizes[size]} />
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
