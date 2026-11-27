import { describe, expect, it } from "vitest"
import { sanitizeNotificationParams } from "@/lib/notifications/catalog"
import { resolveTargetExternalChannels } from "@/lib/notifications/policy"
import { getVitalisQuestionnairePresets } from "@/lib/questionnaire/presets/vitalis"
import {
  computeQuestionnaireMetrics,
  evaluateQuestionCondition,
  getVisibleQuestions,
  partitionSubmissionAnswers,
  resolveMatchedFaqs,
} from "@/lib/questionnaire/scoring"

describe("questionnaire engine — conditional branching & presets", () => {
  it("provides matching bilingual ES/EN Vitalis presets across all core purposes", () => {
    const es = getVitalisQuestionnairePresets("es")
    const en = getVitalisQuestionnairePresets("en")

    expect(es.length).toBeGreaterThanOrEqual(4)
    expect(es.map((p) => p.slug)).toEqual(en.map((p) => p.slug))
    expect(es.map((p) => p.purpose)).toEqual(en.map((p) => p.purpose))
  })

  it("evaluates conditional visibility dynamically and excludes hidden/skipped items", () => {
    const servicePreset = getVitalisQuestionnairePresets("en").find(
      (p) => p.slug === "clinical-service-request"
    )!

    const hiddenItems = getVisibleQuestions(servicePreset.items, {
      request_type: "treatment_quote",
    })
    expect(hiddenItems.some((q) => q.id === "req-window")).toBe(false)

    const visibleItems = getVisibleQuestions(servicePreset.items, {
      request_type: "new_appointment",
    })
    expect(visibleItems.some((q) => q.id === "req-window")).toBe(true)

    const windowQuestion = servicePreset.items.find(
      (q) => q.id === "req-window"
    )!
    expect(
      evaluateQuestionCondition(windowQuestion, {
        request_type: "new_appointment",
      })
    ).toBe(true)
    expect(
      evaluateQuestionCondition(windowQuestion, {
        request_type: "partner_coverage",
      })
    ).toBe(false)
  })
})

describe("questionnaire engine — CSAT scoring, escalation & FAQ resolution", () => {
  it("computes weighted CSAT scores and escalates scores below 60", () => {
    const csatPreset = getVitalisQuestionnairePresets("en").find(
      (p) => p.slug === "post-appointment-csat"
    )!

    const high = computeQuestionnaireMetrics(csatPreset, {
      overall_experience: "excellent",
      portal_and_billing_clarity: "very_clear",
    })
    expect(high.computedScore).toBe(100)
    expect(high.shouldEscalate).toBe(false)

    const low = computeQuestionnaireMetrics(csatPreset, {
      overall_experience: "neutral",
      portal_and_billing_clarity: "confusing",
    })
    expect(low.computedScore).toBe(43)
    expect(low.shouldEscalate).toBe(true)
  })

  it("always escalates COMPLAINT submissions", () => {
    const complaintPreset = getVitalisQuestionnairePresets("es").find(
      (p) => p.purpose === "COMPLAINT"
    )!

    const metrics = computeQuestionnaireMetrics(complaintPreset, {
      issue_area: "portal_usability",
      complaint_details: "Detalle de prueba",
    })
    expect(metrics.shouldEscalate).toBe(true)
  })

  it("resolves instant FAQ answers for FAQ_TRIAGE selections", () => {
    const faqPreset = getVitalisQuestionnairePresets("en").find(
      (p) => p.purpose === "FAQ_TRIAGE"
    )!

    const matches = resolveMatchedFaqs(faqPreset.items, {
      faq_topic: ["sha256_consent", "cancel_reschedule"],
    })
    expect(matches).toHaveLength(2)
    expect(matches[0].answer).toMatch(/SHA-256/i)
    expect(matches[1].answer).toMatch(/0\.00/i)
  })

  it("partitions sensitive freeform notes away from structured answers and drops skipped items", () => {
    const csatPreset = getVitalisQuestionnairePresets("en").find(
      (p) => p.slug === "post-appointment-csat"
    )!

    const { structuredAnswers, sensitiveNotes } = partitionSubmissionAnswers(
      csatPreset.items,
      {
        overall_experience: "good",
        portal_and_billing_clarity: "very_clear",
        improvement_note: "Waiting room was warm.",
      },
      new Set(["csat-clarity"])
    )

    expect(structuredAnswers).toEqual({ overall_experience: "good" })
    expect(sensitiveNotes).toContain("Waiting room was warm.")
  })
})

describe("questionnaire engine — Zero-PHI notification contract", () => {
  it("enforces allowlists and rejects PHI keys on questionnaire notification events", () => {
    const safe = sanitizeNotificationParams("QUESTIONNAIRE_LOW_CSAT", {
      scoreLabel: "40/100",
      templateSlug: "post-appointment-csat",
      referenceCode: "A1B2C3D4",
      extraIgnored: "x",
    })
    expect(safe).toEqual({
      scoreLabel: "40/100",
      templateSlug: "post-appointment-csat",
      referenceCode: "A1B2C3D4",
    })

    expect(() =>
      sanitizeNotificationParams("QUESTIONNAIRE_ESCALATED", {
        purpose: "COMPLAINT",
        referenceCode: "A1B2C3D4",
        diagnosis: "should-block",
      })
    ).toThrow(/Zero-PHI Guard/i)
  })

  it("bypasses user mute for escalated complaints and low CSAT alerts", () => {
    const escalated = resolveTargetExternalChannels({
      eventType: "QUESTIONNAIRE_ESCALATED",
      enabledSystemChannels: ["EMAIL", "WEB_PUSH"],
      preferences: {
        email_enabled: false,
        web_push_enabled: false,
        muted_categories: ["ISSUE"],
      },
    })
    expect(escalated).toEqual(["EMAIL", "WEB_PUSH"])

    const lowCsat = resolveTargetExternalChannels({
      eventType: "QUESTIONNAIRE_LOW_CSAT",
      enabledSystemChannels: ["EMAIL", "WEB_PUSH"],
      preferences: {
        email_enabled: true,
        email_digest_frequency: "IMMEDIATE",
        web_push_enabled: true,
        muted_categories: ["VALIDATION"],
      },
    })
    expect(lowCsat).toEqual(["EMAIL", "WEB_PUSH"])
  })
})
