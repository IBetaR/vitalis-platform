// scripts/generate-version.js
// Generates channel-aware SemVer 2.0.0 build metadata in:
//   - lib/config/version.ts (typed runtime constants)
//   - lib/constants/build-info.json (machine-readable build manifest)
import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"
import { execSync } from "child_process"

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

function resolveStageAndEnv({ explicitEnv, version, branch, nodeEnv }) {
  const explicit = String(explicitEnv ?? "")
    .trim()
    .toLowerCase()

  if (explicit === "production" || explicit === "prod") {
    return { env: "production", channel: "stable", stage: "PROD" }
  }
  if (explicit === "rc") {
    return { env: "rc", channel: "rc", stage: "RC" }
  }
  if (explicit === "beta" || explicit === "staging") {
    return { env: "beta", channel: "beta", stage: "BETA" }
  }
  if (explicit === "alpha") {
    return { env: "alpha", channel: "alpha", stage: "ALPHA" }
  }
  if (explicit === "development" || explicit === "dev" || explicit === "local") {
    return { env: "development", channel: "dev", stage: "DEV" }
  }

  const lowerVersion = String(version ?? "").toLowerCase()
  if (lowerVersion.includes("-alpha")) {
    return { env: "alpha", channel: "alpha", stage: "ALPHA" }
  }
  if (lowerVersion.includes("-beta")) {
    return { env: "beta", channel: "beta", stage: "BETA" }
  }
  if (lowerVersion.includes("-rc")) {
    return { env: "rc", channel: "rc", stage: "RC" }
  }
  if (lowerVersion.includes("-dev")) {
    return { env: "development", channel: "dev", stage: "DEV" }
  }

  const lowerBranch = String(branch ?? "").toLowerCase()
  if (
    lowerBranch === "develop" ||
    lowerBranch === "dev" ||
    lowerBranch.includes("alpha")
  ) {
    return { env: "alpha", channel: "alpha", stage: "ALPHA" }
  }
  if (lowerBranch === "staging" || lowerBranch.includes("beta")) {
    return { env: "beta", channel: "beta", stage: "BETA" }
  }
  if (lowerBranch.startsWith("release/") || lowerBranch.includes("rc")) {
    return { env: "rc", channel: "rc", stage: "RC" }
  }
  if (
    lowerBranch &&
    lowerBranch !== "main" &&
    lowerBranch !== "master" &&
    lowerBranch !== "head"
  ) {
    return { env: "development", channel: "dev", stage: "DEV" }
  }

  if (String(nodeEnv ?? "").toLowerCase() === "development") {
    return { env: "development", channel: "dev", stage: "DEV" }
  }

  return { env: "production", channel: "stable", stage: "PROD" }
}

try {
  const packageJsonPath = path.join(__dirname, "../package.json")
  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, "utf8"))

  const baseVersion = packageJson.version || "0.0.1"

  let branch =
    process.env.VERCEL_GIT_COMMIT_REF ||
    process.env.GITHUB_REF_NAME ||
    "master"
  let commitHash =
    (process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA || "").slice(
      0,
      7
    ) || "local"

  try {
    branch = execSync("git rev-parse --abbrev-ref HEAD", {
      stdio: ["ignore", "pipe", "ignore"],
    })
      .toString()
      .trim()
    commitHash = execSync("git rev-parse --short HEAD", {
      stdio: ["ignore", "pipe", "ignore"],
    })
      .toString()
      .trim()
  } catch {
    // Fallback to CI env vars or defaults when git metadata is unavailable
  }

  const resolved = resolveStageAndEnv({
    explicitEnv: process.env.NEXT_PUBLIC_APP_ENV,
    version: baseVersion,
    branch,
    nodeEnv: process.env.NODE_ENV,
  })

  const buildTime = new Date().toISOString()
  const isProduction = resolved.env === "production"

  const buildInfo = {
    name: packageJson.name || "vitalis-platform",
    version: baseVersion,
    env: resolved.env,
    channel: resolved.channel,
    stage: resolved.stage,
    isProduction,
    gitBranch: branch,
    gitSha: commitHash,
    buildTime,
  }

  const buildInfoPath = path.join(__dirname, "../lib/constants/build-info.json")
  fs.writeFileSync(buildInfoPath, `${JSON.stringify(buildInfo, null, 2)}\n`)

  const versionConfig = `// AUTO-GENERATED FILE. DO NOT EDIT MANUALLY.
// Source: scripts/generate-version.js
import type {
  AppEnvironment,
  BuildStageLabel,
  ReleaseChannel,
} from "@/lib/config/release"

export const APP_VERSION = "${baseVersion}"
export const APP_ENV: AppEnvironment = "${resolved.env}"
export const APP_CHANNEL: ReleaseChannel = "${resolved.channel}"
export const APP_BUILD_STAGE: BuildStageLabel = "${resolved.stage}"
export const APP_IS_PRODUCTION = ${isProduction}
export const APP_GIT_BRANCH = "${branch}"
export const APP_COMMIT_HASH = "${commitHash}"
export const APP_BUILD_TIME = "${buildTime}"
export const APP_IDENTIFIER = \`v\${APP_VERSION} [\${APP_BUILD_STAGE}]\`
`

  const targetPath = path.join(__dirname, "../lib/config/version.ts")
  fs.writeFileSync(targetPath, versionConfig)
  console.log(
    `[Version Auto-Generated] v${baseVersion} [${resolved.stage}] (${resolved.env} · ${branch}@${commitHash})`
  )
} catch (error) {
  console.error("Failed to generate version config:", error)
  process.exit(1)
}
