/**
 * @file users.ts
 * @description Server Actions for creating, updating, and toggling user profiles
 * and multi-specialty practitioner assignments (`profiles.specialty` + `practitioner_specialties`).
 */

"use server"

import { revalidatePath } from "next/cache"
import { getTranslations } from "next-intl/server"
import { createAdminClient } from "@/lib/supabase/admin"
import {
  AUDIT_ACTIONS,
  isSystemAdminActor,
  logAuditEvent,
  requireActiveActor,
} from "@/lib/auth/server-guard"
import { hasExecutiveClinicalAccess } from "@/lib/auth/permissions"
import type { ProfileRow, User, UserRole } from "@/lib/types/user"

export interface UserActionResult {
  success: boolean
  user?: User
  error?: string
}

const SPECIALTY_ENUM_VALUES = new Set<string>([
  "PSYCHOLOGY",
  "PSYCHIATRY",
  "DENTISTRY",
  "ODONTOLOGY",
  "GENERAL_MEDICINE",
  "NEURODEVELOPMENT",
  "PEDIATRICS",
  "ORTHODONTICS",
])

function normalizeSpecialtiesList(
  specialties?: string[] | null,
  primarySpecialty?: string | null
): string[] {
  const merged = [
    ...(primarySpecialty ? [primarySpecialty] : []),
    ...(Array.isArray(specialties) ? specialties : []),
  ]
    .map((s) =>
      String(s ?? "")
        .trim()
        .toUpperCase()
    )
    .filter(Boolean)

  return Array.from(new Set(merged))
}

async function syncPractitionerSpecialties(
  userId: string,
  specialties: string[]
): Promise<{ error?: string }> {
  const adminClient = createAdminClient()

  const { error: deleteError } = await adminClient
    .from("practitioner_specialties")
    .delete()
    .eq("practitioner_id", userId)

  if (deleteError) {
    return { error: deleteError.message }
  }

  const validEnumSpecialties = Array.from(
    new Set(specialties.filter((s) => SPECIALTY_ENUM_VALUES.has(s)))
  )

  if (validEnumSpecialties.length === 0) return {}

  const rows = validEnumSpecialties.map((specialty) => ({
    practitioner_id: userId,
    specialty,
  }))

  const { error: insertError } = await adminClient
    .from("practitioner_specialties")
    .insert(rows)

  if (insertError) {
    return { error: insertError.message }
  }

  return {}
}

const PATIENT_PORTAL_ROLES = new Set<string>(["PATIENT", "CLIENT_VIEWER"])

async function linkMatchingPatientRecordByEmail(
  adminClient: ReturnType<typeof createAdminClient>,
  userId: string,
  email: string | null | undefined,
  role: string | null | undefined
): Promise<void> {
  const normalizedRole = String(role ?? "")
    .trim()
    .toUpperCase()
  const normalizedEmail = String(email ?? "").trim()

  if (!PATIENT_PORTAL_ROLES.has(normalizedRole) || !normalizedEmail) {
    return
  }

  const { data: alreadyLinked } = await adminClient
    .from("patients")
    .select("id")
    .eq("user_id", userId)
    .is("deleted_at", null)
    .maybeSingle()

  if (alreadyLinked) return

  const { data: candidate } = await adminClient
    .from("patients")
    .select("id")
    .is("user_id", null)
    .is("deleted_at", null)
    .ilike("email", normalizedEmail)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle()

  if (!candidate?.id) return

  await adminClient
    .from("patients")
    .update({
      user_id: userId,
      updated_at: new Date().toISOString(),
    })
    .eq("id", candidate.id)
    .is("user_id", null)
}

function formatSavedUser(row: ProfileRow, specialties: string[]): User {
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

export async function createUserAction(input: {
  full_name: string
  email: string
  phone?: string | null
  role: UserRole
  specialty?: string | null
  specialties?: string[] | null
  is_department_head?: boolean
  password?: string
}): Promise<UserActionResult> {
  const t = await getTranslations("Users")

  try {
    const { supabase, actor } = await requireActiveActor()
    const canCreateUsers = hasExecutiveClinicalAccess(actor)

    if (!canCreateUsers) {
      await logAuditEvent(
        supabase,
        {
          actionType: AUDIT_ACTIONS.FORBIDDEN_ACCESS,
          targetTable: "profiles",
          ipAddress: actor.ip_address,
          metadata: {
            deniedOperation: "create_user",
            actorRole: actor.role,
          },
        },
        actor.ip_address
      )
      return {
        success: false,
        error: t("errors.forbiddenCreate"),
      }
    }

    const normalizedSpecialties = normalizeSpecialtiesList(
      input.specialties,
      input.specialty
    )
    const primarySpecialty = normalizedSpecialties[0] || input.specialty || null

    const adminAuthClient = createAdminClient()
    const finalPassword =
      input.password || Math.random().toString(36).slice(-8) + "A1!"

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
      return {
        success: false,
        error: authError?.message || t("errors.authCreateFailed"),
      }
    }

    const newUserId = authData.user.id
    const allowDepartmentHead =
      isSystemAdminActor(actor) && Boolean(input.is_department_head)

    const { data: profileData, error: profileError } = await adminAuthClient
      .from("profiles")
      .upsert(
        {
          id: newUserId,
          full_name: input.full_name,
          email: input.email,
          phone: input.phone || null,
          role: input.role,
          specialty: primarySpecialty,
          is_department_head: allowDepartmentHead,
          is_active: true,
        },
        { onConflict: "id" }
      )
      .select(
        "id, full_name, email, phone, role, is_active, created_at, specialty, is_department_head"
      )
      .single()

    if (profileError || !profileData) {
      await adminAuthClient.auth.admin.deleteUser(newUserId)
      return {
        success: false,
        error: t("errors.profileCreateFailed", {
          message: profileError?.message ?? t("errors.unknownError"),
        }),
      }
    }

    const syncResult = await syncPractitionerSpecialties(
      newUserId,
      normalizedSpecialties
    )
    if (syncResult.error) {
      return {
        success: false,
        error: t("errors.specialtiesSaveFailed", {
          message: syncResult.error,
        }),
      }
    }

    await linkMatchingPatientRecordByEmail(
      adminAuthClient,
      newUserId,
      input.email,
      input.role
    )

    revalidatePath("/dashboard/users")
    revalidatePath("/dashboard/patients")
    revalidatePath("/dashboard/appointments")
    revalidatePath("/dashboard")

    return {
      success: true,
      user: formatSavedUser(profileData as ProfileRow, normalizedSpecialties),
    }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : t("errors.createFailed"),
    }
  }
}

export async function updateUserAction(input: {
  id: string
  full_name?: string
  email?: string
  phone?: string | null
  role?: UserRole
  specialty?: string | null
  specialties?: string[] | null
  is_department_head?: boolean
  is_active?: boolean
}): Promise<UserActionResult> {
  const t = await getTranslations("Users")

  try {
    const { supabase, actor } = await requireActiveActor()
    const isExecutive = hasExecutiveClinicalAccess(actor)
    const isSysAdmin = isSystemAdminActor(actor)

    if (!isExecutive && input.id !== actor.id) {
      await logAuditEvent(
        supabase,
        {
          actionType: AUDIT_ACTIONS.FORBIDDEN_ACCESS,
          targetTable: "profiles",
          targetRecordId: input.id,
          ipAddress: actor.ip_address,
          metadata: {
            deniedOperation: "update_user",
            targetUserId: input.id,
            actorRole: actor.role,
          },
        },
        actor.ip_address
      )
      return {
        success: false,
        error: t("errors.forbiddenUpdate"),
      }
    }

    const { id, specialties, ...updates } = input

    const normalizedSpecialties =
      isExecutive && specialties !== undefined
        ? normalizeSpecialtiesList(specialties, updates.specialty)
        : undefined

    const cleanUpdates: Record<string, unknown> = {}

    if (updates.full_name !== undefined)
      cleanUpdates.full_name = updates.full_name
    if (updates.email !== undefined) cleanUpdates.email = updates.email
    if (updates.phone !== undefined) {
      cleanUpdates.phone = updates.phone === "" ? null : updates.phone
    }
    if (isExecutive && updates.role !== undefined) {
      cleanUpdates.role = updates.role
    }
    if (isExecutive && updates.is_active !== undefined) {
      cleanUpdates.is_active = updates.is_active
    }
    if (isSysAdmin && updates.is_department_head !== undefined) {
      cleanUpdates.is_department_head = updates.is_department_head
    }

    if (isExecutive) {
      if (normalizedSpecialties !== undefined) {
        cleanUpdates.specialty = normalizedSpecialties[0] ?? null
      } else if (updates.specialty !== undefined) {
        cleanUpdates.specialty =
          updates.specialty === "" ? null : updates.specialty
      }
    }

    const { data, error } = await supabase
      .from("profiles")
      .update(cleanUpdates)
      .eq("id", id)
      .select(
        "id, full_name, email, phone, role, is_active, created_at, specialty, is_department_head"
      )
      .single()

    if (error || !data) {
      return {
        success: false,
        error: t("errors.updateFailed", {
          message: error?.message ?? t("errors.unknownError"),
        }),
      }
    }

    const finalSpecialties =
      normalizedSpecialties ??
      normalizeSpecialtiesList(undefined, (data as ProfileRow).specialty)

    if (isExecutive && normalizedSpecialties !== undefined) {
      const syncResult = await syncPractitionerSpecialties(
        id,
        normalizedSpecialties
      )
      if (syncResult.error) {
        return {
          success: false,
          error: t("errors.specialtiesSaveFailed", {
            message: syncResult.error,
          }),
        }
      }
    }

    const savedRow = data as ProfileRow
    if (savedRow.is_active) {
      await linkMatchingPatientRecordByEmail(
        createAdminClient(),
        savedRow.id,
        savedRow.email,
        savedRow.role
      )
    }

    revalidatePath("/dashboard/users")
    revalidatePath(`/dashboard/users/${id}`)
    revalidatePath("/dashboard/patients")
    revalidatePath("/dashboard/appointments")
    revalidatePath("/dashboard")

    return {
      success: true,
      user: formatSavedUser(savedRow, finalSpecialties),
    }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : t("errors.unknownError"),
    }
  }
}

export async function toggleUserStatusAction(
  id: string,
  isActive: boolean
): Promise<UserActionResult> {
  return updateUserAction({ id, is_active: isActive })
}
