import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  decryptClinicalData,
  decryptNullableClinicalData,
  encryptClinicalData,
  encryptNullableClinicalData,
  isEncryptedClinicalPayload,
} from "@/lib/security/encryption"

const TEST_KEY_A = "a".repeat(64)
const TEST_KEY_B = "b".repeat(64)
const MIXED_CASE_KEY =
  "0123456789abcdefABCDEF0123456789abcdefABCDEF0123456789abcdefABCD"

function flipFirstHexChar(hex: string): string {
  const first = hex[0].toLowerCase()
  const replacement = first === "0" ? "1" : "0"
  return replacement + hex.slice(1)
}

describe("lib/security/encryption (AES-256-GCM)", () => {
  const originalKey = process.env.CLINICAL_ENCRYPTION_KEY

  beforeEach(() => {
    process.env.CLINICAL_ENCRYPTION_KEY = TEST_KEY_A
  })

  afterEach(() => {
    if (originalKey === undefined) {
      delete process.env.CLINICAL_ENCRYPTION_KEY
    } else {
      process.env.CLINICAL_ENCRYPTION_KEY = originalKey
    }
    vi.restoreAllMocks()
  })

  describe("CLINICAL_ENCRYPTION_KEY validation", () => {
    it("throws when CLINICAL_ENCRYPTION_KEY is missing or empty", () => {
      delete process.env.CLINICAL_ENCRYPTION_KEY
      expect(() => encryptClinicalData("Sensitive note")).toThrow(
        /Invalid CLINICAL_ENCRYPTION_KEY/
      )

      process.env.CLINICAL_ENCRYPTION_KEY = "   "
      expect(() => encryptClinicalData("Sensitive note")).toThrow(
        /Invalid CLINICAL_ENCRYPTION_KEY/
      )
    })

    it("throws when CLINICAL_ENCRYPTION_KEY has invalid length or non-hex characters", () => {
      process.env.CLINICAL_ENCRYPTION_KEY = "a".repeat(63)
      expect(() => encryptClinicalData("Sensitive note")).toThrow(
        /Invalid CLINICAL_ENCRYPTION_KEY/
      )

      process.env.CLINICAL_ENCRYPTION_KEY = "a".repeat(65)
      expect(() => encryptClinicalData("Sensitive note")).toThrow(
        /Invalid CLINICAL_ENCRYPTION_KEY/
      )

      process.env.CLINICAL_ENCRYPTION_KEY = "g".repeat(64)
      expect(() => encryptClinicalData("Sensitive note")).toThrow(
        /Invalid CLINICAL_ENCRYPTION_KEY/
      )
    })

    it("accepts keys with surrounding whitespace and uppercase/mixed hex characters", () => {
      process.env.CLINICAL_ENCRYPTION_KEY = `  ${MIXED_CASE_KEY}\n`
      const sealed = encryptClinicalData("Diagnóstico reservado")
      expect(isEncryptedClinicalPayload(sealed)).toBe(true)
      expect(decryptClinicalData(sealed)).toBe("Diagnóstico reservado")
    })
  })

  describe("isEncryptedClinicalPayload", () => {
    it("recognizes valid sealed payloads and rejects malformed strings", () => {
      const sealed = encryptClinicalData("Patient anxiety evaluation")
      expect(isEncryptedClinicalPayload(sealed)).toBe(true)
      expect(isEncryptedClinicalPayload(sealed.toUpperCase())).toBe(true)

      expect(isEncryptedClinicalPayload("")).toBe(false)
      expect(isEncryptedClinicalPayload("plain text diagnosis")).toBe(false)
      expect(isEncryptedClinicalPayload("10:30:45")).toBe(false)

      // Wrong segment count
      expect(
        isEncryptedClinicalPayload(`${"a".repeat(24)}:${"b".repeat(32)}`)
      ).toBe(false)
      expect(
        isEncryptedClinicalPayload(
          `${"a".repeat(24)}:${"b".repeat(32)}:abcd:extra`
        )
      ).toBe(false)

      // Wrong IV / authTag lengths
      expect(
        isEncryptedClinicalPayload(`${"a".repeat(22)}:${"b".repeat(32)}:abcd`)
      ).toBe(false)
      expect(
        isEncryptedClinicalPayload(`${"a".repeat(24)}:${"b".repeat(30)}:abcd`)
      ).toBe(false)

      // Empty or odd-length ciphertext hex
      expect(
        isEncryptedClinicalPayload(`${"a".repeat(24)}:${"b".repeat(32)}:`)
      ).toBe(false)
      expect(
        isEncryptedClinicalPayload(`${"a".repeat(24)}:${"b".repeat(32)}:abc`)
      ).toBe(false)

      // Non-hex characters
      expect(
        isEncryptedClinicalPayload(`${"z".repeat(24)}:${"b".repeat(32)}:abcd`)
      ).toBe(false)
      expect(
        isEncryptedClinicalPayload(`${"a".repeat(24)}:${"b".repeat(32)}:abzz`)
      ).toBe(false)
    })
  })

  describe("encryptClinicalData & decryptClinicalData", () => {
    it("round-trips ASCII, Spanish accents, emojis, colons, JSON, and large notes", () => {
      const samples = [
        "Patient exhibits generalized anxiety disorder (F41.1).",
        "Evaluación psicológica: niño de 8 años — ¡progreso notable! 🧠✅",
        "10:30:45 — Hora de consulta: seguimiento: fase 2",
        JSON.stringify({
          diagnosis: "TEA",
          severity: 2,
          notes: "line1\nline2",
        }),
        "Notas clínicas detalladas. ".repeat(2000),
      ]

      for (const sample of samples) {
        const sealed = encryptClinicalData(sample)
        expect(sealed).not.toBe(sample)
        expect(isEncryptedClinicalPayload(sealed)).toBe(true)
        expect(decryptClinicalData(sealed)).toBe(sample)
      }
    })

    it("generates unique random IVs per call (non-deterministic ciphertext)", () => {
      const first = encryptClinicalData("Identical clinical summary")
      const second = encryptClinicalData("Identical clinical summary")

      expect(first).not.toBe(second)
      expect(first.split(":")[0]).not.toBe(second.split(":")[0])
      expect(decryptClinicalData(first)).toBe("Identical clinical summary")
      expect(decryptClinicalData(second)).toBe("Identical clinical summary")
    })

    it("avoids double-encrypting an already sealed payload", () => {
      const sealed = encryptClinicalData("Initial diagnosis")
      const reEncrypted = encryptClinicalData(sealed)

      expect(reEncrypted).toBe(sealed)
      expect(decryptClinicalData(reEncrypted)).toBe("Initial diagnosis")
    })

    it("returns empty string unchanged and preserves whitespace-only strings", () => {
      expect(encryptClinicalData("")).toBe("")
      expect(decryptClinicalData("")).toBe("")

      const sealedSpaces = encryptClinicalData("   ")
      expect(isEncryptedClinicalPayload(sealedSpaces)).toBe(true)
      expect(decryptClinicalData(sealedSpaces)).toBe("   ")
    })

    it("returns legacy unencrypted plaintext as-is even when key is missing", () => {
      delete process.env.CLINICAL_ENCRYPTION_KEY
      expect(decryptClinicalData("Legacy plaintext diagnosis")).toBe(
        "Legacy plaintext diagnosis"
      )
    })

    it("detects tampering in IV, auth tag, or ciphertext and returns safe fallback", () => {
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
      const sealed = encryptClinicalData("Protected clinical record")
      const [ivHex, tagHex, cipherHex] = sealed.split(":")

      const tamperedIv = `${flipFirstHexChar(ivHex)}:${tagHex}:${cipherHex}`
      const tamperedTag = `${ivHex}:${flipFirstHexChar(tagHex)}:${cipherHex}`
      const tamperedCipher = `${ivHex}:${tagHex}:${flipFirstHexChar(cipherHex)}`

      expect(decryptClinicalData(tamperedIv)).toBe(
        "[Restricted Data / Decryption Error]"
      )
      expect(decryptClinicalData(tamperedTag)).toBe(
        "[Restricted Data / Decryption Error]"
      )
      expect(decryptClinicalData(tamperedCipher)).toBe(
        "[Restricted Data / Decryption Error]"
      )
      expect(errorSpy).toHaveBeenCalledTimes(3)
    })

    it("returns safe fallback when decrypting with a different or missing key", () => {
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
      const sealed = encryptClinicalData("Key-bound PHI")

      process.env.CLINICAL_ENCRYPTION_KEY = TEST_KEY_B
      expect(decryptClinicalData(sealed)).toBe(
        "[Restricted Data / Decryption Error]"
      )

      delete process.env.CLINICAL_ENCRYPTION_KEY
      expect(decryptClinicalData(sealed)).toBe(
        "[Restricted Data / Decryption Error]"
      )
      expect(errorSpy).toHaveBeenCalledTimes(2)
    })
  })

  describe("nullable helpers", () => {
    it("decryptNullableClinicalData preserves null, undefined, and empty string", () => {
      expect(decryptNullableClinicalData(null)).toBeNull()
      expect(decryptNullableClinicalData(undefined)).toBeUndefined()
      expect(decryptNullableClinicalData("")).toBe("")
      expect(decryptNullableClinicalData("Plaintext")).toBe("Plaintext")

      const sealed = encryptClinicalData("Nullable secret")
      expect(decryptNullableClinicalData(sealed)).toBe("Nullable secret")
    })

    it("encryptNullableClinicalData normalizes null, undefined, and blank strings to null", () => {
      expect(encryptNullableClinicalData(null)).toBeNull()
      expect(encryptNullableClinicalData(undefined)).toBeNull()
      expect(encryptNullableClinicalData("")).toBeNull()
      expect(encryptNullableClinicalData("   \t\n  ")).toBeNull()
    })

    it("encryptNullableClinicalData trims input before encrypting and avoids double-encryption", () => {
      const sealed = encryptNullableClinicalData("  Trimmed note  ")
      expect(sealed).not.toBeNull()
      expect(isEncryptedClinicalPayload(sealed!)).toBe(true)
      expect(decryptNullableClinicalData(sealed)).toBe("Trimmed note")

      const reEncrypted = encryptNullableClinicalData(`  ${sealed!}  `)
      expect(reEncrypted).toBe(sealed)
    })
  })
})
