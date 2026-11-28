/**
 * @file server-feed.ts
 * @description Fast server-only loader for a verified user's notification feed
 * and unread badge count. Executes a single parallel PostgREST round-trip
 * protected by PostgreSQL RLS (`recipient_user_id = auth.uid()`).
 */

import "server-only"
import { createClient } from "@/lib/supabase/server"
import type {
  NotificationCategory,
  NotificationItem,
} from "@/lib/notifications/types"

export interface NotificationsFeedResult {
  success: boolean
  data?: {
    items: NotificationItem[]
    unreadCount: number
  }
  error?: string
  migrationPending?: boolean
}

export function isMissingNotificationsTable(
  errorMessage?: string | null
): boolean {
  if (!errorMessage) return false
  return /relation.*notifications|does not exist|schema cache/i.test(
    errorMessage
  )
}

export async function fetchNotificationsFeedServer(
  userId: string,
  options?: {
    limit?: number
    unreadOnly?: boolean
    category?: NotificationCategory | "ALL"
  },
  existingClient?: Awaited<ReturnType<typeof createClient>>
): Promise<NotificationsFeedResult> {
  const supabase = existingClient ?? (await createClient())
  const limit = Math.min(100, Math.max(1, options?.limit ?? 25))

  let listQuery = supabase
    .from("notifications")
    .select("*")
    .eq("recipient_user_id", userId)
    .is("archived_at", null)
    .order("created_at", { ascending: false })
    .limit(limit)

  if (options?.unreadOnly) {
    listQuery = listQuery.is("read_at", null)
  }
  if (options?.category && options.category !== "ALL") {
    listQuery = listQuery.eq("category", options.category)
  }

  const [listRes, countRes] = await Promise.all([
    listQuery,
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("recipient_user_id", userId)
      .is("read_at", null)
      .is("archived_at", null),
  ])

  if (listRes.error) {
    if (isMissingNotificationsTable(listRes.error.message)) {
      return {
        success: true,
        migrationPending: true,
        data: { items: [], unreadCount: 0 },
      }
    }
    return { success: false, error: listRes.error.message }
  }

  return {
    success: true,
    data: {
      items: (listRes.data ?? []) as NotificationItem[],
      unreadCount: countRes.count ?? 0,
    },
  }
}
