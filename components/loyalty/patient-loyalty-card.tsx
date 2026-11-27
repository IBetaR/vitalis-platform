"use client"

/**
 * @file patient-loyalty-card.tsx
 * @description Mobile-first Patient Care Tier, Engagement Progress & Vouchers
 * card shown inside the Patient Portal Feedback & Benefits tab.
 */

import { useState } from "react"
import { useLocale, useTranslations } from "next-intl"
import {
  Award,
  Check,
  Copy,
  Gift,
  Sparkles,
  TicketPercent,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { VitalisIcon } from "@/components/ui/vitalis-icon"
import { resolveLoyaltyTier } from "@/lib/loyalty/engine"
import type {
  PatientLoyaltySnapshot,
  PatientLoyaltyTier,
} from "@/lib/loyalty/types"
import { cn } from "@/lib/utils"

function tierBadgeClass(tier: PatientLoyaltyTier): string {
  switch (tier) {
    case "PRIORITY_CARE":
      return "border-violet-500/40 bg-violet-500/15 text-violet-800 dark:text-violet-300"
    case "GOLD":
      return "border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300"
    case "SILVER":
      return "border-sky-500/40 bg-sky-500/15 text-sky-800 dark:text-sky-300"
    default:
      return "border-teal-500/35 bg-teal-500/10 text-teal-800 dark:text-teal-300"
  }
}

export function PatientLoyaltyCard({
  loyalty,
}: {
  loyalty: PatientLoyaltySnapshot | null
}) {
  const t = useTranslations("Loyalty")
  const locale = useLocale()
  const [copiedCode, setCopiedCode] = useState<string | null>(null)

  const totalPoints = loyalty?.profile.total_points ?? 0
  const questionnairesCount =
    loyalty?.profile.completed_questionnaires_count ?? 0
  const progress = resolveLoyaltyTier(totalPoints)
  const availableRewards = (loyalty?.rewards ?? []).filter(
    (r) => r.status === "AVAILABLE"
  )

  const dateFormatter = new Intl.DateTimeFormat(
    locale === "es" ? "es-AR" : "en-US",
    { dateStyle: "medium" }
  )

  const handleCopy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code)
      setCopiedCode(code)
      setTimeout(() => setCopiedCode(null), 2000)
    } catch {
      // ignore clipboard restrictions
    }
  }

  return (
    <Card className="border-t-2 border-t-amber-500/70 bg-linear-to-br from-amber-500/5 via-card to-card shadow-2xs">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <VitalisIcon name="benefits" size="md" />
            <div>
              <CardTitle className="text-sm font-semibold sm:text-base">
                {t("title")}
              </CardTitle>
              <CardDescription className="text-xs">
                {t("subtitle")}
              </CardDescription>
            </div>
          </div>

          <Badge
            variant="outline"
            className={cn(
              "gap-1 px-2.5 py-1 text-xs font-semibold",
              tierBadgeClass(progress.tier)
            )}
          >
            <Award className="size-3.5" aria-hidden />
            <span>{t(`tiers.${progress.tier}`)}</span>
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Points & Tier Progress */}
        <div className="space-y-2 rounded-xl border border-border/70 bg-muted/20 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-foreground tabular-nums">
              {t("pointsLabel", { points: totalPoints })}
            </span>
            <span className="text-muted-foreground tabular-nums">
              {progress.nextTier
                ? t("pointsToNext", {
                    points: progress.pointsToNextTier,
                    nextTier: t(`tiers.${progress.nextTier}`),
                  })
                : t("maxTierReached")}
            </span>
          </div>

          <div
            role="progressbar"
            aria-valuenow={progress.progressPct}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2 w-full overflow-hidden rounded-full bg-muted"
          >
            <div
              className="h-full rounded-full bg-linear-to-r from-teal-600 to-amber-500 transition-all"
              style={{ width: `${progress.progressPct}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px] text-muted-foreground">
            <span>
              {t("completedQuestionnaires", { count: questionnairesCount })}
            </span>
            <span className="inline-flex items-center gap-1 font-medium text-teal-700 dark:text-teal-300">
              <Sparkles className="size-3" aria-hidden />
              <span>{t(`perks.${progress.tier}`)}</span>
            </span>
          </div>
        </div>

        {/* Active Vouchers & Special Offers */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <TicketPercent
              className="size-4 text-amber-600 dark:text-amber-400"
              aria-hidden
            />
            <span>
              {t("vouchersHeading", { count: availableRewards.length })}
            </span>
          </div>

          {availableRewards.length === 0 ? (
            <div className="flex items-center gap-2 rounded-xl border border-dashed border-border/80 bg-muted/15 px-3 py-2.5 text-xs text-muted-foreground">
              <Gift className="size-4 shrink-0 text-amber-600/80" aria-hidden />
              <span>{t("emptyVouchersHint")}</span>
            </div>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {availableRewards.map((grant) => (
                <div
                  key={grant.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/6 px-3 py-2.5"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <Badge
                        variant="outline"
                        className="border-amber-500/40 bg-background font-mono text-[11px] font-bold text-amber-800 dark:text-amber-300"
                      >
                        {grant.discount_mode === "PERCENTAGE"
                          ? `${grant.discount_value}% OFF`
                          : `${grant.discount_value.toFixed(2)} OFF`}
                      </Badge>
                      <span className="truncate font-mono text-xs font-semibold text-foreground">
                        {grant.voucher_code}
                      </span>
                    </div>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {grant.expires_at
                        ? t("validUntil", {
                            date: dateFormatter.format(
                              new Date(grant.expires_at)
                            ),
                          })
                        : grant.title}
                    </p>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => handleCopy(grant.voucher_code)}
                    className="shrink-0 gap-1"
                  >
                    {copiedCode === grant.voucher_code ? (
                      <>
                        <Check className="size-3 text-emerald-600" aria-hidden />
                        <span>{t("copied")}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="size-3" aria-hidden />
                        <span>{t("copyCode")}</span>
                      </>
                    )}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>

        <p className="text-[11px] leading-relaxed text-muted-foreground">
          {t("ethicsNote")}
        </p>
      </CardContent>
    </Card>
  )
}
