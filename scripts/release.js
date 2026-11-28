#!/usr/bin/env node
/**
 * scripts/release.js
 * SemVer 2.0.0 multi-channel release helper for Vitalis Platform.
 *
 * Usage:
 *   node scripts/release.js <alpha|beta|rc|patch|minor|major|prod> [--dry-run] [--tag]
 *
 * Behavior:
 *   1. Bumps `package.json` version according to SemVer 2.0.0 pre-release & promotion rules.
 *   2. Regenerates `lib/config/version.ts` and `lib/constants/build-info.json`.
 *   3. Prepends grouped Conventional Commits since the last git tag into `CHANGELOG.md`.
 *   4. Optionally creates an annotated git tag (`v<version>`) ONLY when `--tag` is passed.
 *   5. Never runs `git commit` or `git push` automatically so manual review / `/cms` stays in control.
 */

import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"
import { execSync } from "child_process"

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const repoRoot = path.join(__dirname, "..")

const VALID_TARGETS = new Set([
  "alpha",
  "beta",
  "rc",
  "patch",
  "minor",
  "major",
  "stable",
  "prod",
])

const SEMVER_RE =
  /^v?(\d+)\.(\d+)\.(\d+)(?:-(alpha|beta|rc|dev)(?:\.(\d+))?)?$/i

function parseSemver(version) {
  const m = SEMVER_RE.exec(String(version).trim())
  if (!m) {
    throw new Error(`Invalid SemVer string in package.json: "${version}"`)
  }
  return {
    major: Number.parseInt(m[1], 10),
    minor: Number.parseInt(m[2], 10),
    patch: Number.parseInt(m[3], 10),
    prereleaseChannel: m[4] ? m[4].toLowerCase() : null,
    prereleaseNumber: m[5] !== undefined ? Number.parseInt(m[5], 10) : null,
  }
}

function computeNextVersion(currentVersion, target) {
  const v = parseSemver(currentVersion)

  if (target === "alpha" || target === "beta" || target === "rc") {
    if (v.prereleaseChannel === target) {
      return `${v.major}.${v.minor}.${v.patch}-${target}.${(v.prereleaseNumber ?? 0) + 1}`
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

function getCommitsSinceLastTag() {
  try {
    let range = "HEAD"
    try {
      const lastTag = execSync("git describe --tags --abbrev=0", {
        cwd: repoRoot,
        stdio: ["ignore", "pipe", "ignore"],
      })
        .toString()
        .trim()
      if (lastTag) {
        range = `${lastTag}..HEAD`
      }
    } catch {
      // No prior tag; include recent commits up to 30
    }

    const raw = execSync(`git log ${range} -n 30 --pretty=format:%h%x09%s`, {
      cwd: repoRoot,
      stdio: ["ignore", "pipe", "ignore"],
    })
      .toString()
      .trim()

    if (!raw) return []
    return raw.split("\n").map((line) => {
      const [hash, ...rest] = line.split("\t")
      return { hash, subject: rest.join("\t").trim() }
    })
  } catch {
    return []
  }
}

function buildChangelogSection(nextVersion, commits) {
  const dateStr = new Date().toISOString().slice(0, 10)
  const groups = {
    Features: [],
    Fixes: [],
    Other: [],
  }

  for (const c of commits) {
    const entry = `- ${c.subject} (\`${c.hash}\`)`
    if (/^feat(\(.+\))?:/i.test(c.subject)) {
      groups.Features.push(entry)
    } else if (/^fix(\(.+\))?:/i.test(c.subject)) {
      groups.Fixes.push(entry)
    } else {
      groups.Other.push(entry)
    }
  }

  const lines = [`## [v${nextVersion}] - ${dateStr}`, ""]
  for (const [heading, items] of Object.entries(groups)) {
    if (items.length === 0) continue
    lines.push(`### ${heading}`, ...items, "")
  }
  if (commits.length === 0) {
    lines.push("- Release maintenance and version promotion.", "")
  }

  return lines.join("\n")
}

function main() {
  const args = process.argv.slice(2)
  const target = args.find((a) => !a.startsWith("--"))
  const dryRun = args.includes("--dry-run")
  const shouldTag = args.includes("--tag")

  if (!target || !VALID_TARGETS.has(target)) {
    console.error(
      "Usage: node scripts/release.js <alpha|beta|rc|patch|minor|major|stable|prod> [--dry-run] [--tag]"
    )
    process.exit(1)
  }

  const packageJsonPath = path.join(repoRoot, "package.json")
  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, "utf8"))
  const currentVersion = packageJson.version || "0.0.1"
  const nextVersion = computeNextVersion(currentVersion, target)
  const commits = getCommitsSinceLastTag()
  const changelogSection = buildChangelogSection(nextVersion, commits)

  console.log(
    `[Vitalis Release] ${currentVersion} -> ${nextVersion} (target: ${target}${dryRun ? ", DRY-RUN" : ""})`
  )

  if (dryRun) {
    console.log("\n--- Preview CHANGELOG.md entry ---")
    console.log(changelogSection)
    console.log("Dry-run complete. No files were modified.")
    return
  }

  // 1. Update package.json
  packageJson.version = nextVersion
  fs.writeFileSync(
    packageJsonPath,
    `${JSON.stringify(packageJson, null, 2)}\n`
  )

  // 2. Regenerate lib/config/version.ts & lib/constants/build-info.json
  const targetEnv =
    target === "alpha"
      ? "alpha"
      : target === "beta"
        ? "beta"
        : target === "rc"
          ? "rc"
          : "production"

  execSync("node scripts/generate-version.js", {
    cwd: repoRoot,
    stdio: "inherit",
    env: { ...process.env, NEXT_PUBLIC_APP_ENV: targetEnv },
  })

  // 3. Prepend to CHANGELOG.md
  const changelogPath = path.join(repoRoot, "CHANGELOG.md")
  const header =
    "# Changelog\n\nAll notable changes to **Vitalis Platform** follow [SemVer 2.0.0](https://semver.org/) and [Conventional Commits](https://www.conventionalcommits.org/).\n\n"
  let existingBody = ""
  if (fs.existsSync(changelogPath)) {
    const raw = fs.readFileSync(changelogPath, "utf8")
    const firstSectionIdx = raw.indexOf("\n## ")
    existingBody =
      firstSectionIdx >= 0 ? raw.slice(firstSectionIdx + 1).trimStart() : ""
  }
  fs.writeFileSync(
    changelogPath,
    `${header}${changelogSection}\n${existingBody}`.trimEnd() + "\n"
  )

  console.log(
    `\nUpdated package.json, lib/config/version.ts, lib/constants/build-info.json, and CHANGELOG.md.`
  )

  if (shouldTag) {
    const tagName = `v${nextVersion}`
    execSync(`git tag -a ${tagName} -m "Release ${tagName}"`, {
      cwd: repoRoot,
      stdio: "inherit",
    })
    console.log(`Created annotated git tag ${tagName}.`)
  } else {
    console.log("\nRecommended next steps:")
    console.log("  1. Verify: pnpm typecheck && pnpm test")
    console.log(
      "  2. Commit staged release files (or run /cms for a Conventional Commit message)"
    )
    console.log(
      `  3. Tag:    git tag -a v${nextVersion} -m "Release v${nextVersion}"`
    )
    console.log(`  4. Push:   git push && git push origin v${nextVersion}`)
  }
}

main()
