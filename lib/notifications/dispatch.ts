/**
 * @file dispatch.ts
 * @description Centralized, PHI-safe, non-blocking notification dispatcher.
 * Called by server actions after domain writes commit. Enforces:
 * 1. Mechanical Zero-PHI allowlist validation (`sanitizeNotificationParams`)
 * 2. Relative-only `actionUrl` validation (`sanitizeNextPath`)
 * 3. Deduplication & quiet-hours policy evaluation
 * 4. Atomic DB write via `dispatch_notification_rpc` (in-app + pluggable outbox)
 */

import { randomUUID } from "crypto"
import { sanitizeNextPath } from "@/lib/auth/redirect-utils"
import {
  NOTIFICATION_EVENT_CATALOG,
  sanitizeNotificationParams,
} from "@/lib/notifications/catalog"
import {
  isWithinQuietHours,
  resolveTargetExternalChannels,
} from "@/lib/notifications/policy"
import {
  getEnabledExternalChannels,
  getNotificationAdapter,
} from "@/lib/notifications/adapters/registry"
import type {
  NotificationEventType,
  NotificationPreferences,
  NotificationSeverity,
} from "@/lib/notifications/types"
import type { createClient } from "@/lib/supabase/server"

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>

export interface DispatchDomainEventInput {
  supabase: SupabaseServerClient
  eventType: NotificationEventType
  recipientUserIds: Array<string | null | undefined>
  actorUserId?: string | null
  severity?: NotificationSeverity
  params?: Record<string, unknown>
  actionUrl?: string | null
  referenceTable?: string | null
  referenceId?: string | null
  dedupeKey?: string | null
  groupKey?: string | null
  /** Skip notifying the actor who triggered the event (defaults to `true`). */
  excludeActor?: boolean
}

export interface DispatchDomainEventResult {
  eventId: string
  dispatchedCount: number
}

/**
 * Resolves the linked portal `profiles.id` (`patients.user_id`) for a given `patientId`.
 * Returns `null` safely if the patient has no linked portal account yet.
 */
export async function resolvePatientPortalUserId(
  supabase: SupabaseServerClient,
  patientId: string | null | undefined
): Promise<string | null> {
  if (!patientId) return null
  try {
    const { data } = await supabase
      .from("patients")
      .select("user_id")
      .eq("id", patientId)
      .is("deleted_at", null)
      .maybeSingle()
    return typeof data?.user_id === "string" && data.user_id.length > 0
      ? data.user_id
      : null
  } catch {
    return null
  }
}

/**
 * Emits a PHI-safe domain event into `public.notifications` (and queues external
 * deliveries in `public.notification_deliveries` for any enabled adapters).
 * Never throws to callers so clinical/financial commits remain resilient.
 */
export async function dispatchDomainEvent(
  input: DispatchDomainEventInput
): Promise<DispatchDomainEventResult> {
  const eventId = randomUUID()
  const def = NOTIFICATION_EVENT_CATALOG[input.eventType]
  const severity = input.severity ?? def.defaultSeverity
  const excludeActor = input.excludeActor !== false

  const uniqueRecipients = Array.from(
    new Set(
      input.recipientUserIds.filter((id): id is string => {
        if (typeof id !== "string" || id.trim().length === 0) return false
        if (excludeActor && input.actorUserId && id === input.actorUserId) {
          return false
        }
        return true
      })
    )
  )

  if (uniqueRecipients.length === 0) {
    return { eventId, dispatchedCount: 0 }
  }

  let safeParams: Record<string, string | number | boolean>
  try {
    safeParams = sanitizeNotificationParams(input.eventType, input.params)
  } catch (err) {
    console.error("[notifications] Zero-PHI guard rejected payload:", err)
    return { eventId, dispatchedCount: 0 }
  }

  const safeActionUrl = input.actionUrl
    ? sanitizeNextPath(input.actionUrl, "/dashboard")
    : null

  const enabledSystemChannels = getEnabledExternalChannels()
  let dispatchedCount = 0

  for (const recipientUserId of uniqueRecipients) {
    try {
      let prefs: Partial<NotificationPreferences> | null = null
      if (enabledSystemChannels.length > 0) {
        const { data: prefRow } = await input.supabase
          .from("notification_preferences")
          .select("*")
          .eq("user_id", recipientUserId)
          .maybeSingle()
        prefs = (prefRow as Partial<NotificationPreferences> | null) ?? null
      }

      const targetChannels = resolveTargetExternalChannels({
        eventType: input.eventType,
        severity,
        enabledSystemChannels,
        preferences: prefs,
      })

      const deferForQuietHours =
        severity !== "CRITICAL" &&
        !def.bypassQuietHours &&
        isWithinQuietHours(prefs?.quiet_hours)

      // Defer 1 hour when inside quiet hours (worker re-evaluates on next poll)
      const nextRetryAt = deferForQuietHours
        ? new Date(Date.now() + 60 * 60 * 1000).toISOString()
        : new Date().toISOString()

      const externalDeliveries = targetChannels.map((channel) => {
        const adapter = getNotificationAdapter(channel)
        return {
          channel,
          provider_key: adapter?.providerKey ?? channel.toLowerCase(),
          idempotency_key: `${eventId}:${recipientUserId}:${channel}`,
          next_retry_at: nextRetryAt,
        }
      })

      const { data: notifId, error } = await input.supabase.rpc(
        "dispatch_notification_rpc",
        {
          p_event_id: eventId,
          p_recipient_user_id: recipientUserId,
          p_actor_user_id: input.actorUserId ?? null,
          p_event_type: input.eventType,
          p_category: def.category,
          p_severity: severity,
          p_title_key: def.titleKey,
          p_body_key: def.bodyKey,
          p_params: safeParams,
          p_action_url: safeActionUrl,
          p_reference_table: input.referenceTable ?? null,
          p_reference_id: input.referenceId ?? null,
          p_dedupe_key: input.dedupeKey ?? null,
          p_group_key: input.groupKey ?? null,
          p_external_deliveries: externalDeliveries,
        }
      )

      if (!error && notifId) {
        dispatchedCount += 1
      }
    } catch (err) {
      // Non-blocking: graceful fallback if migration isn't applied yet or during unit tests
      console.warn("[notifications] Skipped dispatch:", err)
    }
  }

  return { eventId, dispatchedCount }
}
