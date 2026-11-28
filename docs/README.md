# Vitalis Platform Documentation

Vitalis Platform is a multi-specialty clinical governance, electronic health record (EHR), patient portal, and multi-currency financial platform built with **Next.js 16 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS v4 + shadcn/ui**, **Supabase (PostgreSQL 17 + RLS)**, **next-intl (`en`/`es`)**, and **Vitest**.

---

## Documentation Map

Each document owns a single non-overlapping domain:

| Document                                                                                                                          | Scope                                                                                                                                                                                                                                                                                                            |
| :-------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Architecture &amp; Database Schema](./architecture-and-schema.md)                                                                 | Directory map, App Router routes, Server Actions, Server API loaders, PostgreSQL 17 tables/RPCs/triggers, migrations, i18n, and testing.                                                                                                                                                                         |
| [Security, RBAC &amp; Compliance](./security-rbac-and-compliance.md)                                                               | Defense-in-depth auth (`proxy.ts`, `server-guard.ts`, RLS), 12 roles & 10 domains CRUD matrix, AES-256-GCM encryption, canonical SHA-256 document signing, audit logs, and practitioner licensing/regulatory registries.                                                                                     |
| [Clinical Suites](./clinical-suites.md)                                                                                            | Dental & Orthodontics suite (FDI odontogram, 6 ortho analyses, tariffs & quotes), Native Two-Party E-Consent (Patient Portal + Chairside Tablet + Guardians), Psychology suite (F.P.V. reports), and Appointments overlap protection.                                                                            |
| [Financials &amp; B2B Partners](./financial-and-partners.md)                                                                       | Multi-currency ledgers, payment methods, idempotent transaction settlement, country-aware fiscal invoicing, atomic partner batch billing, and roadmap integrations.                                                                                                                                              |
| [Notifications, Messaging &amp; Integrations (Roadmap)](./notifications-messaging-and-integrations-roadmap.md)                     | Hexagonal internal-first notifications engine (**Phase 1 Live**: Realtime header bell, `/dashboard/notifications` center with shadcn AI Elements, Zero-PHI allowlist, outbox & webhook inbox) and Phases 2–4 roadmap (Email, Web Push, Encrypted Direct Messages, Google Calendar, WhatsApp Cloud API). |
| [Appointment Reminders Implementation Roadmap](./appointment-reminders-implementation-roadmap.md)                                  | End-to-end architecture and rollout plan for automatic 24-hour appointment reminders (`/api/cron/appointment-reminders`), specialist manual "Send Reminder" triggers, Zero-PHI deduplication, and seamless Phases 2–4 external channel fan-out (Email, Web Push, WhatsApp Cloud API, Google Calendar).        |
| [Universal Questionnaire, Feedback &amp; FAQ Triage Engine](./universal_questionnaire_intake_engine_agent_implementation_guide.md) | Schema-driven `shadcn/ui` Base Questionnaire blueprint for CSAT, complaints, doubts, service requests, and interactive FAQ triage, hardened with Vitalis RBAC/RLS, AES-256-GCM notes encryption, and direct integration with the Notifications Engine across Phases 1–4.                                      |
| [Brand Assets, Icons &amp; Creative Scope](./brand-assets-and-creative-scope.md)                                                   | Visual identity tokens, SVG logos, favicons, OpenGraph/PWA manifest inventory, custom duotone module icons, Mermaid flowcharts, pitch deck & infographic blueprints, and EN/ES social campaign kit.                                                                                                              |
| [Release, Versioning &amp; Multi-Environment Runbook](./release-and-versioning-guide.md)                                           | SemVer 2.0.0 multi-channel releases (`dev`/`alpha`/`beta`/`rc`/`production`), `pnpm release:*` CLI, channel-gated feature flags, `app/robots.ts` non-production indexing guard, GitHub Actions CI, Supabase isolation, and rollback checklist.                                                     |
| [Local Development to Vercel Deployment Guide](./local-to-vercel-deployment-guide.md)                                              | Practical workflow explaining local `master` development vs. Vercel branch-mapped environments (`develop` Alpha, `staging` Beta, `master` Production), automatic `prebuild` metadata, isolated env vars, Supabase Auth URLs, and `vercel.json` cron execution.                                       |
| [Mobile-First Typography, Icon &amp; Touch-Target Guide](./mobile-first-typography-and-touch-target-guide.md)                      | Vitalis mobile-first legibility floors (`12px` badge floor, `16px` mobile inputs to prevent iOS zoom, `40px` touch targets), Phase 1 audit baseline across `components/ui/*` and 70 feature views, phased rollout waves, and verification grep gates.                                                    |

---

## Quick Start

```bash
pnpm install
pnpm dev          # Generates lib/config/version.ts and starts Next.js dev server
```

### Common Commands

| Command                                 | Purpose                                                                                                                    |
| :-------------------------------------- | :------------------------------------------------------------------------------------------------------------------------- |
| `pnpm typecheck`                      | Run TypeScript strict type-checking (`tsc --noEmit`)                                                                     |
| `pnpm test`                           | Run all Vitest unit & security suites (`lib/auth` + `lib/security`)                                                    |
| `pnpm db:migrate <file.sql>`          | Apply a SQL migration via `psql` using `DATABASE_URL` from `.env.local` (pass `--local` for local Docker Supabase) |
| `pnpm db:push:dry` / `pnpm db:push` | Dry-run / apply tracked Supabase CLI migrations (`supabase/migrations/`)                                                 |
| `pnpm db:pull`                        | Pull remote Supabase schema into `supabase/migrations/`                                                                  |
| `pnpm db:types`                       | Generate TypeScript database types (`lib/supabase/database.types.ts`)                                                    |

### Required Environment Variables (`.env.local`)

| Variable                                 | Description                                                               |
| :--------------------------------------- | :------------------------------------------------------------------------ |
| `NEXT_PUBLIC_SUPABASE_URL`             | Supabase project URL                                                      |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase anon/publishable key                                             |
| `SUPABASE_SERVICE_ROLE_KEY`            | Server-only service-role key (user provisioning & privileged admin flows) |
| `CLINICAL_ENCRYPTION_KEY`              | 64-character hex string (32 bytes) for AES-256-GCM PHI encryption         |
| `DATABASE_URL` *(optional, CLI)*     | Postgres Session Pooler / Direct URI for `pnpm db:migrate`              |
