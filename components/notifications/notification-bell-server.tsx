/**
 * @file notification-bell-server.tsx
 * @description Server Component loader hydrating initial notifications and unread
 * count directly into `AppHeader.notificationsSlot` with zero client waterfall.
 */

import { getNotificationsFeedAction } from "@/app/actions/notifications"
import { NotificationBellClient } from "@/components/notifications/notification-bell-client"
import type { User } from "@/lib/types/user"

export async function NotificationBellServer({ user }: { user: User }) {
  const feed = await getNotificationsFeedAction({ limit: 15 })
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
