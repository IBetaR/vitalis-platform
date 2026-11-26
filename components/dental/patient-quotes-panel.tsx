"use client"

/**
 * @file patient-quotes-panel.tsx
 * @description Patient Portal view for reviewing proposed/approved dental treatment
 * budgets, partner/insurance coverage splits, discounts/vouchers/donations,
 * and approving or declining proposed quotes using shadcn/ui components.
 */

import React, { useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { useLocale, useTranslations } from "next-intl"
import { CheckCircle2, ReceiptText, XCircle } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { updateDentalQuoteStatusAction } from "@/app/actions/dental-quotes"
import type { DentalTreatmentQuote } from "@/lib/types/dental"

interface PatientQuotesPanelProps {
  quotes: DentalTreatmentQuote[]
}

function getQuoteStatusBadgeClass(status: string) {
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

export function PatientQuotesPanel({
  quotes: initialQuotes,
}: PatientQuotesPanelProps) {
  const t = useTranslations("PatientPortal.quotes")
  const locale = useLocale()
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [quotes, setQuotes] = useState<DentalTreatmentQuote[]>(initialQuotes)
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err"
    msg: string
  } | null>(null)

  const dateFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale === "es" ? "es-AR" : "en-US", {
        dateStyle: "medium",
      }),
    [locale]
  )

  const handleQuoteDecision = (
    quoteId: string,
    status: "APPROVED" | "CANCELLED"
  ) => {
    setFeedback(null)
    startTransition(async () => {
      const res = await updateDentalQuoteStatusAction({ quoteId, status })
      if (!res.success) {
        setFeedback({ type: "err", msg: res.error ?? t("actionError") })
        return
      }
      setQuotes((prev) =>
        prev.map((q) => (q.id === quoteId ? { ...q, status } : q))
      )
      setFeedback({
        type: "ok",
        msg:
          status === "APPROVED" ? t("approvedSuccess") : t("declinedSuccess"),
      })
      router.refresh()
    })
  }

  return (
    <Card
      id="portal-quotes"
      className="scroll-mt-20 border-t-2 border-t-emerald-500/70 shadow-2xs"
    >
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
            <ReceiptText className="h-4 w-4" aria-hidden />
          </span>
          <span>{t("title", { count: quotes.length })}</span>
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-3">
        {feedback && (
          <Alert
            className={
              feedback.type === "ok"
                ? "border-emerald-500/30 bg-emerald-500/10 py-2.5 text-emerald-700 dark:text-emerald-300"
                : "border-destructive/30 bg-destructive/10 py-2.5 text-destructive"
            }
          >
            <AlertDescription className="text-xs font-medium">
              {feedback.msg}
            </AlertDescription>
          </Alert>
        )}

        {quotes.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted-foreground">
            {t("empty")}
          </p>
        ) : (
          <div className="space-y-3">
            {quotes.map((q) => {
              const isProposed = q.status === "PROPOSED"
              const formattedDate =
                q.created_at && !Number.isNaN(Date.parse(q.created_at))
                  ? dateFormatter.format(new Date(q.created_at))
                  : ""
              const adjustments = Array.isArray(q.adjustments)
                ? q.adjustments
                : []

              return (
                <div
                  key={q.id}
                  className={`space-y-2.5 rounded-xl border p-4 text-xs transition-colors ${
                    isProposed
                      ? "border-amber-500/40 bg-amber-500/[0.05]"
                      : "border-border/70 bg-muted/25"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold text-foreground">
                        {q.quote_number}
                      </span>
                      <Badge
                        variant="outline"
                        className={`text-[10px] font-semibold ${getQuoteStatusBadgeClass(q.status)}`}
                      >
                        {q.status}
                      </Badge>
                      {formattedDate && (
                        <span className="text-[11px] text-muted-foreground">
                          {formattedDate}
                        </span>
                      )}
                    </div>

                    {isProposed && (
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          disabled={isPending}
                          onClick={() => handleQuoteDecision(q.id, "APPROVED")}
                          className="h-7 gap-1 bg-emerald-600 text-[11px] font-semibold text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                          <span>{t("approveButton")}</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isPending}
                          onClick={() => handleQuoteDecision(q.id, "CANCELLED")}
                          className="h-7 gap-1 border-destructive/40 text-[11px] text-destructive hover:bg-destructive/10"
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden />
                          <span>{t("declineButton")}</span>
                        </Button>
                      </div>
                    )}
                  </div>

                  {q.items.length > 0 && (
                    <>
                      <Separator className="bg-border/60" />
                      <ul className="space-y-1 text-[11px] text-muted-foreground">
                        {q.items.map((item, idx) => {
                          const lineTotal =
                            item.line_total ??
                            Number(item.unit_price) * Number(item.quantity)
                          return (
                            <li
                              key={item.id ?? idx}
                              className="flex items-center justify-between gap-2"
                            >
                              <span>
                                <strong className="font-mono text-foreground">
                                  {item.procedure_code}
                                </strong>{" "}
                                · {item.description} × {item.quantity}
                              </span>
                              <span className="font-medium text-foreground tabular-nums">
                                {Number(lineTotal).toFixed(2)} {q.currency}
                              </span>
                            </li>
                          )
                        })}
                      </ul>
                    </>
                  )}

                  {adjustments.length > 0 && (
                    <div className="space-y-1 rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-2.5 py-1.5 text-[11px]">
                      <p className="font-medium text-emerald-700 dark:text-emerald-400">
                        {t("adjustmentsLabel")}
                      </p>
                      {adjustments.map((adj, idx) => (
                        <div
                          key={`${q.id}-adj-${idx}`}
                          className="flex justify-between gap-2 text-emerald-700 tabular-nums dark:text-emerald-300"
                        >
                          <span className="truncate">
                            {adj.label}
                            {adj.code ? ` (${adj.code})` : ""}
                          </span>
                          <span className="font-semibold">
                            -{Number(adj.amount_deducted ?? 0).toFixed(2)}{" "}
                            {q.currency}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <Separator className="bg-border/60" />
                  <div className="flex flex-wrap justify-between gap-2 text-[11px] tabular-nums">
                    <span className="text-muted-foreground">
                      {t("grossLabel")}:{" "}
                      <strong className="text-foreground">
                        {q.gross_amount.toFixed(2)} {q.currency}
                      </strong>
                    </span>
                    <span className="text-muted-foreground">
                      {t("partnerCoverageLabel")}:{" "}
                      <strong className="text-foreground">
                        {q.partner_coverage_amount.toFixed(2)} {q.currency}
                      </strong>
                    </span>
                    <span className="text-muted-foreground">
                      {t("copayLabel")}:{" "}
                      <strong className="text-emerald-700 dark:text-emerald-300">
                        {q.patient_copay_amount.toFixed(2)} {q.currency}
                      </strong>
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
