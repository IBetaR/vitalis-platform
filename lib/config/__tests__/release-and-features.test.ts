import { describe, expect, it } from "vitest"
import {
  computeNextSemver,
  isProductionEnvironment,
  parseReleaseChannel,
  parseSemver,
  resolveAppEnvironment,
} from "@/lib/config/release"
import {
  getEnabledFeatures,
  isFeatureEnabled,
  isFeatureEnabledForChannel,
} from "@/lib/config/features"
import { buildRobotsPolicy } from "@/app/robots"

describe("release versioning — SemVer 2.0.0 & channel resolution", () => {
  it("parses stable and pre-release SemVer strings accurately", () => {
    expect(parseSemver("1.2.3")).toEqual({
      major: 1,
      minor: 2,
      patch: 3,
      prereleaseChannel: null,
      prereleaseNumber: null,
    })
    expect(parseSemver("v0.4.0-beta.2")).toEqual({
      major: 0,
      minor: 4,
      patch: 0,
      prereleaseChannel: "beta",
      prereleaseNumber: 2,
    })
    expect(parseReleaseChannel("0.2.0-alpha.1")).toBe("alpha")
    expect(parseReleaseChannel("0.2.0-beta.3")).toBe("beta")
    expect(parseReleaseChannel("1.0.0-rc.1")).toBe("rc")
    expect(parseReleaseChannel("1.0.0")).toBe("stable")
    expect(isProductionEnvironment("production")).toBe(true)
    expect(isProductionEnvironment("staging")).toBe(false)
    expect(isProductionEnvironment("beta")).toBe(false)
  })

  it("promotes cleanly across alpha -> beta -> rc -> prod -> minor -> major", () => {
    const a1 = computeNextSemver("0.0.1", "alpha")
    expect(a1).toBe("0.1.0-alpha.1")

    const a2 = computeNextSemver(a1, "alpha")
    expect(a2).toBe("0.1.0-alpha.2")

    const b1 = computeNextSemver(a2, "beta")
    expect(b1).toBe("0.1.0-beta.1")

    const rc1 = computeNextSemver(b1, "rc")
    expect(rc1).toBe("0.1.0-rc.1")

    const stable = computeNextSemver(rc1, "prod")
    expect(stable).toBe("0.1.0")
    expect(computeNextSemver(rc1, "stable")).toBe("0.1.0")

    expect(computeNextSemver(stable, "patch")).toBe("0.1.1")
    expect(computeNextSemver(stable, "minor")).toBe("0.2.0")
    expect(computeNextSemver(stable, "major")).toBe("1.0.0")
  })

  it("resolves environment with explicit env > semver tag > git branch priority", () => {
    expect(
      resolveAppEnvironment({
        explicitEnv: "beta",
        version: "1.0.0",
        branch: "master",
      })
    ).toEqual({
      env: "beta",
      channel: "beta",
      stage: "BETA",
      isProduction: false,
    })

    expect(
      resolveAppEnvironment({
        version: "0.3.0-alpha.1",
        branch: "master",
      })
    ).toEqual({
      env: "alpha",
      channel: "alpha",
      stage: "ALPHA",
      isProduction: false,
    })

    expect(
      resolveAppEnvironment({
        version: "1.0.0",
        branch: "staging",
      })
    ).toEqual({
      env: "beta",
      channel: "beta",
      stage: "BETA",
      isProduction: false,
    })

    expect(
      resolveAppEnvironment({
        explicitEnv: "staging",
        version: "1.0.0-rc.1",
        branch: "staging",
      })
    ).toEqual({
      env: "staging",
      channel: "rc",
      stage: "STAGING",
      isProduction: false,
    })

    expect(
      resolveAppEnvironment({
        version: "1.0.0",
        branch: "master",
      })
    ).toEqual({
      env: "production",
      channel: "stable",
      stage: "PROD",
      isProduction: true,
    })
  })
})

describe("feature flags & non-production SEO safety guards", () => {
  it("gates experimental flags by release channel and respects explicit env overrides", () => {
    expect(
      isFeatureEnabled("auto24hAppointmentReminders", {
        channel: "stable",
        env: {},
      })
    ).toBe(true)

    expect(
      isFeatureEnabled("whatsappCloudNotifications", {
        channel: "stable",
        env: {},
      })
    ).toBe(false)

    expect(
      isFeatureEnabled("whatsappCloudNotifications", {
        channel: "alpha",
        env: {},
      })
    ).toBe(true)

    expect(
      isFeatureEnabled("whatsappCloudNotifications", {
        channel: "stable",
        env: { NEXT_PUBLIC_FF_WHATSAPP_CLOUD_NOTIFICATIONS: "true" },
      })
    ).toBe(true)

    expect(
      isFeatureEnabled("patientLoyaltyRewards", {
        channel: "stable",
        env: { NEXT_PUBLIC_FF_PATIENT_LOYALTY_REWARDS: "false" },
      })
    ).toBe(false)

    expect(getEnabledFeatures({ channel: "beta", env: {} })).toContain(
      "externalEmailNotifications"
    )
    expect(getEnabledFeatures({ channel: "stable", env: {} })).not.toContain(
      "externalEmailNotifications"
    )
    expect(isFeatureEnabledForChannel("beta", "alpha")).toBe(true)
    expect(isFeatureEnabledForChannel("beta", "stable")).toBe(false)
  })

  it("blocks all search-engine indexing on non-production channels and allows public routes in production", () => {
    const betaRobots = buildRobotsPolicy({ explicitEnv: "beta" })
    expect(betaRobots.rules).toEqual({ userAgent: "*", disallow: "/" })

    const prodRobots = buildRobotsPolicy({
      explicitEnv: "production",
      siteUrl: "https://vitalis.health/",
    })
    expect(prodRobots.host).toBe("https://vitalis.health")
    expect(Array.isArray(prodRobots.rules)).toBe(true)
  })
})
