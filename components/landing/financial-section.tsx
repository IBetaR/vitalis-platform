/**
 * @file financial-section.tsx
 * @description Dedicated section highlighting multi-currency billing, loyalty
 * vouchers & pro-bono donations, dynamic inventory & 0.00 cancelled balance
 * protection, and governed ledger invoicing.
 */

import { getTranslations } from "next-intl/server"
import { ShieldCheck, ArrowUpRight } from "lucide-react"
import { CurrencyBadgeRow } from "@/components/common/currency-badge"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { VitalisIcon, type VitalisIconName } from "@/components/ui/vitalis-icon"
import { cn } from "@/lib/utils"

interface FinancialSectionProps {
  className?: string
}

interface FinancialPillarDef {
  key: string
  iconName: VitalisIconName
  accentClass: string
  tagColorClass: string
}

const FINANCIAL_PILLARS: FinancialPillarDef[] = [
  {
    key: "multiCurrency",
    iconName: "ledger",
    accentClass: "border-t-2 border-t-indigo-500/70",
    tagColorClass: "text-indigo-700 dark:text-indigo-300",
  },
  {
    key: "referenceTracking",
    iconName: "loyalty",
    accentClass: "border-t-2 border-t-emerald-500/70",
    tagColorClass: "text-emerald-700 dark:text-emerald-300",
  },
  {
    key: "partnerBilling",
    iconName: "inventory",
    accentClass: "border-t-2 border-t-violet-500/70",
    tagColorClass: "text-violet-700 dark:text-violet-300",
  },
  {
    key: "ledgerSettlement",
    iconName: "governance",
    accentClass: "border-t-2 border-t-primary/70",
    tagColorClass: "text-primary",
  },
]

export async function FinancialSection({ className }: FinancialSectionProps) {
  const t = await getTranslations("Landing.financial")

  const flowSteps = [
    {
      step: "01",
      title: t("flow.step1Title"),
      desc: t("flow.step1Desc"),
      accent: "border-t-2 border-t-sky-500/60",
      stepColor: "text-sky-700 dark:text-sky-300",
    },
    {
      step: "02",
      title: t("flow.step2Title"),
      desc: t("flow.step2Desc"),
      accent: "border-t-2 border-t-violet-500/60",
      stepColor: "text-violet-700 dark:text-violet-300",
    },
    {
      step: "03",
      title: t("flow.step3Title"),
      desc: t("flow.step3Desc"),
      accent: "border-t-2 border-t-emerald-500/60",
      stepColor: "text-emerald-700 dark:text-emerald-300",
    },
  ]

  return (
    <div
      id="financials"
      aria-labelledby="financial-heading"
      className={cn("scroll-mt-20 space-y-5 lg:space-y-5", className)}
    >
      <div className="mx-auto max-w-3xl space-y-2 text-center">
        <Badge
          variant="outline"
          className="gap-1.5 border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300"
        >
          <ShieldCheck className="size-3.5" aria-hidden />
          <span>{t("badge")}</span>
        </Badge>
        <h2
          id="financial-heading"
          className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl lg:text-4xl"
        >
          {t("sectionTitle")}
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
          {t("sectionSubtitle")}
        </p>
      </div>

      {/* 4 Financial Pillars */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4">
        {FINANCIAL_PILLARS.map((item) => (
          <Card
            key={item.key}
            className={cn(
              "group shadow-2xs transition-all hover:ring-primary/30 hover:shadow-sm",
              item.accentClass
            )}
          >
            <CardContent className="flex h-full flex-col justify-between p-4">
              <div className="space-y-2">
                <VitalisIcon name={item.iconName} size="md" interactive />
                <h3 className="text-sm font-bold text-foreground sm:text-base">
                  {t(`${item.key}.title`)}
                </h3>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {t(`${item.key}.description`)}
                </p>
              </div>
              <div
                className={cn(
                  "mt-3 flex items-center gap-1 font-mono text-[11px] font-semibold tracking-wider uppercase",
                  item.tagColorClass
                )}
              >
                <span>{t(`${item.key}.tag`)}</span>
                <ArrowUpRight className="size-3.5" aria-hidden />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Decoupled Settlement Flow */}
      <Card className="bg-muted/35 shadow-2xs">
        <CardContent className="p-4 sm:p-5">
          <div className="mb-3 flex flex-col justify-between gap-2.5 border-b border-border/60 pb-2.5 sm:flex-row sm:items-center">
            <div>
              <h3 className="text-sm font-bold text-foreground sm:text-base">
                {t("flow.title")}
              </h3>
              <p className="text-xs text-muted-foreground">
                {t("flow.subtitle")}
              </p>
            </div>

            <CurrencyBadgeRow />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {flowSteps.map((s) => (
              <Card key={s.step} className={cn("shadow-none", s.accent)}>
                <CardContent className="space-y-1.5 p-4">
                  <span
                    className={cn(
                      "font-mono text-xs font-extrabold",
                      s.stepColor
                    )}
                  >
                    {s.step}
                  </span>
                  <h4 className="text-sm font-bold text-foreground">
                    {s.title}
                  </h4>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {s.desc}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
