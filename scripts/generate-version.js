// scripts/generate-version.js
import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"
import { execSync } from "child_process"

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

try {
  const packageJsonPath = path.join(__dirname, "../package.json")
  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, "utf8"))

  const baseVersion = packageJson.version || "1.0.0"

  let branch = "main"
  let commitHash = "local"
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
  } catch (e) {
    // Fallback if git is unavailable
    console.log(e)
  }

  // 1. Check version string in package.json first (e.g. 1.0.0-beta.1 -> BETA)
  let stage = "PROD"
  const lowerVersion = baseVersion.toLowerCase()
  if (lowerVersion.includes("alpha")) {
    stage = "ALPHA"
  } else if (lowerVersion.includes("beta")) {
    stage = "BETA"
  } else if (lowerVersion.includes("rc")) {
    stage = "RC"
  } else {
    // 2. Fall back to branch naming convention if no tag in version string
    if (branch === "dev" || branch === "development") stage = "DEV"
    else if (branch.includes("beta") || branch.includes("staging"))
      stage = "BETA"
    else if (branch.includes("alpha")) stage = "ALPHA"
    else if (branch !== "main" && branch !== "master")
      stage = branch.toUpperCase()
  }

  const versionConfig = `// AUTO-GENERATED FILE. DO NOT EDIT MANUALLY.
export const APP_VERSION = "${baseVersion}";
export const APP_BUILD_STAGE = "${stage}";
export const APP_GIT_BRANCH = "${branch}";
export const APP_COMMIT_HASH = "${commitHash}";
export const APP_IDENTIFIER = \`v\${APP_VERSION} [\${APP_BUILD_STAGE}]\`;
`

  const targetPath = path.join(__dirname, "../lib/config/version.ts")
  fs.writeFileSync(targetPath, versionConfig)
  console.log(
    `[Version Auto-Generated] v${baseVersion} [${stage}] (${commitHash})`
  )
} catch (error) {
  console.error("Failed to generate version config:", error)
  process.exit(1)
}
