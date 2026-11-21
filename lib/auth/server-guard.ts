/**
 * @file server-guard.ts
 * @description Server-side authentication & RBAC scope assertion helpers.
 */

import { createClient } from "@/lib/supabase/server"
import {
  resolveCrudScope,
  type ActorContext,
  type ClinicalDomain,
  type CrudScope,
} from "@/lib/auth/permissions"

export interface AuthenticatedActorResult {
  supabase: Awaited<ReturnType<typeof createClient>>
  actor: ActorContext & { full_name: string }
}

export async function requireActiveActor(): Promise<AuthenticatedActorResult> {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    throw new Error("Unauthorized: Active session required.")
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select(
      "id, full_name, email, role, specialty, is_active, is_department_head"
    )
    .eq("id", user.id)
    .maybeSingle()

  if (profileError || !profile || !profile.is_active) {
    throw new Error("Forbidden: User profile not found or inactive.")
  }

  return {
    supabase,
    actor: {
      id: profile.id,
      full_name: profile.full_name,
      email: profile.email ?? user.email ?? null,
      role: profile.role,
      specialty: profile.specialty,
      is_active: profile.is_active,
      is_department_head: Boolean(profile.is_department_head),
    },
  }
}

export async function requireDomainOperation(
  domain: ClinicalDomain,
  operation: "view" | "create" | "update" | "delete",
  options?: {
    ownerPractitionerId?: string | null
    isAssignedToPatient?: boolean
    recordSpecialty?: string | null
  }
): Promise<AuthenticatedActorResult & { scope: CrudScope }> {
  const auth = await requireActiveActor()
  const scope = resolveCrudScope(auth.actor, domain, options)

  const allowed =
    (operation === "view" && scope.canView) ||
    (operation === "create" && scope.canCreate) ||
    (operation === "update" && scope.canUpdate) ||
    (operation === "delete" && scope.canDelete)

  if (!allowed) {
    throw new Error(
      `Forbidden: Insufficient ${operation.toUpperCase()} permissions for ${domain}.`
    )
  }

  return { ...auth, scope }
}
