// @file vitalis-platform/lib/api/auth.ts
"use server"

import { createClient } from "@/lib/supabase/server"
import type { LoginInput } from "@/lib/schemas/auth"
import type { UserRole } from "@/lib/types/user"
import { redirect } from "next/navigation"

export interface AuthUser {
  id: string
  full_name: string
  email: string
  role: UserRole
}

export interface LoginResponse {
  user: AuthUser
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
    .single()

  if (profileError || !profile) {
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
    .single()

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
    data: { session },
  } = await supabase.auth.getSession()
  return !!session
}

export async function signInWithGoogle() {
  const supabase = await createClient()

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"}/auth/callback`,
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
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"
  const redirectTo = `${siteUrl}/auth/callback?next=/update-password`

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo,
  })

  if (error) {
    throw new Error(error.message || "Failed to send reset instructions")
  }
}
