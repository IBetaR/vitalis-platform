/**
 * @file policy.ts
 * @description Pure, unit-testable routing, quiet-hours, and exponential-backoff
 * policy functions for Vitalis Platform's notification engine.
 */

import type {
  ExternalDeliveryChannel,
  NotificationCategory,
  NotificationEventType,
  NotificationPreferences,
  NotificationSeverity,
  QuietHoursConfig,
} from "@/lib/notifications/types"
import { NOTIFICATION_EVENT_CATALOG } from "@/lib/notifications/catalog"

const BACKOFF_SCHEDULE_MS = [
  60_000, // 1 min
  300_000, // 5 min
  900_000, // 15 min
  3_600_000, // 1 hour
  14_400_000, // 4 hours
] as const

function parseHhMmToMinutes(hhmm: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim())
  if (!match) return null
  return Number(match[1]) * 60 + Number(match[2])
}

/**
 * Evaluates whether a given timestamp falls inside the user's configured quiet hours.
 * Supports overnight ranges (e.g., 22:00 -> 07:00) as well as same-day ranges.
 */
export function isWithinQuietHours(
  quietHours: QuietHoursConfig | null | undefined,
  now: Date = new Date()
): boolean {
  if (!quietHours || !quietHours.enabled) return false
  const startMin = parseHhMmToMinutes(quietHours.start)
  const endMin = parseHhMmToMinutes(quietHours.end)
  if (startMin === null || endMin === null || startMin === endMin) return false

  let currentMin: number
  try {
    const formatter = new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: quietHours.timezone || "UTC",
    })
    const parts = formatter.formatToParts(now)
    const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0")
    const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0")
    currentMin = (hour % 24) * 60 + minute
  } catch {
    currentMin = now.getUTCHours() * 60 + now.getUTCMinutes()
  }

  if (startMin < endMin) {
    return currentMin >= startMin && currentMin < endMin
  }
  // Overnight quiet window (e.g., 22:00 -> 07:00)
  return currentMin >= startMin || currentMin < endMin
}

/**
 * Resolves which external delivery channels should be enqueued in the outbox
 * given event eligibility, active system adapters, and recipient preferences.
 */
export function resolveTargetExternalChannels(params: {
  eventType: NotificationEventType
  severity?: NotificationSeverity
  enabledSystemChannels: ExternalDeliveryChannel[]
  preferences?: Partial<NotificationPreferences> | null
}): ExternalDeliveryChannel[] {
  const def = NOTIFICATION_EVENT_CATALOG[params.eventType]
  const severity = params.severity ?? def.defaultSeverity
  const prefs = params.preferences

  const isCritical = severity === "CRITICAL"
  const isMutedCategory = Boolean(
    prefs?.muted_categories?.includes(def.category as NotificationCategory)
  )

  if (!isCritical && !def.bypassMute && isMutedCategory) {
    return []
  }

  const enabledSet = new Set<ExternalDeliveryChannel>(
    params.enabledSystemChannels
  )

  return def.eligibleExternalChannels.filter((channel) => {
    if (!enabledSet.has(channel)) return false
    if (isCritical) return true
    if (!prefs) {
      // Default conservative opt-in: Email enabled, Push/WhatsApp require explicit opt-in
      return channel === "EMAIL" || channel === "GOOGLE_CALENDAR"
    }
    switch (channel) {
      case "EMAIL":
        return (
          prefs.email_enabled !== false &&
          prefs.email_digest_frequency !== "OFF"
        )
      case "WEB_PUSH":
        return Boolean(prefs.web_push_enabled)
      case "WHATSAPP":
        return Boolean(
          prefs.whatsapp_enabled &&
            prefs.whatsapp_opt_in_at &&
            prefs.whatsapp_phone_e164
        )
      case "GOOGLE_CALENDAR":
        return true
      default:
        return false
    }
  })
}

/**
 * Computes exponential backoff delay (ms) with bounded jitter for outbox retries.
 */
export function computeOutboxBackoffMs(
  attempt: number,
  jitterSeed = Math.random()
): number {
  const clampedIndex = Math.max(
    0,
    Math.min(attempt - 1, BACKOFF_SCHEDULE_MS.length - 1)
  )
  const baseMs = BACKOFF_SCHEDULE_MS[clampedIndex]
  const jitterMs = Math.round(Math.max(0, Math.min(1, jitterSeed)) * 30_000)
  return baseMs + jitterMs
}
