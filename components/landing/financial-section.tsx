/**
 * @file financial-section.tsx
 * @description Dedicated section highlighting multi-currency billing, discounts/vouchers/pro-bono
 * donations, B2B partner settlement, and governed ledger invoicing.
 */

import { getTranslations } from "next-intl/server"
import { ShieldCheck, ArrowUpRight } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"

interface FinancialSectionProps {
  className?: string
}

interface FinancialPillarDef {
  key: string
  iconSrc: string
  accentClass: string
  tagColorClass: string
}

type SupportedCurrencyCode = "USD" | "USDT" | "USDC" | "ARS" | "VES" | "COP"

interface CurrencyBadgeItem {
  code: SupportedCurrencyCode
  kind: "fiat" | "crypto"
}

const FINANCIAL_PILLARS: FinancialPillarDef[] = [
  {
    key: "multiCurrency",
    iconSrc: "/icons/module-ledger.svg",
    accentClass: "border-t-2 border-t-indigo-500/70",
    tagColorClass: "text-indigo-700 dark:text-indigo-300",
  },
  {
    key: "referenceTracking",
    iconSrc: "/icons/module-benefits.svg",
    accentClass: "border-t-2 border-t-violet-500/70",
    tagColorClass: "text-violet-700 dark:text-violet-300",
  },
  {
    key: "partnerBilling",
    iconSrc: "/icons/module-inventory.svg",
    accentClass: "border-t-2 border-t-emerald-500/70",
    tagColorClass: "text-emerald-700 dark:text-emerald-300",
  },
  {
    key: "ledgerSettlement",
    iconSrc: "/icons/module-governance.svg",
    accentClass: "border-t-2 border-t-teal-500/70",
    tagColorClass: "text-teal-700 dark:text-teal-300",
  },
]

const CURRENCY_BADGES: CurrencyBadgeItem[] = [
  { code: "USD", kind: "fiat" },
  { code: "USDT", kind: "crypto" },
  { code: "USDC", kind: "crypto" },
  { code: "ARS", kind: "fiat" },
  { code: "VES", kind: "fiat" },
  { code: "COP", kind: "fiat" },
]

function CurrencyIcon({ code }: { code: SupportedCurrencyCode }) {
  switch (code) {
    case "USDT":
      return (
        <svg
          viewBox="0 0 24 24"
          className="h-3.5 w-3.5 shrink-0"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="11" fill="#26A17B" />
          <path
            d="M13.2 10.6V8.8h4.1V6.5H6.7v2.3h4.1v1.8c-2.8.15-4.9.75-4.9 1.45s2.1 1.3 4.9 1.45v4.5h2.4v-4.5c2.8-.15 4.9-.75 4.9-1.45s-2.1-1.3-4.9-1.45zm0 2.45c-.4.02-.8.04-1.2.04s-.8-.02-1.2-.04c-2.2-.12-3.8-.52-3.8-.95s1.6-.83 3.8-.95v1.3c.4.02.8.03 1.2.03s.8-.01 1.2-.03v-1.3c2.2.12 3.8.52 3.8.95s-1.6.83-3.8.95z"
            fill="#FFFFFF"
          />
        </svg>
      )

    case "USDC":
      return (
        <svg
          viewBox="0 0 24 24"
          className="h-3.5 w-3.5 shrink-0"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="11" fill="#2775CA" />
          <path
            d="M12.75 6.2v1.35c1.45.22 2.35 1.05 2.45 2.25h-1.45c-.1-.65-.65-1.1-1.5-1.1-.95 0-1.55.48-1.55 1.18 0 .68.52 1.02 1.72 1.28 1.85.4 2.88 1.05 2.88 2.48 0 1.32-.98 2.22-2.55 2.44v1.32h-1.3v-1.3c-1.58-.22-2.6-1.12-2.7-2.42h1.45c.12.75.75 1.24 1.75 1.24 1.05 0 1.7-.48 1.7-1.22 0-.7-.5-1.06-1.78-1.34-1.82-.4-2.82-1.02-2.82-2.42 0-1.24.95-2.12 2.4-2.34V6.2h1.3z"
            fill="#FFFFFF"
          />
        </svg>
      )

    case "USD":
      return (
        <svg
          viewBox="0 0 24 16"
          className="h-3 w-4 shrink-0 rounded-xs ring-1 ring-black/10"
          aria-hidden="true"
        >
          <rect width="24" height="16" fill="#B22234" />
          <rect y="2.3" width="24" height="2.3" fill="#FFFFFF" />
          <rect y="6.9" width="24" height="2.3" fill="#FFFFFF" />
          <rect y="11.5" width="24" height="2.3" fill="#FFFFFF" />
          <rect width="10.5" height="9.2" fill="#3C3B6E" />
        </svg>
      )

    case "ARS":
      return (
        <svg
          viewBox="0 0 24 16"
          className="h-3 w-4 shrink-0 rounded-xs ring-1 ring-black/10"
          aria-hidden="true"
        >
          <rect width="24" height="16" fill="#74ACDF" />
          <rect y="5.33" width="24" height="5.34" fill="#FFFFFF" />
          <circle cx="12" cy="8" r="1.6" fill="#F6B40E" />
        </svg>
      )

    case "VES":
      return (
        <svg
          viewBox="0 0 24 16"
          className="h-3 w-4 shrink-0 rounded-xs ring-1 ring-black/10"
          aria-hidden="true"
        >
          <rect width="24" height="5.33" fill="#FFCC00" />
          <rect y="5.33" width="24" height="5.34" fill="#00247D" />
          <rect y="10.67" width="24" height="5.33" fill="#CF142B" />
          <circle cx="12" cy="7.5" r="0.65" fill="#FFFFFF" />
          <circle cx="9.8" cy="8.2" r="0.65" fill="#FFFFFF" />
          <circle cx="14.2" cy="8.2" r="0.65" fill="#FFFFFF" />
        </svg>
      )

    case "COP":
      return (
        <svg
          viewBox="0 0 24 16"
          className="h-3 w-4 shrink-0 rounded-xs ring-1 ring-black/10"
          aria-hidden="true"
        >
          <rect width="24" height="8" fill="#FCD116" />
          <rect y="8" width="24" height="4" fill="#003893" />
          <rect y="12" width="24" height="4" fill="#CE1126" />
        </svg>
      )
  }
}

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
      className={cn("scroll-mt-16 space-y-6 lg:space-y-8", className)}
    >
      <div className="mx-auto max-w-3xl space-y-2 text-center">
        <Badge
          variant="outline"
          className="gap-1.5 border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300"
        >
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
          <span>{t("badge")}</span>
        </Badge>
        <h2
          id="financial-heading"
          className="text-2xl font-bold tracking-tight text-foreground sm:text-4xl lg:text-5xl"
        >
          {t("sectionTitle")}
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground sm:text-base lg:text-lg">
          {t("sectionSubtitle")}
        </p>
      </div>

      {/* 4 Financial Pillars */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
        {FINANCIAL_PILLARS.map((item) => (
          <Card
            key={item.key}
            className={cn(
              "shadow-2xs transition-all hover:shadow-xs",
              item.accentClass
            )}
          >
            <CardContent className="flex h-full flex-col justify-between p-5">
              <div className="space-y-3">
                <img
                  src={item.iconSrc}
                  alt=""
                  width={40}
                  height={40}
                  aria-hidden="true"
                  className="h-10 w-10 shrink-0"
                />
                <h3 className="text-base font-bold text-foreground">
                  {t(`${item.key}.title`)}
                </h3>
                <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                  {t(`${item.key}.description`)}
                </p>
              </div>
              <div
                className={cn(
                  "mt-4 flex items-center gap-1 font-mono text-[11px] font-semibold tracking-wider uppercase",
                  item.tagColorClass
                )}
              >
                <span>{t(`${item.key}.tag`)}</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Decoupled Settlement Flow */}
      <Card className="bg-muted/35 shadow-2xs">
        <CardContent className="p-5 sm:p-6">
          <div className="mb-4 flex flex-col justify-between gap-3 border-b border-border/60 pb-3 sm:flex-row sm:items-center">
            <div>
              <h3 className="text-sm font-bold text-foreground sm:text-base">
                {t("flow.title")}
              </h3>
              <p className="text-xs text-muted-foreground">
                {t("flow.subtitle")}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {CURRENCY_BADGES.map((curr) => (
                <span
                  key={curr.code}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg bg-background px-2.5 py-1 font-mono text-[11px] font-semibold ring-1",
                    curr.kind === "crypto"
                      ? "text-teal-700 ring-teal-500/30 dark:text-teal-300"
                      : "text-muted-foreground ring-border"
                  )}
                >
                  <CurrencyIcon code={curr.code} />
                  <span>{curr.code}</span>
                </span>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {flowSteps.map((s) => (
              <Card key={s.step} className={cn("shadow-none", s.accent)}>
                <CardContent className="space-y-1.5 p-4">
                  <span
                    className={cn("font-mono text-xs font-extrabold", s.stepColor)}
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
