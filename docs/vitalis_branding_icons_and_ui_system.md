# Vitalis Platform — Branding, 3-Tier Clinical Icon & UI System

> **Single Source of Truth** for Vitalis Platform's international clinical brand identity, 3-tier icon architecture, logo system, OKLCH light/dark color palettes, typography (`Oxanium` + `Geist Mono`), and mobile-first button/badge/control sizing tokens.

---

## 1. Brand Identity & International Clinical Direction

Vitalis Platform is a **multi-professional clinical governance and comprehensive healthcare SaaS platform** built for solo specialists, multi-specialty clinics, and institutional B2B health networks across LATAM and international corridors (`AR`, `VE`, `CO`, `US`, `MX`, `CL`, `PE`, `UY`, `PY`, `BR`, `ES`).

### Core Visual Principles
- **Calm Clinical Precision:** Low-glare clinical paper light theme (`oklch(0.994 0.003 200)`) and low-strain obsidian slate dark theme (`oklch(0.148 0.011 240)`) engineered for long consultations, dental/radiographic imaging, and evening charting.
- **Vitalis Clinical Teal Anchor:** Primary brand color anchored in the `#0D9488` / `#14B8A6` / `#0F766E` clinical teal spectrum (`--primary: oklch(0.515 0.108 186)` light, `oklch(0.665 0.118 184)` dark) with WCAG AA/AAA foreground contrast.
- **Typography:**
  - **Primary / Heading Sans (`--font-sans`, `--font-heading`):** `Oxanium` (clean geometric precision with crisp clinical legibility across headings, dental/periodontal charts, and UI controls).
  - **Technical & Telemetry Mono (`--font-mono`):** `Geist Mono` (ISO 3950 tooth codes, ICD-10-CM/SNOMED CT tags, SHA-256 consent digests, currency codes, SemVer badges).
- **Sterile Print Fidelity:** Dedicated `@media print` overrides in `app/globals.css` force pure white canvas (`#FFFFFF`) and high-contrast ink (`#09090B`) for fiscal invoices, signed clinical consents, and clinical reports.

---

## 2. Brand Logo & Emblem System

All brand marks share the **Vitalis Vital-Pulse Emblem**: a clinical teal multi-stop squircle (`#14B8A6` → `#0D9488` → `#0F766E`) with a soft top-left radial vitality glow, subtle inner specular hairline (`rgba(255,255,255,0.24)`), crisp white ECG waveform, and luminous `#CCFBF1` pulse apex dot.

| Asset / Component | Dimensions / Aspect | Surface & Usage |
| :--- | :--- | :--- |
| `components/layout/brand-logo.tsx` (`<BrandLogo />`) | `sm` (`28px`), `md` (`36px`), `lg` (`44px`) | Interactive header, sidebar, mobile drawer, and compact footer lockup (`Oxanium` title + `Geist Mono` uppercase subtitle) |
| `public/brand/vitalis-mark.svg` & `app/icon.svg` | `64×64` (`rx=15`) | Primary app icon, favicon, hero badge emblem, and `<VitalisIcon name="brand" />` |
| `public/brand/vitalis-logo-horizontal-light.svg` | `360×64` | Full horizontal SVG lockup (`Oxanium` + `Geist Mono`) for light surfaces and footer |
| `public/brand/vitalis-logo-horizontal-dark.svg` | `360×64` | Full horizontal SVG lockup for dark obsidian surfaces |
| `public/brand/vitalis-mark-mono-dark.svg` | `64×64` | Monochrome `#09090B` mark for light print / PDF fiscal invoices |
| `public/brand/vitalis-mark-mono-light.svg` | `64×64` | Monochrome `#FFFFFF` mark for dark watermarks & overlays |
| `app/apple-icon.tsx` & `app/opengraph-image.tsx` | `180×180` / `1200×630` | Dynamic iOS touch icon and OpenGraph social share card |

### Logo Usage Rules
- Always pair `vitalis-logo-horizontal-light.svg` (`dark:hidden`) with `vitalis-logo-horizontal-dark.svg` (`hidden dark:block`) on theme-aware surfaces.
- Maintain clearspace around the mark equal to at least `25%` of the mark's width.
- Never stretch, rotate, or place raw teal marks over uncontrasted colored gradients without a ringed container.

---

## 3. Three-Tier Clinical Icon Architecture

Vitalis enforces a strict **3-tier icon system** so brand identity, semantic data (currencies, regional flags, clinical file formats), and functional UI controls never collide or break touch targets.

### Tier 1 — Bespoke Clinical Brand & Module Icons (`components/ui/vitalis-icon.tsx`)
- **29 custom multi-tone SVGs** (`1` brand mark + `28` clinical/operational module icons in `public/icons/module-*.svg`).
- Rendered inside a **precision rounded ringed tile** (`ring-1 ring-black/10 dark:ring-white/15 bg-background/95 dark:bg-card/90 shadow-2xs`) with automatic **accent-aware active glow** (`teal`, `sky`, `emerald`, `indigo`, `violet`, `amber`, `rose`) and smooth hover micro-motion (`interactive` prop).
- **Dark-mode balance:** Applies subtle luminance tuning (`dark:brightness-110 dark:contrast-105`) inside the ringed tile so duotone clinical strokes remain crisp on obsidian slate.

#### Tier 1 Size Presets (`VitalisIconSize`)
| Preset | Mobile Size | Desktop Size | Radius | Primary Usage |
| :--- | :--- | :--- | :--- | :--- |
| `xs` | `20×20px` (`size-5`) | `20×20px` | `rounded-md` | Inline hero badges, compact metadata strips |
| `sm` | `24×24px` (`size-6`) | `24×24px` | `rounded-md` | Trust pills, Dental Suite tab triggers, sub-headers |
| `nav` | `28×28px` (`size-7`) | `24×24px` (`lg:size-6`) | `rounded-lg` → `lg:rounded-md` | Sidebar navigation & touch-friendly mobile drawers |
| `md` | `32×32px` (`size-8`) | `32×32px` | `rounded-lg` | Card headers, dialogs, financial pillars, SaaS plan cards |
| `lg` | `36×36px` (`size-9`) | `40×40px` (`sm:size-10`) | `rounded-xl` | Landing feature cards, security pillars, dashboard page headers |
| `xl` | `44×44px` (`size-11`) | `44×44px` | `rounded-xl` | Executive headers & primary workspace callouts |

#### Tier 1 Module Accent Palette
| Accent Token | Hex Family | Clinical / Operational Domains |
| :--- | :--- | :--- |
| `teal` | `#0D9488` | `brand`, `dashboard`, `governance`, `records`, `settings`, `credentials`, `recovery`, `notifications` |
| `sky` | `#0284C7` | `appointments`, `comparator`, `portal`, `partners`, `mailVerified`, `appointmentReminder` |
| `emerald` | `#059669` | `odontology`, `inventory`, `loyalty` |
| `indigo` | `#4F46E5` | `orthodontics`, `ledger`, `patients`, `securityLock`, `saasPlans` |
| `violet` | `#7C3AED` | `psychology`, `consents`, `benefits`, `analytics` |
| `amber` | `#D97706` | `activity`, `questionnaires` |
| `rose` | `#E11D48` | `team` |

---

### Tier 2 — Deterministic Inline Semantic SVGs
Zero external network fetches, crisp at any DPI, and completely immune to cross-OS emoji rendering drift.

1. **Multi-Currency Rails (`components/common/currency-badge.tsx`)**
   - Components: `<CurrencyIcon code="..." />`, `<CurrencyPill code="..." size="xs | sm" />`, `<CurrencyBadgeRow />`.
   - Supported codes: `USD`, `USDT`, `USDC`, `ARS`, `VES`, `COP`, `EUR`.
   - Stablecoin rails (`USDT`, `USDC`) render circular `24×24` token emblems with a clinical teal pill ring (`text-primary ring-primary/30`); fiat currencies render `24×16` (`h-3.5 w-5`) crisp vector flags with `ring-1 ring-black/10 dark:ring-white/15`.
2. **Clinical & Operational Document Formats (`components/common/file-type-icon.tsx`)**
   - Components: `<FileTypeIcon format="..." size="xs | sm | md | lg" />`, `<FileExtensionBadge format="..." />`.
   - Folded-page inline SVGs with high-contrast monospace format bands:
     - `pdf` (`#DC2626` Rose/Red) — Clinical reports, signed SHA-256 consents, fiscal invoices.
     - `fhir` / `json` (`#0D9488` Teal) — HL7 FHIR R4 interoperability bundle exports.
     - `docx` (`#0284C7` Sky) — Editable clinical report templates.
     - `xlsx` / `csv` (`#059669` Emerald) — Ledger & billing exports.
     - `ics` (`#4F46E5` Indigo) — Calendar appointment invites.
     - `img` (`#7C3AED` Violet) — Dental radiographs & clinical imaging attachments.
   - Sizes: `xs` (`14px`), `sm` (`16px`), `md` (`20px`), `lg` (`24px`).
3. **Regional Clinical Nodes & Flags (`components/dashboard/client-region-badge.tsx`)**
   - Components: `<RegionFlagIcon country="..." />`, `<ClientRegionBadge defaultRegion="..." />`.
   - Geometric `24×16` (`h-3.5 w-5`) inline SVG flags for `AR`, `VE`, `CO`, `US`, `MX`, `CL`, `PE`, `UY`, `PY`, `BR`, `ES`, and `LATAM` (globe emblem) with automatic client timezone/locale detection.

---

### Tier 3 — Functional UI Glyphs (`lucide-react`)
- Reserved strictly for interactive micro-controls (navigation arrows, search, filters, close buttons, dropdown chevrons, validation checkmarks, print/sync triggers).
- Always inherit `currentColor` so contrast adapts automatically across light/dark surfaces and button/badge variants.
- Auto-sized inside `Button` and `Badge` via `[&_svg:not([class*='size-'])]:size-*` selectors.

---

## 4. Mobile-First Button, Badge & Control Sizing Scale

Backed by single-source-of-truth CSS custom properties in `app/globals.css` (`--control-h-*`, `--overlay-*`) and enforced in `components/ui/button.tsx`, `badge.tsx`, `input.tsx`, `select.tsx`, `dialog.tsx`, and `card.tsx`.

| Component / Variant | Mobile Height | Desktop (`≥ 40rem` / `sm`) | Default Icon Size | Primary Usage |
| :--- | :--- | :--- | :--- | :--- |
| `Button size="lg"` | `44px` (`2.75rem`) | `40px` (`2.5rem`) | `16px` (`size-4`) | Landing hero & primary conversion CTAs |
| `Button size="default"` | `40px` (`2.5rem`) | `36px` (`2.25rem`) | `16px` (`size-4`) | Standard card, form & dialog actions (aligned with `Input` & `Select`) |
| `Button size="sm"` | `36px` (`2.25rem`) | `32px` (`2rem`) | `16px` (`size-4`) | Page-header toolbars, export menus (`FHIR R4`, `PDF`, `New`) |
| `Button size="xs"` | `32px` (`2rem`) | `28px` (`1.75rem`) | `14px` (`size-3.5`) | Dense table row actions & `icon-xs` menus |
| `Badge` | `min-h-6` (`24px`) | `min-h-6` (`24px`) | `14px` (`size-3.5!`) | Status, RBAC role, clinical acuity & billing pills (`12px` text floor) |
| `Card` | — | — | `32px`–`40px` Tier 1 | `rounded-xl`, `ring-1 ring-border/85 dark:ring-white/10`, `shadow-2xs` |

### Button Variant Taxonomy (`components/ui/button.tsx`)
- **`default`:** Primary Clinical Teal with subtle elevation (`shadow-xs shadow-primary/20`) and crisp inner top specular ring (`ring-1 ring-inset ring-white/15`).
- **`clinical`:** Soft clinical teal surface (`border-primary/25 bg-primary/10 text-primary`) for secondary clinical actions, quick filters, and active workspace triggers.
- **`outline`:** Clinical paper/glass surface (`border-border/90 bg-background/95 shadow-2xs`) with subtle teal border accent on hover (`hover:border-primary/40 hover:bg-accent/65`).
- **`secondary`:** Calm muted slate action with hairline border (`border-border/50 bg-secondary/90`).
- **`ghost`:** Minimal transparent control with soft clinical accent hover (`hover:bg-accent/70`).
- **`destructive`:** Semantic rose/red alert action with crisp hairline border (`border-destructive/20 bg-destructive/10 text-destructive`).
- **`link`:** Inline clinical teal text link with underline offset.

### Badge Variant Taxonomy (`components/ui/badge.tsx`)
- Standard: `default`, `secondary`, `outline`, `destructive`, `ghost`, `link`.
- Clinical semantic pills:
  - `clinical` — Primary teal (`border-primary/25 bg-primary/10 text-primary`)
  - `success` — Emerald (`border-emerald-500/25 bg-emerald-500/10`)
  - `warning` — Amber (`border-amber-500/25 bg-amber-500/10`)
  - `info` — Sky (`border-sky-500/25 bg-sky-500/10`)

---

## 5. Quick Implementation Reference

```tsx
// Tier 1: Clinical Module Icon inside an interactive card or active nav item
import { VitalisIcon } from "@/components/ui/vitalis-icon"

<VitalisIcon name="odontology" size="lg" interactive />
<VitalisIcon name="appointments" size="nav" interactive active={isActive} />

// Tier 2: Multi-Currency Pills & Clinical Document Formats
import { CurrencyBadgeRow, CurrencyPill } from "@/components/common/currency-badge"
import { FileTypeIcon, FileExtensionBadge } from "@/components/common/file-type-icon"

<CurrencyBadgeRow />
<CurrencyPill code="USDT" size="sm" />
<FileTypeIcon format="fhir" size="sm" />
<FileExtensionBadge format="pdf" />

// Tier 3: Refined Clinical Buttons & Semantic Badges
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"

<Button variant="clinical" size="sm">Export FHIR R4</Button>
<Badge variant="success">Verified</Badge>
```

---

## 6. Governance & Consistency Checklist
- [ ] Use `<VitalisIcon />` for all module headers, sidebar routes, landing pillars, and clinical workspace tabs — never inline raw `<img>` paths to `/icons/module-*.svg`.
- [ ] Use `<CurrencyIcon />` / `<CurrencyPill />` / `<CurrencyBadgeRow />` for all currency displays — never use OS flag emojis (`🇺🇸`, `🇦🇷`).
- [ ] Use `<FileTypeIcon />` for all clinical/financial document exports (`PDF`, `FHIR R4`, `DOCX`, `XLSX`, `ICS`).
- [ ] Never add custom `--text-*` utilities to `@theme` in `app/globals.css` (the `cn` merge helper treats unknown `text-*` tokens as colors and strips them next to `text-muted-foreground`). Use `.page-title`, `.page-subtitle`, `.section-title`, and `.meta-text` in `@layer components`.
- [ ] Keep all interactive text at `>= 12px` (`text-xs`) and verify `pnpm typecheck`, `pnpm test`, and `pnpm lint` before merging UI changes.
