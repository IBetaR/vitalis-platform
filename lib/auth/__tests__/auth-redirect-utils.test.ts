import { describe, expect, it } from "vitest"
import { sanitizeNextPath } from "@/lib/auth/redirect-utils"

describe("sanitizeNextPath", () => {
  it("allows safe internal relative paths with query strings", () => {
    expect(sanitizeNextPath("/dashboard")).toBe("/dashboard")
    expect(sanitizeNextPath("/dashboard/appointments?status=SCHEDULED")).toBe(
      "/dashboard/appointments?status=SCHEDULED"
    )
    expect(sanitizeNextPath("/update-password")).toBe("/update-password")
  })

  it("rejects open redirect vectors and falls back safely", () => {
    expect(sanitizeNextPath("https://evil.example/phish")).toBe("/dashboard")
    expect(sanitizeNextPath("//evil.example/phish")).toBe("/dashboard")
    expect(sanitizeNextPath("/\\evil.example")).toBe("/dashboard")
    expect(sanitizeNextPath("/%2f/evil.example")).toBe("/dashboard")
    expect(sanitizeNextPath("/dashboard\r\nSet-Cookie: a=b")).toBe("/dashboard")
  })

  it("blocks auth entry routes to prevent redirect loops", () => {
    expect(sanitizeNextPath("/login")).toBe("/dashboard")
    expect(sanitizeNextPath("/login?next=/dashboard")).toBe("/dashboard")
    expect(sanitizeNextPath("/auth/callback?code=123")).toBe("/dashboard")
    expect(sanitizeNextPath("/forgot-password")).toBe("/dashboard")
    expect(sanitizeNextPath(null, "/update-password")).toBe("/update-password")
  })
})
