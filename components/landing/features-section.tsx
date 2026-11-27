/**
 * @file features-section.tsx
 * @description Landing SaaS capabilities grid using unified VitalisIcon duotone
 * module SVGs and color-coded shadcn/ui cards across clinical, operational,
 * notifications, questionnaire, and loyalty suites.
 */

import { getTranslations } from "next-intl/server"
import { Layers } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { FeatureCard } from "@/components/landing/feature-card"
import type { VitalisIconName } from "@/components/ui/vitalis-icon"

interface FeatureDef {
  key: string
  iconName: VitalisIconName
  accentClass: string
}

const FEATURES: FeatureDef[] = [
  {
    key: "patientManagement",
    iconName: "portal",
    accentClass: "border-t-2 border-t-sky-500/70",
  },
  {
    key: "calendarSync",
    iconName: "appointments",
    accentClass: "border-t-2 border-t-sky-500/70",
  },
  {
    key: "dentalOdontogram",
    iconName: "odontology",
    accentClass: "border-t-2 border-t-emerald-500/70",
  },
  {
    key: "clinicInventory",
    iconName: "inventory",
    accentClass: "border-t-2 border-t-emerald-500/70",
  },
  {
    key: "adultPsychotherapy",
    iconName: "psychology",
    accentClass: "border-t-2 border-t-violet-500/70",
  },
  {
    key: "digitalConsents",
    iconName: "consents",
    accentClass: "border-t-2 border-t-violet-500/70",
  },
  {
    key: "zeroPhiNotifications",
    iconName: "notifications",
    accentClass: "border-t-2 border-t-primary/70",
  },
  {
    key: "questionnairesLoyalty",
    iconName: "questionnaires",
    accentClass: "border-t-2 border-t-amber-500/70",
  },
]

export async function FeaturesSection() {
  const t = await getTranslations("Landing.features")

  return (
    <div
      id="features"
      aria-labelledby="features-heading"
      className="scroll-mt-20 space-y-6 lg:space-y-8"
    >
      <div className="mx-auto max-w-3xl space-y-2.5 text-center">
        <Badge
          variant="outline"
          className="gap-1.5 border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary"
        >
          <Layers className="size-3.5" aria-hidden />
          <span>{t("badge")}</span>
        </Badge>
        <h2
          id="features-heading"
          className="text-2xl font-bold tracking-tight text-foreground sm:text-4xl lg:text-5xl"
        >
          {t("sectionTitle")}
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground sm:text-base lg:text-lg">
          {t("sectionSubtitle")}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
        {FEATURES.map((f) => (
          <FeatureCard
            key={f.key}
            iconName={f.iconName}
            badge={t(`${f.key}.badge`)}
            accentClass={f.accentClass}
            title={t(`${f.key}.title`)}
            description={t(`${f.key}.description`)}
          />
        ))}
      </div>
    </div>
  )
}
