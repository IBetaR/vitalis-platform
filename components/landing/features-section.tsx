// components/landing/features-section.tsx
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
  { key: "neuroDevelopment", icon: Brain },
  { key: "corporateHr", icon: Building2 },
  { key: "adultPsychotherapy", icon: HeartPulse },
  { key: "securityRls", icon: ShieldCheck },
  { key: "multiSpecialty", icon: Stethoscope },
]

export async function FeaturesSection() {
  const t = await getTranslations("Landing.features")

  return (
    <div
      id="features"
      className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4"
    >
      {FEATURES.map((f) => (
        <FeatureCard
          key={f.key}
          icon={f.icon}
          title={t(`${f.key}.title`)}
          description={t(`${f.key}.description`)}
        />
      ))}
    </div>
  )
}
