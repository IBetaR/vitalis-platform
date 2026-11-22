"use server"

/**
 * @file patient-profile.ts
 * @description Server action allowing an authenticated patient/client user to update
 * their own core profile fields (`full_name`, `phone`) via `requireActiveActor()`.
 */

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { requireActiveActor } from "@/lib/auth/server-guard"

const updateOwnProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(40).nullable().optional(),
})

export async function updateOwnPatientProfileAction(input: {
  fullName: string
  phone?: string | null
}): Promise<{ success: boolean; error?: string }> {
  const parsed = updateOwnProfileSchema.safeParse(input)
  if (!parsed.success) {
    return { success: false, error: "Invalid profile fields." }
  }

  let supabase: Awaited<ReturnType<typeof requireActiveActor>>["supabase"]
  let actor: Awaited<ReturnType<typeof requireActiveActor>>["actor"]

  try {
    const auth = await requireActiveActor()
    supabase = auth.supabase
    actor = auth.actor
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Unauthorized",
    }
  }

  const cleanPhone = parsed.data.phone?.trim() ? parsed.data.phone.trim() : null

  const { error: profileError } = await supabase
    .from("profiles")
    .update({
      full_name: parsed.data.fullName,
      phone: cleanPhone,
    })
    .eq("id", actor.id)

  if (profileError) {
    return { success: false, error: profileError.message }
  }

  // Keep linked patient record contact info aligned if present
  await supabase
    .from("patients")
    .update({
      full_name: parsed.data.fullName,
      phone: cleanPhone,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", actor.id)
    .is("deleted_at", null)

  revalidatePath("/dashboard")
  return { success: true }
}
