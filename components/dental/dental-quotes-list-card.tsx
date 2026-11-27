"use client"

/**
 * @file dental-quotes-list-card.tsx
 * @description Dedicated shadcn/ui card listing recorded dental treatment quotes,
 * partner coverage, applied discounts/vouchers/donations, approval actions,
 * session-budget linking, and per-item settlement inside a bounded scroll container.
 */

import React from "react"
import { useTranslations } from "next-intl"
import { ArrowRightCircle, CheckCircle2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import type {
  DentalBillingPartnerOption,
  DentalTreatmentQuote,
} from "@/lib/types/dental"

export interface DentalQuotesListCardProps {
  quotes: DentalTreatmentQuote[]
  partnerMap: Map<string, DentalBillingPartnerOption>
  activeSessionQuoteId?: string | null
  isPending: boolean
  onApplyQuoteToSession?: (quote: DentalTreatmentQuote) => void
  onApproveQuote: (quoteId: string) => void
  onSettleItem: (itemId: string) => void
}

function getQuoteStatusClass(status: string) {
  switch (status) {
    case "APPROVED":
      return "border-emerald-500/35 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
    case "PROPOSED":
      return "border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300"
    case "CANCELLED":
      return "border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300"
    default:
      return "border-border bg-muted text-muted-foreground"
  }
}

export function DentalQuotesListCard({
  quotes,
  partnerMap,
  activeSessionQuoteId = null,
  isPending,
  onApplyQuoteToSession,
  onApproveQuote,
  onSettleItem,
}: DentalQuotesListCardProps) {
  const t = useTranslations("DentalSuite")

  return (
    <Card className="flex min-w-0 flex-col border-t-2 border-t-teal-500/70 bg-card shadow-2xs">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
        <CardTitle className="flex items-center gap-2.5 text-sm font-semibold text-foreground">
          <img
            src="/icons/module-ledger.svg"
            alt=""
            width={28}
            height={28}
            aria-hidden="true"
            className="h-7 w-7 shrink-0"
          />
          <span>{t("recordedQuotesTitle", { count: quotes.length })}</span>
        </CardTitle>
      </CardHeader>

      <CardContent className="min-w-0 flex-1 space-y-3 xl:max-h-168 xl:overflow-y-auto">
        {quotes.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border/70 py-10 text-center text-xs text-muted-foreground">
            {t("noQuotesRecordedYet")}
          </p>
        ) : (
          quotes.map((q) => {
            const linkedPartner = q.partner_id
              ? partnerMap.get(q.partner_id)
              : null
            const isSelectedForSession = activeSessionQuoteId === q.id
            const adjustments = Array.isArray(q.adjustments)
              ? q.adjustments
              : []

            return (
              <div
                key={q.id}
                className={`min-w-0 space-y-2 rounded-xl border p-3 text-xs ${
                  isSelectedForSession
                    ? "border-teal-500/50 bg-teal-500/5"
                    : "border-border/70 bg-muted/30"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <span className="font-mono font-semibold text-foreground">
                      {q.quote_number}
                    </span>
                    <Badge
                      variant="outline"
                      className={`text-[10px] font-semibold ${getQuoteStatusClass(q.status)}`}
                    >
                      {q.status}
                    </Badge>
                    {linkedPartner && (
                      <Badge
                        variant="secondary"
                        className="max-w-44 truncate text-[10px] font-medium"
                      >
                        {linkedPartner.name}
                      </Badge>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {onApplyQuoteToSession && q.status !== "CANCELLED" && (
                      <Button
                        type="button"
                        size="sm"
                        variant={isSelectedForSession ? "default" : "outline"}
                        onClick={() => onApplyQuoteToSession(q)}
                        className="h-7 gap-1 text-[11px]"
                      >
                        <ArrowRightCircle className="h-3 w-3" aria-hidden />
                        <span>
                          {isSelectedForSession
                            ? t("activeSessionBudgetBadge")
                            : t("useAsSessionBudgetButton")}
                        </span>
                      </Button>
                    )}

                    {q.status === "PROPOSED" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isPending}
                        onClick={() => onApproveQuote(q.id)}
                        className="h-7 gap-1 border-emerald-500/40 text-[11px] text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-300"
                      >
                        <CheckCircle2 className="h-3 w-3" aria-hidden />
                        <span>{t("approveQuoteButton")}</span>
                      </Button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground tabular-nums">
                  <span>
                    {t("grossTotalLabel")}:{" "}
                    <strong className="text-foreground">
                      {Number(q.gross_amount).toFixed(2)} {q.currency}
                    </strong>
                  </span>
                  <span>
                    {t("partnerCoverageLabel")}:{" "}
                    <strong className="text-foreground">
                      {Number(q.partner_coverage_amount).toFixed(2)}{" "}
                      {q.currency}
                    </strong>
                  </span>
                  <span>
                    {t("patientCopayLabel")}:{" "}
                    <strong className="text-emerald-700 dark:text-emerald-300">
                      {Number(q.patient_copay_amount).toFixed(2)} {q.currency}
                    </strong>
                  </span>
                </div>

                {adjustments.length > 0 && (
                  <div className="space-y-0.5 rounded-lg border border-violet-500/20 bg-violet-500/5 px-2.5 py-1.5 text-[11px]">
                    {adjustments.map((adj, idx) => (
                      <div
                        key={`${q.id}-adj-${idx}`}
                        className="flex items-center justify-between gap-2 text-violet-700 tabular-nums dark:text-violet-300"
                      >
                        <span className="truncate">
                          {adj.label}
                          {adj.code ? ` (${adj.code})` : ""}
                        </span>
                        <span className="shrink-0 font-semibold text-emerald-700 dark:text-emerald-400">
                          -{Number(adj.amount_deducted ?? 0).toFixed(2)}{" "}
                          {q.currency}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-1.5 border-t border-border/60 pt-2">
                  {q.items.map((item) => {
                    const lineTotal =
                      item.line_total ??
                      Number(item.unit_price) * Number(item.quantity)
                    return (
                      <div
                        key={item.id ?? item.procedure_code}
                        className="flex min-w-0 items-center justify-between gap-2 text-[11px]"
                      >
                        <span className="min-w-0 truncate">
                          <strong className="font-mono">
                            {item.procedure_code}
                          </strong>{" "}
                          - {item.description} × {item.quantity} (
                          {Number(lineTotal).toFixed(2)} {q.currency})
                        </span>
                        {item.id && item.status !== "INVOICED" ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isPending}
                            onClick={() => onSettleItem(item.id!)}
                            className="h-6 shrink-0 px-2 text-[10px]"
                          >
                            {t("settleItemButton")}
                          </Button>
                        ) : (
                          <Badge
                            variant="outline"
                            className="shrink-0 border-emerald-500/30 bg-emerald-500/10 text-[10px] text-emerald-700 dark:text-emerald-300"
                          >
                            {item.status ?? "INVOICED"}
                          </Badge>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })
        )}
      </CardContent>
    </Card>
  )
}
