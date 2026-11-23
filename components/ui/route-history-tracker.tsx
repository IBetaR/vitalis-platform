/**
 * @file route-history-tracker.tsx
 * @description Records the last valid same-origin route in sessionStorage
 * so NotFoundEmptyState can safely navigate back without open redirects.
 */

"use client"

import { Suspense, useEffect } from "react"
import { usePathname, useSearchParams } from "next/navigation"

const LAST_VALID_ROUTE_KEY = "app:last_valid_route"

function RouteHistoryTrackerInner() {
  const pathname = usePathname()
  const searchParams = useSearchParams()

  useEffect(() => {
    if (!pathname || !pathname.startsWith("/") || pathname.startsWith("//")) {
      return
    }
    if (pathname === "/login" || pathname.startsWith("/api")) {
      return
    }

    const query = searchParams?.toString()
    const fullPath = query ? `${pathname}?${query}` : pathname

    try {
      window.sessionStorage.setItem(LAST_VALID_ROUTE_KEY, fullPath)
    } catch {
      // Ignore storage access restrictions
    }
  }, [pathname, searchParams])

  return null
}

export function RouteHistoryTracker() {
  return (
    <Suspense fallback={null}>
      <RouteHistoryTrackerInner />
    </Suspense>
  )
}
