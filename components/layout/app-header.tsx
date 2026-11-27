import { AppHeaderClient } from "@/components/layout/app-header-client"
import { NotificationBellServer } from "@/components/notifications/notification-bell-server"

import type { User } from "@/lib/types/user"

interface AppHeaderProps {
  user: User
}

export async function AppHeader({ user }: AppHeaderProps) {
  return (
    <AppHeaderClient
      user={user}
      notificationsSlot={<NotificationBellServer user={user} />}
    />
  )
}
