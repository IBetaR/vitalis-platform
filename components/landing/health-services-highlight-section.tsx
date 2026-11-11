// components/landing/health-services-highlight-section.tsx
import { getTranslations } from "next-intl/server"
import {
  BrainCircuit,
  Building2,
  HeartHandshake,
  Scale,
  CheckCircle2,
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

export async function HealthServicesHighlightSection() {
  const t = await getTranslations("Landing.highlights")

  const highlights = [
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
    <div className="space-y-8">
      <div className="space-y-2 text-center">
        <h2 className="text-2xl font-bold tracking-tight sm:text-3xl md:text-4xl">
          {t("sectionTitle")}
        </h2>
        <p className="mx-auto max-w-2xl text-sm text-muted-foreground sm:text-base">
          {t("sectionSubtitle")}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:gap-6">
        {highlights.map((h) => {
          const Icon = h.icon
          return (
            <Card
              key={h.id}
              className="border bg-card/50 backdrop-blur transition-all hover:shadow-md"
            >
              <CardHeader className="flex flex-row items-center gap-3 pb-2">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <Icon className="h-5 w-5" />
                </div>
                <CardTitle className="text-lg font-semibold">
                  {h.title}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {h.description}
                </p>
                <div className="space-y-1.5 border-t border-muted/50 pt-2">
                  {h.points.map((point, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-2 text-xs text-foreground/80"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <span>{point}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
