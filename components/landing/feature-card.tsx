import type { LucideIcon } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"

interface FeatureCardProps {
  icon?: LucideIcon
  iconSrc?: string
  title: string
  description: string
  accentClass?: string
  className?: string
}

export function FeatureCard({
  icon: Icon,
  iconSrc,
  title,
  description,
  accentClass = "border-t-2 border-t-teal-500/70",
  className,
}: FeatureCardProps) {
  return (
    <Card
      className={cn(
        "h-full shadow-2xs transition-all hover:border-border hover:shadow-xs",
        accentClass,
        className
      )}
    >
      <CardContent className="flex flex-col gap-2.5 p-4">
        {iconSrc ? (
          <img
            src={iconSrc}
            alt=""
            width={40}
            height={40}
            aria-hidden="true"
            className="h-10 w-10 shrink-0"
          />
        ) : Icon ? (
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-500/10 text-teal-700 dark:text-teal-300">
            <Icon className="h-5 w-5" aria-hidden />
          </div>
        ) : null}

        <div className="text-sm leading-tight font-semibold text-foreground md:text-base">
          {title}
        </div>
        <div className="text-xs leading-relaxed text-muted-foreground md:text-sm">
          {description}
        </div>
      </CardContent>
    </Card>
  )
}
