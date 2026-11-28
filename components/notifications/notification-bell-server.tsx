/**
 * @file notification-bell-server.tsx
 * @description Server Component loader hydrating initial notifications and unread
 * count directly into `AppHeader.notificationsSlot` with a single RLS-scoped
 * PostgREST round-trip (reusing the already-verified DashboardLayout user).
 */

import { fetchNotificationsFeedServer } from "@/lib/notifications/server-feed"
import { NotificationBellClient } from "@/components/notifications/notification-bell-client"
import type { User } from "@/lib/types/user"

export async function NotificationBellServer({ user }: { user: User }) {
  const feed = await fetchNotificationsFeedServer(user.id, { limit: 15 })
  const items = feed.success && feed.data ? feed.data.items : []
  const unreadCount = feed.success && feed.data ? feed.data.unreadCount : 0

  return (
    <NotificationBellClient
      userId={user.id}
      initialItems={items}
      initialUnreadCount={unreadCount}
    />
  )
}
