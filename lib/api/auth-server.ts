/**
 * @file auth-server.ts
 * @description Server-side session and `public.profiles` resolver validating
 * active account status, RBAC role, specialty, and department head flags.
 */

import "server-only"

import { createClient } from "@/lib/supabase/server"
import type { ClinicalSpecialty, UserRole } from "@/lib/types/user"

export interface ServerUser {
  id: string
  email: string
  name: string
  full_name: string
  role: UserRole
  specialty: ClinicalSpecialty | string | null
  is_department_head: boolean
  is_active: boolean
}

/**
 * Returns the current authenticated and active user profile from the server session, or null.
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
    .select(
      "id, full_name, email, role, specialty, is_department_head, is_active"
    )
    .eq("id", user.id)
    .single()

  // 3. Ensure the user exists and hasn't been deactivated
  if (profileError || !profile || !profile.is_active) {
    return null
  }

  return {
    id: profile.id,
    email: profile.email || user.email || "",
    name: profile.full_name,
    full_name: profile.full_name,
    role: profile.role as UserRole,
    specialty: profile.specialty ?? null,
    is_department_head: Boolean(profile.is_department_head),
    is_active: Boolean(profile.is_active),
  }
}
