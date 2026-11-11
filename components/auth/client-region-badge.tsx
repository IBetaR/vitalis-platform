"use client"

import { useState } from "react"

export function ClientRegionBadge({
  defaultRegion,
}: {
  defaultRegion: string
}) {
  // Use lazy state initialization to compute the client timezone exactly once on mount,
  // bypassing synchronous setState inside useEffect entirely.
  const [regionText] = useState(() => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
      if (tz) {
        const parts = tz.split("/")
        const city = parts[parts.length - 1].replace(/_/g, " ")
        return `${city} Node / TLS 1.3`
      }
    } catch {
      // Fallback to defaultRegion on error
    }
    return defaultRegion
  })

  return <span>{regionText}</span>
}
