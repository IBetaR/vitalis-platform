import { Suspense } from "react"
import { Bell } from "lucide-react"

import { AppHeaderClient } from "@/components/layout/app-header-client"
import { NotificationBellServer } from "@/components/notifications/notification-bell-server"

import type { User } from "@/lib/types/user"

interface AppHeaderProps {
  user: User
}

function NotificationBellFallback() {
  return (
    <span
      aria-hidden="true"
      className="inline-flex size-9 items-center justify-center rounded-lg text-muted-foreground/60"
    >
      <Bell className="size-4" />
    </span>
  )
}

export async function AppHeader({ user }: AppHeaderProps) {
  return (
    <AppHeaderClient
      user={user}
      notificationsSlot={
        <Suspense fallback={<NotificationBellFallback />}>
          <NotificationBellServer user={user} />
        </Suspense>
      }
    />
  )
}
