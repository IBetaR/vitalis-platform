/**
 * @file health-services-highlight-section.tsx
 * @description Multi-professional clinical and operational practice fronts
 * highlighting odontology/orthodontics, psychology & neurodevelopment, clinic
 * inventory/costing, and patient engagement (portal, questionnaires, loyalty).
 */

import { getTranslations } from "next-intl/server"
import { CheckCircle2, Stethoscope } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { VitalisIcon, type VitalisIconName } from "@/components/ui/vitalis-icon"
import { cn } from "@/lib/utils"

interface HealthServicesHighlightSectionProps {
  className?: string
}

interface HighlightDef {
  id: string
  iconName: VitalisIconName
  accentClass: string
  checkColorClass: string
  title: string
  description: string
  points: string[]
}

export async function HealthServicesHighlightSection({
  className,
}: HealthServicesHighlightSectionProps) {
  const t = await getTranslations("Landing.highlights")

  const highlights: HighlightDef[] = [
    {
      id: "clinical",
      iconName: "odontology",
      accentClass: "border-t-2 border-t-emerald-500/70",
      checkColorClass: "text-emerald-600 dark:text-emerald-400",
      title: t("clinical.title"),
      description: t("clinical.description"),
      points: [t("clinical.p1"), t("clinical.p2"), t("clinical.p3")],
    },
    {
      id: "psychotherapy",
      iconName: "psychology",
      accentClass: "border-t-2 border-t-violet-500/70",
      checkColorClass: "text-violet-600 dark:text-violet-400",
      title: t("psychotherapy.title"),
      description: t("psychotherapy.description"),
      points: [
        t("psychotherapy.p1"),
        t("psychotherapy.p2"),
        t("psychotherapy.p3"),
      ],
    },
    {
      id: "organizational",
      iconName: "inventory",
      accentClass: "border-t-2 border-t-primary/70",
      checkColorClass: "text-primary",
      title: t("organizational.title"),
      description: t("organizational.description"),
      points: [
        t("organizational.p1"),
        t("organizational.p2"),
        t("organizational.p3"),
      ],
    },
    {
      id: "social",
      iconName: "loyalty",
      accentClass: "border-t-2 border-t-sky-500/70",
      checkColorClass: "text-sky-600 dark:text-sky-400",
      title: t("social.title"),
      description: t("social.description"),
      points: [t("social.p1"), t("social.p2"), t("social.p3")],
    },
  ]

  return (
    <div
      id="highlights"
      aria-labelledby="highlights-heading"
      className={cn("scroll-mt-20 space-y-6 lg:space-y-8", className)}
    >
      <div className="mx-auto max-w-3xl space-y-2.5 text-center">
        <Badge
          variant="outline"
          className="gap-1.5 border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
        >
          <Stethoscope className="size-3.5" aria-hidden />
          <span>{t("badge")}</span>
        </Badge>
        <h2
          id="highlights-heading"
          className="text-2xl font-bold tracking-tight text-foreground sm:text-4xl lg:text-5xl"
        >
          {t("sectionTitle")}
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground sm:text-base lg:text-lg">
          {t("sectionSubtitle")}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:gap-5">
        {highlights.map((h) => (
          <Card
            key={h.id}
            className={cn(
              "shadow-2xs transition-all hover:shadow-xs",
              h.accentClass
            )}
          >
            <CardContent className="flex h-full flex-col justify-between p-5 sm:p-6">
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <VitalisIcon name={h.iconName} size="lg" />
                  <h3 className="text-base font-bold text-foreground sm:text-lg">
                    {h.title}
                  </h3>
                </div>

                <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                  {h.description}
                </p>
              </div>

              <ul className="mt-4 space-y-2 border-t border-border/60 pt-3.5">
                {h.points.map((point, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 text-xs leading-relaxed text-foreground/85 sm:text-sm"
                  >
                    <CheckCircle2
                      className={cn(
                        "mt-0.5 size-4 shrink-0",
                        h.checkColorClass
                      )}
                      aria-hidden
                    />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
