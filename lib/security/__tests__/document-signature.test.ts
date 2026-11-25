import { describe, expect, it } from "vitest"
import {
  generateDocumentSignatureHash,
  verifyDocumentSignatureHash,
} from "@/lib/security/document-signature"

const BASE_PAYLOAD = {
  documentId: "doc-001",
  documentType: "PSYCHOLOGY_REPORT" as const,
  signerId: "prac-123",
  signedAt: "2026-11-25T11:00:00.000Z",
  content: {
    correlativeCode: "INF-2026-0001",
    primaryDiagnosis: "Trastorno de ansiedad generalizada",
    recommendations: ["Psicoterapia cognitivo-conductual", "Higiene del sueño"],
    areas: {
      mood: "Eutímico",
      orientation: "Conservada",
    },
  },
}

describe("lib/security/document-signature (Canonical SHA-256)", () => {
  it("produces a deterministic 64-char lowercase SHA-256 hex digest", () => {
    const hash1 = generateDocumentSignatureHash(BASE_PAYLOAD)
    const hash2 = generateDocumentSignatureHash(BASE_PAYLOAD)

    expect(hash1).toMatch(/^[0-9a-f]{64}$/)
    expect(hash1).toBe(hash2)
  })

  it("is invariant to object key insertion order at any nesting depth", () => {
    const reordered = {
      content: {
        areas: {
          orientation: "Conservada",
          mood: "Eutímico",
        },
        recommendations: [
          "Psicoterapia cognitivo-conductual",
          "Higiene del sueño",
        ],
        primaryDiagnosis: "Trastorno de ansiedad generalizada",
        correlativeCode: "INF-2026-0001",
      },
      signedAt: "2026-11-25T11:00:00.000Z",
      signerId: "prac-123",
      documentType: "PSYCHOLOGY_REPORT" as const,
      documentId: "doc-001",
    }

    expect(generateDocumentSignatureHash(reordered)).toBe(
      generateDocumentSignatureHash(BASE_PAYLOAD)
    )
  })

  it("is sensitive to array element ordering and every payload field", () => {
    const baseline = generateDocumentSignatureHash(BASE_PAYLOAD)

    expect(
      generateDocumentSignatureHash({
        ...BASE_PAYLOAD,
        documentId: "doc-002",
      })
    ).not.toBe(baseline)

    expect(
      generateDocumentSignatureHash({
        ...BASE_PAYLOAD,
        documentType: "DENTAL_INFORMED_CONSENT",
      })
    ).not.toBe(baseline)

    expect(
      generateDocumentSignatureHash({
        ...BASE_PAYLOAD,
        signerId: "prac-999",
      })
    ).not.toBe(baseline)

    expect(
      generateDocumentSignatureHash({
        ...BASE_PAYLOAD,
        signedAt: "2026-11-25T11:00:01.000Z",
      })
    ).not.toBe(baseline)

    expect(
      generateDocumentSignatureHash({
        ...BASE_PAYLOAD,
        content: {
          ...BASE_PAYLOAD.content,
          recommendations: [
            "Higiene del sueño",
            "Psicoterapia cognitivo-conductual",
          ],
        },
      })
    ).not.toBe(baseline)
  })

  it("matches JSON/JSONB round-trip semantics for undefined keys, arrays, and Date values", () => {
    const withUndefinedKeys = generateDocumentSignatureHash({
      ...BASE_PAYLOAD,
      content: {
        a: 1,
        b: undefined,
        nested: { keep: true, drop: undefined },
        list: [1, undefined, 3],
      },
    })

    const afterJsonRoundTrip = generateDocumentSignatureHash({
      ...BASE_PAYLOAD,
      content: {
        a: 1,
        nested: { keep: true },
        list: [1, null, 3],
      },
    })

    expect(withUndefinedKeys).toBe(afterJsonRoundTrip)

    // Distinct Date objects must not collapse to identical `{}` hashes
    const dateA = generateDocumentSignatureHash({
      ...BASE_PAYLOAD,
      content: { evaluatedAt: new Date("2026-01-01T00:00:00.000Z") },
    })
    const dateB = generateDocumentSignatureHash({
      ...BASE_PAYLOAD,
      content: { evaluatedAt: new Date("2026-06-15T12:00:00.000Z") },
    })
    const dateAIso = generateDocumentSignatureHash({
      ...BASE_PAYLOAD,
      content: { evaluatedAt: "2026-01-01T00:00:00.000Z" },
    })

    expect(dateA).not.toBe(dateB)
    expect(dateA).toBe(dateAIso)
  })

  it("handles Unicode, quotes, newlines, booleans, numbers, nulls, and empty collections", () => {
    const hash = generateDocumentSignatureHash({
      documentId: "consent-42",
      documentType: "DENTAL_INFORMED_CONSENT",
      signerId: "dentist-7",
      signedAt: "2026-11-25T12:34:56.789Z",
      content: {
        patientName: 'José "Pepe" Núñez',
        notes: "Línea 1\nLínea 2\t🦷",
        giveConsent: true,
        stillOnTreatment: false,
        toothFdi: 36,
        abandonment: null,
        extra: {},
        items: [],
      },
    })

    expect(hash).toMatch(/^[0-9a-f]{64}$/)
  })

  describe("verifyDocumentSignatureHash", () => {
    it("returns true for matching hash (case-insensitive & trimmed)", () => {
      const hash = generateDocumentSignatureHash(BASE_PAYLOAD)

      expect(verifyDocumentSignatureHash(BASE_PAYLOAD, hash)).toBe(true)
      expect(
        verifyDocumentSignatureHash(BASE_PAYLOAD, `  ${hash.toUpperCase()}  `)
      ).toBe(true)
    })

    it("returns false for tampered content or malformed hashes without throwing", () => {
      const hash = generateDocumentSignatureHash(BASE_PAYLOAD)
      const alteredHash = (hash[0] === "a" ? "b" : "a") + hash.slice(1)

      expect(
        verifyDocumentSignatureHash(
          {
            ...BASE_PAYLOAD,
            content: {
              ...BASE_PAYLOAD.content,
              primaryDiagnosis: "Tampered diagnosis",
            },
          },
          hash
        )
      ).toBe(false)

      expect(verifyDocumentSignatureHash(BASE_PAYLOAD, alteredHash)).toBe(false)
      expect(verifyDocumentSignatureHash(BASE_PAYLOAD, "")).toBe(false)
      expect(verifyDocumentSignatureHash(BASE_PAYLOAD, "not-a-hash")).toBe(
        false
      )
      expect(verifyDocumentSignatureHash(BASE_PAYLOAD, hash.slice(0, 63))).toBe(
        false
      )
      expect(verifyDocumentSignatureHash(BASE_PAYLOAD, `${hash}0`)).toBe(false)
      expect(verifyDocumentSignatureHash(BASE_PAYLOAD, "z".repeat(64))).toBe(
        false
      )
    })
  })
})
