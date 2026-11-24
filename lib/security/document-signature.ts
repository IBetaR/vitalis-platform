import "server-only"
import { createHash } from "node:crypto"

function canonicalize(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value)
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalize).join(",")}]`
  }
  const record = value as Record<string, unknown>
  const keys = Object.keys(record).sort()
  return `{${keys
    .map((k) => `${JSON.stringify(k)}:${canonicalize(record[k])}`)
    .join(",")}}`
}

export function generateDocumentSignatureHash(payload: {
  documentId: string
  documentType: "PSYCHOLOGY_REPORT" | "DENTAL_INFORMED_CONSENT"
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
  return generateDocumentSignatureHash(payload) === expectedHash
}
