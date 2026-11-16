/**
 * @file encryption.ts
 * @description Enterprise-grade AES-256-GCM encryption for health records.
 */

import "server-only"
import crypto from "crypto"

const ALGORITHM = "aes-256-gcm"
const ENCRYPTION_KEY = process.env.CLINICAL_ENCRYPTION_KEY || ""

export function encryptClinicalData(text: string): string {
  if (!text) return text
  if (ENCRYPTION_KEY.length !== 64) {
    throw new Error("Invalid encryption key configuration.")
  }

  const iv = crypto.randomBytes(12)
  const key = Buffer.from(ENCRYPTION_KEY, "hex")
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv)

  let encrypted = cipher.update(text, "utf8", "hex")
  encrypted += cipher.final("hex")
  const authTag = cipher.getAuthTag().toString("hex")

  return `${iv.toString("hex")}:${authTag}:${encrypted}`
}

export function decryptClinicalData(encryptedText: string): string {
  if (!encryptedText || !encryptedText.includes(":")) return encryptedText

  try {
    const [ivHex, authTagHex, encrypted] = encryptedText.split(":")
    const iv = Buffer.from(ivHex, "hex")
    const authTag = Buffer.from(authTagHex, "hex")
    const key = Buffer.from(ENCRYPTION_KEY, "hex")

    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv)
    decipher.setAuthTag(authTag)

    let decrypted = decipher.update(encrypted, "hex", "utf8")
    decrypted += decipher.final("utf8")
    return decrypted
  } catch (err) {
    console.error("Decryption integrity check failed:", err)
    return "[Restricted Data / Decryption Error]"
  }
}
