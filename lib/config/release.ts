/**
 * @file release.ts
 * @description Pure SemVer 2.0.0 parsing, release-channel resolution, and
 * version promotion helpers shared across runtime version config, feature flags,
 * environment safety guards, and unit tests.
 */

export type AppEnvironment =
  | "development"
  | "alpha"
  | "beta"
  | "rc"
  | "staging"
  | "production"

export type ReleaseChannel = "dev" | "alpha" | "beta" | "rc" | "stable"

export type BuildStageLabel =
  | "DEV"
  | "ALPHA"
  | "BETA"
  | "RC"
  | "STAGING"
  | "PROD"

export type ReleaseTarget =
  | "alpha"
  | "beta"
  | "rc"
  | "patch"
  | "minor"
  | "major"
  | "stable"
  | "prod"

export interface ParsedSemver {
  major: number
  minor: number
  patch: number
  prereleaseChannel: "alpha" | "beta" | "rc" | "dev" | null
  prereleaseNumber: number | null
}

const SEMVER_RE =
  /^v?(\d+)\.(\d+)\.(\d+)(?:-(alpha|beta|rc|dev)(?:\.(\d+))?)?$/i

export function parseSemver(version: string): ParsedSemver {
  const match = SEMVER_RE.exec(version.trim())
  if (!match) {
    return {
      major: 0,
      minor: 0,
      patch: 1,
      prereleaseChannel: null,
      prereleaseNumber: null,
    }
  }
  const channelRaw = match[4]?.toLowerCase() ?? null
  const prereleaseChannel =
    channelRaw === "alpha" ||
    channelRaw === "beta" ||
    channelRaw === "rc" ||
    channelRaw === "dev"
      ? channelRaw
      : null
  const prereleaseNumber =
    match[5] !== undefined ? Number.parseInt(match[5], 10) : null

  return {
    major: Number.parseInt(match[1], 10),
    minor: Number.parseInt(match[2], 10),
    patch: Number.parseInt(match[3], 10),
    prereleaseChannel,
    prereleaseNumber: Number.isFinite(prereleaseNumber)
      ? prereleaseNumber
      : null,
  }
}

export function parseReleaseChannel(version: string): ReleaseChannel {
  const lower = version.trim().toLowerCase()
  if (lower.includes("-alpha")) return "alpha"
  if (lower.includes("-beta")) return "beta"
  if (lower.includes("-rc")) return "rc"
  if (lower.includes("-dev")) return "dev"
  return "stable"
}

export function isProductionEnvironment(env: AppEnvironment): boolean {
  return env === "production"
}

export function resolveAppEnvironment(params: {
  explicitEnv?: string | null
  version: string
  branch?: string | null
  nodeEnv?: string | null
}): {
  env: AppEnvironment
  channel: ReleaseChannel
  stage: BuildStageLabel
  isProduction: boolean
} {
  const explicit = String(params.explicitEnv ?? "")
    .trim()
    .toLowerCase()

  if (explicit === "production" || explicit === "prod") {
    return {
      env: "production",
      channel: "stable",
      stage: "PROD",
      isProduction: true,
    }
  }
  if (explicit === "staging") {
    return {
      env: "staging",
      channel: "rc",
      stage: "STAGING",
      isProduction: false,
    }
  }
  if (explicit === "rc") {
    return { env: "rc", channel: "rc", stage: "RC", isProduction: false }
  }
  if (explicit === "beta") {
    return { env: "beta", channel: "beta", stage: "BETA", isProduction: false }
  }
  if (explicit === "alpha") {
    return {
      env: "alpha",
      channel: "alpha",
      stage: "ALPHA",
      isProduction: false,
    }
  }
  if (explicit === "development" || explicit === "dev" || explicit === "local") {
    return {
      env: "development",
      channel: "dev",
      stage: "DEV",
      isProduction: false,
    }
  }

  // Fallback 1: SemVer prerelease identifier in package.json version
  const parsed = parseSemver(params.version)
  if (parsed.prereleaseChannel === "alpha") {
    return {
      env: "alpha",
      channel: "alpha",
      stage: "ALPHA",
      isProduction: false,
    }
  }
  if (parsed.prereleaseChannel === "beta") {
    return { env: "beta", channel: "beta", stage: "BETA", isProduction: false }
  }
  if (parsed.prereleaseChannel === "rc") {
    return {
      env: "staging",
      channel: "rc",
      stage: "RC",
      isProduction: false,
    }
  }
  if (parsed.prereleaseChannel === "dev") {
    return {
      env: "development",
      channel: "dev",
      stage: "DEV",
      isProduction: false,
    }
  }

  // Fallback 2: Git branch promotion conventions
  const branch = String(params.branch ?? "")
    .trim()
    .toLowerCase()
  if (branch === "develop" || branch === "dev" || branch.includes("alpha")) {
    return {
      env: "alpha",
      channel: "alpha",
      stage: "ALPHA",
      isProduction: false,
    }
  }
  if (branch === "staging" || branch.includes("beta")) {
    return { env: "beta", channel: "beta", stage: "BETA", isProduction: false }
  }
  if (branch.startsWith("release/") || branch.includes("rc")) {
    return {
      env: "staging",
      channel: "rc",
      stage: "RC",
      isProduction: false,
    }
  }
  if (branch && branch !== "main" && branch !== "master" && branch !== "head") {
    return {
      env: "development",
      channel: "dev",
      stage: "DEV",
      isProduction: false,
    }
  }

  if (String(params.nodeEnv ?? "").toLowerCase() === "development") {
    return {
      env: "development",
      channel: "dev",
      stage: "DEV",
      isProduction: false,
    }
  }

  return {
    env: "production",
    channel: "stable",
    stage: "PROD",
    isProduction: true,
  }
}

/**
 * Computes the next SemVer 2.0.0 version string for a given release target:
 * - `alpha`:  `0.0.1` -> `0.1.0-alpha.1` -> `0.1.0-alpha.2`
 * - `beta`:   `0.1.0-alpha.2` -> `0.1.0-beta.1` -> `0.1.0-beta.2`
 * - `rc`:     `0.1.0-beta.2` -> `0.1.0-rc.1` -> `0.1.0-rc.2`
 * - `stable` / `prod`: `0.1.0-rc.1` -> `0.1.0` (or bumps patch if already stable)
 * - `patch` / `minor` / `major`: clean stable SemVer bump
 */
export function computeNextSemver(
  currentVersion: string,
  target: ReleaseTarget
): string {
  const v = parseSemver(currentVersion)

  if (target === "alpha" || target === "beta" || target === "rc") {
    if (v.prereleaseChannel === target) {
      const nextNum = (v.prereleaseNumber ?? 0) + 1
      return `${v.major}.${v.minor}.${v.patch}-${target}.${nextNum}`
    }
    if (v.prereleaseChannel !== null) {
      return `${v.major}.${v.minor}.${v.patch}-${target}.1`
    }
    return `${v.major}.${v.minor + 1}.0-${target}.1`
  }

  if (target === "prod" || target === "stable" || target === "patch") {
    if (v.prereleaseChannel !== null) {
      return `${v.major}.${v.minor}.${v.patch}`
    }
    return `${v.major}.${v.minor}.${v.patch + 1}`
  }

  if (target === "minor") {
    return `${v.major}.${v.minor + 1}.0`
  }

  return `${v.major + 1}.0.0`
}
