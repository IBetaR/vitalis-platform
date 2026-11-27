/**
 * @file features-section.tsx
 * @description Landing capabilities grid using custom duotone SVG module icons
 * and color-coded shadcn/ui cards across all Vitalis Platform suites.
 */

import { getTranslations } from "next-intl/server"
import { FeatureCard } from "@/components/landing/feature-card"

interface FeatureDef {
  key: string
  iconSrc: string
  accentClass: string
}

const FEATURES: FeatureDef[] = [
  {
    key: "patientManagement",
    iconSrc: "/icons/module-portal.svg",
    accentClass: "border-t-2 border-t-sky-500/70",
  },
  {
    key: "calendarSync",
    iconSrc: "/icons/module-appointments.svg",
    accentClass: "border-t-2 border-t-sky-500/70",
  },
  {
    key: "dentalOdontogram",
    iconSrc: "/icons/module-odontology.svg",
    accentClass: "border-t-2 border-t-emerald-500/70",
  },
  {
    key: "clinicInventory",
    iconSrc: "/icons/module-inventory.svg",
    accentClass: "border-t-2 border-t-emerald-500/70",
  },
  {
    key: "digitalConsents",
    iconSrc: "/icons/module-consents.svg",
    accentClass: "border-t-2 border-t-violet-500/70",
  },
  {
    key: "adultPsychotherapy",
    iconSrc: "/icons/module-psychology.svg",
    accentClass: "border-t-2 border-t-violet-500/70",
  },
  {
    key: "corporateHr",
    iconSrc: "/icons/module-benefits.svg",
    accentClass: "border-t-2 border-t-indigo-500/70",
  },
  {
    key: "securityPrivacy",
    iconSrc: "/icons/module-governance.svg",
    accentClass: "border-t-2 border-t-teal-500/70",
  },
]

export async function FeaturesSection() {
  const t = await getTranslations("Landing.features")

  return (
    <div
      id="features"
      aria-labelledby="features-heading"
      className="scroll-mt-16 space-y-6 lg:space-y-8"
    >
      <div className="mx-auto max-w-3xl space-y-2 text-center">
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
            iconSrc={f.iconSrc}
            accentClass={f.accentClass}
            title={t(`${f.key}.title`)}
            description={t(`${f.key}.description`)}
          />
        ))}
      </div>
    </div>
  )
}
