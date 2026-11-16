// app/(dashboard)/layout.tsx
import { redirect } from "next/navigation"

import { AppHeader } from "@/components/layout/app-header"
import { AppSidebar } from "@/components/layout/app-sidebar"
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
  if (!fullUser) {
    // Edge case: session exists but database profile was deleted
    redirect("/login")
  }

  return (
    <div className="flex h-svh overflow-hidden bg-background">
      {/* Pasamos userRole y userId para que la barra lateral resuelva rutas dinámicas */}
      <AppSidebar
        className="hidden lg:flex"
        userRole={fullUser.role}
        userId={fullUser.id}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Pass the complete, fully-typed user profile to the header */}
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
