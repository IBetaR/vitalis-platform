# Vitalis Platform

Multi-specialty clinical governance, electronic health record (EHR), patient portal, and multi-currency financial platform built with **Next.js 16**, **React 19**, **TypeScript**, **Tailwind CSS v4 (shadcn/ui)**, **Supabase (PostgreSQL 17 + RLS)**, **next-intl (`en`/`es`)**, and **Vitest**.

## Getting Started

```bash
pnpm install
pnpm dev
```

## Scripts

```bash
pnpm typecheck                  # TypeScript strict check
pnpm test                       # Run Vitest suites (RBAC, security, signed actions)
pnpm db:migrate                 # List or apply SQL migrations via psql (DATABASE_URL or --local)
pnpm db:push:dry                # Dry-run Supabase CLI migrations
pnpm db:push                    # Push Supabase CLI migrations
pnpm db:pull                    # Pull remote Supabase schema
pnpm db:types                   # Generate lib/supabase/database.types.ts
```

## Documentation

See [docs/README.md](./docs/README.md) for the complete platform documentation:

- [Architecture &amp; Database Schema](./docs/architecture-and-schema.md)
- [Security, RBAC &amp; Compliance](./docs/security-rbac-and-compliance.md)
- [Clinical Suites (Dental, Two-Party E-Consent, Psychology, Appointments)](./docs/clinical-suites.md)
- [Financials &amp; B2B Partners](./docs/financial-and-partners.md)
- [Notifications, Messaging &amp; Integrations (Roadmap)](./docs/notifications-messaging-and-integrations-roadmap.md)
