"use server"

/**
 * @file loyalty.ts
 * @description Server actions and internal dispatch helpers for awarding
 * patient engagement points, updating care tiers, issuing courtesy vouchers,
 * and emitting Zero-PHI `REWARD_UNLOCKED` notifications.
 */

import { dispatchDomainEvent } from "@/lib/notifications/dispatch"
import type {
  EngagementAwardResult,
  PatientEngagementEventType,
  PatientLoyaltyTier,
} from "@/lib/loyalty/types"
import type { createClient } from "@/lib/supabase/server"

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>

const DEFAULT_NOOP_RESULT: EngagementAwardResult = {
  awarded: false,
  pointsAdded: 0,
  totalPoints: 0,
  previousTier: "STANDARD",
  newTier: "STANDARD",
  tierUpgraded: false,
  schedulingPriority: 0,
  voucherCode: null,
  discountValue: null,
  grantId: null,
}

/**
 * Non-blocking helper invoked by appointments & questionnaire actions.
 * Credits points idempotently via `award_patient_engagement_rpc` and dispatches
 * a Zero-PHI `REWARD_UNLOCKED` notification whenever a courtesy voucher is issued.
 */
export async function awardPatientEngagementPoints(params: {
  supabase: SupabaseServerClient
  patientId: string | null | undefined
  patientUserId: string | null | undefined
  actorUserId?: string | null
  eventType: PatientEngagementEventType
  points: number
  referenceTable?: string | null
  referenceId?: string | null
  dedupeKey: string
  voucherTitle?: string
}): Promise<EngagementAwardResult> {
  if (!params.patientId || params.points <= 0 || !params.dedupeKey) {
    return DEFAULT_NOOP_RESULT
  }

  try {
    const { data, error } = await params.supabase.rpc(
      "award_patient_engagement_rpc",
      {
        p_patient_id: params.patientId,
        p_user_id: params.patientUserId ?? null,
        p_event_type: params.eventType,
        p_points: params.points,
        p_reference_table: params.referenceTable ?? null,
        p_reference_id: params.referenceId ?? null,
        p_dedupe_key: params.dedupeKey,
        p_issue_voucher: false,
        p_voucher_discount_pct: 5,
        p_voucher_title:
          params.voucherTitle ?? "Vitalis Loyalty Courtesy Voucher",
        p_voucher_valid_days: 60,
      }
    )

    if (error || !data || typeof data !== "object") {
      return DEFAULT_NOOP_RESULT
    }

    const raw = data as Record<string, unknown>
    const result: EngagementAwardResult = {
      awarded: Boolean(raw.awarded),
      duplicate: Boolean(raw.duplicate),
      pointsAdded: Number(raw.points_added ?? 0),
      totalPoints: Number(raw.total_points ?? 0),
      previousTier: (raw.previous_tier as PatientLoyaltyTier) ?? "STANDARD",
      newTier: (raw.new_tier as PatientLoyaltyTier) ?? "STANDARD",
      tierUpgraded: Boolean(raw.tier_upgraded),
      schedulingPriority: Number(raw.scheduling_priority ?? 0),
      voucherCode:
        typeof raw.voucher_code === "string" && raw.voucher_code.length > 0
          ? raw.voucher_code
          : null,
      discountValue:
        typeof raw.discount_value === "number"
          ? raw.discount_value
          : raw.discount_value != null
            ? Number(raw.discount_value)
            : null,
      grantId: typeof raw.grant_id === "string" ? raw.grant_id : null,
    }

    if (result.awarded && result.voucherCode && params.patientUserId) {
      await dispatchDomainEvent({
        supabase: params.supabase,
        eventType: "REWARD_UNLOCKED",
        recipientUserIds: [params.patientUserId],
        actorUserId: params.actorUserId ?? null,
        excludeActor: false, // Patient may earn voucher directly by submitting own questionnaire
        params: {
          tierLabel: result.newTier.replace("_", " "),
          voucherCode: result.voucherCode,
          discountLabel: `${result.discountValue ?? 5}% OFF`,
        },
        actionUrl: "/dashboard#portal-feedback",
        referenceTable: "patient_reward_grants",
        referenceId: result.grantId ?? params.referenceId ?? null,
        dedupeKey: `reward:unlocked:${result.voucherCode}`,
      })
    }

    return result
  } catch (err) {
    // Non-blocking: degrades gracefully if migration hasn't been applied yet
    console.warn("[loyalty] Skipped engagement award:", err)
    return DEFAULT_NOOP_RESULT
  }
}
