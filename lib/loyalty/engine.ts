/**
 * @file engine.ts
 * @description Pure, unit-testable Patient Engagement & Loyalty Ranking rules.
 *
 * Clinical-Ethics Principles:
 * 1. Rewards PARTICIPATION (never positive ratings) so CSAT remains unbiased.
 * 2. Enforces deterministic idempotency keys (`dedupeKey`) against farming.
 * 3. Scheduling priority applies strictly to administrative perks (waitlist &
 *    preferred slots), never overriding medical urgency.
 */

import type { PatientLoyaltyTier } from "@/lib/loyalty/types"
import type { QuestionnairePurpose } from "@/lib/questionnaire/types"

export interface LoyaltyTierDefinition {
  tier: PatientLoyaltyTier
  minPoints: number
  schedulingPriority: number
  tierUpgradeVoucherPct: number
}

export const LOYALTY_TIER_LADDER: readonly LoyaltyTierDefinition[] = [
  {
    tier: "STANDARD",
    minPoints: 0,
    schedulingPriority: 0,
    tierUpgradeVoucherPct: 0,
  },
  {
    tier: "SILVER",
    minPoints: 100,
    schedulingPriority: 1,
    tierUpgradeVoucherPct: 5,
  },
  {
    tier: "GOLD",
    minPoints: 250,
    schedulingPriority: 2,
    tierUpgradeVoucherPct: 10,
  },
  {
    tier: "PRIORITY_CARE",
    minPoints: 500,
    schedulingPriority: 3,
    tierUpgradeVoucherPct: 15,
  },
] as const

export interface ResolvedLoyaltyTierProgress {
  tier: PatientLoyaltyTier
  schedulingPriority: number
  nextTier: PatientLoyaltyTier | null
  nextTierMinPoints: number | null
  pointsToNextTier: number
  progressPct: number
}

export function resolveLoyaltyTier(
  totalPoints: number
): ResolvedLoyaltyTierProgress {
  const safePoints = Math.max(0, Math.floor(Number(totalPoints) || 0))
  let currentIndex = 0

  for (let i = 0; i < LOYALTY_TIER_LADDER.length; i++) {
    if (safePoints >= LOYALTY_TIER_LADDER[i].minPoints) {
      currentIndex = i
    }
  }

  const current = LOYALTY_TIER_LADDER[currentIndex]
  const next = LOYALTY_TIER_LADDER[currentIndex + 1] ?? null

  if (!next) {
    return {
      tier: current.tier,
      schedulingPriority: current.schedulingPriority,
      nextTier: null,
      nextTierMinPoints: null,
      pointsToNextTier: 0,
      progressPct: 100,
    }
  }

  const span = Math.max(1, next.minPoints - current.minPoints)
  const gained = safePoints - current.minPoints
  const progressPct = Math.max(
    0,
    Math.min(100, Math.round((gained / span) * 100))
  )

  return {
    tier: current.tier,
    schedulingPriority: current.schedulingPriority,
    nextTier: next.tier,
    nextTierMinPoints: next.minPoints,
    pointsToNextTier: Math.max(0, next.minPoints - safePoints),
    progressPct,
  }
}

/**
 * Computes ethics-safe participation points for a completed questionnaire.
 * Deliberately ignores CSAT rating value so critical feedback earns the exact
 * same reward as glowing feedback.
 */
export function resolveQuestionnaireEngagementPoints(params: {
  purpose: QuestionnairePurpose
  hasLinkedAppointment?: boolean
}): number {
  switch (params.purpose) {
    case "SATISFACTION":
      return params.hasLinkedAppointment ? 50 : 30
    case "RECOMMENDATION":
    case "COMPLAINT":
    case "SERVICE_REQUEST":
      return 25
    case "DOUBT_INQUIRY":
      return 15
    case "FAQ_TRIAGE":
      return 0
    default:
      return 0
  }
}

/**
 * Builds an anti-farming deterministic deduplication key:
 * - Appointment-linked CSAT: once per `(patientId, appointmentId)`
 * - General portal questionnaires: at most once per calendar month per `(patientId, templateSlug)`
 */
export function buildQuestionnaireRewardDedupeKey(params: {
  patientId: string
  templateSlug: string
  entityType?: string | null
  entityId?: string | null
  now?: Date
}): string {
  if (params.entityType === "APPOINTMENT" && params.entityId) {
    return `reward:questionnaire:appointment:${params.patientId}:${params.entityId}`
  }
  const date = params.now ?? new Date()
  const monthKey = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`
  return `reward:questionnaire:monthly:${params.patientId}:${params.templateSlug}:${monthKey}`
}

export function buildAppointmentCompletionDedupeKey(
  patientId: string,
  appointmentId: string
): string {
  return `reward:appointment:completed:${patientId}:${appointmentId}`
}
