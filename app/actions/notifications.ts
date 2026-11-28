/**
 * @file notifications.ts
 * @description Authenticated server actions for reading, marking read, archiving,
 * and configuring notification preferences for the currently signed-in Vitalis user.
 */

"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { createClient } from "@/lib/supabase/server"
import {
  fetchNotificationsFeedServer,
  isMissingNotificationsTable,
} from "@/lib/notifications/server-feed"
import type {
  NotificationCategory,
  NotificationItem,
  NotificationPreferences,
} from "@/lib/notifications/types"

export interface NotificationActionResult<T = unknown> {
  success: boolean
  data?: T
  error?: string
  migrationPending?: boolean
}

const VALID_CATEGORIES = [
  "APPOINTMENT",
  "CONSENT",
  "QUOTE",
  "PAYMENT",
  "INVENTORY",
  "VALIDATION",
  "ISSUE",
  "MESSAGE",
] as const

const updatePreferencesSchema = z.object({
  preferredLocale: z.enum(["en", "es"]).default("es"),
  inAppEnabled: z.boolean().default(true),
  webPushEnabled: z.boolean().default(false),
  emailEnabled: z.boolean().default(true),
  emailDigestFrequency: z
    .enum(["IMMEDIATE", "DAILY", "OFF"])
    .default("IMMEDIATE"),
  whatsappEnabled: z.boolean().default(false),
  whatsappPhoneE164: z.string().trim().max(32).nullable().optional(),
  quietHoursEnabled: z.boolean().default(false),
  quietHoursStart: z
    .string()
    .regex(/^([01]\d|2[0-3]):([0-5]\d)$/)
    .default("22:00"),
  quietHoursEnd: z
    .string()
    .regex(/^([01]\d|2[0-3]):([0-5]\d)$/)
    .default("07:00"),
  quietHoursTimezone: z
    .string()
    .trim()
    .max(80)
    .default("America/Argentina/Buenos_Aires"),
  mutedCategories: z.array(z.enum(VALID_CATEGORIES)).default([]),
})

/**
 * Lightweight authenticated user resolver for self-scoped notification tables
 * (already protected by strict `recipient_user_id = auth.uid()` RLS policies).
 * Avoids redundant profile/specialty/audit-IP round-trips on bell refreshes.
 */
async function requireNotificationSession() {
  const supabase = await createClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error || !user) {
    throw new Error("Unauthorized: Active session required.")
  }

  return { supabase, userId: user.id }
}

export async function getNotificationsFeedAction(options?: {
  limit?: number
  unreadOnly?: boolean
  category?: NotificationCategory | "ALL"
}): Promise<
  NotificationActionResult<{
    items: NotificationItem[]
    unreadCount: number
  }>
> {
  try {
    const { supabase, userId } = await requireNotificationSession()
    return await fetchNotificationsFeedServer(userId, options, supabase)
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Unauthorized",
    }
  }
}

export async function markNotificationReadAction(
  notificationId: string
): Promise<NotificationActionResult> {
  try {
    const { supabase, userId } = await requireNotificationSession()
    const nowIso = new Date().toISOString()

    const { error } = await supabase
      .from("notifications")
      .update({ read_at: nowIso })
      .eq("id", notificationId)
      .eq("recipient_user_id", userId)
      .is("read_at", null)

    if (error) {
      return { success: false, error: error.message }
    }

    revalidatePath("/dashboard/notifications")
    return { success: true }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Unauthorized",
    }
  }
}

export async function markAllNotificationsReadAction(): Promise<NotificationActionResult> {
  try {
    const { supabase, userId } = await requireNotificationSession()
    const nowIso = new Date().toISOString()

    const { error } = await supabase
      .from("notifications")
      .update({ read_at: nowIso })
      .eq("recipient_user_id", userId)
      .is("read_at", null)
      .is("archived_at", null)

    if (error) {
      return { success: false, error: error.message }
    }

    revalidatePath("/dashboard/notifications")
    return { success: true }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Unauthorized",
    }
  }
}

export async function archiveNotificationAction(
  notificationId: string
): Promise<NotificationActionResult> {
  try {
    const { supabase, userId } = await requireNotificationSession()
    const nowIso = new Date().toISOString()

    const { error } = await supabase
      .from("notifications")
      .update({ archived_at: nowIso, read_at: nowIso })
      .eq("id", notificationId)
      .eq("recipient_user_id", userId)

    if (error) {
      return { success: false, error: error.message }
    }

    revalidatePath("/dashboard/notifications")
    return { success: true }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Unauthorized",
    }
  }
}

export async function getNotificationPreferencesAction(): Promise<
  NotificationActionResult<NotificationPreferences>
> {
  try {
    const { supabase, userId } = await requireNotificationSession()

    const { data, error } = await supabase
      .from("notification_preferences")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle()

    const defaultPrefs: NotificationPreferences = {
      user_id: userId,
      preferred_locale: "es",
      in_app_enabled: true,
      web_push_enabled: false,
      email_enabled: true,
      email_digest_frequency: "IMMEDIATE",
      whatsapp_enabled: false,
      whatsapp_phone_e164: null,
      whatsapp_opt_in_at: null,
      quiet_hours: {
        enabled: false,
        start: "22:00",
        end: "07:00",
        timezone: "America/Argentina/Buenos_Aires",
      },
      muted_categories: [],
    }

    if (error) {
      if (isMissingNotificationsTable(error.message)) {
        return {
          success: true,
          migrationPending: true,
          data: defaultPrefs,
        }
      }
      return { success: false, error: error.message }
    }

    if (!data) {
      return { success: true, data: defaultPrefs }
    }

    return {
      success: true,
      data: {
        ...defaultPrefs,
        ...(data as Partial<NotificationPreferences>),
        muted_categories: Array.isArray(data.muted_categories)
          ? (data.muted_categories as NotificationCategory[])
          : [],
      },
    }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Unauthorized",
    }
  }
}

export async function updateNotificationPreferencesAction(
  input: unknown
): Promise<NotificationActionResult<NotificationPreferences>> {
  const parsed = updatePreferencesSchema.safeParse(input)
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues.map((i) => i.message).join("; "),
    }
  }

  try {
    const { supabase, userId } = await requireNotificationSession()
    const v = parsed.data
    const nowIso = new Date().toISOString()

    const payload = {
      user_id: userId,
      preferred_locale: v.preferredLocale,
      in_app_enabled: v.inAppEnabled,
      web_push_enabled: v.webPushEnabled,
      email_enabled: v.emailEnabled,
      email_digest_frequency: v.emailDigestFrequency,
      whatsapp_enabled: v.whatsappEnabled,
      whatsapp_phone_e164: v.whatsappPhoneE164 || null,
      whatsapp_opt_in_at: v.whatsappEnabled ? nowIso : null,
      quiet_hours: {
        enabled: v.quietHoursEnabled,
        start: v.quietHoursStart,
        end: v.quietHoursEnd,
        timezone: v.quietHoursTimezone,
      },
      muted_categories: v.mutedCategories,
      updated_at: nowIso,
    }

    const { data, error } = await supabase
      .from("notification_preferences")
      .upsert(payload, { onConflict: "user_id" })
      .select("*")
      .single()

    if (error) {
      if (isMissingNotificationsTable(error.message)) {
        return {
          success: false,
          migrationPending: true,
          error: error.message,
        }
      }
      return { success: false, error: error.message }
    }

    revalidatePath("/dashboard/settings")
    revalidatePath("/dashboard/notifications")
    return { success: true, data: data as NotificationPreferences }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Unauthorized",
    }
  }
}
