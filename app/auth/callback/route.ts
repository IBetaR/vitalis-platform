/**
 * @file route.ts
 * @description Supabase Auth callback handler supporting:
 * 1) OAuth PKCE code exchange (Google sign-in -> /auth/callback?code=...)
 * 2) Password recovery & email OTP verification (?code=... or ?token_hash=...&type=recovery)
 * 3) Strict post-exchange verification against `public.profiles` (`is_active` & whitelist),
 *    signing out immediately on unauthorized or deactivated accounts to prevent orphaned sessions.
 */

import { NextResponse, type NextRequest } from "next/server"
import type { EmailOtpType } from "@supabase/supabase-js"
import { createClient } from "@/lib/supabase/server"
import { sanitizeNextPath } from "@/lib/auth/redirect-utils"

const ALLOWED_OTP_TYPES = new Set<EmailOtpType>([
  "recovery",
  "magiclink",
  "invite",
  "signup",
  "email",
  "email_change",
])

function resolveRequestOrigin(request: NextRequest): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "")
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim()
  const forwardedProto =
    request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || "https"

  if (process.env.NODE_ENV === "development") {
    return request.nextUrl.origin
  }

  if (forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`
  }

  return configured || request.nextUrl.origin
}

function buildLoginErrorRedirect(origin: string, errorCode: string): NextResponse {
  const loginUrl = new URL("/login", origin)
  loginUrl.searchParams.set("error", errorCode)
  return NextResponse.redirect(loginUrl)
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const origin = resolveRequestOrigin(request)

  const oauthError =
    searchParams.get("error_description") || searchParams.get("error")
  if (oauthError) {
    return buildLoginErrorRedirect(origin, oauthError)
  }

  const code = searchParams.get("code")
  const tokenHash = searchParams.get("token_hash")
  const rawType = searchParams.get("type") as EmailOtpType | null
  const nextPath = sanitizeNextPath(
    searchParams.get("next"),
    rawType === "recovery" ? "/update-password" : "/dashboard"
  )

  const supabase = await createClient()

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (error) {
      return buildLoginErrorRedirect(origin, error.message || "auth_callback_failed")
    }
  } else if (tokenHash && rawType && ALLOWED_OTP_TYPES.has(rawType)) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: rawType,
    })
    if (error) {
      return buildLoginErrorRedirect(origin, error.message || "auth_callback_failed")
    }
  } else {
    return buildLoginErrorRedirect(origin, "auth_callback_failed")
  }

  // Verify the authenticated user has an active, whitelisted profile in public.profiles
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (userError || !user) {
    await supabase.auth.signOut()
    return buildLoginErrorRedirect(origin, "Could not authenticate")
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, is_active")
    .eq("id", user.id)
    .maybeSingle()

  if (profileError || !profile) {
    await supabase.auth.signOut()
    return buildLoginErrorRedirect(origin, "Could not authenticate")
  }

  if (!profile.is_active) {
    await supabase.auth.signOut()
    return buildLoginErrorRedirect(origin, "account_inactive")
  }

  return NextResponse.redirect(new URL(nextPath, origin))
}
