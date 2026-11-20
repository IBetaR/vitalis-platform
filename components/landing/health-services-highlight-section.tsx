/**
 * @file health-services-highlight-section.tsx
 * @description Clinical and consulting practice areas showcase highlighting ethical rigor,
 * interdisciplinary specialization, and institutional governance.
 */

import { getTranslations } from "next-intl/server"
import {
  BrainCircuit,
  Building2,
  HeartHandshake,
  Scale,
  CheckCircle2,
  type LucideIcon,
} from "lucide-react"
import { cn } from "@/lib/utils"

interface HealthServicesHighlightSectionProps {
  className?: string
}

interface HighlightDef {
  id: string
  icon: LucideIcon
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
      icon: BrainCircuit,
      title: t("clinical.title"),
      description: t("clinical.description"),
      points: [t("clinical.p1"), t("clinical.p2")],
    },
    {
      id: "organizational",
      icon: Building2,
      title: t("organizational.title"),
      description: t("organizational.description"),
      points: [t("organizational.p1"), t("organizational.p2")],
    },
    {
      id: "psychotherapy",
      icon: HeartHandshake,
      title: t("psychotherapy.title"),
      description: t("psychotherapy.description"),
      points: [t("psychotherapy.p1"), t("psychotherapy.p2")],
    },
    {
      id: "social",
      icon: Scale,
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
        {highlights.map((h) => {
          const Icon = h.icon
          return (
            <div
              key={h.id}
              className="flex flex-col justify-between rounded-2xl border bg-card p-5 shadow-xs transition-colors hover:border-emerald-500/40"
            >
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                    <Icon className="h-5 w-5" aria-hidden />
                  </div>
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
                      className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400"
                      aria-hidden
                    />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </div>
    </div>
  )
}
