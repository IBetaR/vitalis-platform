/**
 * @file services-section.tsx
 * @description Four-step SaaS onboarding, clinical execution, SHA-256 settlement,
 * and post-visit automated Thank-You CSAT + loyalty voucher retention loop.
 */

import Link from "next/link"
import { getTranslations } from "next-intl/server"
import { ArrowRight, Workflow } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { VitalisIcon, type VitalisIconName } from "@/components/ui/vitalis-icon"
import { cn } from "@/lib/utils"

interface WorkflowStep {
  iconName: VitalisIconName
  accentClass: string
  badgeClass: string
  title: string
  desc: string
}

export async function ServicesSection() {
  const t = await getTranslations("Landing.services")

  const steps: WorkflowStep[] = [
    {
      iconName: "saasPlans",
      accentClass: "border-t-2 border-t-sky-500/70",
      badgeClass: "bg-sky-600 text-white",
      title: t("step1Title"),
      desc: t("step1Desc"),
    },
    {
      iconName: "appointments",
      accentClass: "border-t-2 border-t-emerald-500/70",
      badgeClass: "bg-emerald-600 text-white",
      title: t("step2Title"),
      desc: t("step2Desc"),
    },
    {
      iconName: "consents",
      accentClass: "border-t-2 border-t-violet-500/70",
      badgeClass: "bg-violet-600 text-white",
      title: t("step3Title"),
      desc: t("step3Desc"),
    },
    {
      iconName: "loyalty",
      accentClass: "border-t-2 border-t-primary/70",
      badgeClass: "bg-primary text-primary-foreground",
      title: t("step4Title"),
      desc: t("step4Desc"),
    },
  ]

  return (
    <div
      id="workflow"
      aria-labelledby="workflow-heading"
      className="scroll-mt-20 space-y-6 lg:space-y-8"
    >
      <div className="mx-auto max-w-3xl space-y-2.5 text-center">
        <Badge
          variant="outline"
          className="gap-1.5 border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary"
        >
          <Workflow className="size-3.5" aria-hidden />
          <span>{t("badge")}</span>
        </Badge>
        <h2
          id="workflow-heading"
          className="text-2xl font-bold tracking-tight text-foreground sm:text-4xl lg:text-5xl"
        >
          {t("title")}
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground sm:text-base lg:text-lg">
          {t("subtitle")}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
        {steps.map((s, idx) => (
          <Card
            key={idx}
            className={cn(
              "bg-card/85 shadow-2xs backdrop-blur-xs transition-all hover:shadow-xs",
              s.accentClass
            )}
          >
            <CardContent className="flex flex-col space-y-3 p-5">
              <div className="flex items-center justify-between gap-2">
                <div
                  className={cn(
                    "flex size-8 items-center justify-center rounded-lg font-mono text-xs font-bold",
                    s.badgeClass
                  )}
                >
                  0{idx + 1}
                </div>
                <VitalisIcon name={s.iconName} size="md" />
              </div>
              <h3 className="text-base font-semibold text-foreground lg:text-lg">
                {s.title}
              </h3>
              <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                {s.desc}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="flex flex-col items-center justify-center gap-3 pt-2 sm:flex-row">
        <Link
          href="/profile-selector"
          className={cn(
            buttonVariants({ size: "lg" }),
            "h-11 gap-2 bg-primary px-8 text-sm font-medium text-primary-foreground hover:bg-primary/90 sm:h-12 sm:text-base"
          )}
        >
          <span>{t("ctaAccess")}</span>
          <ArrowRight className="size-4" aria-hidden />
        </Link>
        <Link
          href="/login"
          className={cn(
            buttonVariants({ size: "lg", variant: "outline" }),
            "h-11 bg-background/80 px-7 text-sm font-medium sm:h-12 sm:text-base"
          )}
        >
          {t("ctaSignIn")}
        </Link>
      </div>
    </div>
  )
}
