/**
 * @file users.ts
 * @description Server-only read queries for user profiles and practitioner specialties.
 */

import "server-only"

import { createClient } from "@/lib/supabase/server"
import type { ProfileRow, User, UserRole } from "@/lib/types/user"

export interface UserOption {
  id: string
  full_name: string
  role: UserRole
}

const PROFILE_SELECT_COLUMNS =
  "id, full_name, email, phone, role, is_active, created_at, specialty, is_department_head"

function mergeSpecialties(
  primarySpecialty?: string | null,
  extraSpecialties?: string[]
): string[] {
  const merged = [
    ...(primarySpecialty ? [primarySpecialty] : []),
    ...(extraSpecialties ?? []),
  ]
    .map((s) =>
      String(s ?? "")
        .trim()
        .toUpperCase()
    )
    .filter(Boolean)

  return Array.from(new Set(merged))
}

function mapProfileRowToUser(
  row: ProfileRow,
  extraSpecialties?: string[]
): User {
  const specialties = mergeSpecialties(row.specialty, extraSpecialties)
  const resolvedName = row.full_name?.trim() || "Unnamed User"
  const resolvedActive = Boolean(row.is_active ?? true)

  return {
    id: row.id,
    name: resolvedName,
    full_name: resolvedName,
    email: row.email || "",
    phone: row.phone ?? null,
    role: row.role,
    specialty: specialties[0] ?? row.specialty ?? null,
    specialties,
    is_department_head: Boolean(row.is_department_head),
    is_active: resolvedActive,
    isActive: resolvedActive,
    created_at: row.created_at,
    createdAt: row.created_at,
  }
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

  const [{ data: profilesData, error }, { data: specRows, error: specError }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select(PROFILE_SELECT_COLUMNS)
        .order("created_at", { ascending: false }),
      supabase
        .from("practitioner_specialties")
        .select("practitioner_id, specialty"),
    ])

  if (error) {
    console.error("Error fetching profiles:", error.message)
    throw new Error("Failed to load profiles")
  }

  if (specError) {
    console.warn("Could not load practitioner_specialties:", specError.message)
  }

  const specialtiesByUser = new Map<string, string[]>()
  for (const row of specRows ?? []) {
    const normalized = String(row.specialty ?? "")
      .trim()
      .toUpperCase()
    if (!normalized) continue

    const list = specialtiesByUser.get(row.practitioner_id) ?? []
    list.push(normalized)
    specialtiesByUser.set(row.practitioner_id, list)
  }

  return ((profilesData ?? []) as ProfileRow[]).map((row) =>
    mapProfileRowToUser(row, specialtiesByUser.get(row.id))
  )
}

export async function getUserById(id: string): Promise<User | null> {
  const supabase = await createClient()

  const [{ data, error }, { data: specRows, error: specError }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select(PROFILE_SELECT_COLUMNS)
        .eq("id", id)
        .single(),
      supabase
        .from("practitioner_specialties")
        .select("specialty")
        .eq("practitioner_id", id),
    ])

  if (error) {
    if (error.code === "PGRST116") return null
    console.error("Error fetching user:", error.message)
    throw new Error("Failed to load user")
  }

  if (specError) {
    console.warn(
      "Could not load practitioner_specialties for user:",
      specError.message
    )
  }

  const extras = (specRows ?? [])
    .map((r) =>
      String(r.specialty ?? "")
        .trim()
        .toUpperCase()
    )
    .filter(Boolean)

  return mapProfileRowToUser(data as ProfileRow, extras)
}
