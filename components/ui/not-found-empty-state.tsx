/**
 * @file not-found-empty-state.tsx
 * @description Safe not-found empty state built on GenericEmptyState with
 * dashboard and safe previous-route navigation.
 */

"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowLeft, FileQuestion, LayoutDashboard } from "lucide-react"
import { GenericEmptyState } from "@/components/ui/generic-empty-state"

const LAST_VALID_ROUTE_KEY = "app:last_valid_route"

interface NotFoundEmptyStateProps {
  title?: string
  description?: string
  dashboardHref?: string
  dashboardLabel?: string
  backLabel?: string
}

function getSafePreviousRoute(dashboardHref: string): string | null {
  if (typeof window === "undefined") return null

  try {
    const stored = window.sessionStorage.getItem(LAST_VALID_ROUTE_KEY)
    if (
      stored &&
      stored.startsWith("/") &&
      !stored.startsWith("//") &&
      stored !== window.location.pathname
    ) {
      return stored
    }
  } catch {
    // Ignore storage access issues
  }

  if (document.referrer) {
    try {
      const refUrl = new URL(document.referrer)
      if (
        refUrl.origin === window.location.origin &&
        refUrl.pathname.startsWith("/") &&
        !refUrl.pathname.startsWith("//") &&
        refUrl.pathname !== window.location.pathname
      ) {
        return `${refUrl.pathname}${refUrl.search}`
      }
    } catch {
      // Ignore malformed referrer
    }
  }

  return dashboardHref
}

export function NotFoundEmptyState({
  title = "Page or record not found",
  description = "The requested resource is unavailable, does not exist, or cannot be accessed.",
  dashboardHref = "/dashboard",
  dashboardLabel = "Go to Dashboard",
  backLabel = "Go Back",
}: NotFoundEmptyStateProps) {
  const router = useRouter()
  const [previousRoute, setPreviousRoute] = useState<string>(dashboardHref)

  useEffect(() => {
    const target = getSafePreviousRoute(dashboardHref)
    if (target) {
      setPreviousRoute(target)
    }
  }, [dashboardHref])

  const handleBack = () => {
    if (previousRoute && previousRoute !== window.location.pathname) {
      router.push(previousRoute)
      return
    }
    if (window.history.length > 1) {
      router.back()
      return
    }
    router.push(dashboardHref)
  }

  return (
    <div className="mx-auto flex min-h-[60vh] w-full max-w-2xl items-center justify-center p-4">
      <GenericEmptyState
        icon={FileQuestion}
        title={title}
        description={description}
        secondaryActionLabel={backLabel}
        onSecondaryAction={handleBack}
        actionLabel={dashboardLabel}
        onAction={() => router.push(dashboardHref)}
      />
    </div>
  )
}
