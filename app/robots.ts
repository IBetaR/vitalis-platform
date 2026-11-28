/**
 * @file robots.ts
 * @description Channel-aware robots.txt policy. Blocks all search-engine
 * indexing automatically on non-production channels (dev, alpha, beta, rc)
 * while permitting public SaaS landing pages in production only.
 */

import type { MetadataRoute } from "next"
import { APP_ENV } from "@/lib/config/version"
import { resolveAppEnvironment } from "@/lib/config/release"

export function buildRobotsPolicy(params?: {
  explicitEnv?: string | null
  siteUrl?: string | null
}): MetadataRoute.Robots {
  const resolved = resolveAppEnvironment({
    explicitEnv: params?.explicitEnv ?? process.env.NEXT_PUBLIC_APP_ENV ?? APP_ENV,
    version: "0.0.1",
  })

  if (!resolved.isProduction) {
    return {
      rules: {
        userAgent: "*",
        disallow: "/",
      },
    }
  }

  const baseUrl = (
    params?.siteUrl ??
    process.env.NEXT_PUBLIC_SITE_URL ??
    "https://vitalis.health"
  )
    .trim()
    .replace(/\/+$/, "")

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/dashboard/",
          "/api/",
          "/auth/",
          "/login",
          "/profile-selector",
        ],
      },
    ],
    host: baseUrl,
  }
}

export default function robots(): MetadataRoute.Robots {
  return buildRobotsPolicy()
}
