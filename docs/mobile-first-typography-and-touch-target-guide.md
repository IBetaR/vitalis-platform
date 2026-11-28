# Vitalis Platform — Mobile-First Typography, Icon & Touch-Target Guide

This document is Vitalis Platform's **Mobile-First Ergonomics Standard** and **Audit Implementation Plan**, adapted for **Next.js 16 + Tailwind CSS v4 + shadcn/ui (`radix-mira`) + Clinical OKLCH (`Oxanium` / `Instrument Sans` / `Geist Mono`) + `<VitalisIcon />`**.

---

## 1. Phase 1 Audit Baseline (`vitalis-platform/`)

A read-only audit of `components/` and `app/` identified the following baseline gaps caused primarily by `radix-mira`'s ultra-compact defaults:

### Shared UI Primitives Comparison (`components/ui/*`)

| Primitive | Current Baseline | Target Mobile-First Standard | Impact |
| :--- | :--- | :--- | :--- |
| `badge.tsx` | `h-5 px-2 text-[0.625rem]` (`10px`) · `[&>svg]:size-2.5!` (`10px`) | `min-h-6 px-2.5 py-0.5 text-xs` (`12px`) · `[&>svg]:size-3.5!` (`14px`) | Eliminates sub-`12px` badges app-wide |
| `button.tsx` | `default: h-7` (`28px`), `sm: h-6`, `xs: h-5 text-[0.625rem]`, `lg: h-8`, `icon: size-7` | `default: h-10 sm:h-9 text-sm`, `sm: h-9 sm:h-8 text-xs`, `xs: h-8 sm:h-7 text-xs`, `lg: h-11 sm:h-10`, `icon: size-10 sm:size-9` | Fixes mobile touch targets (40px) without bloating desktop |
| `input.tsx` | `h-7 text-sm md:text-xs/relaxed` (`28px`) | `h-10 sm:h-9 px-3 text-base sm:text-sm` (`16px` mobile / `14px` desktop) | Prevents iOS Safari auto-zoom on input focus |
| `textarea.tsx` | `text-sm md:text-xs/relaxed` | `px-3 py-2.5 text-base sm:text-sm` | Prevents iOS Safari auto-zoom on clinical notes |
| `select.tsx` | `default: h-7`, `sm: h-6`, `SelectItem: min-h-7 text-xs` | `default: h-10 sm:h-9 text-sm`, `sm: h-9 sm:h-8 text-xs`, `SelectItem: min-h-9 sm:min-h-8 text-sm` | Aligns selects with adjacent inputs & buttons |
| `card.tsx` | `Card: text-xs/relaxed`, `CardTitle: text-sm font-medium` | `Card: text-sm/relaxed`, `CardTitle: text-base font-semibold leading-snug` | Improves scanability on mobile clinical cards |
| `table.tsx` | `table: text-xs` | `table: text-xs sm:text-sm` inside `overflow-x-auto` container | Keeps desktop tables scannable & mobile scrollable |
| `label.tsx` | `text-xs/relaxed` | `text-xs sm:text-sm font-medium` | Clear form hierarchy |

### App-Wide Offender Snapshot

| Audit Category | Baseline Count | Files Affected | Highest-Density Views |
| :--- | :---: | :---: | :--- |
| **Micro-text (`text-[8..11px]` / `text-[0.5..0.69rem]`)** | **520** | **70 files** | `practice-management-view.tsx` (64), `patient-portal-view.tsx` (39), `invoices-transactions-view.tsx` (38), `psychology-workspace-client.tsx` (33), `fiscal-invoice-panel.tsx` (22), `psychology-dashboard-view.tsx` (19), `profile-financial-analytics.tsx` (18), `dental-session-billing-card.tsx` (15), `specialist-dashboard-view.tsx` (15) |
| **Compact icons (`<= 14px`)** | **293** | **82 files** | Primarily `h-3 w-3` / `h-3.5 w-3.5` inside buttons, tables & status pills (`size-3.5` remains valid inside compact badges) |
| **`size="xs"` buttons** | **23** | Multiple | Inline row actions & compact card toolbars |
| **Fixed-width filter controls (missing `w-full sm:w-...`)** | **24** *(7 interactive controls + skeletons)* | 2 active filter toolbars | `profile-financial-analytics.tsx` (`w-36`/`w-44`/`w-48`), `questionnaire-triage-view.tsx` (`w-44`/`w-40`) |

> **Clinical Exceptions (Preserve Intentionally):**
> - **Interactive FDI SVG Odontogram (`components/dental/fdi-svg-odontogram.tsx`):** Tooth-number SVG `<text>` annotations are coordinate-bound to the arch diagram and must preserve exact SVG geometry.
> - **Sterile Print Layouts (`@media print` in `fiscal-invoice-panel.tsx` / signed clinical reports):** Keep compact tabular invoice footers when formatted for A4/Letter pagination.

---

## 2. Mandatory Mobile-First Design Floors

All new and upgraded Vitalis views MUST adhere to these minimums:

| Layer | Minimum Standard | Rationale |
| :--- | :--- | :--- |
| **Micro / Badge / Metadata Text** | `text-xs` (`12px`) floor — **never** `text-[9px]`, `text-[10px]`, or `text-[11px]` | Legibility on mobile and high-DPI desktop displays |
| **Body, Table Rows & Patient/Contact Info** | `text-sm` (`14px`) or `text-xs sm:text-sm` for dense secondary metadata | Prevents squinting on DNI, emails, phones, amounts, and timestamps |
| **Card Titles** | `text-base` (`16px`) `font-semibold leading-snug` (`font-heading`) | Immediate visual hierarchy on mobile cards |
| **Form Inputs & Textareas** | `text-base sm:text-sm` (`16px` mobile / `14px` desktop) | Eliminates iOS Safari auto-zoom on focus |
| **Icons (Buttons, Inputs, Lists)** | `size-4` (`16px`) default; `size-3.5` (`14px`) minimum inside compact badges; `<VitalisIcon size="nav" />` (`28px` mobile / `24px` desktop) for module icons | Crisp balance and fast recognition |
| **Touch Targets** | `h-10 sm:h-9` (`40px` mobile / `36px` desktop) default; `h-9 sm:h-8` for `sm`; `h-8 sm:h-7` for `xs` | Comfortable tap targets without bloating desktop tables |
| **Filter Bars & Toolbars** | Stack on mobile (`flex-col gap-2`), expand at `sm:`/`lg:`; search `w-full sm:w-64`; paired selects `grid grid-cols-2 gap-2 sm:flex` with `w-full sm:w-40` | Zero horizontal overflow on `360px–390px` viewports |
| **Long Monospace Values (SHA-256, Emails, Vouchers)** | `min-w-0` on flex children + `truncate` or `break-all` | Prevents mobile card blowout |

---

## 3. Phased Rollout Plan

1. **Wave 1 — Shared UI Primitives & Mobile Filter Toolbars (Highest ROI, ~9 files):**
   - Upgrade `components/ui/{badge,button,input,textarea,select,card,table}.tsx`.
   - Convert fixed-width filter bars in `components/dashboard/profile-financial-analytics.tsx` and `components/questionnaire/questionnaire-triage-view.tsx` to responsive `w-full sm:w-...` layouts.
2. **Wave 2 — High-Traffic Clinical & Patient Views (~12 files):**
   - Upgrade `patient-portal-view.tsx`, `appointments-table.tsx`, `appointment-dialog.tsx`, `notification-bell-client.tsx`, `notifications-center-view.tsx`, `specialist-dashboard-view.tsx`, `admin-dashboard-view.tsx`, `psychology-dashboard-view.tsx`.
3. **Wave 3 — Full Remaining Micro-Text & Icon Sweep (~50 remaining files):**
   - Eliminate all remaining non-SVG `text-[9..11px]` across `practices/`, `dental/`, `psychology/`, `patients/`, `users/`, `invoices-transactions-view.tsx`, and `layout/`.

---

## 4. Verification Gate (Mandatory After Each Wave)

```bash
# 1. TypeScript strict check + full Vitest suite (RBAC, security, notifications, EN/ES parity)
cd vitalis-platform && pnpm typecheck && pnpm test

# 2. Verify remaining micro-text (excluding coordinate-bound FDI SVG odontogram)
grep -rnE 'text-\[(8|9|10|11)px\]|text-\[0\.[56][0-9]*rem\]' components/ app/ \
  --exclude="fdi-svg-odontogram.tsx" | wc -l

# 3. Verify zero fixed-width non-responsive filter controls
grep -rnE '\b(w-56|w-52|w-48|w-44|w-40|w-36)\b' components/ app/ \
  | grep -vE 'sm:w-|md:w-|lg:w-|w-full|Skeleton|animate-pulse'
```

### Guardrails
- **Never** alter business logic, server actions, RLS queries, or i18n keys during typography/layout upgrades.
- **Keep** desktop density balanced via responsive `sm:` / `lg:` breakpoints.
- **Test** at `360px` mobile width to verify zero horizontal page overflow.
