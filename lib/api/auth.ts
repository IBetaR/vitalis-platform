// @file vitalis-platform/lib/api/auth.ts
"use server"

import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { sanitizeNextPath } from "@/lib/auth/redirect-utils"
import type { LoginInput } from "@/lib/schemas/auth"
import type { UserRole } from "@/lib/types/user"

export interface AuthUser {
  id: string
  full_name: string
  email: string
  role: UserRole
}

export interface LoginResponse {
  user: AuthUser
}

async function resolveSiteUrl(): Promise<string> {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "")
  if (configured) return configured

  try {
    const hdrs = await headers()
    const forwardedHost = hdrs.get("x-forwarded-host")?.split(",")[0]?.trim()
    const host = forwardedHost || hdrs.get("host")?.trim()
    const proto =
      hdrs.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
      (host?.startsWith("localhost") || host?.startsWith("127.0.0.1")
        ? "http"
        : "https")

    if (host) {
      return `${proto}://${host}`
    }
  } catch {
    // Fallback when headers() is unavailable
  }

  return "http://localhost:3000"
}

export async function login(input: LoginInput): Promise<LoginResponse> {
  const supabase = await createClient()

  const { data, error } = await supabase.auth.signInWithPassword({
    email: input.email,
    password: input.password,
  })

  if (error) {
    throw new Error(error.message || "Login failed")
  }

  if (!data.user) {
    throw new Error("No user returned after login")
  }

  // Fetch true profile from database to ensure correct role assignment & active status
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, is_active")
    .eq("id", data.user.id)
    .maybeSingle()

  if (profileError || !profile) {
    await supabase.auth.signOut()
    throw new Error("User profile not found in database.")
  }

  if (!profile.is_active) {
    await supabase.auth.signOut()
    throw new Error(
      "This account has been deactivated. Please contact your system administrator."
    )
  }

  const user: AuthUser = {
    id: data.user.id,
    email: profile.email || data.user.email!,
    full_name:
      profile.full_name || data.user.user_metadata?.full_name || "User",
    role: (profile.role as UserRole) || "CLIENT_VIEWER",
  }

  return { user }
}

export async function logout() {
  const supabase = await createClient()
  await supabase.auth.signOut()
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) return null

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, is_active")
    .eq("id", user.id)
    .maybeSingle()

  if (profileError || !profile || !profile.is_active) {
    return null
  }

  return {
    id: profile.id,
    email: profile.email || user.email!,
    full_name: profile.full_name,
    role: profile.role as UserRole,
  }
}

export async function isAuthenticated(): Promise<boolean> {
  const supabase = await createClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()
  return !error && Boolean(user)
}

export async function signInWithGoogle(nextPath?: string) {
  const supabase = await createClient()
  const siteUrl = await resolveSiteUrl()
  const callbackUrl = new URL("/auth/callback", siteUrl)

  if (nextPath) {
    callbackUrl.searchParams.set(
      "next",
      sanitizeNextPath(nextPath, "/dashboard")
    )
  }

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: callbackUrl.toString(),
    },
  })

  if (error) {
    throw new Error(error.message || "Google authentication failed")
  }

  if (data.url) {
    redirect(data.url)
  }
}

export async function requestPasswordReset(email: string): Promise<void> {
  const supabase = await createClient()
  const siteUrl = await resolveSiteUrl()
  const redirectTo = `${siteUrl}/auth/callback?next=/update-password`

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo,
  })

  if (error) {
    throw new Error(error.message || "Failed to send reset instructions")
  }
}

export async function updatePassword(newPassword: string): Promise<void> {
  const trimmed = newPassword.trim()
  if (trimmed.length < 8) {
    throw new Error("Password must be at least 8 characters.")
  }

  const supabase = await createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    throw new Error("Recovery session expired. Please request a new reset link.")
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, is_active")
    .eq("id", user.id)
    .maybeSingle()

  if (profileError || !profile || !profile.is_active) {
    await supabase.auth.signOut()
    throw new Error("Account is inactive or unauthorized.")
  }

  const { error } = await supabase.auth.updateUser({
    password: newPassword,
  })

  if (error) {
    throw new Error(error.message || "Failed to update password")
  }
}
