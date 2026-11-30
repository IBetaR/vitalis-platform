
# Vitalis Platform — Release, Versioning & Multi-Environment Runbook

This runbook defines Vitalis Platform's **SemVer 2.0.0** release channels (`dev`, `alpha`, `beta`, `rc`, `production`), automated GitHub Actions release pipeline, MVP-to-production promotion workflow, strict clinical database & encryption key isolation, non-production safety guards, CI/CD verification, and rollback procedures.

## 1. SemVer 2.0.0 Release Channels

Format: **`MAJOR.MINOR.PATCH[-channel.N]`** (e.g., `0.1.0-alpha.1` → `0.1.0-beta.1` → `0.1.0-rc.1` → `0.1.0` → `1.0.0`).

| Stage / Channel                      | Version Example   | `NEXT_PUBLIC_APP_ENV` | Audience                | Stability & Clinical Policy                                                                                  |
| ------------------------------------ | ----------------- | ----------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------ |
| **Local / Dev**                | `0.1.0-dev`     | `development`         | Developers only         | Local Next.js + dev/local Supabase; synthetic test patients only.                                            |
| **Alpha**                      | `0.1.0-alpha.1` | `alpha`               | Internal team & QA      | Early features, schema experiments, experimental feature flags ON.                                           |
| **Beta** *(Current MVP)*     | `0.1.0-beta.1`  | `beta`                | Invited pilot clinics   | Feature-complete MVP, staging Supabase DB, non-production banner visible, `robots.txt` disallows crawlers. |
| **RC** *(Release Candidate)* | `1.0.0-rc.1`    | `rc`                  | Final clinical sign-off | Code-frozen build identical to production; critical fixes only.                                              |
| **Production (Stable)**        | `1.0.0`         | `production`          | Live clinics & patients | Immutable Git tag (`v1.0.0`), PITR backups, dedicated production encryption key & Supabase project.        |

## 2. Branching & Automated CI/CD Release Flow

During the **MVP phase**, pushes to `staging`, `main`, or `master` automatically publish **`beta` GitHub Pre-releases** (`prerelease: true`) once all `verify` checks pass, preventing premature production releases until manually promoted via `workflow_dispatch`.

```
feat/* or fix/*  ──(PR + CI verify)──▶  develop        ──▶  Auto Alpha Pre-release (vX.Y.Z-alpha.N)
                                           │
                                  (PR + QA sign-off)
                                           ▼
                                        staging        ──▶  Auto Beta Pre-release (vX.Y.Z-beta.N)
                                           │
                                  (PR to master/main)
                                           ▼
                                     master / main     ──▶  Auto Beta Pre-release (MVP phase)
                                           │
                     (Manual GitHub Actions: release_channel=prod)
                                           ▼
                                   Production Stable   ──▶  Official Release + Tag vX.Y.Z

```

* **Automated `verify` Gate (`.github/workflows/ci.yml`):** Every push and PR runs `pnpm version:generate`, `pnpm typecheck`, `pnpm test`, and `pnpm build` before any release job executes.
* **Automated `release` Job:** Runs on pushes (excluding `v*` tags) and manual `workflow_dispatch` triggers:

  * `develop` → bumps `alpha` (`vX.Y.Z-alpha.N`), updates `package.json`, `lib/constants/build-info.json`, and `CHANGELOG.md`, commits with `[skip ci]`, and publishes a **GitHub Pre-release**.
  * `staging` / `main` / `master` (during MVP) → bumps `beta` (`vX.Y.Z-beta.N`), updates metadata + `CHANGELOG.md`, commits with `[skip ci]`, and publishes a **GitHub Pre-release**.
  * **Promoting to Final `prod`:** Trigger **Vitalis CI** via **Actions → Run workflow** (`workflow_dispatch`) on `master`/`main` with `release_channel = prod` and `bump_type = patch | minor | major`. This strips `-beta.N` (or bumps version), creates an annotated tag `vX.Y.Z` (skipping cleanly if the tag already exists), updates `CHANGELOG.md`, and publishes an official **Production GitHub Release** (`prerelease: false`).

## 3. Strict Clinical & Database Isolation (Zero Cross-Environment PHI)

**NEVER share a Supabase project, `CLINICAL_ENCRYPTION_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, or `CRON_SECRET` between `alpha`/`beta` and `production`.**

| Resource                                     | Development (`local`)                         | Alpha / Beta (`staging` & MVP)             | Production (`master` final release)                                |
| -------------------------------------------- | ----------------------------------------------- | -------------------------------------------- | -------------------------------------------------------------------- |
| **Supabase Project**                   | Local Docker or Dev project                     | Dedicated **Staging / MVP** project    | Dedicated **Production** project (PITR enabled)                |
| **`CLINICAL_ENCRYPTION_KEY`**        | Dev-only 64-char hex                            | Staging-only 64-char hex                     | Vault-managed Production 64-char hex                                 |
| **`CRON_SECRET`**                    | Local secret                                    | Staging secret                               | Production secret                                                    |
| **External Channels (Email/WhatsApp)** | Disabled (`IN_APP` only)                      | Sandbox / test recipients                    | Live verified sender & approved templates                            |
| **SEO (`app/robots.ts`)**            | `Disallow: /`                                 | `Disallow: /`                              | `Allow: /` (public routes; `/dashboard/` & `/api/` disallowed) |
| **UI Safety Guard**                    | Optional (`NEXT_PUBLIC_SHOW_ENV_BANNER=true`) | Top `ALPHA`/`BETA`/`RC` non-PHI banner | Clean production UI (no banner)                                      |

## 4. Release Commands & Build Metadata

Build metadata is auto-generated into `lib/constants/build-info.json` on `pnpm version:gen` / `prebuild` / `scripts/release.js` (with an anti-churn guard so local development never dirties git with timestamp-only diffs), while `lib/config/version.ts` is a static, zero-churn runtime module that derives `APP_VERSION`, `RELEASE_CHANNEL`, `APP_ENV`, `IS_PRODUCTION`, `IS_PRERELEASE`, and `APP_BUILD_STAGE` dynamically from `package.json`, `build-info.json`, `NEXT_PUBLIC_APP_ENV`, and `NEXT_PUBLIC_APP_STAGE`.

### CLI SemVer Promotion Scripts (Local or CI)

`scripts/release.js` updates `package.json`, regenerates `lib/constants/build-info.json` (`--force`), prepends grouped Conventional Commits (`Features`, `Fixes`, `Other`) since the last git tag into `CHANGELOG.md`, and optionally creates an annotated tag (`--tag`, with automatic duplicate-tag guard and fallback git bot identity):

```
# Preview without modifying files
pnpm release:alpha -- --dry-run

# Start or increment an Alpha pre-release (e.g. 0.0.1 -> 0.1.0-alpha.1 -> 0.1.0-alpha.2)
pnpm release:alpha

# Promote Alpha -> Beta (0.1.0-alpha.2 -> 0.1.0-beta.1)
pnpm release:beta

# Promote Beta -> Release Candidate (0.1.0-beta.1 -> 0.1.0-rc.1)
pnpm release:rc

# Promote Beta / RC -> Production Stable (0.1.0-beta.2 -> 0.1.0)
pnpm release:stable   # alias: pnpm release:prod

# Direct stable bumps (patch / minor / major; clean-strips pre-release suffix on matching boundary)
pnpm release:patch
pnpm release:minor
pnpm release:major

# Optional: create annotated git tag right after bumping (skips safely if tag already exists)
pnpm release:prod -- --tag

```

## 5. Channel-Gated Feature Flags (`lib/config/features.ts`)

Use `isFeatureEnabled("<flagName>")` to safely roll out upcoming modules across channels before enabling them in production:

* **Enabled in `stable` (Live):** `auto24hAppointmentReminders`, `universalQuestionnaires`, `patientLoyaltyRewards`
* **Enabled up to `beta`:** `externalEmailNotifications`
* **Enabled up to `alpha`:** `whatsappCloudNotifications`, `googleCalendarTwoWaySync`, `aiClinicalTriageAssistant`
* Override any flag per environment with `NEXT_PUBLIC_FF_<FLAG>=true|false`.

## 6. Controlled Production Promotion & Rollback Checklist

### Pre-Release Checklist

1. Verify pending SQL migrations in `lib/supabase/migrations/` against Staging/MVP first:

   ```
   pnpm db:list
   pnpm db:check
   pnpm db:migrate lib/supabase/migrations/<migration_file>.sql

   ```
2. Run full verification locally (or confirm green `Vitalis CI` check):

   ```
   pnpm typecheck && pnpm test && pnpm build

   ```
3. **Promote MVP Beta to Final Production:**

   * Open **GitHub → Actions → Vitalis CI → Run workflow** on `master` (or `main`).
   * Select `release_channel: prod` and `bump_type: patch` (or `minor` for `0.1.0`, or `major` for `1.0.0`).
   * CI automatically runs `verify`, promotes `package.json` to `vX.Y.Z`, updates `CHANGELOG.md`, commits with `[skip ci]`, pushes tag `vX.Y.Z`, and publishes the official GitHub Release.
4. **Sync Local Repository After Automated CI Release:**

   * Because GitHub Actions commits updated `package.json`, `lib/constants/build-info.json`, and `CHANGELOG.md` back to the branch with `[skip ci]`, pull before making new local commits to avoid merge conflicts:

     ```
     git pull --rebase origin master

     ```
5. Apply any new SQL migrations to Production Supabase **before** switching production traffic to code that depends on new columns/RPCs (all Vitalis migrations are additive and idempotent).
6. Verify `/robots.txt`, `/dashboard/notifications`, and `/api/cron/appointment-reminders?dryRun=1` after deploy.
7. *(Optional Post-MVP Automation)* Once the initial production baseline (`v0.1.0` or `v1.0.0`) is live and you want every merge to `master`/`main` to auto-publish `prod` releases instead of `beta` pre-releases, update the `push` branch mapping in `.github/workflows/ci.yml` so `main`/`master` resolves to `CHANNEL="prod"`.

### Fast Rollback Procedure

1. **Application Rollback:** Redeploy the previous immutable Git tag (`v<previous>`) in Vercel / hosting provider (instant zero-downtime promotion).
2. **Feature Flag Kill Switch:** Disable a problematic feature immediately via `NEXT_PUBLIC_FF_<FLAG>=false` without reverting unrelated fixes.
3. **Database Policy:** Never run destructive `DROP TABLE` / `DROP COLUMN` statements in the same release as code changes; keep migrations additive so rolling back app code remains 100% schema-compatible.

## 7. Deploying from Local to Vercel

Use [`.env.example`](../.env.example) and [`vercel.json`](../vercel.json) when connecting the repository to Vercel:

1. **Branch Domains (Vercel Project Settings → Domains):**

   * `develop` → `alpha.yourdomain.com` (`NEXT_PUBLIC_APP_ENV=alpha`)
   * `staging` → `beta.yourdomain.com` (`NEXT_PUBLIC_APP_ENV=beta`)
   * `master` → `yourdomain.com` (`NEXT_PUBLIC_APP_ENV=beta` during MVP; switch to `NEXT_PUBLIC_APP_ENV=production` upon final `prod` promotion)
2. **Environment Isolation (Vercel Project Settings → Environment Variables):**

   * Scope `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `CLINICAL_ENCRYPTION_KEY`, `CRON_SECRET`, `NEXT_PUBLIC_SITE_URL`, and `NEXT_PUBLIC_APP_ENV` strictly per Vercel Environment (Production vs. Preview/Branch).
3. **Supabase Auth Redirect URLs (per Supabase project):**

   * Configure Site URL (`https://<env-domain>`) and add `https://<env-domain>/auth/callback` to Redirect URLs.
4. **Automatic 24h Appointment Reminders Cron:**

   * `vercel.json` defaults to `"0 12 * * *"` (once daily, compatible with both Vercel Hobby and Pro). Upgrade the schedule to `"0 * * * *"` on Vercel Pro for hourly sweeps (or use Supabase `pg_cron` + `pg_net` on any tier).
