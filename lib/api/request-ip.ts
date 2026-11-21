/**
 * @file request-ip.ts
 * @description Server-only helper to extract the client IP address from
 * incoming Next.js request headers for security audit logging.
 */

import "server-only"
import { headers } from "next/headers"

function stripPort(rawIp: string): string {
  const trimmed = rawIp.trim()
  // Handle IPv6 bracketed notation like [2001:db8::1]:443
  if (trimmed.startsWith("[")) {
    const endBracket = trimmed.indexOf("]")
    return endBracket !== -1 ? trimmed.slice(1, endBracket) : trimmed
  }
  // Handle IPv4 with port like 190.12.34.56:54321
  const parts = trimmed.split(":")
  if (parts.length === 2 && /^\d+$/.test(parts[1])) {
    return parts[0]
  }
  return trimmed
}

export async function getClientIpAddress(): Promise<string | null> {
  try {
    const hdrs = await headers()

    const forwardedFor = hdrs.get("x-forwarded-for")
    if (forwardedFor) {
      const firstIp = stripPort(forwardedFor.split(",")[0] ?? "")
      if (firstIp) return firstIp
    }

    const candidates = [
      hdrs.get("cf-connecting-ip"),
      hdrs.get("x-real-ip"),
      hdrs.get("x-vercel-forwarded-for"),
    ]

    for (const candidate of candidates) {
      if (candidate) {
        const cleaned = stripPort(candidate.split(",")[0] ?? "")
        if (cleaned) return cleaned
      }
    }

    return null
  } catch {
    return null
  }
}
