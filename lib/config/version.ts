/**
 * @file version.ts
 * @description Static, zero-churn runtime version & environment metadata module.
 * Derives canonical SemVer from `package.json`, immutable Git/build fingerprint
 * from `lib/constants/build-info.json`, and runtime channel/stage dynamically
 * from `NEXT_PUBLIC_APP_ENV` and `NEXT_PUBLIC_APP_STAGE`.
 */

import pkg from "../../package.json"
import buildInfo from "@/lib/constants/build-info.json"
import {
  isProductionEnvironment,
  parseReleaseChannel,
  resolveAppEnvironment,
  type AppEnvironment,
  type BuildStageLabel,
  type ReleaseChannel,
} from "@/lib/config/release"

export {
  isProductionEnvironment,
  parseReleaseChannel,
  resolveAppEnvironment,
  type AppEnvironment,
  type BuildStageLabel,
  type ReleaseChannel,
}

export const APP_VERSION: string = pkg.version
export const RELEASE_CHANNEL: ReleaseChannel = parseReleaseChannel(APP_VERSION)
export const APP_GIT_BRANCH: string = buildInfo.gitBranch || "master"
export const APP_COMMIT_HASH: string = buildInfo.gitSha || "local"
export const APP_BUILD_TIME: string =
  ("builtAt" in buildInfo ? buildInfo.builtAt : undefined) ||
  ("buildTime" in buildInfo ? (buildInfo as { buildTime?: string }).buildTime : undefined) ||
  ""

const resolvedRuntime = resolveAppEnvironment({
  explicitEnv: process.env.NEXT_PUBLIC_APP_ENV,
  version: APP_VERSION,
  branch: APP_GIT_BRANCH,
  nodeEnv: process.env.NODE_ENV,
})

export const APP_ENV: AppEnvironment = resolvedRuntime.env
export const APP_CHANNEL: ReleaseChannel = resolvedRuntime.channel
export const IS_PRODUCTION: boolean = isProductionEnvironment(APP_ENV)
export const APP_IS_PRODUCTION: boolean = IS_PRODUCTION
export const IS_PRERELEASE: boolean = RELEASE_CHANNEL !== "stable"

const rawStageOverride = process.env.NEXT_PUBLIC_APP_STAGE?.trim().toUpperCase()
export const APP_BUILD_STAGE: BuildStageLabel =
  rawStageOverride === "DEV" ||
  rawStageOverride === "ALPHA" ||
  rawStageOverride === "BETA" ||
  rawStageOverride === "RC" ||
  rawStageOverride === "STAGING" ||
  rawStageOverride === "PROD"
    ? rawStageOverride
    : resolvedRuntime.stage

export const APP_IDENTIFIER = `v${APP_VERSION} [${APP_BUILD_STAGE}]`
