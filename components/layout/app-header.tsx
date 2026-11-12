import { AppHeaderClient } from "@/components/layout/app-header-client"

import type { User } from "@/lib/types/user"

interface AppHeaderProps {
  user: User
}

export async function AppHeader({ user }: AppHeaderProps) {
  return <AppHeaderClient user={user} notificationsSlot={null} />
}
