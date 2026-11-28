# Vitalis Platform — Release, Versioning & Multi-Environment Runbook

This runbook defines Vitalis Platform's **SemVer 2.0.0** release channels (`dev`, `alpha`, `beta`, `rc`, `production`), Git promotion workflow, strict clinical database & encryption key isolation, non-production safety guards, CI/CD verification, and rollback procedures.

---

## 1. SemVer 2.0.0 Release Channels

Format: **`MAJOR.MINOR.PATCH[-channel.N]`** (e.g., `0.1.0-alpha.1` → `0.1.0-beta.1` → `0.1.0-rc.1` → `0.1.0` → `1.0.0`).

| Stage / Channel | Version Example | `NEXT_PUBLIC_APP_ENV` | Audience | Stability & Clinical Policy |
| :--- | :--- | :--- | :--- | :--- |
| **Local / Dev** | `0.1.0-dev` | `development` | Developers only | Local Next.js + dev/local Supabase; synthetic test patients only. |
| **Alpha** | `0.1.0-alpha.1` | `alpha` | Internal team & QA | Early features, schema experiments, experimental feature flags ON. |
| **Beta** | `0.1.0-beta.1` | `beta` | Invited pilot clinics | Feature-complete, staging Supabase DB, non-production banner visible, `robots.txt` disallows crawlers. |
| **RC** *(Release Candidate)* | `1.0.0-rc.1` | `rc` | Final clinical sign-off | Code-frozen build identical to production; critical fixes only. |
| **Production (Stable)** | `1.0.0` | `production` | Live clinics & patients | Immutable Git tag (`v1.0.0`), PITR backups, dedicated production encryption key & Supabase project. |

---

## 2. Branching & Promotion Flow

```text
feat/* or fix/*  ──(PR + CI)──▶  develop  ──▶  deploys Alpha (NEXT_PUBLIC_APP_ENV=alpha)
                                    │
                            (PR + QA sign-off)
                                    ▼
                                 staging  ──▶  deploys Beta / RC (NEXT_PUBLIC_APP_ENV=beta|rc)
                                    │
                       (PR + Release Tag vX.Y.Z)
                                    ▼
                                 master   ──▶  deploys Production (NEXT_PUBLIC_APP_ENV=production)
```

- Protect `master` (or `main`) in GitHub so every merge requires `.github/workflows/ci.yml` (`pnpm version:generate`, `pnpm typecheck`, `pnpm test`, `pnpm build`) to pass.
- Tag every promoted release (`git tag -a v0.2.0-beta.1 -m "Release v0.2.0-beta.1"`) for instant rollback and clean release history.

---

## 3. Strict Clinical & Database Isolation (Zero Cross-Environment PHI)

**NEVER share a Supabase project, `CLINICAL_ENCRYPTION_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, or `CRON_SECRET` between `alpha`/`beta` and `production`.**

| Resource | Development (`local`) | Alpha / Beta (`staging`) | Production (`master`) |
| :--- | :--- | :--- | :--- |
| **Supabase Project** | Local Docker or Dev project | Dedicated **Staging** project | Dedicated **Production** project (PITR enabled) |
| **`CLINICAL_ENCRYPTION_KEY`** | Dev-only 64-char hex | Staging-only 64-char hex | Vault-managed Production 64-char hex |
| **`CRON_SECRET`** | Local secret | Staging secret | Production secret |
| **External Channels (Email/WhatsApp)** | Disabled (`IN_APP` only) | Sandbox / test recipients | Live verified sender & approved templates |
| **SEO (`app/robots.ts`)** | `Disallow: /` | `Disallow: /` | `Allow: /` (public routes; `/dashboard/` & `/api/` disallowed) |
| **UI Safety Guard** | Optional (`NEXT_PUBLIC_SHOW_ENV_BANNER=true`) | Top `ALPHA`/`BETA`/`RC` non-PHI banner | Clean production UI (no banner) |

---

## 4. Release Commands & Build Metadata

Build metadata is auto-generated into `lib/constants/build-info.json` on `pnpm version:gen` / `prebuild` / `scripts/release.js` (with an anti-churn guard so local development never dirties git with timestamp-only diffs), while `lib/config/version.ts` is a static, zero-churn runtime module that derives `APP_VERSION`, `RELEASE_CHANNEL`, `APP_ENV`, `IS_PRODUCTION`, `IS_PRERELEASE`, and `APP_BUILD_STAGE` dynamically from `package.json`, `build-info.json`, `NEXT_PUBLIC_APP_ENV`, and `NEXT_PUBLIC_APP_STAGE`.

### One-Command SemVer Promotion Scripts

All release commands update `package.json`, regenerate `lib/config/version.ts` + `lib/constants/build-info.json`, and prepend grouped Conventional Commits to `CHANGELOG.md` **without running `git commit` or `git push`** (so you can review and commit via `/cms`):

```bash
# Preview without modifying files
pnpm release:alpha -- --dry-run

# Start or increment an Alpha pre-release (e.g. 0.0.1 -> 0.1.0-alpha.1 -> 0.1.0-alpha.2)
pnpm release:alpha

# Promote Alpha -> Beta (0.1.0-alpha.2 -> 0.1.0-beta.1)
pnpm release:beta

# Promote Beta -> Release Candidate (0.1.0-beta.1 -> 0.1.0-rc.1)
pnpm release:rc

# Promote RC -> Production Stable (0.1.0-rc.1 -> 0.1.0)
pnpm release:stable   # alias: pnpm release:prod

# Direct stable bumps (patch / minor / major)
pnpm release:patch
pnpm release:minor
pnpm release:major

# Optional: create annotated git tag right after bumping
pnpm release:beta -- --tag
```

---

## 5. Channel-Gated Feature Flags (`lib/config/features.ts`)

Use `isFeatureEnabled("<flagName>")` to safely roll out upcoming modules across channels before enabling them in production:

- **Enabled in `stable` (Live):** `auto24hAppointmentReminders`, `universalQuestionnaires`, `patientLoyaltyRewards`
- **Enabled up to `beta`:** `externalEmailNotifications`
- **Enabled up to `alpha`:** `whatsappCloudNotifications`, `googleCalendarTwoWaySync`, `aiClinicalTriageAssistant`
- Override any flag per environment with `NEXT_PUBLIC_FF_<FLAG>=true|false`.

---

## 6. Controlled Production Promotion & Rollback Checklist

### Pre-Release Checklist
1. Verify pending SQL migrations in `lib/supabase/migrations/` against Staging first:
   ```bash
   pnpm db:list
   pnpm db:check
   pnpm db:migrate lib/supabase/migrations/<migration_file>.sql
   ```
2. Run full verification locally:
   ```bash
   pnpm typecheck && pnpm test && pnpm build
   ```
3. Run the release bump (`pnpm release:beta` / `pnpm release:rc` / `pnpm release:prod`), review `CHANGELOG.md`, commit cleanly (e.g., via `/cms`), and tag `v<version>`.
4. Apply any new SQL migrations to Production Supabase **before** switching production traffic to code that depends on new columns/RPCs (all Vitalis migrations are additive and idempotent).
5. Verify `/robots.txt`, `/dashboard/notifications`, and `/api/cron/appointment-reminders?dryRun=1` after deploy.

### Fast Rollback Procedure
1. **Application Rollback:** Redeploy the previous immutable Git tag (`v<previous>`) in Vercel / hosting provider (instant zero-downtime promotion).
2. **Feature Flag Kill Switch:** Disable a problematic feature immediately via `NEXT_PUBLIC_FF_<FLAG>=false` without reverting unrelated fixes.
3. **Database Policy:** Never run destructive `DROP TABLE` / `DROP COLUMN` statements in the same release as code changes; keep migrations additive so rolling back app code remains 100% schema-compatible.

---

## 7. Deploying from Local to Vercel

Use [`.env.example`](../.env.example) and [`vercel.json`](../vercel.json) when connecting the repository to Vercel:

1. **Branch Domains (Vercel Project Settings → Domains):**
   - `develop` → `alpha.yourdomain.com` (`NEXT_PUBLIC_APP_ENV=alpha`)
   - `staging` → `beta.yourdomain.com` (`NEXT_PUBLIC_APP_ENV=beta`)
   - `master` → `yourdomain.com` (`NEXT_PUBLIC_APP_ENV=production`)
2. **Environment Isolation (Vercel Project Settings → Environment Variables):**
   - Scope `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `CLINICAL_ENCRYPTION_KEY`, `CRON_SECRET`, `NEXT_PUBLIC_SITE_URL`, and `NEXT_PUBLIC_APP_ENV` strictly per Vercel Environment (Production vs. Preview/Branch).
3. **Supabase Auth Redirect URLs (per Supabase project):**
   - Configure Site URL (`https://<env-domain>`) and add `https://<env-domain>/auth/callback` to Redirect URLs.
4. **Automatic 24h Appointment Reminders Cron:**
   - `vercel.json` defaults to `"0 12 * * *"` (once daily, compatible with both Vercel Hobby and Pro). Upgrade the schedule to `"0 * * * *"` on Vercel Pro for hourly sweeps (or use Supabase `pg_cron` + `pg_net` on any tier).

