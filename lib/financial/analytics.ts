/**
 * @file analytics.ts
 * @description Period window resolution and client/server aggregation helpers for
 * profile financial analytics, earnings vs. pending summaries, payment method
 * breakdowns, and audit transaction filtering.
 */

import type { CurrencyCode } from "@/lib/types/clinical"
import type { PaymentMethodType } from "@/lib/types/financial"
import type {
  AnalyticsPeriodPreset,
  CurrencyPeriodSummary,
  MethodBreakdownItem,
  PeriodAnalyticsResult,
  ProfileTransactionItem,
} from "@/lib/types/financial-analytics"

/**
 * Computes the start and end `Date` boundaries for a given analytics period preset
 * (`day`, `week`, `month`, or `custom`).
 */
export function getPeriodRange(
  preset: AnalyticsPeriodPreset,
  customStart?: string,
  customEnd?: string,
  now: Date = new Date()
): { start: Date; end: Date } {
  const end = new Date(now)
  end.setHours(23, 59, 59, 999)

  const start = new Date(now)
  start.setHours(0, 0, 0, 0)

  if (preset === "day") {
    return { start, end }
  }

  if (preset === "week") {
    // Rolling 7-day window ending today
    start.setDate(start.getDate() - 6)
    return { start, end }
  }

  if (preset === "month") {
    // Current calendar month from day 1
    start.setDate(1)
    return { start, end }
  }

  // Custom period
  const parsedStart = customStart ? new Date(`${customStart}T00:00:00`) : start
  const parsedEnd = customEnd ? new Date(`${customEnd}T23:59:59.999`) : end

  return {
    start: Number.isNaN(parsedStart.getTime()) ? start : parsedStart,
    end: Number.isNaN(parsedEnd.getTime()) ? end : parsedEnd,
  }
}

/**
 * Filters transactions by period, payment status, payment method, and search query,
 * then aggregates settled earnings, pending amounts, and method breakdowns by currency.
 */
export function computeProfileFinancialAnalytics(
  transactions: ProfileTransactionItem[],
  options: {
    preset: AnalyticsPeriodPreset
    customStart?: string
    customEnd?: string
    paymentStatusFilter?: "ALL" | "PAID" | "PENDING"
    paymentMethodFilter?: "ALL" | PaymentMethodType
    searchQuery?: string
  }
): PeriodAnalyticsResult {
  const { start, end } = getPeriodRange(
    options.preset,
    options.customStart,
    options.customEnd
  )

  const normalizedSearch = (options.searchQuery || "").trim().toLowerCase()

  const filteredTransactions = transactions.filter((tx) => {
    const effectiveDate = new Date(tx.paid_at || tx.created_at)
    if (effectiveDate < start || effectiveDate > end) {
      return false
    }

    if (
      options.paymentStatusFilter &&
      options.paymentStatusFilter !== "ALL" &&
      tx.payment_status !== options.paymentStatusFilter
    ) {
      return false
    }

    if (
      options.paymentMethodFilter &&
      options.paymentMethodFilter !== "ALL" &&
      tx.payment_method !== options.paymentMethodFilter
    ) {
      return false
    }

    if (normalizedSearch) {
      const hay = [
        tx.id,
        tx.reference_id,
        tx.practitioner_name ?? "",
        tx.partner_name ?? "",
        tx.reference_label ?? "",
        tx.payment_reference ?? "",
        tx.external_gateway_id ?? "",
        tx.invoice_id ?? "",
        tx.service_type,
        tx.currency,
      ]
        .join(" ")
        .toLowerCase()

      if (!hay.includes(normalizedSearch)) {
        return false
      }
    }

    return true
  })

  const currencyMap = new Map<CurrencyCode, CurrencyPeriodSummary>()
  const methodMap = new Map<string, MethodBreakdownItem>()

  for (const tx of filteredTransactions) {
    const amount = Number(tx.amount) || 0
    const isSettled = tx.status === "CONFIRMED" && tx.payment_status === "PAID"
    const isPending =
      tx.status !== "CANCELLED" &&
      tx.status !== "REFUNDED" &&
      tx.payment_status === "PENDING"

    const currEntry = currencyMap.get(tx.currency) ?? {
      currency: tx.currency,
      settledEarnings: 0,
      pendingAmount: 0,
      txCount: 0,
      paidCount: 0,
    }

    currEntry.txCount += 1
    if (isSettled) {
      currEntry.settledEarnings += amount
      currEntry.paidCount += 1
    } else if (isPending) {
      currEntry.pendingAmount += amount
    }
    currencyMap.set(tx.currency, currEntry)

    const methodKey = tx.payment_method ?? "UNSPECIFIED"
    const methodEntry = methodMap.get(methodKey) ?? {
      paymentMethod: methodKey as PaymentMethodType | "UNSPECIFIED",
      count: 0,
      totalsByCurrency: {},
    }

    methodEntry.count += 1
    if (isSettled || isPending) {
      methodEntry.totalsByCurrency[tx.currency] =
        (methodEntry.totalsByCurrency[tx.currency] ?? 0) + amount
    }
    methodMap.set(methodKey, methodEntry)
  }

  return {
    preset: options.preset,
    startDate: start.toISOString(),
    endDate: end.toISOString(),
    byCurrency: Array.from(currencyMap.values()),
    byMethod: Array.from(methodMap.values()),
    filteredTransactions,
  }
}
