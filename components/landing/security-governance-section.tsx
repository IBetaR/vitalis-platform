/**
 * @file security-governance-section.tsx
 * @description Dedicated clinical privacy, multi-professional data isolation,
 * AES-256-GCM encryption, Zero-PHI notifications, and SHA-256 compliance section.
 */

import { getTranslations } from "next-intl/server"
import { CheckCircle2, Lock, ShieldCheck } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { VitalisIcon, type VitalisIconName } from "@/components/ui/vitalis-icon"
import { cn } from "@/lib/utils"

interface SecurityPillar {
  key: "isolation" | "encryption" | "zeroPhi" | "auditConsents"
  iconName: VitalisIconName
  accentClass: string
  tagClass: string
}

const SECURITY_PILLARS: SecurityPillar[] = [
  {
    key: "isolation",
    iconName: "securityLock",
    accentClass: "border-t-2 border-t-indigo-500/70",
    tagClass: "text-indigo-700 dark:text-indigo-300",
  },
  {
    key: "encryption",
    iconName: "governance",
    accentClass: "border-t-2 border-t-teal-500/70",
    tagClass: "text-teal-700 dark:text-teal-300",
  },
  {
    key: "zeroPhi",
    iconName: "notifications",
    accentClass: "border-t-2 border-t-emerald-500/70",
    tagClass: "text-emerald-700 dark:text-emerald-300",
  },
  {
    key: "auditConsents",
    iconName: "consents",
    accentClass: "border-t-2 border-t-violet-500/70",
    tagClass: "text-violet-700 dark:text-violet-300",
  },
]

export async function SecurityGovernanceSection({
  className,
}: {
  className?: string
}) {
  const t = await getTranslations("Landing.security")

  const guarantees = [
    t("guarantees.g1"),
    t("guarantees.g2"),
    t("guarantees.g3"),
    t("guarantees.g4"),
  ]

  return (
    <div
      id="security"
      aria-labelledby="security-heading"
      className={cn("scroll-mt-20 space-y-6 lg:space-y-8", className)}
    >
      <div className="mx-auto max-w-3xl space-y-2.5 text-center">
        <Badge
          variant="outline"
          className="gap-1.5 border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary"
        >
          <ShieldCheck className="size-3.5" aria-hidden />
          <span>{t("badge")}</span>
        </Badge>
        <h2
          id="security-heading"
          className="text-2xl font-bold tracking-tight text-foreground sm:text-4xl lg:text-5xl"
        >
          {t("sectionTitle")}
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground sm:text-base lg:text-lg">
          {t("sectionSubtitle")}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
        {SECURITY_PILLARS.map((item) => (
          <Card
            key={item.key}
            className={cn(
              "group h-full shadow-2xs transition-all hover:ring-primary/30 hover:shadow-sm",
              item.accentClass
            )}
          >
            <CardContent className="flex h-full flex-col justify-between p-5">
              <div className="space-y-3">
                <VitalisIcon name={item.iconName} size="lg" interactive />
                <h3 className="text-base font-bold text-foreground">
                  {t(`${item.key}.title`)}
                </h3>
                <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                  {t(`${item.key}.description`)}
                </p>
              </div>
              <div
                className={cn(
                  "mt-4 inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold tracking-wider uppercase",
                  item.tagClass
                )}
              >
                <Lock className="size-3" aria-hidden />
                <span>{t(`${item.key}.tag`)}</span>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="border-primary/20 bg-primary/5 shadow-2xs">
        <CardContent className="p-5 sm:p-6">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:items-center">
            <div className="space-y-1">
              <p className="font-mono text-[11px] font-semibold tracking-wider text-primary uppercase">
                {t("guarantees.eyebrow")}
              </p>
              <h3 className="text-base font-bold text-foreground sm:text-lg">
                {t("guarantees.title")}
              </h3>
            </div>

            <ul className="grid gap-2.5 sm:grid-cols-2">
              {guarantees.map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 text-xs leading-relaxed text-foreground/90 sm:text-sm"
                >
                  <CheckCircle2
                    className="mt-0.5 size-4 shrink-0 text-primary"
                    aria-hidden
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
