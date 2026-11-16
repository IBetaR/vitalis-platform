// @file vitalis-platform/lib/api/auth-server.ts
import "server-only"

import { createClient } from "@/lib/supabase/server"
import type { UserRole } from "@/lib/types/user"

export interface ServerUser {
  id: string
  email: string
  full_name: string
  role: UserRole
}

/**
 * Returns the current authenticated user from the server session, or null.
 */
export async function getCurrentUserServer(): Promise<ServerUser | null> {
  const supabase = await createClient()

  // 1. Fetch the real session from Supabase Auth
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return null
  }

  // 2. Fetch their actual profile from the database
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, full_name, role, is_active, email")
    .eq("id", user.id)
    .single()

  // 3. Ensure the user exists and hasn't been deactivated
  if (profileError || !profile || !profile.is_active) {
    return null
  }

  return {
    id: profile.id,
    email: profile.email || user.email || "", // Fallback to auth email just in case
    full_name: profile.full_name,
    role: profile.role as UserRole,
  }
}
