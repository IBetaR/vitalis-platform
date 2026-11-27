import { describe, expect, it } from "vitest"
import {
  FORBIDDEN_PHI_PARAM_KEYS,
  sanitizeNotificationParams,
} from "@/lib/notifications/catalog"
import {
  computeOutboxBackoffMs,
  isWithinQuietHours,
  resolveTargetExternalChannels,
} from "@/lib/notifications/policy"
import {
  groupNotificationsByDay,
  resolveNotificationBubbleVariant,
} from "@/components/notifications/notification-ui-helpers"
import type { NotificationItem } from "@/lib/notifications/types"

describe("notifications core — Zero-PHI guard", () => {
  it("allows safe event-specific params and strips unknown non-PHI keys", () => {
    const clean = sanitizeNotificationParams("QUOTE_PROPOSED", {
      quoteNumber: "  Q-2026-0042  ",
      amountLabel: "ARS 125.000",
      unexpectedExtraKey: "ignored",
    })

    expect(clean).toEqual({
      quoteNumber: "Q-2026-0042",
      amountLabel: "ARS 125.000",
    })
  })

  it("throws when any forbidden PHI or secret key is passed", () => {
    const forbiddenSamples = [
      "diagnosis",
      "clinical_notes",
      "dni",
      "document_number",
      "consent_main_content",
      "password",
    ]

    for (const key of forbiddenSamples) {
      expect(FORBIDDEN_PHI_PARAM_KEYS.has(key)).toBe(true)
      expect(() =>
        sanitizeNotificationParams("CONSENT_ISSUED", {
          practitionerName: "Dr. Ana",
          [key]: "sensitive-value",
        })
      ).toThrow(/Zero-PHI Guard/i)
    }
  })
})

describe("notifications core — Quiet Hours", () => {
  it("returns false when disabled or missing", () => {
    expect(isWithinQuietHours(null, new Date("2026-11-27T02:00:00Z"))).toBe(
      false
    )
    expect(
      isWithinQuietHours(
        { enabled: false, start: "22:00", end: "07:00", timezone: "UTC" },
        new Date("2026-11-27T02:00:00Z")
      )
    ).toBe(false)
  })

  it("evaluates overnight quiet windows (22:00 -> 07:00 UTC) accurately", () => {
    const cfg = {
      enabled: true,
      start: "22:00",
      end: "07:00",
      timezone: "UTC",
    }

    expect(isWithinQuietHours(cfg, new Date("2026-11-27T23:30:00Z"))).toBe(true)
    expect(isWithinQuietHours(cfg, new Date("2026-11-27T06:59:00Z"))).toBe(true)
    expect(isWithinQuietHours(cfg, new Date("2026-11-27T07:00:00Z"))).toBe(
      false
    )
    expect(isWithinQuietHours(cfg, new Date("2026-11-27T15:00:00Z"))).toBe(
      false
    )
  })

  it("evaluates same-day quiet windows (13:00 -> 15:00 UTC) accurately", () => {
    const cfg = {
      enabled: true,
      start: "13:00",
      end: "15:00",
      timezone: "UTC",
    }

    expect(isWithinQuietHours(cfg, new Date("2026-11-27T13:30:00Z"))).toBe(true)
    expect(isWithinQuietHours(cfg, new Date("2026-11-27T12:59:00Z"))).toBe(
      false
    )
    expect(isWithinQuietHours(cfg, new Date("2026-11-27T15:00:00Z"))).toBe(
      false
    )
  })
})

describe("notifications core — External channel routing policy", () => {
  it("respects muted categories for non-critical events", () => {
    const channels = resolveTargetExternalChannels({
      eventType: "APPOINTMENT_CREATED",
      enabledSystemChannels: ["EMAIL", "GOOGLE_CALENDAR", "WHATSAPP"],
      preferences: {
        email_enabled: true,
        email_digest_frequency: "IMMEDIATE",
        muted_categories: ["APPOINTMENT"],
      },
    })

    expect(channels).toEqual([])
  })

  it("bypasses mute for CRITICAL alerts and CONSENT/QUOTE ACTION_REQUIRED events", () => {
    const consentChannels = resolveTargetExternalChannels({
      eventType: "CONSENT_ISSUED",
      enabledSystemChannels: ["EMAIL", "WEB_PUSH"],
      preferences: {
        email_enabled: true,
        email_digest_frequency: "IMMEDIATE",
        web_push_enabled: true,
        muted_categories: ["CONSENT"],
      },
    })
    expect(consentChannels).toEqual(["EMAIL", "WEB_PUSH"])

    const criticalChannels = resolveTargetExternalChannels({
      eventType: "PAYMENT_RECONCILIATION_MISMATCH",
      enabledSystemChannels: ["EMAIL", "WEB_PUSH"],
      preferences: {
        email_enabled: false,
        web_push_enabled: false,
        muted_categories: ["ISSUE"],
      },
    })
    expect(criticalChannels).toEqual(["EMAIL", "WEB_PUSH"])
  })

  it("requires explicit opt-in for WHATSAPP and WEB_PUSH", () => {
    const withoutOptIn = resolveTargetExternalChannels({
      eventType: "QUOTE_PROPOSED",
      enabledSystemChannels: ["EMAIL", "WHATSAPP", "WEB_PUSH"],
      preferences: {
        email_enabled: true,
        email_digest_frequency: "IMMEDIATE",
        web_push_enabled: false,
        whatsapp_enabled: true,
        whatsapp_opt_in_at: null,
        whatsapp_phone_e164: "+5491155551234",
      },
    })
    expect(withoutOptIn).toEqual(["EMAIL"])

    const withOptIn = resolveTargetExternalChannels({
      eventType: "QUOTE_PROPOSED",
      enabledSystemChannels: ["EMAIL", "WHATSAPP", "WEB_PUSH"],
      preferences: {
        email_enabled: true,
        email_digest_frequency: "IMMEDIATE",
        web_push_enabled: true,
        whatsapp_enabled: true,
        whatsapp_opt_in_at: "2026-11-27T12:00:00Z",
        whatsapp_phone_e164: "+5491155551234",
      },
    })
    expect(withOptIn).toEqual(["EMAIL", "WHATSAPP", "WEB_PUSH"])
  })
})

describe("notifications core — Outbox exponential backoff", () => {
  it("produces monotonically increasing delays with bounded jitter", () => {
    const d1 = computeOutboxBackoffMs(1, 0)
    const d2 = computeOutboxBackoffMs(2, 0)
    const d3 = computeOutboxBackoffMs(3, 0)
    const d4 = computeOutboxBackoffMs(4, 0)
    const d5 = computeOutboxBackoffMs(5, 0)
    const d6 = computeOutboxBackoffMs(6, 0)

    expect(d1).toBe(60_000)
    expect(d2).toBeGreaterThan(d1)
    expect(d3).toBeGreaterThan(d2)
    expect(d4).toBeGreaterThan(d3)
    expect(d5).toBeGreaterThan(d4)
    expect(d6).toBe(d5) // clamped at max schedule entry

    const withMaxJitter = computeOutboxBackoffMs(1, 1)
    expect(withMaxJitter).toBe(90_000)
  })
})

describe("notifications UI — shadcn AI Elements helpers", () => {
  it("maps severity and read state to semantic Bubble variants", () => {
    expect(
      resolveNotificationBubbleVariant({ severity: "CRITICAL", read_at: null })
    ).toBe("destructive")
    expect(
      resolveNotificationBubbleVariant({
        severity: "ACTION_REQUIRED",
        read_at: null,
      })
    ).toBe("tinted")
    expect(
      resolveNotificationBubbleVariant({ severity: "INFO", read_at: null })
    ).toBe("outline")
    expect(
      resolveNotificationBubbleVariant({
        severity: "ACTION_REQUIRED",
        read_at: "2026-11-27T12:00:00Z",
      })
    ).toBe("muted")
  })

  it("groups notifications into Today, Yesterday, and formatted Checkpoint buckets", () => {
    const now = new Date(2026, 10, 27, 15, 0, 0)
    const mkItem = (id: string, d: Date): NotificationItem => ({
      id,
      event_id: `evt-${id}`,
      recipient_user_id: "u1",
      actor_user_id: null,
      category: "APPOINTMENT",
      event_type: "APPOINTMENT_CREATED",
      severity: "INFO",
      title_key: "events.appointmentCreated.title",
      body_key: "events.appointmentCreated.body",
      params: {},
      action_url: "/dashboard/appointments",
      reference_table: "appointments",
      reference_id: id,
      dedupe_key: null,
      group_key: null,
      read_at: null,
      archived_at: null,
      created_at: d.toISOString(),
    })

    const groups = groupNotificationsByDay(
      [
        mkItem("1", new Date(2026, 10, 27, 14, 0, 0)),
        mkItem("2", new Date(2026, 10, 27, 9, 30, 0)),
        mkItem("3", new Date(2026, 10, 26, 18, 0, 0)),
        mkItem("4", new Date(2026, 10, 20, 10, 0, 0)),
      ],
      "en",
      { today: "Today", yesterday: "Yesterday" },
      now
    )

    expect(groups).toHaveLength(3)
    expect(groups[0].label).toBe("Today")
    expect(groups[0].items).toHaveLength(2)
    expect(groups[1].label).toBe("Yesterday")
    expect(groups[1].items).toHaveLength(1)
    expect(groups[2].items).toHaveLength(1)
  })
})
