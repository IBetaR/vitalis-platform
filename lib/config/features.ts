/**
 * @file features.ts
 * @description Channel-gated feature flag registry for Vitalis Platform.
 * Allows experimental clinical/integration modules to be tested safely in
 * `dev` / `alpha` / `beta` channels before promotion to `stable` production,
 * with explicit `NEXT_PUBLIC_FF_<KEY>` environment overrides.
 */

import { APP_CHANNEL } from "@/lib/config/version"
import type { ReleaseChannel } from "@/lib/config/release"

/**
 * Channel stability rank: lower number = earlier/less-stable channel.
 * A flag with `maxChannel: "beta"` is enabled in `dev`, `alpha`, and `beta`,
 * and disabled in `rc` and `stable` unless explicitly overridden via env var.
 */
const CHANNEL_ORDER: Record<ReleaseChannel, number> = {
  dev: 0,
  alpha: 1,
  beta: 2,
  rc: 3,
  stable: 4,
}

export interface FeatureFlagDefinition {
  /** Highest (most stable) channel where this feature is enabled by default. */
  enabledUpTo: ReleaseChannel
  /** Optional `NEXT_PUBLIC_FF_*` override variable name. */
  envOverrideKey: string
  description: string
}

export const VITALIS_FEATURE_FLAGS = {
  auto24hAppointmentReminders: {
    enabledUpTo: "stable",
    envOverrideKey: "NEXT_PUBLIC_FF_AUTO_24H_REMINDERS",
    description:
      "Internal-first automatic 24-hour appointment reminder sweep & manual specialist trigger.",
  },
  universalQuestionnaires: {
    enabledUpTo: "stable",
    envOverrideKey: "NEXT_PUBLIC_FF_UNIVERSAL_QUESTIONNAIRES",
    description:
      "Universal CSAT, intake, and guided FAQ triage engine across portal and staff center.",
  },
  patientLoyaltyRewards: {
    enabledUpTo: "stable",
    envOverrideKey: "NEXT_PUBLIC_FF_PATIENT_LOYALTY_REWARDS",
    description:
      "Post-visit Thank-You CSAT invites, Care Tiers (SILVER/GOLD/PRIORITY_CARE), and auto-vouchers.",
  },
  externalEmailNotifications: {
    enabledUpTo: "beta",
    envOverrideKey: "NEXT_PUBLIC_FF_EXTERNAL_EMAIL_NOTIFICATIONS",
    description:
      "Phase 2 Zero-PHI transactional email delivery adapter (Resend/Postmark outbox drain).",
  },
  whatsappCloudNotifications: {
    enabledUpTo: "alpha",
    envOverrideKey: "NEXT_PUBLIC_FF_WHATSAPP_CLOUD_NOTIFICATIONS",
    description:
      "Phase 3 Meta WhatsApp Cloud API utility templates & two-way confirm/reschedule webhooks.",
  },
  googleCalendarTwoWaySync: {
    enabledUpTo: "alpha",
    envOverrideKey: "NEXT_PUBLIC_FF_GOOGLE_CALENDAR_SYNC",
    description:
      "Phase 4 two-way Google Calendar appointment and reminder synchronization.",
  },
  aiClinicalTriageAssistant: {
    enabledUpTo: "alpha",
    envOverrideKey: "NEXT_PUBLIC_FF_AI_CLINICAL_TRIAGE",
    description:
      "Experimental Zero-PHI intake classification & scheduling assistant for internal alpha testing.",
  },
} as const satisfies Record<string, FeatureFlagDefinition>

export type VitalisFeatureFlag = keyof typeof VITALIS_FEATURE_FLAGS

function parseBooleanOverride(raw: string | undefined): boolean | null {
  if (raw === undefined) return null
  const normalized = raw.trim().toLowerCase()
  if (normalized === "true" || normalized === "1" || normalized === "on") {
    return true
  }
  if (normalized === "false" || normalized === "0" || normalized === "off") {
    return false
  }
  return null
}

/**
 * Lightweight channel gate for ad-hoc UI/module checks without registering a
 * named flag (e.g. `isFeatureEnabledForChannel("beta")` is true on dev/alpha/beta).
 */
export function isFeatureEnabledForChannel(
  enabledUpTo: ReleaseChannel,
  activeChannel: ReleaseChannel = APP_CHANNEL
): boolean {
  return CHANNEL_ORDER[activeChannel] <= CHANNEL_ORDER[enabledUpTo]
}

/**
 * Evaluates whether a Vitalis feature flag is active for the current (or
 * specified) release channel, honoring explicit `NEXT_PUBLIC_FF_*` overrides.
 */
export function isFeatureEnabled(
  flag: VitalisFeatureFlag,
  options?: {
    channel?: ReleaseChannel
    env?: Record<string, string | undefined>
  }
): boolean {
  const def = VITALIS_FEATURE_FLAGS[flag]
  const envSource = options?.env ?? process.env
  const override = parseBooleanOverride(envSource[def.envOverrideKey])
  if (override !== null) {
    return override
  }

  return isFeatureEnabledForChannel(def.enabledUpTo, options?.channel)
}

export function getEnabledFeatures(options?: {
  channel?: ReleaseChannel
  env?: Record<string, string | undefined>
}): VitalisFeatureFlag[] {
  return (Object.keys(VITALIS_FEATURE_FLAGS) as VitalisFeatureFlag[]).filter(
    (flag) => isFeatureEnabled(flag, options)
  )
}
