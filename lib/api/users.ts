/**
 * @file users.ts
 * @description API service for managing user profiles, institutional roles, specialties, and access permissions.
 */

"use server"

import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import type { User, UserRole } from "@/lib/types/user"

export interface UserOption {
  id: string
  full_name: string
  role: UserRole
}

export async function getPsychologists(): Promise<UserOption[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, role")
    .in("role", ["PSYCHOLOGIST", "CLINICAL_DIRECTOR"])
    .eq("is_active", true)

  if (error) {
    console.error("Error fetching psychologists:", error.message)
    throw new Error("Failed to load psychologists")
  }

  return data as UserOption[]
}

export async function getUsers(): Promise<User[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .order("created_at", { ascending: false })

  if (error) {
    console.error("Error fetching profiles:", error.message)
    throw new Error("Failed to load profiles")
  }

  return data as User[]
}

export async function getUserById(id: string): Promise<User | null> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", id)
    .single()

  if (error) {
    if (error.code === "PGRST116") return null
    console.error("Error fetching user:", error.message)
    throw new Error("Failed to load user")
  }

  return data as User
}

export async function createUser(input: {
  full_name: string
  email: string
  phone?: string | null
  role: UserRole
  specialty?: string | null
  is_department_head?: boolean
  password?: string
}): Promise<User> {
  const supabase = await createClient()

  // 1. Verify the current user's session and role
  const {
    data: { user: authUser },
    error: userError,
  } = await supabase.auth.getUser()
  if (userError || !authUser) {
    throw new Error("Unauthorized")
  }

  // 2. Verify strict permissions (Only System Admin or Clinical Director)
  const { data: currentUser } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", authUser.id)
    .single()

  if (
    !currentUser ||
    !["SYSTEM_ADMIN", "CLINICAL_DIRECTOR"].includes(currentUser.role)
  ) {
    throw new Error(
      "Forbidden: Only System Admins or Clinical Directors can create new users."
    )
  }

  const adminAuthClient = createAdminClient()
  const finalPassword =
    input.password || Math.random().toString(36).slice(-8) + "A1!"

  // 3. Create the user in Supabase Auth
  const { data: authData, error: authError } =
    await adminAuthClient.auth.admin.createUser({
      email: input.email,
      password: finalPassword,
      email_confirm: true,
      user_metadata: {
        full_name: input.full_name,
        role: input.role,
      },
    })

  if (authError || !authData.user) {
    console.error("Error creating Auth user:", authError?.message)
    throw new Error(authError?.message || "Failed to create user in Auth")
  }

  const newUserId = authData.user.id

  // 4. Use UPSERT instead of INSERT to avoid errors if the trigger has already created the row
  const { data: profileData, error: profileError } = await adminAuthClient
    .from("profiles")
    .upsert(
      {
        id: newUserId,
        full_name: input.full_name,
        email: input.email,
        phone: input.phone || null,
        role: input.role,
        specialty: input.specialty || null,
        is_department_head: input.is_department_head || false,
        is_active: true,
      },
      { onConflict: "id" }
    )
    .select()
    .single()

  if (profileError) {
    console.error("Error upserting user profile:", profileError.message)
    await adminAuthClient.auth.admin.deleteUser(newUserId)
    throw new Error(`Failed to create user profile: ${profileError.message}`)
  }

  return profileData as User
}

export async function updateUser(input: {
  id: string
  full_name?: string
  email?: string
  phone?: string | null
  role?: UserRole
  specialty?: string | null
  is_active?: boolean
}): Promise<User> {
  const supabase = await createClient()

  const {
    data: { user: authUser },
    error: userError,
  } = await supabase.auth.getUser()
  if (userError || !authUser) {
    throw new Error("Unauthorized")
  }

  const { data: currentUser } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", authUser.id)
    .single()

  const isAdmin =
    currentUser?.role === "SYSTEM_ADMIN" ||
    currentUser?.role === "CLINICAL_DIRECTOR"

  if (!isAdmin && input.id !== authUser.id) {
    throw new Error("Forbidden: You can only update your own profile.")
  }

  const { id, ...updates } = input

  type UpdatePayload = {
    full_name?: string
    email?: string
    phone?: string | null
    role?: UserRole
    specialty?: string | null
    is_active?: boolean
  }

  const cleanUpdates: UpdatePayload = {
    ...updates,
    phone: updates.phone === "" ? null : updates.phone,
    specialty: updates.specialty === "" ? null : updates.specialty,
  }

  if (!isAdmin) {
    delete cleanUpdates.role
    delete cleanUpdates.is_active
  }

  const { data, error } = await supabase
    .from("profiles")
    .update(cleanUpdates)
    .eq("id", id)
    .select()
    .single()

  if (error) {
    console.error("Error updating user:", error.message)
    throw new Error("Failed to update user")
  }

  return data as User
}

export async function deactivateUser(id: string): Promise<User> {
  return updateUser({ id, is_active: false })
}

export async function reactivateUser(id: string): Promise<User> {
  return updateUser({ id, is_active: true })
}
