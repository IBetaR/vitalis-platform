# Local Development to Vercel Deployment Guide

This guide explains how **Vitalis Platform's** zero-churn SemVer versioning and multi-environment architecture works while developing **locally on `master` today**, and the exact steps to transition smoothly to **Vercel** with isolated `alpha`, `beta`/`staging`, and `production` environments later—with **zero code changes**.

---

## 1. Right Now (Local Development Only)

**Staying on `master` while developing locally is completely fine.**

### What Updates Automatically vs. Deliberately

| Metadata | When It Updates | How It Works |
| :--- | :--- | :--- |
| **Commit SHA, Git branch, environment, build timestamp** (`lib/constants/build-info.json`) | **100% automatic** on every `pnpm build` (`prebuild`) and Vercel deploy | `scripts/generate-version.js --force` reads `VERCEL_GIT_COMMIT_SHA`, `VERCEL_GIT_COMMIT_REF`, `GITHUB_SHA`, or local Git. |
| **Runtime environment & stage badge** (`lib/config/version.ts`) | **Dynamic at runtime** (never overwritten by scripts) | Reads `package.json` + `build-info.json` + `NEXT_PUBLIC_APP_ENV` / `NEXT_PUBLIC_APP_STAGE`. Zero git churn during `pnpm dev`. |
| **SemVer version number** (`0.0.1` → `0.1.0-alpha.1` → `1.0.0`) | **Deliberate 1-command milestone** (`pnpm release:*`) | Human-controlled so daily WIP commits never inflate version numbers. |

### Local `.env.local` Checklist
Copy [`.env.example`](../.env.example) to `.env.local`:
```env
NEXT_PUBLIC_APP_ENV=development
NEXT_PUBLIC_APP_STAGE=DEV
NEXT_PUBLIC_SITE_URL=http://localhost:3000
# Optional: set to true locally to preview the non-production clinical warning banner
NEXT_PUBLIC_SHOW_ENV_BANNER=false
```
- Run `pnpm dev` as usual — neither `lib/config/version.ts` nor `lib/constants/build-info.json` will dirty your git status.
- Commit your work cleanly via `/cms`.

---

## 2. Transitioning to Vercel (When Ready for Preview & Pilot Clinics)

Right before connecting `vitalis-platform` to Vercel for live or pilot-clinic testing, create `develop` and `staging` branches once from `master`:

```bash
git checkout -b develop && git push -u origin develop
git checkout -b staging && git push -u origin staging
git checkout develop
```

### Branch → Vercel Environment → Domain Matrix

| Git Branch | Vercel Environment | Custom Domain (Example) | `NEXT_PUBLIC_APP_ENV` | `NEXT_PUBLIC_APP_STAGE` | Supabase Project |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `develop` | **Preview** *(branch: `develop`)* | `alpha.vitalis.health` | `alpha` | `ALPHA` | Dev / Alpha DB |
| `staging` | **Preview** *(branch: `staging`)* | `beta.vitalis.health` | `beta` *(or `staging`)* | `BETA` *(or `STAGING`)* | Dedicated **Staging** DB |
| `master` | **Production** | `vitalis.health` | `production` | `PROD` | Dedicated **Production** DB |

### What Happens Automatically on Every Vercel Push
1. **Build Fingerprint (`prebuild`):** Vercel runs `pnpm build` → triggers `node scripts/generate-version.js --force`, embedding the exact `VERCEL_GIT_COMMIT_SHA`, `VERCEL_GIT_COMMIT_REF`, and UTC `builtAt` into `lib/constants/build-info.json` inside the ephemeral build container.
2. **SEO Indexing Protection (`app/robots.ts`):**
   - `develop` / `staging` / Preview URLs automatically serve `Disallow: /` so search engines never index pre-production clinical apps.
   - `master` (`production`) allows public landing routes while blocking `/dashboard/`, `/api/`, `/auth/`, `/login`, and `/profile-selector`.
3. **Clinical Safety Ribbon (`components/layout/environment-banner.tsx`):**
   - Automatically renders a color-coded `ALPHA` / `BETA` / `RC` / `STAGING` top banner inside `/dashboard` reminding staff not to enter real patient PHI.
   - Hidden automatically in `production` (and hidden in local `development` unless `NEXT_PUBLIC_SHOW_ENV_BANNER=true`).
4. **Channel-Gated Feature Flags (`lib/config/features.ts`):**
   - Experimental Phase 2–4 adapters (WhatsApp, Google Calendar, AI Triage) stay enabled on `alpha`/`beta` and disabled in `production` until graduated or explicitly overridden via `NEXT_PUBLIC_FF_<FLAG>=true`.

---

## 3. Vercel Project Settings Checklist

1. **Root Directory:** If deploying from a monorepo, set Root Directory to `vitalis-platform`.
2. **Domains (Settings → Domains):**
   - Bind `alpha.<domain>` → Git Branch `develop`
   - Bind `beta.<domain>` → Git Branch `staging`
   - Bind `<domain>` → Production (`master`)
3. **Isolated Environment Variables (Settings → Environment Variables):**
   - Configure **separate** values for **Production** vs. **Preview** (`develop` / `staging`):
     - `NEXT_PUBLIC_APP_ENV` & `NEXT_PUBLIC_APP_STAGE`
     - `NEXT_PUBLIC_SITE_URL` (`https://alpha...` / `https://beta...` / `https://...`)
     - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
     - `CLINICAL_ENCRYPTION_KEY` *(never share keys between Staging and Production!)*
     - `CRON_SECRET` *(32+ byte random secret for `/api/cron/appointment-reminders`)*
4. **Supabase Auth Redirect URLs (per Supabase project):**
   - Set **Site URL** to that environment's Vercel URL.
   - Add `https://<env-domain>/auth/callback` under **Redirect URLs** for password recovery and Google OAuth PKCE.
5. **Automatic 24h Appointment Reminders Cron (`vercel.json`):**
   - [`vercel.json`](../vercel.json) is preconfigured with `"schedule": "0 12 * * *"` (once daily — works on both Vercel Hobby and Pro).
   - Vercel automatically passes `Authorization: Bearer $CRON_SECRET` on **Production** deployments only (Preview deployments never trigger duplicate reminders).
   - On Vercel Pro, change `"0 12 * * *"` to `"0 * * * *"` for hourly precision (or schedule hourly via Supabase `pg_cron` + `pg_net` on any tier).

---

## 4. Day-to-Day Promotion Routine Once Live on Vercel

```bash
# 1. Ship daily features into Alpha
git checkout develop
# ... work & commit via /cms ...
git push origin develop                  # -> Vercel auto-deploys Alpha

# 2. Cut a Beta release for pilot clinics
pnpm release:beta                        # updates package.json, build-info.json, CHANGELOG.md
pnpm typecheck && pnpm test
# commit via /cms, merge develop -> staging, push staging -> Vercel auto-deploys Beta

# 3. Graduate to Production Stable
pnpm release:stable                      # promotes e.g. 0.1.0-beta.1 -> 0.1.0
pnpm typecheck && pnpm test
# commit via /cms, apply additive SQL migrations to Prod Supabase, merge staging -> master
git tag -a v0.1.0 -m "Release v0.1.0"
git push origin master --follow-tags     # -> CI runs & Vercel auto-deploys Production
```

> **Need an emergency rollback?** Use Vercel's **Instant Rollback** to promote the previous immutable Production deployment, or disable a specific feature immediately via `NEXT_PUBLIC_FF_<FLAG>=false`.
