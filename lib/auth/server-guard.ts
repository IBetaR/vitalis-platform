/**
 * @file server-guard.ts
 * @description Server-side authentication & RBAC scope assertion helpers.
 */

import { headers } from "next/headers"
import { createClient } from "@/lib/supabase/server"
import { getClientIpAddress } from "@/lib/api/request-ip"
import {
  resolveCrudScope,
  type ActorContext,
  type ClinicalDomain,
  type CrudScope,
} from "@/lib/auth/permissions"

export const AUDIT_ACTIONS = {
  SETTLE_PAYMENT: "SETTLE_PAYMENT",
  VOID_INVOICE: "VOID_INVOICE",
  SIGN_CONSENT: "SIGN_CONSENT",
  ISSUE_CONSENT: "ISSUE_CONSENT",
  PATIENT_SIGN_CONSENT: "PATIENT_SIGN_CONSENT",
  DECLINE_CONSENT: "DECLINE_CONSENT",
  REVOKE_CONSENT: "REVOKE_CONSENT",
  SIGN_PSYCHOLOGY_REPORT: "SIGN_PSYCHOLOGY_REPORT",
  UPSERT_PSYCHOLOGY_RECORD: "UPSERT_PSYCHOLOGY_RECORD",
  EXPORT_CLINICAL_RECORD: "EXPORT_CLINICAL_RECORD",
  VIEW_SENSITIVE_RECORD: "VIEW_SENSITIVE_RECORD",
  ASSIGN_PATIENT_PRACTITIONER: "ASSIGN_PATIENT_PRACTITIONER",
  VERIFY_LICENSE: "VERIFY_LICENSE",
  DELETE_LICENSE: "DELETE_LICENSE",
  SOFT_DELETE: "SOFT_DELETE",
  HARD_DELETE: "HARD_DELETE",
  FORBIDDEN_ACCESS: "FORBIDDEN_ACCESS",
  APPOINTMENT_CONFLICT: "APPOINTMENT_CONFLICT",
  UPSERT_PRACTICE: "UPSERT_PRACTICE",
  SUBMIT_QUESTIONNAIRE: "SUBMIT_QUESTIONNAIRE",
  TRIAGE_QUESTIONNAIRE: "TRIAGE_QUESTIONNAIRE",
  SEND_APPOINTMENT_REMINDER: "SEND_APPOINTMENT_REMINDER",
  UPDATE_PERIODONTOGRAM: "UPDATE_PERIODONTOGRAM",
  EXPORT_FHIR_BUNDLE: "EXPORT_FHIR_BUNDLE",
} as const

export type AuditActionType = (typeof AUDIT_ACTIONS)[keyof typeof AUDIT_ACTIONS]

export interface AuthenticatedActorResult {
  supabase: Awaited<ReturnType<typeof createClient>>
  actor: ActorContext & {
    full_name: string
    ip_address: string | null
    user_agent: string | null
  }
}

export interface AuditEventInput {
  actionType: AuditActionType
  targetTable: string
  targetRecordId?: string | null
  ipAddress?: string | null
  metadata?: Record<string, unknown>
}

export function isSystemAdminActor(
  actor: Pick<ActorContext, "role" | "is_active"> &
    Partial<Pick<ActorContext, "id" | "is_department_head">>
): boolean {
  return (
    Boolean(actor.is_active) &&
    String(actor.role ?? "")
      .trim()
      .toUpperCase() === "SYSTEM_ADMIN"
  )
}

async function resolveUserAgent(): Promise<string | null> {
  try {
    const hdrs = await headers()
    const ua = hdrs.get("user-agent")
    return ua ? ua.slice(0, 512) : null
  } catch {
    return null
  }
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

  const { data: extraSpecialties } = await supabase
    .from("practitioner_specialties")
    .select("specialty")
    .eq("practitioner_id", user.id)

  const specialties = Array.from(
    new Set(
      [
        profile.specialty,
        ...(extraSpecialties ?? []).map((row) => row.specialty),
      ]
        .map((s) =>
          String(s ?? "")
            .trim()
            .toUpperCase()
        )
        .filter(Boolean)
    )
  )

  const [ipAddress, userAgent] = await Promise.all([
    getClientIpAddress(),
    resolveUserAgent(),
  ])

  if (ipAddress) {
    try {
      await supabase.rpc("set_audit_client_ip", { p_ip: ipAddress })
    } catch {
      // Non-fatal if RPC is not deployed in a given environment
    }
  }

  return {
    supabase,
    actor: {
      id: profile.id,
      full_name: profile.full_name,
      email: profile.email ?? user.email ?? null,
      role: profile.role,
      specialty: profile.specialty,
      specialties,
      is_active: profile.is_active,
      is_department_head: Boolean(profile.is_department_head),
      ip_address: ipAddress,
      user_agent: userAgent,
    },
  }
}

export async function logAuditEvent(
  supabase: Awaited<ReturnType<typeof createClient>>,
  event: AuditEventInput,
  fallbackIp?: string | null
): Promise<void> {
  const resolvedIp =
    event.ipAddress ?? fallbackIp ?? (await getClientIpAddress())

  const { error } = await supabase.rpc("record_security_audit_event", {
    p_action_type: event.actionType,
    p_target_table: event.targetTable,
    p_target_record_id: event.targetRecordId ?? null,
    p_ip_address: resolvedIp,
    p_metadata: event.metadata ?? {},
  })

  if (error) {
    // Keep audit logging non-blocking for primary flows unless strict failure is required
    console.error("Failed to record security audit event:", error.message)
  }
}

export async function requireDomainOperation(
  domain: ClinicalDomain,
  operation: "view" | "create" | "update" | "delete",
  options?: {
    ownerPractitionerId?: string | null
    isAssignedToPatient?: boolean
    isOwnPatientRecord?: boolean
    recordSpecialty?: string | null
    targetRecordId?: string | null
    auditDenied?: boolean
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
    if (options?.auditDenied) {
      await logAuditEvent(
        auth.supabase,
        {
          actionType: AUDIT_ACTIONS.FORBIDDEN_ACCESS,
          targetTable: domain,
          targetRecordId: options.targetRecordId ?? null,
          ipAddress: auth.actor.ip_address,
          metadata: {
            deniedOperation: operation,
            domain,
            actorRole: auth.actor.role,
            actorSpecialty: auth.actor.specialty,
            actorSpecialties: auth.actor.specialties,
          },
        },
        auth.actor.ip_address
      )
    }

    throw new Error(
      `Forbidden: Insufficient ${operation.toUpperCase()} permissions for ${domain}.`
    )
  }

  return { ...auth, scope }
}
