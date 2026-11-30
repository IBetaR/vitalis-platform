import "server-only"
import { createHash, timingSafeEqual } from "node:crypto"

const SHA256_HEX_REGEX = /^[0-9a-f]{64}$/i

function canonicalize(value: unknown): string {
  if (value === null || value === undefined) {
    return "null"
  }
  if (value instanceof Date) {
    return JSON.stringify(value.toISOString())
  }
  if (typeof value !== "object") {
    return JSON.stringify(value)
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => (item === undefined ? "null" : canonicalize(item))).join(",")}]`
  }
  const record = value as Record<string, unknown>
  const keys = Object.keys(record)
    .filter((k) => record[k] !== undefined)
    .sort()
  return `{${keys
    .map((k) => `${JSON.stringify(k)}:${canonicalize(record[k])}`)
    .join(",")}}`
}

export function generateDocumentSignatureHash(payload: {
  documentId: string
  documentType:
    "PSYCHOLOGY_REPORT" | "DENTAL_INFORMED_CONSENT" | "DENTAL_REPORT"
  signerId: string
  signedAt: string
  content: Record<string, unknown>
}): string {
  const canonicalPayload = canonicalize(payload)
  return createHash("sha256").update(canonicalPayload).digest("hex")
}

export function verifyDocumentSignatureHash(
  payload: Parameters<typeof generateDocumentSignatureHash>[0],
  expectedHash: string
): boolean {
  const normalizedExpected = expectedHash.trim()
  if (!SHA256_HEX_REGEX.test(normalizedExpected)) {
    return false
  }
  const actualBuf = Buffer.from(generateDocumentSignatureHash(payload), "hex")
  const expectedBuf = Buffer.from(normalizedExpected.toLowerCase(), "hex")
  return timingSafeEqual(actualBuf, expectedBuf)
}
