/**
 * @file page.tsx
 * @description Authenticated Notifications Center page displaying the user's
 * real-time internal notification feed with category filters, unread triage,
 * archiving, and quick access to channel preferences.
 */

import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { getTranslations } from "next-intl/server"

import { fetchNotificationsFeedServer } from "@/lib/notifications/server-feed"
import { NotificationsCenterView } from "@/components/notifications/notifications-center-view"
import { VitalisIcon } from "@/components/ui/vitalis-icon"
import { getCurrentUserServer } from "@/lib/api/auth-server"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Notifications")
  return {
    title: t("pageTitle"),
    description: t("pageSubtitle"),
  }
}

export default async function DashboardNotificationsPage() {
  const currentUser = await getCurrentUserServer()
  if (!currentUser || !currentUser.is_active) {
    redirect("/login?error=account_inactive")
  }

  const [t, feed] = await Promise.all([
    getTranslations("Notifications"),
    fetchNotificationsFeedServer(currentUser.id, { limit: 50 }),
  ])

  const items = feed.success && feed.data ? feed.data.items : []
  const unreadCount = feed.success && feed.data ? feed.data.unreadCount : 0
  const migrationPending = Boolean(feed.migrationPending)

  return (
    <div className="mx-auto max-w-8xl space-y-6">
      <div className="flex items-center gap-3.5">
        <VitalisIcon name="notifications" size="lg" className="h-10 w-10 shrink-0" />
        <div className="space-y-0.5">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {t("pageTitle")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("pageSubtitle")}</p>
        </div>
      </div>

      <NotificationsCenterView
        initialItems={items}
        initialUnreadCount={unreadCount}
        migrationPending={migrationPending}
      />
    </div>
  )
}
