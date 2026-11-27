/**
 * @file health-services-highlight-section.tsx
 * @description Clinical and consulting practice areas showcase highlighting dental/orthodontic
 * care, psychology & neurodevelopment, clinic inventory/costing, and B2B/patient portals.
 */

import { getTranslations } from "next-intl/server"
import { CheckCircle2 } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"

interface HealthServicesHighlightSectionProps {
  className?: string
}

interface HighlightDef {
  id: string
  iconSrc: string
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
      iconSrc: "/icons/module-odontology.svg",
      accentClass: "border-t-2 border-t-emerald-500/70",
      checkColorClass: "text-emerald-600 dark:text-emerald-400",
      title: t("clinical.title"),
      description: t("clinical.description"),
      points: [t("clinical.p1"), t("clinical.p2")],
    },
    {
      id: "psychotherapy",
      iconSrc: "/icons/module-psychology.svg",
      accentClass: "border-t-2 border-t-violet-500/70",
      checkColorClass: "text-violet-600 dark:text-violet-400",
      title: t("psychotherapy.title"),
      description: t("psychotherapy.description"),
      points: [t("psychotherapy.p1"), t("psychotherapy.p2")],
    },
    {
      id: "organizational",
      iconSrc: "/icons/module-inventory.svg",
      accentClass: "border-t-2 border-t-teal-500/70",
      checkColorClass: "text-teal-600 dark:text-teal-400",
      title: t("organizational.title"),
      description: t("organizational.description"),
      points: [t("organizational.p1"), t("organizational.p2")],
    },
    {
      id: "social",
      iconSrc: "/icons/module-portal.svg",
      accentClass: "border-t-2 border-t-sky-500/70",
      checkColorClass: "text-sky-600 dark:text-sky-400",
      title: t("social.title"),
      description: t("social.description"),
      points: [t("social.p1"), t("social.p2")],
    },
  ]

  return (
    <div
      id="highlights"
      aria-labelledby="highlights-heading"
      className={cn("scroll-mt-16 space-y-6 lg:space-y-8", className)}
    >
      <div className="mx-auto max-w-3xl space-y-2 text-center">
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

      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:gap-5">
        {highlights.map((h) => (
          <Card
            key={h.id}
            className={cn(
              "shadow-2xs transition-all hover:shadow-xs",
              h.accentClass
            )}
          >
            <CardContent className="flex h-full flex-col justify-between p-5">
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <img
                    src={h.iconSrc}
                    alt=""
                    width={42}
                    height={42}
                    aria-hidden="true"
                    className="h-10 w-10 shrink-0"
                  />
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
                      className={cn("mt-0.5 h-4 w-4 shrink-0", h.checkColorClass)}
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
