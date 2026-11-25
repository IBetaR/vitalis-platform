// scripts/run-migration.js
// Runs SQL migration files against Supabase Postgres via `psql` with ON_ERROR_STOP=1.
// Usage:
//   pnpm db:migrate lib/supabase/migrations/<file>.sql
//   pnpm db:migrate --local lib/supabase/migrations/<file>.sql
//   pnpm db:migrate --all
//   pnpm db:check [--local]
//   pnpm db:list

import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { spawnSync } from "node:child_process"

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT_DIR = path.resolve(__dirname, "..")
const LOCAL_DB_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres"
const MIGRATION_DIRS = [
  path.join(ROOT_DIR, "supabase", "migrations"),
  path.join(ROOT_DIR, "lib", "supabase", "migrations"),
]

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/)
  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line || line.startsWith("#")) continue
    const eqIndex = line.indexOf("=")
    if (eqIndex <= 0) continue
    const key = line.slice(0, eqIndex).trim()
    let val = line.slice(eqIndex + 1).trim()
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1)
    }
    if (!(key in process.env)) {
      process.env[key] = val
    }
  }
}

function maskDbUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl)
    if (parsed.password) {
      parsed.password = "****"
    }
    return parsed.toString()
  } catch {
    return "<DATABASE_URL>"
  }
}

function listAvailableMigrations() {
  const files = []
  for (const dir of MIGRATION_DIRS) {
    if (!fs.existsSync(dir)) continue
    for (const entry of fs.readdirSync(dir)) {
      if (entry.endsWith(".sql")) {
        files.push(path.relative(ROOT_DIR, path.join(dir, entry)))
      }
    }
  }
  return files.sort()
}

function printUsage() {
  const available = listAvailableMigrations()
  console.log(`
Vitalis DB Migration Runner

Usage:
  pnpm db:migrate <path-to-file.sql>            Run a specific SQL migration using DATABASE_URL
  pnpm db:migrate --local <path-to-file.sql>    Run against local Supabase (127.0.0.1:54322)
  pnpm db:migrate --all                         Run all migrations in chronological order
  pnpm db:check [--local]                       Verify PostgreSQL connectivity
  pnpm db:list                                  List available SQL migration files

Environment:
  Add DATABASE_URL (or SUPABASE_DB_URL) to vitalis-platform/.env.local
  using the Session Pooler URI from Supabase Dashboard -> Connect,
  or pass --local for a running \`supabase start\` instance.
`)
  if (available.length > 0) {
    console.log("Available migration files:")
    for (const f of available) {
      console.log(`  - ${f}`)
    }
    console.log("")
  }
}

loadEnvFile(path.join(ROOT_DIR, ".env.local"))
loadEnvFile(path.join(ROOT_DIR, ".env"))

const args = process.argv.slice(2)
if (args.length === 0 || args.includes("--help") || args.includes("-h")) {
  printUsage()
  process.exit(0)
}

if (args.includes("--list")) {
  const available = listAvailableMigrations()
  if (available.length === 0) {
    console.log("No SQL migration files found.")
  } else {
    console.log("Available SQL migrations:")
    for (const f of available) {
      console.log(`  - ${f}`)
    }
  }
  process.exit(0)
}

const useLocal = args.includes("--local")
const runCheck = args.includes("--check") || args.includes("--status")
const runAll = args.includes("--all")
const fileArgs = args.filter((a) => !a.startsWith("--"))

const dbUrl = useLocal
  ? LOCAL_DB_URL
  : process.env.DATABASE_URL || process.env.SUPABASE_DB_URL

if (!dbUrl) {
  console.error(
    "Error: DATABASE_URL is not set.\n" +
      "Add DATABASE_URL=\"postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres\" " +
      "to vitalis-platform/.env.local (from Supabase Dashboard -> Connect -> Session Pooler), or pass --local."
  )
  process.exit(1)
}

if (runCheck) {
  console.log(`[db:check] Testing connection to ${maskDbUrl(dbUrl)}...`)
  const checkRes = spawnSync(
    "psql",
    [
      dbUrl,
      "-v",
      "ON_ERROR_STOP=1",
      "-c",
      "SELECT current_database() AS db, current_user AS db_user, now() AS server_time;",
    ],
    { stdio: "inherit" }
  )
  if (checkRes.error) {
    console.error(`[db:check] Failed to invoke psql: ${checkRes.error.message}`)
    process.exit(1)
  }
  process.exit(checkRes.status ?? 0)
}

const targets = runAll
  ? listAvailableMigrations().map((rel) => path.resolve(ROOT_DIR, rel))
  : fileArgs.map((arg) => path.resolve(ROOT_DIR, arg))

if (targets.length === 0) {
  console.error("Error: No migration SQL files specified.")
  printUsage()
  process.exit(1)
}

for (const filePath of targets) {
  if (!fs.existsSync(filePath)) {
    console.error(`Error: Migration file not found: ${filePath}`)
    process.exit(1)
  }

  const relPath = path.relative(ROOT_DIR, filePath)
  console.log(
    `[db:migrate] Applying ${relPath} (${useLocal ? "local" : maskDbUrl(dbUrl)})...`
  )

  const res = spawnSync(
    "psql",
    [dbUrl, "-v", "ON_ERROR_STOP=1", "-f", filePath],
    { stdio: "inherit" }
  )

  if (res.error) {
    console.error(`[db:migrate] Failed to invoke psql: ${res.error.message}`)
    process.exit(1)
  }

  if (res.status !== 0) {
    console.error(`[db:migrate] Migration failed with exit code ${res.status}`)
    process.exit(res.status ?? 1)
  }

  console.log(`[db:migrate] Successfully applied ${relPath}`)
}
