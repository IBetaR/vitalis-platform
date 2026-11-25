import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { DEFAULT_LOCALE, LOCALES, type Locale } from "@/lib/i18n/config"

const MESSAGES_DIR = path.resolve(process.cwd(), "messages")

type MessageTree = Record<string, unknown>

function loadLocaleMessages(locale: Locale): MessageTree {
  const filePath = path.join(MESSAGES_DIR, `${locale}.json`)
  const raw = fs.readFileSync(filePath, "utf8")
  return JSON.parse(raw) as MessageTree
}

function flattenMessages(
  obj: unknown,
  prefix = "",
  out: Map<string, string> = new Map()
): Map<string, string> {
  if (obj === null || typeof obj !== "object" || Array.isArray(obj)) {
    throw new Error(
      `Invalid i18n node at "${prefix || "<root>"}": expected object or string`
    )
  }

  for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
    const fullKey = prefix ? `${prefix}.${key}` : key
    if (typeof value === "string") {
      out.set(fullKey, value)
    } else if (value && typeof value === "object" && !Array.isArray(value)) {
      flattenMessages(value, fullKey, out)
    } else {
      throw new Error(
        `Invalid i18n leaf at "${fullKey}": expected string or nested object`
      )
    }
  }
  return out
}

/**
 * Extracts top-level ICU placeholder variable names from a message string.
 * Handles both simple placeholders (`{name}`) and ICU blocks
 * (`{count, plural, one {# item} other {# items}}`), ignoring nested branch braces.
 */
function extractPlaceholderNames(message: string): string[] {
  const names = new Set<string>()
  let depth = 0
  let start = -1

  for (let i = 0; i < message.length; i++) {
    const ch = message[i]
    if (ch === "{") {
      if (depth === 0) start = i + 1
      depth++
    } else if (ch === "}") {
      depth--
      if (depth === 0 && start !== -1) {
        const inner = message.slice(start, i)
        const varName = inner.split(",")[0]?.trim()
        if (varName && /^[A-Za-z_][A-Za-z0-9_]*$/.test(varName)) {
          names.add(varName)
        }
        start = -1
      }
    }
  }

  return Array.from(names).sort()
}

describe("lib/i18n message catalog parity & integrity", () => {
  it("includes DEFAULT_LOCALE in LOCALES and has a valid JSON file per locale", () => {
    expect(LOCALES).toContain(DEFAULT_LOCALE)
    for (const locale of LOCALES) {
      const filePath = path.join(MESSAGES_DIR, `${locale}.json`)
      expect(fs.existsSync(filePath)).toBe(true)
      expect(() => loadLocaleMessages(locale)).not.toThrow()
    }
  })

  it("maintains 100% key parity across all configured locales", () => {
    const baselineLocale = DEFAULT_LOCALE
    const baselineKeys = Array.from(
      flattenMessages(loadLocaleMessages(baselineLocale)).keys()
    ).sort()

    for (const locale of LOCALES) {
      if (locale === baselineLocale) continue
      const targetKeys = Array.from(
        flattenMessages(loadLocaleMessages(locale)).keys()
      ).sort()

      const missingInTarget = baselineKeys.filter(
        (k) => !targetKeys.includes(k)
      )
      const extraInTarget = targetKeys.filter((k) => !baselineKeys.includes(k))

      expect(
        missingInTarget,
        `Keys missing in messages/${locale}.json`
      ).toEqual([])
      expect(
        extraInTarget,
        `Extra keys in messages/${locale}.json not present in ${baselineLocale}.json`
      ).toEqual([])
    }
  })

  it("contains no empty or whitespace-only translation strings", () => {
    for (const locale of LOCALES) {
      const entries = flattenMessages(loadLocaleMessages(locale))
      const blankKeys: string[] = []
      for (const [key, value] of entries) {
        if (!value.trim()) {
          blankKeys.push(key)
        }
      }
      expect(blankKeys, `Blank values in messages/${locale}.json`).toEqual([])
    }
  })

  it("preserves identical ICU interpolation variable names across all locales", () => {
    const baseline = flattenMessages(loadLocaleMessages(DEFAULT_LOCALE))

    for (const locale of LOCALES) {
      if (locale === DEFAULT_LOCALE) continue
      const target = flattenMessages(loadLocaleMessages(locale))
      const mismatches: string[] = []

      for (const [key, baseVal] of baseline) {
        const targetVal = target.get(key)
        if (targetVal === undefined) continue
        const baseVars = extractPlaceholderNames(baseVal)
        const targetVars = extractPlaceholderNames(targetVal)
        if (JSON.stringify(baseVars) !== JSON.stringify(targetVars)) {
          mismatches.push(
            `${key}: ${DEFAULT_LOCALE}=[${baseVars.join(",")}] vs ${locale}=[${targetVars.join(",")}]`
          )
        }
      }

      expect(mismatches).toEqual([])
    }
  })
})
