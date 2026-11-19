/**
 * @file features-section.tsx
 * @description Landing features grid highlighting clinical governance,
 * privacy by design, and multi-specialty capabilities.
 */

import { getTranslations } from "next-intl/server"
import {
  Users,
  CalendarCheck,
  FileText,
  ShieldCheck,
  Building2,
  HeartPulse,
  Brain,
  Stethoscope,
  type LucideIcon,
} from "lucide-react"

import { FeatureCard } from "@/components/landing/feature-card"

interface FeatureDef {
  key: string
  icon: LucideIcon
}

const FEATURES: FeatureDef[] = [
  { key: "patientManagement", icon: Users },
  { key: "calendarSync", icon: CalendarCheck },
  { key: "clinicalReports", icon: FileText },
  { key: "securityPrivacy", icon: ShieldCheck },
  { key: "neuroDevelopment", icon: Brain },
  { key: "corporateHr", icon: Building2 },
  { key: "adultPsychotherapy", icon: HeartPulse },
  { key: "multiSpecialty", icon: Stethoscope },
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
            icon={f.icon}
            title={t(`${f.key}.title`)}
            description={t(`${f.key}.description`)}
          />
        ))}
      </div>
    </div>
  )
}
