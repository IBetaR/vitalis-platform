// components/landing/services-section.tsx
import Link from "next/link"
import { getTranslations } from "next-intl/server"
import {
  ArrowRight,
  Calendar,
  FileCheck,
  ShieldCheck,
  Users,
} from "lucide-react"
import { buttonVariants } from "@/components/ui/button"

export async function ServicesSection() {
  const t = await getTranslations("Landing.services")

  const steps = [
    { icon: Users, title: t("step1Title"), desc: t("step1Desc") },
    { icon: Calendar, title: t("step2Title"), desc: t("step2Desc") },
    { icon: FileCheck, title: t("step3Title"), desc: t("step3Desc") },
    { icon: ShieldCheck, title: t("step4Title"), desc: t("step4Desc") },
  ]

  return (
    <div className="space-y-10 py-6">
      <div className="space-y-3 text-center">
        <h2 className="text-2xl font-bold tracking-tight sm:text-3xl md:text-4xl">
          {t("title")}
        </h2>
        <p className="mx-auto max-w-2xl text-sm text-muted-foreground sm:text-base">
          {t("subtitle")}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((s, idx) => {
          const Icon = s.icon
          return (
            <div
              key={idx}
              className="flex flex-col space-y-3 rounded-xl border bg-card/60 p-5 shadow-xs"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-md bg-emerald-600 font-mono text-xs font-bold text-white">
                0{idx + 1}
              </div>
              <h3 className="flex items-center gap-2 text-base font-semibold">
                <Icon className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                {s.title}
              </h3>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {s.desc}
              </p>
            </div>
          )
        })}
      </div>

      <div className="flex flex-col items-center justify-center gap-3 pt-4 sm:flex-row">
        <Link
          href="/login"
          className={buttonVariants({ size: "lg" })}
          style={{ backgroundColor: "oklch(0.6 0.18 150)", color: "white" }}
        >
          {t("ctaAccess")}
          <ArrowRight className="ml-1.5 h-4 w-4" />
        </Link>
      </div>
    </div>
  )
}
