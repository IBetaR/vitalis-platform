/**
 * @file redirect-utils.ts
 * @description Safe internal redirect path sanitizer preventing open redirects
 * and auth redirect loops across login, middleware, and OAuth/recovery callbacks.
 */

const BLOCKED_REDIRECT_PREFIXES = [
  "/login",
  "/forgot-password",
  "/auth/callback",
]

/**
 * Validates that `rawNext` is a safe, relative internal application path.
 * Rejects protocol-relative URLs (`//evil.com`), backslashes (`/\evil.com`),
 * full URLs (`https://...`), control characters, and auth entry loop paths.
 */
export function sanitizeNextPath(
  rawNext: string | null | undefined,
  fallback = "/dashboard"
): string {
  if (!rawNext) return fallback

  const trimmed = rawNext.trim()
  if (!trimmed.startsWith("/")) return fallback
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return fallback
  if (/[\r\n\t\0]/.test(trimmed)) return fallback

  // Guard against encoded protocol tricks like /%2f/evil.com
  const pathnameOnly = trimmed.split("?")[0]?.split("#")[0] ?? trimmed
  const lowerPath = pathnameOnly.toLowerCase()
  if (lowerPath.includes("://") || lowerPath.startsWith("/%2f")) {
    return fallback
  }

  for (const blocked of BLOCKED_REDIRECT_PREFIXES) {
    if (lowerPath === blocked || lowerPath.startsWith(`${blocked}/`)) {
      return fallback
    }
  }

  return trimmed
}
