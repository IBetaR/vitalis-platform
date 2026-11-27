import { describe, expect, it } from "vitest"
import { sanitizeNotificationParams } from "@/lib/notifications/catalog"
import {
  buildAppointmentCompletionDedupeKey,
  buildQuestionnaireRewardDedupeKey,
  resolveLoyaltyTier,
  resolveQuestionnaireEngagementPoints,
} from "@/lib/loyalty/engine"

describe("loyalty engine — tier progression & scheduling priority", () => {
  it("computes accurate tiers, scheduling priority, and progress percentages", () => {
    expect(resolveLoyaltyTier(0)).toEqual({
      tier: "STANDARD",
      schedulingPriority: 0,
      nextTier: "SILVER",
      nextTierMinPoints: 100,
      pointsToNextTier: 100,
      progressPct: 0,
    })

    expect(resolveLoyaltyTier(50)).toMatchObject({
      tier: "STANDARD",
      schedulingPriority: 0,
      nextTier: "SILVER",
      pointsToNextTier: 50,
      progressPct: 50,
    })

    expect(resolveLoyaltyTier(100)).toMatchObject({
      tier: "SILVER",
      schedulingPriority: 1,
      nextTier: "GOLD",
      pointsToNextTier: 150,
      progressPct: 0,
    })

    expect(resolveLoyaltyTier(250)).toMatchObject({
      tier: "GOLD",
      schedulingPriority: 2,
      nextTier: "PRIORITY_CARE",
      pointsToNextTier: 250,
      progressPct: 0,
    })

    expect(resolveLoyaltyTier(600)).toEqual({
      tier: "PRIORITY_CARE",
      schedulingPriority: 3,
      nextTier: null,
      nextTierMinPoints: null,
      pointsToNextTier: 0,
      progressPct: 100,
    })
  })
})

describe("loyalty engine — ethics-safe points & anti-farming dedupe keys", () => {
  it("rewards participation equally without depending on positive ratings", () => {
    expect(
      resolveQuestionnaireEngagementPoints({
        purpose: "SATISFACTION",
        hasLinkedAppointment: true,
      })
    ).toBe(50)
    expect(
      resolveQuestionnaireEngagementPoints({
        purpose: "COMPLAINT",
        hasLinkedAppointment: false,
      })
    ).toBe(25)
    expect(
      resolveQuestionnaireEngagementPoints({
        purpose: "FAQ_TRIAGE",
        hasLinkedAppointment: false,
      })
    ).toBe(0)
  })

  it("produces deterministic per-appointment and monthly cooldown dedupe keys", () => {
    expect(
      buildQuestionnaireRewardDedupeKey({
        patientId: "pt-1",
        templateSlug: "post-appointment-csat",
        entityType: "APPOINTMENT",
        entityId: "apt-99",
      })
    ).toBe("reward:questionnaire:appointment:pt-1:apt-99")

    expect(
      buildQuestionnaireRewardDedupeKey({
        patientId: "pt-1",
        templateSlug: "patient-complaints-and-suggestions",
        now: new Date("2026-11-27T15:00:00Z"),
      })
    ).toBe(
      "reward:questionnaire:monthly:pt-1:patient-complaints-and-suggestions:2026-11"
    )

    expect(buildAppointmentCompletionDedupeKey("pt-1", "apt-99")).toBe(
      "reward:appointment:completed:pt-1:apt-99"
    )
  })
})

describe("loyalty engine — Zero-PHI notification guards", () => {
  it("validates APPOINTMENT_COMPLETED_THANK_YOU and REWARD_UNLOCKED params strictly", () => {
    expect(
      sanitizeNotificationParams("APPOINTMENT_COMPLETED_THANK_YOU", {
        practitionerName: "Dr. Ana",
        dateLabel: "2026-11-27 15:00",
        ignoredField: "x",
      })
    ).toEqual({
      practitionerName: "Dr. Ana",
      dateLabel: "2026-11-27 15:00",
    })

    expect(
      sanitizeNotificationParams("REWARD_UNLOCKED", {
        tierLabel: "GOLD",
        voucherCode: "VIT-1234ABCD",
        discountLabel: "10% OFF",
      })
    ).toEqual({
      tierLabel: "GOLD",
      voucherCode: "VIT-1234ABCD",
      discountLabel: "10% OFF",
    })

    expect(() =>
      sanitizeNotificationParams("APPOINTMENT_COMPLETED_THANK_YOU", {
        practitionerName: "Dr. Ana",
        diagnosis: "phi-blocked",
      })
    ).toThrow(/Zero-PHI Guard/i)
  })
})
