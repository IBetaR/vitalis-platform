import type { LucideIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { VitalisIcon, type VitalisIconName } from "@/components/ui/vitalis-icon"
import { cn } from "@/lib/utils"

interface FeatureCardProps {
  iconName?: VitalisIconName
  icon?: LucideIcon
  iconSrc?: string
  badge?: string
  title: string
  description: string
  accentClass?: string
  className?: string
}

export function FeatureCard({
  iconName,
  icon: Icon,
  iconSrc,
  badge,
  title,
  description,
  accentClass = "border-t-2 border-t-primary/70",
  className,
}: FeatureCardProps) {
  return (
    <Card
      className={cn(
        "group h-full shadow-2xs transition-all hover:ring-primary/30 hover:shadow-sm",
        accentClass,
        className
      )}
    >
      <CardContent className="flex h-full flex-col gap-2.5 p-4 sm:p-5">
        <div className="flex items-start justify-between gap-2">
          {iconName ? (
            <VitalisIcon name={iconName} size="lg" interactive />
          ) : iconSrc ? (
            <img
              src={iconSrc}
              alt=""
              width={40}
              height={40}
              aria-hidden="true"
              className="size-10 shrink-0"
            />
          ) : Icon ? (
            <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Icon className="size-5" aria-hidden />
            </div>
          ) : null}

          {badge ? (
            <Badge
              variant="secondary"
              className="font-mono text-[10px] tracking-wider uppercase"
            >
              {badge}
            </Badge>
          ) : null}
        </div>

        <h3 className="text-sm leading-tight font-semibold text-foreground md:text-base">
          {title}
        </h3>
        <p className="text-xs leading-relaxed text-muted-foreground md:text-sm">
          {description}
        </p>
      </CardContent>
    </Card>
  )
}
