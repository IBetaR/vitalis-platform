/**
 * @file types.ts
 * @description Domain types for Vitalis Platform's Patient Engagement Ranking,
 * Care Tiers, and Automatic Voucher & Special Offer Grants.
 */

export const PATIENT_LOYALTY_TIERS = [
  "STANDARD",
  "SILVER",
  "GOLD",
  "PRIORITY_CARE",
] as const

export type PatientLoyaltyTier = (typeof PATIENT_LOYALTY_TIERS)[number]

export type PatientEngagementEventType =
  | "APPOINTMENT_COMPLETED"
  | "QUESTIONNAIRE_COMPLETED"
  | "CONSENT_SIGNED_TIMELY"
  | "REFERRAL_CONVERTED"
  | "MANUAL_BONUS"

export type PatientRewardGrantStatus = "AVAILABLE" | "REDEEMED" | "EXPIRED"

export interface PatientLoyaltyProfile {
  patient_id: string
  total_points: number
  completed_questionnaires_count: number
  completed_appointments_count: number
  tier: PatientLoyaltyTier
  scheduling_priority: number
  last_activity_at: string
}

export interface PatientRewardGrant {
  id: string
  patient_id: string
  discount_code_id: string | null
  voucher_code: string
  title: string
  adjustment_type: string
  discount_mode: "PERCENTAGE" | "FIXED_AMOUNT" | "FULL_WAIVER"
  discount_value: number
  tier_unlocked: PatientLoyaltyTier
  status: PatientRewardGrantStatus
  expires_at: string | null
  redeemed_at: string | null
  created_at: string
}

export interface PatientLoyaltySnapshot {
  profile: PatientLoyaltyProfile
  rewards: PatientRewardGrant[]
  migrationPending?: boolean
}

export interface EngagementAwardResult {
  awarded: boolean
  duplicate?: boolean
  pointsAdded: number
  totalPoints: number
  previousTier: PatientLoyaltyTier
  newTier: PatientLoyaltyTier
  tierUpgraded: boolean
  schedulingPriority: number
  voucherCode: string | null
  discountValue: number | null
  grantId: string | null
}
