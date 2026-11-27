/**
 * @file notification-ui-helpers.ts
 * @description Shared UI icon, severity badge, bubble variant, chronological
 * checkpoint grouping, and safe i18n interpolation helpers for Vitalis Platform
 * notification components.
 */

import type { VitalisIconName } from "@/components/ui/vitalis-icon"
import type {
  NotificationCategory,
  NotificationItem,
  NotificationSeverity,
  SafeNotificationParams,
} from "@/lib/notifications/types"

export const NOTIFICATION_CATEGORY_ICON: Record<
  NotificationCategory,
  VitalisIconName
> = {
  APPOINTMENT: "appointments",
  CONSENT: "consents",
  QUOTE: "benefits",
  PAYMENT: "ledger",
  INVENTORY: "inventory",
  VALIDATION: "credentials",
  ISSUE: "governance",
  MESSAGE: "portal",
}

export const NOTIFICATION_SEVERITY_BADGE_CLASS: Record<
  NotificationSeverity,
  string
> = {
  INFO: "border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  ACTION_REQUIRED:
    "border-violet-500/40 bg-violet-500/15 text-violet-800 dark:text-violet-300",
  WARNING:
    "border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300",
  CRITICAL:
    "border-rose-500/40 bg-rose-500/15 text-rose-800 dark:text-rose-300",
}

export type NotificationBubbleVariant =
  | "destructive"
  | "tinted"
  | "outline"
  | "muted"

/**
 * Maps a notification's severity and read state to a semantic shadcn `Bubble`
 * surface variant.
 */
export function resolveNotificationBubbleVariant(
  item: Pick<NotificationItem, "severity" | "read_at">
): NotificationBubbleVariant {
  if (item.severity === "CRITICAL") return "destructive"
  if (!item.read_at && item.severity === "ACTION_REQUIRED") return "tinted"
  if (!item.read_at) return "outline"
  return "muted"
}

export interface NotificationDayGroup {
  key: string
  label: string
  items: NotificationItem[]
}

function toLocalDayKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, "0")
  const d = String(date.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

/**
 * Groups notifications chronologically into day buckets for shadcn Checkpoint
 * separator markers (`Today`, `Yesterday`, or localized date).
 */
export function groupNotificationsByDay(
  items: NotificationItem[],
  locale: string,
  labels: { today: string; yesterday: string },
  now: Date = new Date()
): NotificationDayGroup[] {
  const todayKey = toLocalDayKey(now)
  const yesterdayDate = new Date(now)
  yesterdayDate.setDate(yesterdayDate.getDate() - 1)
  const yesterdayKey = toLocalDayKey(yesterdayDate)

  const dateFormatter = new Intl.DateTimeFormat(
    locale === "es" ? "es-AR" : "en-US",
    {
      month: "short",
      day: "numeric",
      year: "numeric",
    }
  )

  const buckets = new Map<string, NotificationDayGroup>()

  for (const item of items) {
    const parsedMs = Date.parse(item.created_at)
    const date = Number.isNaN(parsedMs) ? now : new Date(parsedMs)
    const key = toLocalDayKey(date)

    let bucket = buckets.get(key)
    if (!bucket) {
      const label =
        key === todayKey
          ? labels.today
          : key === yesterdayKey
            ? labels.yesterday
            : dateFormatter.format(date)
      bucket = { key, label, items: [] }
      buckets.set(key, bucket)
    }
    bucket.items.push(item)
  }

  return Array.from(buckets.values())
}

type NotificationTranslator = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (key: any, values?: any): string
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  has?: (key: any) => boolean
}

export function resolveNotificationText(
  t: NotificationTranslator,
  key: string,
  params?: SafeNotificationParams | null,
  fallback?: string
): string {
  try {
    if (typeof t.has === "function" && !t.has(key)) {
      return fallback ?? key
    }
    const cleanValues: Record<string, string | number> = {}
    if (params && typeof params === "object") {
      for (const [k, v] of Object.entries(params)) {
        if (typeof v === "string" || typeof v === "number") {
          cleanValues[k] = v
        } else if (typeof v === "boolean") {
          cleanValues[k] = v ? "true" : "false"
        }
      }
    }
    return t(key, cleanValues)
  } catch {
    return fallback ?? key
  }
}
