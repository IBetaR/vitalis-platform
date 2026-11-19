/**
 * @file services-section.tsx
 * @description Four-step clinical workflow overview illustrating intake, scheduling,
 * traceable reporting, and privacy governance across Vitalis Platform.
 */

import Link from "next/link"
import { getTranslations } from "next-intl/server"
import {
  ArrowRight,
  Calendar,
  FileCheck,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react"

import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

interface WorkflowStep {
  icon: LucideIcon
  title: string
  desc: string
}

export async function ServicesSection() {
  const t = await getTranslations("Landing.services")

  const steps: WorkflowStep[] = [
    { icon: Users, title: t("step1Title"), desc: t("step1Desc") },
    { icon: Calendar, title: t("step2Title"), desc: t("step2Desc") },
    { icon: FileCheck, title: t("step3Title"), desc: t("step3Desc") },
    { icon: ShieldCheck, title: t("step4Title"), desc: t("step4Desc") },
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
        {steps.map((s, idx) => {
          const Icon = s.icon
          return (
            <div
              key={idx}
              className="flex flex-col space-y-3 rounded-2xl border bg-card/60 p-5 shadow-xs backdrop-blur-xs transition-all hover:border-emerald-500/30 hover:shadow-md"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 font-mono text-xs font-bold text-white">
                0{idx + 1}
              </div>
              <h3 className="flex items-center gap-2 text-base font-semibold text-foreground lg:text-lg">
                <Icon
                  className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                  aria-hidden
                />
                <span>{s.title}</span>
              </h3>
              <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm lg:text-base">
                {s.desc}
              </p>
            </div>
          )
        })}
      </div>

      <div className="flex flex-col items-center justify-center gap-3 pt-2 sm:flex-row">
        <Link
          href="/login"
          className={cn(
            buttonVariants({ size: "lg" }),
            "h-11 gap-2 bg-emerald-600 px-8 text-sm font-medium text-white hover:bg-emerald-700 sm:h-12 sm:text-base"
          )}
        >
          <span>{t("ctaAccess")}</span>
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      </div>
    </div>
  )
}
