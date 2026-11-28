#!/usr/bin/env node
/**
 * scripts/generate-version.js
 * Generates channel-aware SemVer 2.0.0 build metadata in `lib/constants/build-info.json`.
 * Automatically invoked via `pnpm version:gen`, `pnpm version:generate`, `prebuild`,
 * and `scripts/release.js`.
 *
 * Anti-churn guard: skips rewriting `builtAt` if version/channel/env/branch/sha
 * are unchanged unless `--force` is passed (used in `prebuild` and `release.js`).
 */

import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { execSync } from "node:child_process"

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const repoRoot = path.resolve(__dirname, "..")
const forceWrite = process.argv.includes("--force")

function runGit(cmd, fallback) {
  try {
    return execSync(cmd, {
      cwd: repoRoot,
      stdio: ["ignore", "pipe", "ignore"],
    })
      .toString()
      .trim()
  } catch {
    return fallback
  }
}

function detectChannel(version) {
  const lower = String(version ?? "").toLowerCase()
  if (lower.includes("-alpha")) return "alpha"
  if (lower.includes("-beta")) return "beta"
  if (lower.includes("-rc")) return "rc"
  return "stable"
}

function detectAppEnv({ explicitEnv, channel, branch, nodeEnv }) {
  const explicit = String(explicitEnv ?? "")
    .trim()
    .toLowerCase()
  if (
    explicit === "development" ||
    explicit === "alpha" ||
    explicit === "beta" ||
    explicit === "rc" ||
    explicit === "staging" ||
    explicit === "production"
  ) {
    return explicit
  }

  if (channel === "alpha") return "alpha"
  if (channel === "beta") return "beta"
  if (channel === "rc") return "staging"

  const lowerBranch = String(branch ?? "").toLowerCase()
  if (lowerBranch === "develop" || lowerBranch.includes("alpha")) return "alpha"
  if (lowerBranch === "staging" || lowerBranch.includes("beta")) return "beta"

  return String(nodeEnv ?? "").toLowerCase() === "production"
    ? "production"
    : "development"
}

try {
  const pkgPath = path.join(repoRoot, "package.json")
  const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"))
  const version = pkg.version || "0.0.1"

  const gitSha =
    process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ||
    process.env.CF_PAGES_COMMIT_SHA?.slice(0, 7) ||
    process.env.GITHUB_SHA?.slice(0, 7) ||
    runGit("git rev-parse --short HEAD", "local")

  const gitBranch =
    process.env.VERCEL_GIT_COMMIT_REF ||
    process.env.CF_PAGES_BRANCH ||
    process.env.GITHUB_REF_NAME ||
    runGit("git rev-parse --abbrev-ref HEAD", "local")

  const channel = detectChannel(version)
  const appEnv = detectAppEnv({
    explicitEnv: process.env.NEXT_PUBLIC_APP_ENV,
    channel,
    branch: gitBranch,
    nodeEnv: process.env.NODE_ENV,
  })

  const outPath = path.join(repoRoot, "lib/constants/build-info.json")
  fs.mkdirSync(path.dirname(outPath), { recursive: true })

  if (!forceWrite && fs.existsSync(outPath)) {
    try {
      const prev = JSON.parse(fs.readFileSync(outPath, "utf8"))
      if (
        prev.name === pkg.name &&
        prev.version === version &&
        prev.channel === channel &&
        prev.appEnv === appEnv &&
        prev.gitBranch === gitBranch &&
        prev.gitSha === gitSha
      ) {
        console.log(
          `[build-info.json] Up to date: v${version} (${channel} · ${appEnv} · ${gitBranch}@${gitSha})`
        )
        process.exit(0)
      }
    } catch {
      // Rewrite if existing JSON is malformed
    }
  }

  const versionPayload = {
    name: pkg.name || "vitalis-platform",
    version,
    channel,
    appEnv,
    gitBranch,
    gitSha,
    builtAt: new Date().toISOString(),
  }

  fs.writeFileSync(
    outPath,
    `${JSON.stringify(versionPayload, null, 2)}\n`,
    "utf8"
  )
  console.log(
    `[build-info.json] Generated v${version} (${channel} · ${appEnv} · ${gitBranch}@${gitSha})`
  )
} catch (error) {
  console.error("Failed to generate build-info.json:", error)
  process.exit(1)
}
