/**
 * @file appointment-reminders.ts
 * @description Pure reminder eligibility, deterministic deduplication helpers,
 * and background sweep runner for 24-hour automatic appointment reminders.
 * Runs internal-first today (`IN_APP`) and automatically fans out to external
 * channels (`EMAIL`, `WHATSAPP`, `WEB_PUSH`, `GOOGLE_CALENDAR`) via
 * `dispatchDomainEvent()` as soon as those adapters are enabled.
 */

import type { SupabaseClient } from "@supabase/supabase-js"
import { dispatchDomainEvent } from "@/lib/notifications/dispatch"

export const REMINDER_ELIGIBLE_STATUSES = new Set(["SCHEDULED", "CONFIRMED"])

/** Default lead window: appointments starting between 1h and 25h from now. */
export const DEFAULT_REMINDER_MIN_LEAD_MINUTES = 60
export const DEFAULT_REMINDER_MAX_LEAD_HOURS = 25

export interface ReminderCandidate {
  id: string
  patientId: string
  practitionerId: string
  status: string
  scheduledAt: string
  serviceType: string
  deletedAt?: string | null
  reminder24hSentAt?: string | null
}

export interface ReminderWindowOptions {
  now?: Date
  minLeadMinutes?: number
  maxLeadHours?: number
}

/**
 * Normalizes a timestamp into a canonical UTC minute key (`YYYY-MM-DDTHH:MMZ`)
 * so rescheduling an appointment naturally generates a fresh dedupe key.
 */
export function normalizeReminderScheduleKey(scheduledAtIso: string): string {
  const parsed = Date.parse(scheduledAtIso)
  if (Number.isNaN(parsed)) {
    return scheduledAtIso.trim().slice(0, 16)
  }
  return new Date(parsed).toISOString().slice(0, 16) + "Z"
}

/**
 * Builds deterministic Zero-PHI dedupe keys for automatic 24h reminders
 * (once per appointment per scheduled slot) and manual specialist reminders
 * (rate-limited to one per UTC hour bucket to prevent accidental double-clicks).
 */
export function buildAppointmentReminderDedupeKey(params: {
  appointmentId: string
  scheduledAt: string
  kind: "auto_24h" | "manual"
  now?: Date
}): string {
  const scheduleKey = normalizeReminderScheduleKey(params.scheduledAt)
  if (params.kind === "auto_24h") {
    return `appointment:reminder_24h:${params.appointmentId}:${scheduleKey}`
  }
  const hourBucket = (params.now ?? new Date()).toISOString().slice(0, 13)
  return `appointment:reminder_manual:${params.appointmentId}:${hourBucket}`
}

/**
 * Evaluates whether an appointment falls inside the automatic 24h reminder
 * window and is still active (`SCHEDULED` or `CONFIRMED`, not soft-deleted).
 */
export function isAppointmentEligibleFor24hReminder(
  candidate: ReminderCandidate,
  options: ReminderWindowOptions = {}
): boolean {
  if (candidate.deletedAt) return false
  const normalizedStatus = String(candidate.status ?? "")
    .trim()
    .toUpperCase()
  if (!REMINDER_ELIGIBLE_STATUSES.has(normalizedStatus)) return false

  const scheduledMs = Date.parse(candidate.scheduledAt)
  if (Number.isNaN(scheduledMs)) return false

  const nowMs = (options.now ?? new Date()).getTime()
  const minLeadMs =
    (options.minLeadMinutes ?? DEFAULT_REMINDER_MIN_LEAD_MINUTES) * 60_000
  const maxLeadMs =
    (options.maxLeadHours ?? DEFAULT_REMINDER_MAX_LEAD_HOURS) * 3_600_000

  const deltaMs = scheduledMs - nowMs
  return deltaMs >= minLeadMs && deltaMs <= maxLeadMs
}

/**
 * Evaluates whether a specialist/admin can manually send a reminder for a
 * given appointment (must be upcoming and `SCHEDULED` or `CONFIRMED`).
 */
export function isAppointmentEligibleForManualReminder(
  candidate: Pick<ReminderCandidate, "status" | "scheduledAt" | "deletedAt">,
  now: Date = new Date()
): boolean {
  if (candidate.deletedAt) return false
  const normalizedStatus = String(candidate.status ?? "")
    .trim()
    .toUpperCase()
  if (!REMINDER_ELIGIBLE_STATUSES.has(normalizedStatus)) return false
  const scheduledMs = Date.parse(candidate.scheduledAt)
  if (Number.isNaN(scheduledMs)) return false
  return scheduledMs > now.getTime()
}

export function formatReminderDateLabel(scheduledAtIso: string): string {
  const parsed = Date.parse(scheduledAtIso)
  if (Number.isNaN(parsed)) {
    return String(scheduledAtIso).slice(0, 16).replace("T", " ")
  }
  return new Date(parsed).toISOString().slice(0, 16).replace("T", " ") + " UTC"
}

export interface RunDueRemindersResult {
  windowStartIso: string
  windowEndIso: string
  scanned: number
  eligible: number
  dispatched: number
  skippedNoPortalAccount: number
  skippedDuplicate: number
  dryRun: boolean
}

/**
 * Sweeps upcoming `SCHEDULED` / `CONFIRMED` appointments inside the 24h lead
 * window and dispatches `APPOINTMENT_REMINDER_24H` through `dispatchDomainEvent`.
 * Intended to be invoked by `/api/cron/appointment-reminders` using a
 * service-role Supabase client (`createAdminClient()`).
 */
export async function runDueAppointmentReminders(params: {
  supabase: SupabaseClient
  now?: Date
  minLeadMinutes?: number
  maxLeadHours?: number
  dryRun?: boolean
}): Promise<RunDueRemindersResult> {
  const now = params.now ?? new Date()
  const minLeadMinutes =
    params.minLeadMinutes ?? DEFAULT_REMINDER_MIN_LEAD_MINUTES
  const maxLeadHours = params.maxLeadHours ?? DEFAULT_REMINDER_MAX_LEAD_HOURS
  const dryRun = Boolean(params.dryRun)

  const windowStartIso = new Date(
    now.getTime() + minLeadMinutes * 60_000
  ).toISOString()
  const windowEndIso = new Date(
    now.getTime() + maxLeadHours * 3_600_000
  ).toISOString()

  const { data: rows, error } = await params.supabase
    .from("appointments")
    .select(
      "id, patient_id, practitioner_id, service_type, status, scheduled_at, deleted_at"
    )
    .in("status", ["SCHEDULED", "CONFIRMED"])
    .is("deleted_at", null)
    .gte("scheduled_at", windowStartIso)
    .lte("scheduled_at", windowEndIso)
    .order("scheduled_at", { ascending: true })
    .limit(500)

  if (error || !rows || rows.length === 0) {
    return {
      windowStartIso,
      windowEndIso,
      scanned: 0,
      eligible: 0,
      dispatched: 0,
      skippedNoPortalAccount: 0,
      skippedDuplicate: 0,
      dryRun,
    }
  }

  const eligibleRows = rows.filter((row) =>
    isAppointmentEligibleFor24hReminder(
      {
        id: row.id,
        patientId: row.patient_id,
        practitionerId: row.practitioner_id,
        status: String(row.status ?? ""),
        scheduledAt: String(row.scheduled_at ?? ""),
        serviceType: String(row.service_type ?? "APPOINTMENT"),
        deletedAt: row.deleted_at,
      },
      { now, minLeadMinutes, maxLeadHours }
    )
  )

  const patientIds = Array.from(new Set(eligibleRows.map((r) => r.patient_id)))
  const practitionerIds = Array.from(
    new Set(eligibleRows.map((r) => r.practitioner_id))
  )

  const [{ data: patients }, { data: practitioners }] = await Promise.all([
    params.supabase
      .from("patients")
      .select("id, user_id")
      .in("id", patientIds)
      .is("deleted_at", null),
    params.supabase
      .from("profiles")
      .select("id, full_name")
      .in("id", practitionerIds),
  ])

  const patientUserMap = new Map<string, string>()
  for (const pt of patients ?? []) {
    if (typeof pt.user_id === "string" && pt.user_id.length > 0) {
      patientUserMap.set(pt.id, pt.user_id)
    }
  }

  const practitionerNameMap = new Map<string, string>()
  for (const pr of practitioners ?? []) {
    if (typeof pr.full_name === "string" && pr.full_name.length > 0) {
      practitionerNameMap.set(pr.id, pr.full_name)
    }
  }

  let dispatched = 0
  let skippedNoPortalAccount = 0
  let skippedDuplicate = 0

  for (const row of eligibleRows) {
    const recipientUserId = patientUserMap.get(row.patient_id)
    if (!recipientUserId) {
      skippedNoPortalAccount += 1
      continue
    }

    if (dryRun) {
      dispatched += 1
      continue
    }

    const dedupeKey = buildAppointmentReminderDedupeKey({
      appointmentId: row.id,
      scheduledAt: String(row.scheduled_at),
      kind: "auto_24h",
      now,
    })

    const result = await dispatchDomainEvent({
      supabase: params.supabase as Parameters<
        typeof dispatchDomainEvent
      >[0]["supabase"],
      eventType: "APPOINTMENT_REMINDER_24H",
      recipientUserIds: [recipientUserId],
      actorUserId: null,
      excludeActor: false,
      params: {
        practitionerName:
          practitionerNameMap.get(row.practitioner_id) ?? "Vitalis Specialist",
        dateLabel: formatReminderDateLabel(String(row.scheduled_at)),
        serviceType: String(row.service_type ?? "APPOINTMENT"),
      },
      actionUrl: "/dashboard/appointments",
      referenceTable: "appointments",
      referenceId: row.id,
      dedupeKey,
      groupKey: `appointment:${row.id}`,
    })

    if (result.dispatchedCount > 0) {
      dispatched += 1
      // Optional tracking columns (non-blocking if migration not applied yet)
      try {
        await params.supabase
          .from("appointments")
          .update({
            reminder_24h_sent_at: now.toISOString(),
            last_reminder_sent_at: now.toISOString(),
          })
          .eq("id", row.id)
      } catch {
        // Ignore if optional reminder tracking columns are not migrated yet
      }
    } else {
      skippedDuplicate += 1
    }
  }

  return {
    windowStartIso,
    windowEndIso,
    scanned: rows.length,
    eligible: eligibleRows.length,
    dispatched,
    skippedNoPortalAccount,
    skippedDuplicate,
    dryRun,
  }
}
