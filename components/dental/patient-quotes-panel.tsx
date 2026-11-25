"use client"

/**
 * @file patient-quotes-panel.tsx
 * @description Patient Portal view for reviewing proposed/approved dental treatment
 * budgets, partner/insurance coverage splits, and approving or declining proposed quotes.
 */

import React, { useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { useLocale, useTranslations } from "next-intl"
import { CheckCircle2, ReceiptText, XCircle } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { updateDentalQuoteStatusAction } from "@/app/actions/dental-quotes"
import type { DentalTreatmentQuote } from "@/lib/types/dental"

interface PatientQuotesPanelProps {
  quotes: DentalTreatmentQuote[]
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
        msg: status === "APPROVED" ? t("approvedSuccess") : t("declinedSuccess"),
      })
      router.refresh()
    })
  }

  return (
    <section
      id="portal-quotes"
      className="scroll-mt-20 space-y-3 rounded-xl border border-border bg-card p-5 shadow-2xs"
    >
      <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <ReceiptText className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
        <h2>{t("title", { count: quotes.length })}</h2>
      </div>

      {feedback && (
        <p
          className={`rounded-md border px-3 py-2 text-xs font-medium ${
            feedback.type === "ok"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "border-destructive/30 bg-destructive/10 text-destructive"
          }`}
        >
          {feedback.msg}
        </p>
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

            return (
              <div
                key={q.id}
                className={`space-y-2.5 rounded-lg border p-3.5 text-xs ${
                  isProposed
                    ? "border-amber-500/40 bg-amber-500/5"
                    : "border-border/70 bg-muted/30"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-foreground">
                      {q.quote_number}
                    </span>
                    <Badge variant="outline" className="text-[10px]">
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
                        className="h-7 gap-1 text-[11px]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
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
                        <XCircle className="h-3.5 w-3.5" />
                        <span>{t("declineButton")}</span>
                      </Button>
                    </div>
                  )}
                </div>

                {q.items.length > 0 && (
                  <ul className="space-y-1 border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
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
                )}

                <div className="flex flex-wrap justify-between gap-2 border-t border-border/60 pt-2 text-[11px] tabular-nums">
                  <span>
                    {t("grossLabel")}:{" "}
                    <strong className="text-foreground">
                      {q.gross_amount.toFixed(2)} {q.currency}
                    </strong>
                  </span>
                  <span>
                    {t("partnerCoverageLabel")}:{" "}
                    <strong className="text-foreground">
                      {q.partner_coverage_amount.toFixed(2)} {q.currency}
                    </strong>
                  </span>
                  <span>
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
    </section>
  )
}
