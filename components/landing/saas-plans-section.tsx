/**
 * @file saas-plans-section.tsx
 * @description Multi-professional SaaS deployment tiers showing how solo
 * specialists, multi-specialty group practices, and institutional B2B health
 * networks adopt Vitalis Platform cleanly with full role isolation.
 */

import Link from "next/link"
import { getTranslations } from "next-intl/server"
import { ArrowRight, CheckCircle2, Sparkles } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { VitalisIcon, type VitalisIconName } from "@/components/ui/vitalis-icon"
import { cn } from "@/lib/utils"

interface PlanDef {
  key: "solo" | "clinic" | "institutional"
  iconName: VitalisIconName
  highlighted?: boolean
  accentClass: string
  checkColorClass: string
  ctaHref: string
}

const SAAS_PLANS: PlanDef[] = [
  {
    key: "solo",
    iconName: "credentials",
    accentClass: "border-t-2 border-t-sky-500/70",
    checkColorClass: "text-sky-600 dark:text-sky-400",
    ctaHref: "/profile-selector",
  },
  {
    key: "clinic",
    iconName: "saasPlans",
    highlighted: true,
    accentClass: "border-t-2 border-t-primary ring-1 ring-primary/25",
    checkColorClass: "text-primary",
    ctaHref: "/profile-selector",
  },
  {
    key: "institutional",
    iconName: "partners",
    accentClass: "border-t-2 border-t-violet-500/70",
    checkColorClass: "text-violet-600 dark:text-violet-400",
    ctaHref: "/login",
  },
]

export async function SaasPlansSection({ className }: { className?: string }) {
  const t = await getTranslations("Landing.saasPlans")

  return (
    <div
      id="plans"
      aria-labelledby="plans-heading"
      className={cn("scroll-mt-20 space-y-5 lg:space-y-6", className)}
    >
      <div className="mx-auto max-w-3xl space-y-2 text-center">
        <Badge
          variant="outline"
          className="gap-1.5 border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300"
        >
          <Sparkles className="size-3.5" aria-hidden />
          <span>{t("badge")}</span>
        </Badge>
        <h2
          id="plans-heading"
          className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl lg:text-4xl"
        >
          {t("sectionTitle")}
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
          {t("sectionSubtitle")}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-5">
        {SAAS_PLANS.map((plan) => {
          const features = [
            t(`${plan.key}.f1`),
            t(`${plan.key}.f2`),
            t(`${plan.key}.f3`),
            t(`${plan.key}.f4`),
            t(`${plan.key}.f5`),
          ]

          return (
            <Card
              key={plan.key}
              className={cn(
                "group flex h-full flex-col shadow-2xs transition-all hover:shadow-sm",
                plan.accentClass,
                plan.highlighted && "bg-linear-to-b from-primary/5 via-card to-card"
              )}
            >
              <CardContent className="flex h-full flex-col justify-between gap-4 p-5">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <VitalisIcon name={plan.iconName} size="md" interactive active={plan.highlighted} />
                    <Badge
                      variant={plan.highlighted ? "default" : "secondary"}
                      className={cn(
                        "font-mono text-[10px] tracking-wider uppercase",
                        plan.highlighted && "bg-primary text-primary-foreground"
                      )}
                    >
                      {t(`${plan.key}.badge`)}
                    </Badge>
                  </div>

                  <div className="space-y-1">
                    <h3 className="text-base font-bold text-foreground sm:text-lg">
                      {t(`${plan.key}.title`)}
                    </h3>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {t(`${plan.key}.audience`)}
                    </p>
                  </div>

                  <div className="rounded-xl border border-border/70 bg-muted/30 px-3 py-2">
                    <p className="font-mono text-xs font-semibold text-foreground">
                      {t(`${plan.key}.deploymentMode`)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {t(`${plan.key}.deploymentHint`)}
                    </p>
                  </div>

                  <ul className="space-y-1.5 border-t border-border/60 pt-3">
                    {features.map((feat, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2 text-xs leading-relaxed text-foreground/90 sm:text-sm"
                      >
                        <CheckCircle2
                          className={cn(
                            "mt-0.5 size-4 shrink-0",
                            plan.checkColorClass
                          )}
                          aria-hidden
                        />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href={plan.ctaHref}
                  className={cn(
                    buttonVariants({
                      size: "lg",
                      variant: plan.highlighted ? "default" : "outline",
                    }),
                    "h-10 w-full justify-center gap-1.5 text-xs font-semibold sm:text-sm",
                    plan.highlighted &&
                      "bg-primary text-primary-foreground hover:bg-primary/90"
                  )}
                >
                  <span>{t(`${plan.key}.cta`)}</span>
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
