# Vitalis Platform — Brand Assets, Icons & Creative Scope Metadata

This document is the single source of truth for **Vitalis Platform's** visual identity, SVG brand/icon assets, OpenGraph & PWA metadata, product scope, Mermaid architecture flowcharts, presentation decks (diapositives), infographics, and bilingual (`en` / `es`) social & campaign materials.

> **Related System Spec:** For the full **3-Tier Clinical Icon Architecture**, deterministic inline semantic SVGs (`CurrencyBadge`, `FileTypeIcon`, `RegionFlagIcon`), and mobile-first button/badge sizing tokens, see [`docs/vitalis_branding_icons_and_ui_system.md`](./vitalis_branding_icons_and_ui_system.md).

---

## 1. Repository Asset Inventory

All production icons, brand marks, PWA manifest, and social preview generators live in the repository under `app/` and `public/`:

### App Router Metadata & Dynamic Image Generators (`app/`)

| File | Output / Route | Purpose |
| :--- | :--- | :--- |
| `app/icon.svg` | `/icon.svg` | Scalable vector favicon (`64×64` Teal squircle + crisp white vital pulse) |
| `app/favicon.ico` | `/favicon.ico` | Legacy browser fallback favicon |
| `app/apple-icon.tsx` | `/apple-icon` (`180×180` PNG) | Dynamic iOS / Safari home-screen touch icon generated via `next/og` `ImageResponse` |
| `app/opengraph-image.tsx` | `/opengraph-image` (`1200×630` PNG) | Dynamic OpenGraph / WhatsApp / LinkedIn / Twitter social share preview card |
| `app/layout.tsx` | HTML `<head>` metadata | Root `metadataBase`, `title` template, `manifest`, `openGraph`, `twitter`, and light/dark `viewport.themeColor` |

### Static Brand Vector Kit & Manifest (`public/`)

| File | Dimensions | Usage |
| :--- | :--- | :--- |
| `public/manifest.webmanifest` | JSON | Web App Manifest (`Vitalis Platform`, `#0D9488` theme color, `#09090B` background) |
| `public/brand/vitalis-mark.svg` | `64×64` | Primary Teal gradient squircle icon mark |
| `public/brand/vitalis-mark-mono-dark.svg` | `64×64` | Monochrome dark (`#09090B`) mark for light print & PDF invoices |
| `public/brand/vitalis-mark-mono-light.svg` | `64×64` | Monochrome light (`#FFFFFF`) mark for dark headers & watermarks |
| `public/brand/vitalis-logo-horizontal-light.svg` | `360×64` | Full horizontal lockup (mark + title + subtitle) for light surfaces |
| `public/brand/vitalis-logo-horizontal-dark.svg` | `360×64` | Full horizontal lockup for dark obsidian surfaces |

### Custom Module Duotone SVG Icons (`public/icons/`)

All module icons share a unified visual grammar: **`44×44` rounded-square tile (`rx=10`), `12%` soft tint fill, `25%` hairline border, `1.8px` round-cap clinical stroke**:

| File | Module / Domain | Accent Hex |
| :--- | :--- | :--- |
| `public/icons/module-governance.svg` | Clinical Governance, RLS & Security | `#0D9488` (Teal) |
| `public/icons/module-appointments.svg` | Overlap-Protected Appointments & Scheduling | `#0284C7` (Sky) |
| `public/icons/module-odontology.svg` | Odontology, FDI Odontogram & Orthodontics | `#059669` (Emerald) |
| `public/icons/module-psychology.svg` | Psychology Workspace & Signed Clinical Reports | `#7C3AED` (Violet) |
| `public/icons/module-consents.svg` | Two-Party SHA-256 Digital Informed Consents | `#7C3AED` (Violet) |
| `public/icons/module-inventory.svg` | Clinic Inventory, Materials & 3D Scanner Amortization | `#059669` (Emerald) |
| `public/icons/module-benefits.svg` | Discounts, Referrals, Family/Friends, Vouchers & Pro-Bono | `#7C3AED` (Violet) |
| `public/icons/module-ledger.svg` | 6-Currency Financial Ledger & Fiscal Invoicing | `#4F46E5` (Indigo) |
| `public/icons/module-portal.svg` | Patient & Legal Guardian Self-Service Portal | `#0284C7` (Sky) |
| `public/icons/module-records.svg` | Clinical History & Longitudinal Records | `#0D9488` (Teal) |
| `public/icons/module-patients.svg` | Patients & Care Team Directory | `#4F46E5` (Indigo) |
| `public/icons/module-activity.svg` | Recent Clinical Activity & Session Timeline | `#D97706` (Amber) |
| `public/icons/module-comparator.svg` | Longitudinal Dental Session Comparator | `#0284C7` (Sky) |
| `public/icons/module-orthodontics.svg` | Orthodontics & Cephalometric Workup | `#4F46E5` (Indigo) |
| `public/icons/module-settings.svg` | Account Identity & Security Settings | `#0D9488` (Teal) |
| `public/icons/module-dashboard.svg` | Primary Executive & Clinical Dashboard Overview | `#0D9488` (Teal) |
| `public/icons/module-partners.svg` | B2B Corporate Partners & Institutional Agreements | `#0284C7` (Sky) |
| `public/icons/module-credentials.svg` | Practitioner Licenses & Verified Credentials | `#0D9488` (Teal) |
| `public/icons/module-analytics.svg` | Clinical & Financial Analytics Telemetry | `#7C3AED` (Violet) |
| `public/icons/module-team.svg` | Multidisciplinary Clinical Team & Users Admin | `#E11D48` (Rose) |
| `public/icons/module-recovery.svg` | Account Credential Recovery & Key Management | `#0D9488` (Teal) |
| `public/icons/module-security-lock.svg` | Role-Based Access Control (RBAC) & Encryption Lock | `#4F46E5` (Indigo) |
| `public/icons/module-mail-verified.svg` | Verified Credential Recovery Email Delivery | `#0284C7` (Sky) |
| `public/icons/module-notifications.svg` | Zero-PHI Real-Time Notifications & Outbox Channels | `#0D9488` (Teal) |
| `public/icons/module-questionnaires.svg` | Universal Questionnaires, Post-Visit CSAT & FAQ Triage | `#D97706` (Amber) |
| `public/icons/module-loyalty.svg` | Patient Care Tiers, Ranking & Automatic Loyalty Vouchers | `#059669` (Emerald) |
| `public/icons/module-saas-plans.svg` | Multi-Professional SaaS Plans & Practice Workspaces | `#4F46E5` (Indigo) |
| `public/icons/module-appointment-reminder.svg` | Automatic 24h & Manual Appointment Reminders | `#0284C7` (Sky / Teal) |

> **Reusable React Component:** Use `<VitalisIcon name="..." size="xs | sm | nav | md | lg | xl" />` from `components/ui/vitalis-icon.tsx` across both Server and Client Components for typed, mobile-first responsive rendering (e.g., `size="nav"` renders `28px` touch-friendly icons in mobile drawers and `24px` crisp icons in desktop sidebars).

---

## 2. Machine-Readable Brand & Scope Metadata (JSON)

Feed this JSON directly into Figma token plugins, Canva brand kits, slide generators, or AI design workflows:

```json
{
  "brand": {
    "name": "Vitalis Platform",
    "shortName": "Vitalis",
    "tagline_en": "Clinical Governance & Comprehensive Health",
    "tagline_es": "Gobernanza Clínica y Salud Integral",
    "regionFocus": "LATAM & Global Multi-Currency (AR, VE, CO, US)",
    "languages": ["en", "es"],
    "positioning": "Multi-specialty clinical management, traceable documentation, dynamic clinic inventory, and multi-currency financial governance with HIPAA/GDPR-grade privacy by design.",
    "toneOfVoice": [
      "Clinical & Authoritative",
      "Transparent & Ethical",
      "Calm, Modern & Precision-Engineered",
      "Human-Centered (Clinician + Patient Trust)"
    ]
  },
  "visualSystem": {
    "fonts": {
      "heading": "Oxanium",
      "sans": "Oxanium",
      "mono": "Geist Mono"
    },
    "radiusBase": "10px (0.625rem)",
    "gridMotif": "40px x 40px 1px hairline grid at 4% opacity",
    "colors": {
      "primaryTeal": "#0D9488",
      "primaryTealDeep": "#0F766E",
      "primaryTealSoft": "rgba(20, 184, 166, 0.12)",
      "lightCanvas": "#FFFFFF",
      "lightSurfaceMuted": "#F4F4F5",
      "lightInk": "#09090B",
      "lightMutedInk": "#71717A",
      "darkCanvas": "#09090B",
      "darkSurface": "#18181B",
      "darkInk": "#FAFAFA",
      "moduleAccents": {
        "appointmentsAndPractices": "#0284C7",
        "dentalInventoryAndBudgets": "#059669",
        "consentsPsychologyAndVouchers": "#7C3AED",
        "invoicesAndLedgers": "#4F46E5",
        "alertsAndPendingActions": "#D97706",
        "securityAndDestructive": "#E11D48"
      }
    }
  },
  "productScope": {
    "targetAudiences": [
      "Multi-specialty Clinics & Dental/Orthodontic Practices",
      "Independent Psychologists, Odontologists, Orthodontists & Physicians",
      "B2B Corporate Health Partners, Insurance & Institutional Agreements",
      "Patients & Legal Guardians (Self-Service Digital Portal)"
    ],
    "clinicalDisciplines": [
      "Dentistry & Odontology (Interactive FDI Odontogram, Periodontogram, Sessions)",
      "Orthodontics (Brackets, Aligners, TADs, Treatment Budgets & Staging)",
      "Psychology & Neurodevelopment (Structured Evaluations, Encrypted Notes, Signed Reports)",
      "General Medicine & Multidisciplinary Care Teams"
    ],
    "rolesSupported": [
      "SYSTEM_ADMIN",
      "CLINICAL_DIRECTOR",
      "FINANCE_ADMIN",
      "AUDITOR",
      "PSYCHOLOGIST",
      "PHYSICIAN",
      "DENTIST",
      "ORTHODONTIST",
      "ODONTOLOGIST",
      "CLINICAL_ASSISTANT",
      "PATIENT",
      "CLIENT_VIEWER"
    ],
    "coreModules": [
      "Unified Scheduling & Overlap-Protected Appointments",
      "Interactive Dental Suite (Odontogram + Session-to-Appointment Billing Sync)",
      "Psychology Workspace (Encrypted Clinical Notes & Verified Signed Reports)",
      "Two-Party Digital Informed Consents with SHA-256 Cryptographic Sealing",
      "Practices/Clinics & Specialty-Scoped Inventory (Consumables, Materials, 3D Scanner/Software Amortization, Delta Stock Control, Supplier Price History)",
      "Treatment Budgets/Quotes with Online Patient Approval & Copay Splits",
      "Billing Benefits Engine (Referral, Family Group, Friends, Courtesy Vouchers, Pro-Bono $0 Non-Monetary Donations)",
      "Decoupled Multi-Currency Financial Ledger & Auto-Invoicing (USD, USDT, USDC, ARS, VES, COP; Cash, Bank Transfer, Binance Pay, Insurance, Corporate Agreement)",
      "Patient Self-Service Portal (Appointments, Consents, Budgets, Invoices, Care Team, Profile)",
      "Practitioner License Registry & Security Audit Trail (RLS + AES-256 Field Encryption + IP Logging)"
    ]
  }
}
```

---

## 3. Architecture & Process Flowcharts

### End-to-End Clinical, Inventory & Financial Lifecycle

```mermaid
flowchart LR
  A["1. Patient Onboarding\n& Auto-Linked Portal Account"] --> B["2. Overlap-Protected\nAppointment Scheduling"]
  B --> C["3. Clinical Session\n(Dental Odontogram / Psychology)"]
  C --> D["4. Specialty-Scoped Inventory\n& Scanner Fee Deduction"]
  C --> E["5. Two-Party SHA-256\nInformed Consent"]
  D --> F["6. Treatment Budget & Quote\n(Partner Copay + Discounts/Vouchers)"]
  F --> G["7. Decoupled Multi-Currency\nSettlement (6 Currencies)"]
  G --> H["8. Auto-Generated Fiscal\nor $0 Pro-Bono Invoice"]
  H --> I["9. Patient Portal Visibility\n& Immutable Audit Trail"]
```

### Security & Role-Governance Architecture

```mermaid
flowchart TD
  U["Authenticated User\n(Email/Password or Google OAuth PKCE)"] --> M["Next.js Proxy + Supabase SSR\n(Server-Verified getUser)"]
  M --> G["Active Profile & Specialty Guard\n(profiles.is_active + practitioner_specialties)"]
  G --> R1["Executive / Finance / Auditor\n(Global Institutional Oversight)"]
  G --> R2["Clinical Specialists\n(Strict Specialty Isolation:\nDental vs Psychology vs Medical)"]
  G --> R3["Patient / Client Viewer\n(Self-Only Portal:\nAppointments, Consents, Quotes, Invoices)"]
  R1 & R2 & R3 --> DB["PostgreSQL + Row-Level Security\nAES-256 Clinical Encryption\nSHA-256 Consent Sealing\nIP-Tracked Audit Triggers"]
```

---

## 4. Presentation / Slide Deck Blueprint (10-Slide Diapositives)

- **Format:** `16:9` (`1920×1080px`)
- **Theme Alternation:** Crisp white `#FFFFFF` content slides alternating with obsidian `#09090B` + `40px` hairline grid (cover, dividers, closing CTA).
- **Card Grammar:** `3px` colored top accent bar (`Teal`, `Sky`, `Emerald`, `Violet`, `Indigo`), `1px` border, `≥ 35%` whitespace, `Geist Mono` for KPI figures and section tags.

| Slide # | Title (EN / ES) | Visual / Diagram Asset | Key Proof Points |
| :---: | :--- | :--- | :--- |
| **01** | **Cover:** Vitalis Platform — Clinical Governance & Comprehensive Health *(Gobernanza Clínica y Salud Integral)* | Obsidian canvas, 40px grid, `vitalis-mark.svg`, pulsing Teal dot | Multi-specialty platform for clinics, specialists, partners & patients |
| **02** | **The Problem:** Fragmented Clinics, Uncontrolled Stock & Disconnected Billing | 3-column pain-point visual (paper consents, untracked consumables, multi-currency friction) | Leakage in materials/scanner costs, privacy risk, patient friction |
| **03** | **The Solution:** One Governed Operating System for Health | Ecosystem diagram (Clinicians + Clinics + Partners + Patients) | Clinical care decoupled from financial ledgers, unified by auditability |
| **04** | **Interdisciplinary Care Suites** *(Especialidades Aisladas)* | Split mockup: FDI Odontogram (`module-odontology.svg`) + Psychology (`module-psychology.svg`) | Strict specialty isolation; multi-specialty clinicians supported |
| **05** | **Clinic Inventory & Dynamic Costing** *(Inventario y Costeo Dinámico)* | KPI strip + stock-deduction flow (`module-inventory.svg`) | Delta stock sync, low-stock suggested pricing, 3D scanner amortization |
| **06** | **Smart Quotes, Discounts & Pro-Bono Care** *(Presupuestos y Beneficios)* | Breakdown card (`module-benefits.svg`): Gross → Partner → Discounts/Vouchers/Donation → Copay | Transparent voucher codes + `$0` non-monetary donation invoices |
| **07** | **Multi-Currency Settlement & Auto-Invoicing** *(Cobros Multimoneda)* | 6 currency pills (`USD, USDT, USDC, ARS, VES, COP`) + `module-ledger.svg` | Cash, Bank Transfer, Binance Pay, Insurance, Corporate Agreement |
| **08** | **Two-Party Digital Consents & Patient Portal** *(Consentimientos SHA-256 y Portal)* | Mobile + Desktop portal mockup (`module-consents.svg` + `module-portal.svg`) | Legal guardian support, SHA-256 seal, one-click confirm/approve |
| **09** | **Privacy, Ethics & Security by Design** *(Seguridad y Auditoría)* | Security stack (`module-governance.svg`) | PKCE OAuth, PostgreSQL RLS, AES-256 encryption, IP-logged audit trail |
| **10** | **Call to Action / Onboarding** | Obsidian closing slide with QR code, WhatsApp/LinkedIn contact, & live demo URL | Book a clinic walkthrough / Request institutional node access |

---

## 5. Infographic Blueprints

1. **Anatomy of a Transparent Dental Session** (`1080×1920` vertical or 5-slide carousel):
   - Appointment booked (overlap guard) → Odontogram + materials/scanner deducted → Discounts/vouchers/pro-bono applied → Two-party SHA-256 consent signed → Multi-currency settlement + itemized invoice in Patient Portal.
2. **6 Currencies, 5 Payment Channels, 1 Governed Ledger** (`1200×1200` square):
   - Radial hub uniting `USD · USDT · USDC · ARS · VES · COP` and `Cash · Bank Transfer · Binance Pay · Insurance · Corporate Agreement`.
3. **Clinical Isolation by Design** (`1200×628` landscape):
   - Side-by-side swimlanes for **Odontologists**, **Psychologists**, **Finance Admins**, and **Patients**.

---

## 6. Social Media & Campaign Matrix (Instagram, LinkedIn, WhatsApp)

### Channel Dimensions

| Channel | Format | Exact Dimensions | Best Use |
| :--- | :--- | :--- | :--- |
| **Instagram Feed / Carousel** | Portrait (4:5) / Square (1:1) | `1080×1350px` / `1080×1080px` | 5–7 slide feature carousels (Odontogram, Inventory, Consents, Portal) |
| **Instagram Reels / Stories** | Vertical (9:16) | `1080×1920px` (safe zone top `250px` / bottom `320px`) | 15–30s UI screen recordings, workflow tips |
| **LinkedIn Post / PDF Carousel** | Square / Portrait PDF | `1200×1200px` / `1080×1350px` | B2B governance, RLS security, multi-currency ROI |
| **LinkedIn Company Banner** | Wide Header | `1128×191px` | Obsidian + 40px grid + `vitalis-logo-horizontal-dark.svg` |
| **WhatsApp Business Status** | Vertical (9:16) | `1080×1920px` | Quick value cards with direct demo CTA |
| **WhatsApp / LinkedIn Link Preview** | Landscape (1.91:1) | `1200×630px` (auto-served by `/opengraph-image`) | Live URL sharing preview |

### Bilingual Campaign Pillars & Copy Hooks

#### 1. Dental & Orthodontic Clinics *(Control de Insumos y Rentabilidad)*
- **ES:** *¿Sabes exactamente cuánto te cuesta cada sesión odontológica en insumos, materiales y uso de escáner 3D? Con **Vitalis Platform**, cada procedimiento en el odontograma descuenta stock automáticamente, ajusta precios sugeridos según inventario y proveedor, y refleja convenios, descuentos familiares o vouchers directamente en la factura final.*
- **EN:** *Know the real material and 3D scanner cost behind every orthodontic or dental visit. **Vitalis Platform** syncs your odontogram directly with clinic inventory—auto-deducting consumables, recalculating suggested pricing on low stock, and carrying referral discounts, vouchers, or pro-bono waivers straight onto the final invoice.*

#### 2. Psychologists & Multidisciplinary Teams *(Privacidad y Aislamiento)*
- **ES:** *La historia clínica psicológica merece privacidad absoluta. En **Vitalis Platform**, cada especialidad trabaja en su propio entorno aislado: notas cifradas con AES-256, informes firmados trazables, insumos exclusivos de tu disciplina y control de acceso por rol a nivel de base de datos (RLS).*
- **EN:** *Mental health records demand privacy by design. **Vitalis Platform** isolates each discipline with AES-256 encrypted clinical notes, traceable signed reports, specialty-scoped tools, and database-level Row-Level Security.*

#### 3. Patient Self-Service Portal *(Portal del Paciente y Consentimientos SHA-256)*
- **ES:** *Transparencia total desde el primer turno. Desde su portal en **Vitalis Platform**, cada paciente confirma turnos, aprueba presupuestos detallados, firma consentimientos informados sellados con **SHA-256** y descarga sus facturas—sin fricción ni papeles perdidos.*
- **EN:** *Give patients clarity from their very first visit. With the **Vitalis Patient Portal**, patients confirm appointments, approve itemized treatment budgets, sign **SHA-256 sealed** informed consents, and access invoices anytime.*

#### 4. LATAM Multi-Currency & B2B Partner Billing *(Cobros Multimoneda)*
- **ES:** *Diseñado para la realidad financiera de LATAM: cobra y concilia en **USD, USDT, USDC, ARS, VES o COP**, gestiona convenios corporativos y seguros con coseguro automático, y emite facturas trazables (incluyendo atención pro-bono sin cobro).*

#### 5. WhatsApp Outreach Template (ES)
> Hola 👋 Te presento **Vitalis Platform**, nuestra plataforma de gestión clínica y gobernanza para consultorios y equipos multidisciplinarios (Odontología, Ortodoncia, Psicología y Medicina).
> ✅ Odontograma interactivo y control automático de stock/insumos y escáner 3D
> ✅ Consentimientos informados digitales firmados con sello SHA-256
> ✅ Presupuestos, descuentos (referidos/familia/vouchers/donaciones) y cobros en 6 monedas (USD, USDT, USDC, ARS, VES, COP)
> ✅ Portal de autogestión para pacientes con seguridad RLS y cifrado AES-256
> ¿Te gustaría coordinar una demo de 15 minutos esta semana?

### Hashtag Packs
- **ES:** `#VitalisPlatform #SaludDigital #GestionClinica #OdontologiaDigital #Ortodoncia #PsicologiaClinica #HealthTechLATAM #HistoriaClinicaDigital #ConsultorioInteligente #PrivacidadClinica`
- **EN:** `#VitalisPlatform #DigitalHealth #ClinicalGovernance #HealthTech #DentalSoftware #PracticeManagement #PatientPortal #Telehealth #MedicalBilling #PrivacyByDesign`

---

## 7. AI Visual Generation Prompts

- **Hero / LinkedIn Banner:** *Minimalist Swiss medical-tech editorial composition on deep obsidian (`#09090B`) with an ultra-subtle `40px` architectural hairline grid, soft clinical teal (`#0D9488`) luminous pulse waveform flowing across the center-right, crisp glassmorphic floating UI data pills with tabular metrics, studio precision, high contrast, no clutter.*
- **Instagram Carousel Cover:** *Clean modern healthcare SaaS editorial layout on pure white (`#FFFFFF`) background with subtle light-gray geometric grid, bold crisp typography hierarchy, `3px` clinical teal (`#0D9488`) top accent bar, minimalist duotone vector icon inside a soft rounded-square tile, spacious margins.*
- **App Icon / Mark:** *Flat modern minimalist app icon, rounded square container with smooth clinical teal gradient (`#14B8A6` to `#0F766E`), single bold crisp white geometric ECG/vital-pulse waveform centered inside, optical balance, clean vector geometry, zero drop shadows, legible at `16×16px`.*
