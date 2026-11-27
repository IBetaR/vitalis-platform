/**
 * @file services-section.tsx
 * @description Four-step clinical workflow overview illustrating intake, scheduling,
 * traceable reporting/inventory/billing, and privacy governance across Vitalis Platform.
 */

import Link from "next/link"
import { getTranslations } from "next-intl/server"
import { ArrowRight } from "lucide-react"

import { buttonVariants } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"

interface WorkflowStep {
  iconSrc: string
  accentClass: string
  badgeClass: string
  title: string
  desc: string
}

export async function ServicesSection() {
  const t = await getTranslations("Landing.services")

  const steps: WorkflowStep[] = [
    {
      iconSrc: "/icons/module-portal.svg",
      accentClass: "border-t-2 border-t-sky-500/70",
      badgeClass: "bg-sky-600 text-white",
      title: t("step1Title"),
      desc: t("step1Desc"),
    },
    {
      iconSrc: "/icons/module-appointments.svg",
      accentClass: "border-t-2 border-t-emerald-500/70",
      badgeClass: "bg-emerald-600 text-white",
      title: t("step2Title"),
      desc: t("step2Desc"),
    },
    {
      iconSrc: "/icons/module-consents.svg",
      accentClass: "border-t-2 border-t-violet-500/70",
      badgeClass: "bg-violet-600 text-white",
      title: t("step3Title"),
      desc: t("step3Desc"),
    },
    {
      iconSrc: "/icons/module-governance.svg",
      accentClass: "border-t-2 border-t-teal-500/70",
      badgeClass: "bg-teal-600 text-white",
      title: t("step4Title"),
      desc: t("step4Desc"),
    },
  ]

  return (
    <div
      id="workflow"
      aria-labelledby="workflow-heading"
      className="scroll-mt-16 space-y-6 lg:space-y-8"
    >
      <div className="mx-auto max-w-3xl space-y-2 text-center">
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
              "bg-card/80 shadow-2xs backdrop-blur-xs transition-all hover:shadow-xs",
              s.accentClass
            )}
          >
            <CardContent className="flex flex-col space-y-3 p-5">
              <div className="flex items-center justify-between gap-2">
                <div
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-lg font-mono text-xs font-bold",
                    s.badgeClass
                  )}
                >
                  0{idx + 1}
                </div>
                <img
                  src={s.iconSrc}
                  alt=""
                  width={36}
                  height={36}
                  aria-hidden="true"
                  className="h-9 w-9 shrink-0"
                />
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
          href="/login"
          className={cn(
            buttonVariants({ size: "lg" }),
            "h-11 gap-2 bg-teal-600 px-8 text-sm font-medium text-white hover:bg-teal-700 sm:h-12 sm:text-base"
          )}
        >
          <span>{t("ctaAccess")}</span>
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      </div>
    </div>
  )
}
