// app/(dashboard)/layout.tsx
import { redirect } from "next/navigation"

import { AppHeader } from "@/components/layout/app-header"
import { AppSidebar } from "@/components/layout/app-sidebar"
import { EnvironmentBanner } from "@/components/layout/environment-banner"
import { getCurrentUserServer } from "@/lib/api/auth-server"
import { getUserById } from "@/lib/api/users"

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  // 1. Verify session exists
  const sessionUser = await getCurrentUserServer()
  if (!sessionUser) {
    redirect("/login")
  }

  // 2. Fetch the complete database profile using the session ID
  const fullUser = await getUserById(sessionUser.id)
  if (!fullUser || fullUser.is_active === false) {
    redirect("/login?error=account_inactive")
  }

  return (
    <div className="flex h-svh overflow-hidden bg-background font-sans text-sm leading-relaxed text-foreground">
      <AppSidebar
        className="hidden lg:flex"
        userRole={fullUser.role}
        userSpecialty={fullUser.specialty ?? undefined}
        userId={fullUser.id}
        isDepartmentHead={Boolean(fullUser.is_department_head)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <EnvironmentBanner />
        <AppHeader user={fullUser} />
        <main className="flex-1 overflow-y-auto">
          <div className="max-w-8xl mx-auto px-4 py-6 md:px-6 md:py-8">
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}