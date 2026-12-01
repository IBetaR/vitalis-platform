# Vitalis Dental & Orthodontics Suite — Master Technical & Clinical Reference

> **Purpose:** Authoritative clinical, normative, and engineering specification derived from **Vitalis Platform Android** (the most complete dental implementation) to upgrade and align the **Vitalis TypeScript / Next.js 16 / React 19 / Supabase PostgreSQL 17** web application to full international clinical parity.
>
> **Target Stack (Web):** Next.js 16 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS v4 + shadcn/ui · Zod v4 · `next-intl` (`en` / `es`) · Supabase PostgreSQL 17 (RLS + AES-256-GCM + Triggers) · Vitest 5.

---

## Table of Contents

1. [Executive Parity Matrix (Android vs. Web)](#1-executive-parity-matrix-android-vs-web)
2. [Normatives, Clinical Standards & Glossary of Acronyms (Siglas)](#2-normatives-clinical-standards--glossary-of-acronyms-siglas)
3. [ISO 3950 Odontogram Specification](#3-iso-3950-odontogram-specification)
4. [WHO ICD-10-DA Dental Diagnosis Catalog](#4-who-icd-10-da-dental-diagnosis-catalog)
5. [Comprehensive Orthodontics Workup Specification](#5-comprehensive-orthodontics-workup-specification)
6. [6-Point Periodontogram & 2017 AAP/EFP Classification](#6-6-point-periodontogram--2017-aapefp-classification)
7. [ADA CDT & Regional Tariffs, Treatment Quotes & Scheduling Alignment](#7-ada-cdt--regional-tariffs-treatment-quotes--scheduling-alignment)
8. [Two-Party Informed Consents & SHA-256 Cryptographic Sealing](#8-two-party-informed-consents--sha-256-cryptographic-sealing)
9. [HL7 FHIR R4 Interoperability Bundle Export](#9-hl7-fhir-r4-interoperability-bundle-export)
10. [TypeScript / Next.js / Zod / SQL Implementation Blueprint](#10-typescript--nextjs--zod--sql-implementation-blueprint)
11. [Bilingual Dictionary (`next-intl` `en.json` / `es.json`)](#11-bilingual-dictionary-next-intl-enjson--esjson)
12. [Clinical UX, Accessibility, Security & Testing Best Practices](#12-clinical-ux-accessibility-security--testing-best-practices)

---

## 1. Executive Parity Matrix (Android vs. Web)

| Capability | Android Reference (`vitalis-platform-android`) | Current Web Baseline | Upgrade Action for Next.js Web |
| :--- | :--- | :--- | :--- |
| **ISO 3950 Teeth (`11–48`, `51–85`) & Dentitions (`PERMANENT`, `DECIDUOUS`, `MIXED`)** | Full support + `MIXED` dual-row sizing | Implemented | Keep in sync |
| **ISO 3950 Areas/Sextants (`00–08`) & Supernumerary (`99`)** | Full support (`FdiQuadrants.isoAreaCodes`, `formatFdiCode`) | Missing (`tooth_fdi` constrained to `11–85`) | Widen SQL `CHECK` constraint + add Area/Sextant chip bar |
| **Dual Surface Notation (`ISO/FDI` vs `ADA/US`)** | Live toggle (`V→F/B`, `P→L`) while storing canonical ISO tokens | ISO-only | Add `SurfaceNotationStandard` user preference & formatter |
| **15-Symbol Clinical Palette + Whole-Tooth Overlays + Status Strokes** | 15 symbols, exact hex fills/strokes, `RES` status override, dashed `IN_PROGRESS` | Subset of symbols | Sync full 15-symbol catalog & SVG overlays in `lib/dental/odontogram-palette.ts` |
| **WHO ICD-10-DA Catalog (12 Dental Codes)** | Auto-mapped from odontogram conditions & clinical records | Free-text / partial | Add structured `ICD10_DENTAL_CODES` picker + `icd10_code` column |
| **Deterministic Odontogram Session Comparator** | `ADDED`, `REMOVED`, `STATUS_CHANGED` sorted by FDI | Implemented | Verify identical composite key `toothFdi:surface:conditionId` |
| **Orthodontics Workup (Angle + 6 Analyses + Ricketts + McNamara + VERT + VTO)** | Full interactive workup with live VERT biotype, McNamara diff, total discrepancy, Ricketts norm alerts | 6 normalized tables exist | Add Angle molar/canine selectors, live VERT badge, Ricketts ±SD alert pills |
| **6-Point Periodontogram + 2017 AAP/EFP Staging/Grading** | Full 6-site probing (`MB/B/DB`, `ML/L/DL`), Recession→CAL, BoP%, O'Leary Plaque%, Miller `M0–M3`, Glickman `F0–F4`, live Stage I–IV & Grade A–C | **Missing** | **Add new SQL tables (`periodontal_charts`, `periodontal_tooth_records`), Server Actions & UI tab** |
| **ADA CDT + 5-Country Regional Tariffs (`US/VE/AR/CO/BR`) & B2B Quotes** | 12 CDT/Local tariffs, B2B coverage vs patient copay, lifecycle transitions | Implemented | Ensure unified `TariffCountry` (`US/VE/AR/CO/BR`), CDT/local dual codes & `service_type` alignment |
| **Two-Party Informed Consent (`PATIENT` / `LEGAL_GUARDIAN`) + SHA-256** | `VITALIS-CONSENT-V3` canonical SHA-256, chairside kiosk, guardian capacity, decline & immutable revoke | Implemented | Verify canonical hash version parity across web & Android |
| **HL7 FHIR R4 Bundle Export (`JSON`)** | Exports `Patient`, `Condition`, `Observation` (Odontogram, Perio, Ortho), `Consent` | **Missing** | **Add `/api/patients/[id]/fhir-bundle` Route Handler with RBAC + Audit** |

---

## 2. Normatives, Clinical Standards & Glossary of Acronyms (Siglas)

### 2.1 International Clinical, Interoperability & Regulatory Standards

| Standard / Normative | Issuing Body | Scope in Vitalis Dental Suite |
| :--- | :--- | :--- |
| **ISO 3950:2016** | International Organization for Standardization / FDI World Dental Federation | Two-digit notation for teeth (`11–48`, `51–85`), oral cavity (`00`), arches (`01–02`), sextants (`03–08`), and supernumerary teeth (`99`). |
| **ADA Universal / Surface Notation** | American Dental Association | Optional chairside surface display mapping (`F` Facial for anteriors, `B` Buccal for posteriors, `L` Lingual for palatal/lingual). Storage remains canonical ISO/FDI. |
| **WHO ICD-10-DA** | World Health Organization | *Application of the International Classification of Diseases to Dentistry and Stomatology* (`K00–K14`, `S02.5`) used in odontogram entries, clinical records, and FHIR `Condition` resources. |
| **ADA CDT** | American Dental Association | *Current Dental Terminology* (`D0100–D9999`) universal procedure coding paired with country-specific tariff codes. |
| **2017 AAP / EFP World Workshop** | American Academy of Periodontology & European Federation of Periodontology | Global consensus classification for Periodontal Health, Gingivitis (`BoP ≥ 10%`), and Periodontitis Staging (`Stages I–IV`) & Grading (`Grades A–C`). |
| **Angle Classification (1899)** | Edward H. Angle | Molar and canine anteroposterior occlusion taxonomy (`Class I`, `Class II Div 1`, `Class II Div 2`, `Class III`). |
| **Ricketts Cephalometric Analysis** | Robert M. Ricketts | Lateral cephalometric norms, standard deviations (±SD), and **VERT** facial growth biotype index (`Dolichofacial`, `Mesofacial`, `Brachyfacial`) + **VTO**. |
| **McNamara Analysis (1984)** | James A. McNamara Jr. | Maxillomandibular skeletal proportion analysis (`Co–A`, `Co–Gn`, `ANS–Me`, `Vertical A`, `Vertical Po`). |
| **HL7 FHIR R4** | Health Level Seven International | Interoperable JSON `Bundle` (`type: "collection"`) standardizing `Patient`, `Condition`, `Observation`, and `Consent` data exchange. |
| **FIPS 180-4 (SHA-256)** | NIST | Cryptographic non-repudiation sealing of two-party informed consents (`VITALIS-CONSENT-V3`) and clinical reports. |
| **ISO/IEC 27001 & HIPAA** | ISO / US HHS | Immutable `security_audit_logs`, AES-256-GCM encryption at rest for PHI, least-privilege RBAC & PostgreSQL RLS. |
| **E-Signature Statutes** | Multi-Jurisdiction | Legal validity for native two-party informed consent: **US** (ESIGN Act / UETA), **EU** (eIDAS), **AR** (Ley 25.506), **CO** (Ley 527), **BR** (Lei 14.063), **VE** (Decreto-Ley 1.204). |

### 2.2 Regional Dental Authorities & Tariff Coding Systems

| Country Code | Country | Regulatory / Coding Body | Tariff System | Default Currency |
| :--- | :--- | :--- | :--- | :--- |
| `US` | United States | **ADA** — American Dental Association | **CDT** (Current Dental Terminology) | `USD` (`$`) |
| `VE` | Venezuela | **COV** — Colegio de Odontólogos de Venezuela | **COV** Regional Reference Tariff | `USD` (`$`) *(also settles `VES` / `USDT`)* |
| `AR` | Argentina | **CORA** — Confederación Odontológica de la República Argentina | **CORA** Nomenclador Nacional | `ARS` (`AR$`) |
| `CO` | Colombia | **FOC / MinSalud** — Federación Odontológica Colombiana | **CUPS** (Clasificación Única de Procedimientos en Salud) | `COP` (`CO$`) |
| `BR` | Brazil | **CFO / ANS** — Conselho Federal de Odontologia | **TUSS** (Terminologia Unificada da Saúde Suplementar) | `USD` / `BRL` |

### 2.3 Master Glossary of Acronyms & Siglas (EN / ES)

| Acronym / Sigla | Full Name (EN) | Significado (ES) | Module & Clinical Usage |
| :--- | :--- | :--- | :--- |
| **FDI** | Fédération Dentaire Internationale | Federación Dental Internacional | Two-digit tooth numbering system standardized by ISO 3950 |
| **V / B / F** | Vestibular / Buccal / Facial | Vestibular / Bucal / Facial | Outer tooth surface facing lips (F) or cheeks (B) |
| **L / P** | Lingual / Palatal | Lingual / Palatino | Inner surface facing tongue (mandibular L) or palate (maxillary P) |
| **M / D** | Mesial / Distal | Mesial / Distal | Proximal surface toward (M) or away from (D) dental midline |
| **O / I** | Occlusal / Incisal | Oclusal / Incisal | Chewing surface of posterior teeth (O) or cutting edge of anteriors (I) |
| **WHOLE** | Whole Tooth / Area | Pieza Completa / Área | Whole-tooth conditions (crown, endo, implant, missing, ortho, sextants) |
| **ICD-10-DA** | International Classification of Diseases — Dentistry & Stomatology | CIE-10-AO — Clasificación Internacional de Enfermedades Odontológicas | Standardized clinical diagnosis coding (`K01–K08`, `S02.5`) |
| **CDT** | Current Dental Terminology | Terminología Dental Actual (ADA) | Universal dental procedure billing codes (`D0120–D8090`) |
| **CBCT** | Cone Beam Computed Tomography | Tomografía Computarizada de Haz Cónico | 3D dental/orthodontic radiographic imaging (`D0340`) |
| **VTO** | Visual Treatment Objective | Objetivo Visual de Tratamiento | Projected orthodontic skeletal & dentoalveolar target |
| **APO / A-Po** | Point A – Pogonion Plane | Plano Punto A – Pogonion | Ricketts reference line for lower incisor position & arch space |
| **VERT** | Vertical Growth Index (Ricketts) | Índice de Crecimiento Vertical | Composite biotype index (`≥ +0.5` Brachy, `≤ -0.5` Dolicho, else Meso) |
| **IPR** | Interproximal Reduction | Reducción Interproximal (Stripping) | Enamel slenderizing to resolve negative arch discrepancy |
| **Co–A / Co–Gn** | Condylion–Point A / Condylion–Gnathion | Condilion–Punto A / Condilion–Gnation | McNamara effective maxillary & mandibular skeletal lengths (mm) |
| **ANS–Me** | Anterior Nasal Spine – Menton | Espina Nasal Anterior – Mentón | McNamara lower anterior facial height (mm) |
| **E-Plane** | Ricketts Esthetic Plane | Plano Estético de Ricketts | Line from nasal tip to soft-tissue pogonion evaluating lip prominence |
| **PD** | Probing Depth | Profundidad de Sondaje | Millimeter distance from gingival margin to sulcus/pocket base (1–12 mm) |
| **GM / Rec** | Gingival Margin / Recession | Margen Gingival / Recesión | Apical migration of gingival margin from CEJ (0–10 mm) |
| **CAL** | Clinical Attachment Level | Nivel de Inserción Clínica (NIC) | `CAL = PD + Recession` (primary severity metric for AAP/EFP staging) |
| **MB / B / DB** | Mesiobuccal / Buccal / Distobuccal | Mesiovestibular / Vestibular / Distovestibular | 3 buccal periodontal probing sites per tooth |
| **ML / L / DL** | Mesiolingual / Lingual / Distolingual | Mesiolingual / Lingual / Distolingual | 3 lingual/palatal periodontal probing sites per tooth |
| **BoP** | Bleeding on Probing | Sangrado al Sondaje | Percentage of teeth/sites bleeding after probing (≥10% defines gingivitis) |
| **O'Leary PI** | O'Leary Plaque Index | Índice de Placa de O'Leary | Percentage of evaluated units presenting bacterial plaque |
| **M0–M3** | Miller Mobility Index | Índice de Movilidad de Miller | Horizontal/vertical tooth mobility grading (`0` physiological to `3` vertical depressibility) |
| **F0–F4** | Glickman Furcation Index | Índice de Lesión de Furca de Glickman | Multi-rooted interradicular bone loss (`0` none to `4` through-and-through with recession) |
| **AAP / EFP** | American Academy of Periodontology / European Federation of Periodontology | Academia Americana / Federación Europea de Periodoncia | Joint authors of the 2017 World Workshop Periodontal Classification |
| **FHIR R4** | Fast Healthcare Interoperability Resources (Release 4) | Recursos Rápidos de Interoperabilidad en Salud | HL7 JSON health data exchange standard |
| **PHI** | Protected Health Information | Información de Salud Protegida | Clinical narratives & identifiers encrypted via AES-256-GCM |
| **RLS** | Row-Level Security | Seguridad a Nivel de Fila | PostgreSQL database-enforced tenant/role isolation |

---

## 3. ISO 3950 Odontogram Specification

### 3.1 Tooth, Quadrant, Area & Supernumerary Numbering

| Group | Quadrant / Range | Ordered FDI Sequence (Patient-Facing Chart View) |
| :--- | :--- | :--- |
| **Permanent Upper Right** | Q1 (`11–18`) | `[18, 17, 16, 15, 14, 13, 12, 11]` |
| **Permanent Upper Left** | Q2 (`21–28`) | `[21, 22, 23, 24, 25, 26, 27, 28]` |
| **Permanent Lower Right** | Q4 (`41–48`) | `[48, 47, 46, 45, 44, 43, 42, 41]` |
| **Permanent Lower Left** | Q3 (`31–38`) | `[31, 32, 33, 34, 35, 36, 37, 38]` |
| **Deciduous Upper Right** | Q5 (`51–55`) | `[55, 54, 53, 52, 51]` |
| **Deciduous Upper Left** | Q6 (`61–65`) | `[61, 62, 63, 64, 65]` |
| **Deciduous Lower Right** | Q8 (`81–85`) | `[85, 84, 83, 82, 81]` |
| **Deciduous Lower Left** | Q7 (`71–75`) | `[71, 72, 73, 74, 75]` |

**Dentition Modes (`DentitionType`):**
- `PERMANENT` — Renders Q1|Q2 (top) and Q4|Q3 (bottom). Default selected tooth: `16`.
- `DECIDUOUS` — Renders Q5|Q6 (top) and Q8|Q7 (bottom). Default selected tooth: `55`.
- `MIXED` — Renders 4 rows vertically: Q1|Q2 → Q5|Q6 (compact diagram size) → Divider → Q8|Q7 (compact) → Q4|Q3. Default selected tooth: `16`.

**ISO 3950 Area, Sextant & Supernumerary Codes (`00–08`, `99`):**
Always zero-pad codes `< 10` on display using `formatFdiCode(fdi)` (`0` → `"00"`). Any finding applied to `fdi < 11 || fdi === 99` automatically targets `surface = 'WHOLE'`.

| Stored `toothFdi` | Display Code | Label (EN) | Label (ES) |
| :--- | :--- | :--- | :--- |
| `0` | `00` | `00 Oral Cavity` | `00 Cavidad Oral` |
| `1` | `01` | `01 Maxillary Arch` | `01 Arcada Superior` |
| `2` | `02` | `02 Mandibular Arch` | `02 Arcada Inferior` |
| `3` | `03` | `03 Sextant 1 (18–14)` | `03 Sextante 1 (18–14)` |
| `4` | `04` | `04 Sextant 2 (13–23)` | `04 Sextante 2 (13–23)` |
| `5` | `05` | `05 Sextant 3 (24–28)` | `05 Sextante 3 (24–28)` |
| `6` | `06` | `06 Sextant 4 (38–34)` | `06 Sextante 4 (38–34)` |
| `7` | `07` | `07 Sextant 5 (33–43)` | `07 Sextante 5 (33–43)` |
| `8` | `08` | `08 Sextant 6 (44–48)` | `08 Sextante 6 (44–48)` |
| `99` | `99` | `99 Supernumerary` | `99 Supernumerario` |

### 3.2 Five-Zone Anatomical Surface Orientation Matrix

Each tooth renders as a 5-zone geometric trapezoid+center diagram (`inset = 0.27 * size`). Orientation mirrors anatomically by arch (Upper vs Lower), side (Patient Right vs Left), and tooth position (Anterior units `1–3` vs Posterior units `4–8`):

| Quadrants | Arch / Side | Top Zone | Bottom Zone | Left Zone | Right Zone | Center Zone (Units 1–3 / 4–8) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Q1, Q5** | Upper Right | `V` | `P` | `D` | `M` | `I` / `O` |
| **Q2, Q6** | Upper Left | `V` | `P` | `M` | `D` | `I` / `O` |
| **Q4, Q8** | Lower Right | `L` | `V` | `D` | `M` | `I` / `O` |
| **Q3, Q7** | Lower Left | `L` | `V` | `M` | `D` | `I` / `O` |
| **Areas (`00–08`, `99`)** | Fallback | `V` | `L` | `D` | `M` | `O` *(always saved as `WHOLE`)* |

### 3.3 ISO/FDI ↔ ADA/US Surface Notation Display Translation

Always persist canonical ISO tokens (`V`, `L`, `P`, `M`, `D`, `O`, `I`, `WHOLE`) in Supabase. Translate only in the presentation layer via `formatSurfaceCode(surface, fdi, standard)`:

| Canonical Token | `ISO_FDI` Display | `ADA_UNIVERSAL` Display | Condition |
| :--- | :--- | :--- | :--- |
| `V` | `V` | `F` (Facial) | `fdi in 11..85 && (fdi % 10) in 1..3` |
| `V` | `V` | `B` (Buccal) | Posterior teeth (`(fdi % 10) >= 4`) or areas |
| `P` | `P` | `L` (Lingual) | All maxillary teeth |
| `L`, `M`, `D`, `O`, `I`, `WHOLE` | Same | Same | Unchanged |

### 3.4 Complete 15-Symbol Clinical Condition Catalog & Color Palette

| Condition ID | Code | Label (EN) | Label (ES) | Palette Key | Fill Hex | Stroke Hex | Whole Tooth? | Default ICD-10-DA | Whole-Tooth SVG Overlay Geometry |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `cond-caries` | `CAR` | Active Caries | Caries Activa | `caries` | `#DC2626` | `#B91C1C` | `false` | `K02.1` | Surface trapezoid fill (`opacity: 0.78`) |
| `cond-resin-req` | `RES_REQ` | Resin Required | Resina Requerida | `resinRequired` | `#EA580C` | `#C2410C` | `false` | `K02.1` | Surface trapezoid fill |
| `cond-resin` | `RES` | Composite Resin | Resina Compuesta | `resin` | `#2563EB` | `#1D40AF` | `false` | `null` | Surface trapezoid fill *(uses `resinRequired` if status ≠ `COMPLETED`)* |
| `cond-endo` | `ENDO` | Endodontics | Endodoncia | `endodontics` | `#7E22CE` | `#581C87` | `true` | `K04.0` | Vertical center root canal line (`y: 10%→90%`) + center pulp dot (`r: 12%`) |
| `cond-crown` | `CRN` | Crown / Prosthesis | Corona / Prótesis | `crown` | `#EAB308` | `#A16207` | `true` | `null` | Solid circle (`r: 42%`, fill opacity `0.28`, stroke `9%`) |
| `cond-crown-req` | `CRN_REQ` | Crown Required | Corona Requerida | `crownRequired` | `#F59E0B` | `#B45309` | `true` | `S02.5` | Dashed circle (`r: 42%`, fill opacity `0.22`, dash `[6, 4]`) |
| `cond-bridge` | `BRIDGE` | Fixed Bridge / Pontic | Puente Fijo / Póntico | `bridge` | `#0284C7` | `#0369A1` | `true` | `K08.1` | Horizontal connector bar (`y: 20%`, full width) + pontic box (`x:15%..85%, y:20%..80%`) |
| `cond-ortho` | `ORTHO_BRK` | Ortho Bracket / Wire | Bracket / Ortodoncia | `orthoBracket` | `#4F46E5` | `#3730A3` | `true` | `K07.3` | Horizontal archwire (`y: 50%`) + central bracket square (`30%..70%`) + white inner slot (`38%..62%`) |
| `cond-impacted` | `IMPACTED` | Impacted / Unerupted | Retenido / Impactado | `impacted` | `#9333EA` | `#6B21A8` | `true` | `K01.1` | Dashed perimeter box (`8%..92%`) + downward eruption arrow (`y: 20%→78%`) |
| `cond-root-rem` | `ROOT_REM` | Retained Root / Fx | Resto Radicular / Fx | `rootRemnant` | `#BE123C` | `#881337` | `true` | `K08.3` | Equilateral triangle (`(50%,14%) → (84%,84%) → (16%,84%)`, fill opacity `0.35`) |
| `cond-diastema` | `DIASTEMA` | Diastema / Spacing | Diastema / Espaciado | `diastema` | `#0D9488` | `#115E59` | `true` | `K07.3` | Two vertical parallel bars (`x: 34%` and `x: 66%`, `y: 12%→88%`) |
| `cond-implant` | `IMP` | Dental Implant | Implante Dental | `implant` | `#0891B2` | `#0E7490` | `true` | `null` | Vertical screw fixture rect (`x:28%..72%, y:12%..88%`) + 3 horizontal thread lines |
| `cond-sealant` | `SEL` | Preventive Sealant | Sellante Preventivo | `sealant` | `#10B981` | `#059669` | `false` | `null` | Surface trapezoid fill |
| `cond-amalgam` | `AMAL` | Amalgam | Amalgama | `amalgam` | `#64748B` | `#475569` | `false` | `null` | Surface trapezoid fill |
| `cond-missing` | `EXT` | Missing / Extracted | Ausente / Extracción | `missing` | `#1E293B` | `#0F172A` | `true` | `K08.1` | Translucent tint rect (`opacity: 0.25`) + full diagonal `X` (`14%↔86%`, round cap) |

**Status & Selection Accent Strokes:**
- `SelectedStroke`: `#22C55E` (Selected tooth cell border & highlight tint `12%`)
- `CompletedStroke`: `#047857` (Solid stroke override for `DentalFindingStatus.COMPLETED`)
- `InProgressStroke`: `#475569` (Dashed `[6, 4]` stroke override for `DentalFindingStatus.IN_PROGRESS`)
- `DIAGNOSED`: Uses the condition's own `Stroke Hex` with solid stroke.

### 3.5 Interaction & Session Comparator Rules

1. **Effective Palette Rule (`resolveEffectivePaletteKey`):** If `condition.code === 'RES'` and `status !== 'COMPLETED'`, render using `'resinRequired'` (`#EA580C`) so planned/in-progress composites are visually distinct from finished restorations (`#2563EB`).
2. **Surface Click Toggle Rule:** Clicking a surface with the same `conditionId` **and** `status` as the existing entry removes the entry; otherwise it inserts or replaces the entry on `(toothFdi, targetSurface)` and sets `icd10Code = condition.defaultIcd10Code`.
3. **Whole-Tooth Coercion Rule:** If `condition.appliesToWholeTooth === true || toothFdi < 11 || toothFdi === 99`, coerce `targetSurface = 'WHOLE'`.
4. **Deterministic Session Comparator (`diffOdontogramSessions`):**
   - Composite key: `` `${entry.toothFdi}:${entry.surface}:${entry.conditionId}` ``
   - Missing in baseline, present in comparison → `ADDED` (`currentStatus`)
   - Present in baseline, missing in comparison → `REMOVED` (`previousStatus`)
   - Present in both with `prev.status !== curr.status` → `STATUS_CHANGED` (`previousStatus`, `currentStatus`)
   - Sort output ascending by `toothFdi`.

---

## 4. WHO ICD-10-DA Dental Diagnosis Catalog

All 12 core clinical codes embedded across Odontogram default bindings, Clinical Records (`metadata.icd10_code`), and HL7 FHIR R4 `Condition` resources (`system: "http://hl7.org/fhir/sid/icd-10"`):

| ICD-10-DA Code | Title (EN) | Título (ES) | Clinical Category | Default Odontogram Binding |
| :--- | :--- | :--- | :--- | :--- |
| `K02.1` | Caries of dentine | Caries de la dentina | Cariology | `CAR`, `RES_REQ` |
| `K02.0` | Caries limited to enamel | Caries limitada al esmalte | Cariology | — |
| `K04.0` | Pulpitis | Pulpitis | Endodontics | `ENDO` |
| `K04.7` | Periapical abscess without sinus | Absceso periapical sin fístula | Endodontics | — |
| `K05.1` | Chronic gingivitis | Gingivitis crónica | Periodontics | *(Periodontogram Gingivitis)* |
| `K05.3` | Chronic periodontitis | Periodontitis crónica | Periodontics | *(Periodontogram Stage I–IV)* |
| `K07.2` | Anomalies of dental arch relationship (Malocclusion) | Anomalías de la relación entre arcos (Maloclusión) | Orthodontics | *(Angle Class II/III)* |
| `K07.3` | Anomalies of tooth position (Crowding / Diastema) | Anomalías de posición dental (Apiñamiento / Diastema) | Orthodontics | `ORTHO_BRK`, `DIASTEMA` |
| `K01.1` | Impacted teeth | Dientes impactados / retenidos | Surgery | `IMPACTED` |
| `K08.1` | Loss of teeth due to extraction or periodontal disease | Pérdida de dientes por extracción o enfermedad periodontal | Prosthodontics | `EXT`, `BRIDGE` |
| `K08.3` | Retained dental root | Raíz dental retenida | Surgery | `ROOT_REM` |
| `S02.5` | Fracture of tooth | Fractura dental | Trauma | `CRN_REQ` |

---

## 5. Comprehensive Orthodontics Workup Specification

Aligned 1:1 with Vitalis's 6 normalized PostgreSQL orthodontics tables plus occlusion/Angle summary fields.

### 5.1 Angle Classification & Occlusion

- **Enums (`AngleClass`):** `CLASS_I` (`"Class I"`), `CLASS_II_DIV_1` (`"Class II Div 1"`), `CLASS_II_DIV_2` (`"Class II Div 2"`), `CLASS_III` (`"Class III"`).
- **Fields:**
  - `molarClassRight`, `molarClassLeft`, `canineClassRight`, `canineClassLeft` (`AngleClass`, default `CLASS_I`)
  - `overjetMm` (horizontal overjet, mm, step `0.5`, default `2.5`)
  - `overbiteMm` (vertical overbite, mm, step `0.5`, default `2.0`)
  - `midlineDeviation` (string, e.g., `"Centered (0 mm)"` or `"1.5 mm Right (Mandibular)"`)
  - `crossbitePresent` (boolean, default `false`)

### 5.2 Facial & Myofunctional Analyses (`dental_facial_analyses`, `dental_functional_analyses`)

- **Facial Analysis:**
  - `facialPattern`: `"Mesofacial" | "Brachyfacial" | "Dolichofacial"`
  - `facialProfile`: `"Straight" | "Convex" | "Concave"`
  - `facialAsymmetry`: `"Symmetric" | "Asymmetric Left" | "Asymmetric Right"`
  - `lipsAtRest`: `"Competent" | "Incompetent"`
  - `lipChinGroove`: `"Normal" | "Deep" | "Flat"`
- **Functional / Myofunctional Analysis:**
  - `respiration`: `"Nasal" | "Oral" | "Mixed"`
  - `swallowing`: `"Mature" | "Atypical" | "Tongue Thrust"`
  - `lingualActivity`: `"Normal" | "Interposition" | "Low Posture"`
  - `oralHabits`: Free text (e.g., `"None"`, `"Bruxism"`, `"Thumb sucking"`, `"Onychophagia"`).

### 5.3 Ricketts Cephalometry (11 Core International Metrics)

Each metric evaluates `deviation = actualValue - normValue` and `isWithinNorm = Math.abs(deviation) <= tolerance` (rendered green if within norm, amber warning badge if outside norm; executive banner displays `outOfNormCount / total`).

| Key | Label (EN) | Etiqueta (ES) | Unit | Clinical Norm | Tolerance (±SD) |
| :--- | :--- | :--- | :--- | :---: | :---: |
| `facial_axis` | Facial Axis | Eje Facial | `°` | `90.0` | `±3.0` |
| `facial_depth` | Facial Depth | Profundidad Facial | `°` | `87.0` | `±3.0` |
| `mandibular_plane` | Mandibular Plane | Plano Mandibular | `°` | `26.0` | `±4.0` |
| `lower_face_height` | Lower Face Height | Altura Facial Inferior | `°` | `47.0` | `±4.0` |
| `mandibular_arc` | Mandibular Arc | Arco Mandibular | `°` | `26.0` | `±4.0` |
| `facial_convexity` | Facial Convexity (Point A) | Convexidad Facial (Punto A) | `mm` | `2.0` | `±2.0` |
| `maxillary_depth` | Maxillary Depth | Profundidad Maxilar | `°` | `90.0` | `±3.0` |
| `incisor_apo` | Lower Incisor to A-Po | Incisivo Inferior a A-Po | `mm` | `1.0` | `±2.0` |
| `incisor_incl` | Lower Incisor Inclination | Inclinación Incisivo Inf. | `°` | `22.0` | `±4.0` |
| `interincisal` | Interincisal Angle | Ángulo Interincisivo | `°` | `130.0` | `±6.0` |
| `lower_lip_e` | Lower Lip to E-Plane | Labio Inferior a Plano E | `mm` | `-2.0` | `±2.0` |

> **Web Schema Compatibility Note:** Existing `dental_ricketts_cephalograms` stores up to 13 measurements; keep the 11 core keys above 1:1 and allow optional 12th/13th fields (e.g., `upper_molar_ptv`, `cranial_deflection`) as nullable columns so Android and Web stay lossless.

### 5.4 McNamara Skeletal Analysis (`dental_mcnamara_analyses`)

| Field | Anatomical Landmark | Default | Step | Derived Metric |
| :--- | :--- | :---: | :---: | :--- |
| `maxillaryLengthCoA` | Condylion to Point A (`Co–A`) | `91.0 mm` | `1.0` | — |
| `mandibularLengthCoGn` | Condylion to Gnathion (`Co–Gn`) | `118.0 mm` | `1.0` | — |
| `lowerFaceHeightAnsMe` | Anterior Nasal Spine to Menton (`ANS–Me`) | `65.0 mm` | `1.0` | — |
| `verticalA` | Point A to Nasion Perpendicular | `1.0 mm` | `0.5` | — |
| `verticalPo` | Pogonion to Nasion Perpendicular | `-2.0 mm` | `0.5` | — |
| **`maxillomandibularDiffMm`** | **Computed:** `Co–Gn − Co–A` | `27.0 mm` | — | Evaluates skeletal Class II/III balance |

### 5.5 VERT Biotype, Space Discrepancy & VTO (`dental_facial_types`, `dental_vto_plannings`)

- **VERT Biotype Classification (`computeVertBiotype(vertIndicator)`):**
  - `vertIndicator >= 0.5` → `"Brachyfacial"` (Horizontal / deep-bite tendency)
  - `vertIndicator <= -0.5` → `"Dolichofacial"` (Vertical / open-bite tendency)
  - `-0.5 < vertIndicator < 0.5` → `"Mesofacial"` (Balanced growth)
- **Total Arch Discrepancy Formula (matches PostgreSQL stored generated `total_discrepancy`):**
  ```text
  totalDiscrepancyMm = dentalDiscrepancyMm + nanceLeewaySpaceMm + cephalometricDiscrepancyMm
  ```
- **VTO Goals (`dental_vto_plannings`):**
  - `vtoFacialAxisGoal` (e.g., `"90° (Maintain vertical control)"`)
  - `vtoIncisorApoGoal` (e.g., `"+1.5 mm (Controlled retrusion)"`)
  - `vtoLowerLipEPlaneGoal` (e.g., `"-2.0 mm (Balanced soft tissue)"`)
  - `treatmentPlanSummary` (Encrypted clinical narrative in PostgreSQL)

---

## 6. 6-Point Periodontogram & 2017 AAP/EFP Classification

> **New Web Module:** This entire module is production-ready in Android and should be added as a dedicated tab (`Periodontogram`) in the Next.js Dental Workspace.

### 6.1 Per-Tooth 6-Site Charting Model (`PeriodontalToothRecord`)

Evaluated across permanent dentition (`18–11`, `21–28`, `48–41`, `31–38`):

| Field | Type / Range | Clinical Definition |
| :--- | :--- | :--- |
| `toothFdi` | `number` (`11–48`) | ISO 3950 permanent tooth designator |
| `pdBuccal` | `[number, number, number]` (`1–12 mm`) | 3 Buccal/Vestibular Probing Depths: `[MB, B, DB]` |
| `pdLingual` | `[number, number, number]` (`1–12 mm`) | 3 Lingual/Palatal Probing Depths: `[ML, L/P, DL]` |
| `recessionMm` | `number` (`0–10 mm`) | Gingival Margin apical recession from CEJ |
| `bleedingOnProbing` | `boolean` | Positive Bleeding on Probing (`BoP+`) |
| `plaquePresent` | `boolean` | Positive bacterial plaque (`O'Leary+`) |
| `mobilityGrade` | `0 \| 1 \| 2 \| 3` | **Miller Mobility Index** (`M0`: physiological, `M1`: <1mm horiz, `M2`: ≥1mm horiz, `M3`: horiz + vertical) |
| `furcationGrade` | `0 \| 1 \| 2 \| 3 \| 4` | **Glickman Furcation Index** (`F0`: none, `F1`: incipient, `F2`: cul-de-sac, `F3`: through-and-through covered, `F4`: through-and-through visible) |

**Derived Per-Tooth Metrics:**
- `maxPd = max(pdBuccal[0], pdBuccal[1], pdBuccal[2], pdLingual[0], pdLingual[1], pdLingual[2])`
- `maxCal = maxPd + recessionMm`

### 6.2 Color Thresholds for Probing Depth (PD)

| Probing Depth | Semantic Level | Clinical Interpretation |
| :--- | :--- | :--- |
| `1–3 mm` | **Success** (Green) | Physiological sulcus / Healthy |
| `4–5 mm` | **Warning** (Amber) | Moderate periodontal pocket (requires SRP / monitoring) |
| `6–12 mm` | **Error** (Red) | Deep pathological pocket (Stages III–IV risk) |

### 6.3 Deterministic 2017 AAP/EFP Staging & Grading Decision Tree

Given `records: PeriodontalToothRecord[]`:

1. **Aggregate Indices:**
   - If `records.length === 0`: return `Periodontal Health`, Grade `"—"`, all numeric KPIs `0`.
   - `maxPdMm = max(r.maxPd)`
   - `maxCalMm = max(r.maxCal)`
   - `bopPercentage = Math.trunc((count(r.bleedingOnProbing) * 100) / records.length)`
   - `plaquePercentage = Math.trunc((count(r.plaquePresent) * 100) / records.length)` *(O'Leary Index)*
   - `sitesAtOrAbove4Mm = sum over all teeth of count(site in 6 sites where site >= 4)`
   - `severeMobilityOrFurcation = records.some(r => r.mobilityGrade >= 2 || r.furcationGrade >= 2)`

2. **Staging Rules (Evaluated Top-to-Bottom — First Match Wins):**
   | Priority | Condition | Stage (EN) | Estadio (ES) |
   | :---: | :--- | :--- | :--- |
   | 1 | `maxPdMm <= 3 && maxCalMm <= 3 && bopPercentage < 10` | `Periodontal Health` | `Salud Periodontal` |
   | 2 | `maxPdMm <= 3 && maxCalMm <= 3 && bopPercentage >= 10` | `Gingivitis (BoP ≥ 10%)` | `Gingivitis (BoP ≥ 10%)` |
   | 3 | `maxCalMm >= 5 && (severeMobilityOrFurcation || maxPdMm >= 7)` | `Stage IV Periodontitis` | `Periodontitis Estadio IV` |
   | 4 | `maxCalMm >= 5 || maxPdMm >= 6` | `Stage III Periodontitis` | `Periodontitis Estadio III` |
   | 5 | `(maxCalMm >= 3 && maxCalMm <= 4) || maxPdMm === 5` | `Stage II Periodontitis` | `Periodontitis Estadio II` |
   | 6 | *(Fallback)* | `Stage I Periodontitis` | `Periodontitis Estadio I` |

3. **Grading Rules (Progression Rate):**
   | Priority | Condition | Grade Label |
   | :---: | :--- | :--- |
   | 1 | `maxPdMm <= 3 && maxCalMm <= 3` | `—` |
   | 2 | `maxCalMm >= 6 || bopPercentage >= 40` | `Grade C (Rapid)` |
   | 3 | `maxCalMm >= 4 || bopPercentage >= 20` | `Grade B (Moderate)` |
   | 4 | *(Fallback)* | `Grade A (Slow)` |

---

## 7. ADA CDT & Regional Tariffs, Treatment Quotes & Scheduling Alignment

### 7.1 Standardized 12-Item Baseline CDT / Regional Tariff Catalog

Aligned with PostgreSQL `dental_procedure_tariffs`:

| Tariff ID | ADA CDT | Local Code | Country | Procedure Name (EN) | Procedimiento (ES) | Category | Base Price (`USD`) |
| :--- | :--- | :--- | :---: | :--- | :--- | :--- | :---: |
| `t-d0120` | `D0120` | `EX-01` | `US` | Periodic Oral Evaluation | Evaluación Oral Periódica | Diagnostics | `65.00` |
| `t-d0340` | `D0340` | `RX-3D` | `US` | 3D CBCT / Digital Cephalogram & VTO | Cefalometría Digital 3D y VTO | Diagnostics | `95.00` |
| `t-d1110` | `D1110` | `PR-01` | `US` | Adult Prophylaxis & Scaling | Profilaxis y Tartrectomía | Preventive | `85.00` |
| `t-d1351` | `D1351` | `PR-05` | `VE` | Preventive Pit & Fissure Sealant | Sellante Preventivo de Fosas | Preventive | `40.00` |
| `t-d2392` | `D2392` | `RE-02` | `VE` | Posterior Composite Resin (2 surfaces) | Resina Compuesta Posterior (2 caras) | Restorative | `120.00` |
| `t-d2740` | `D2740` | `PT-14` | `US` | Porcelain / Zirconia Crown | Corona de Zirconia / Porcelana | Prosthodontics | `420.00` |
| `t-d3330` | `D3330` | `EN-03` | `VE` | Molar Endodontic Therapy | Endodoncia de Molar | Endodontics | `340.00` |
| `t-d4341` | `D4341` | `PE-04` | `CO` | Periodontal Scaling & Root Planing (Quadrant) | Raspado y Alisado Radicular (Cuadrante) | Periodontics | `160.00` |
| `t-d6010` | `D6010` | `IM-01` | `BR` | Endosteal Dental Implant Placement | Colocación de Implante Dental | Implantology | `890.00` |
| `t-d7210` | `D7210` | `CX-02` | `AR` | Surgical Tooth Extraction | Extracción Dental Quirúrgica | Surgery | `150.00` |
| `t-d8080` | `D8080` | `OR-01` | `US` | Comprehensive Adolescent Orthodontics | Ortodoncia Integral Adolescente | Orthodontics | `1450.00` |
| `t-d8090` | `D8090` | `OR-02` | `US` | Clear Aligner Orthodontic Therapy | Ortodoncia con Alineadores Transparentes | Orthodontics | `1150.00` |

### 7.2 Multi-Currency, B2B Coverage & Quote Lifecycle

- **Supported Currencies (`CurrencyCode`):** `USD` (`$`), `USDT` (`₮`), `VES` (`Bs`), `ARS` (`AR$`), `COP` (`CO$`), `USDC` (`USDC `).
- **Financial Formulas (Server-Authoritative):**
  ```text
  grossAmount           = Σ (line.unitPrice * line.quantity)
  partnerCoverageAmount = Σ (line.unitPrice * line.quantity * (line.coveragePct / 100))
  patientCopayAmount    = max(0, grossAmount - partnerCoverageAmount)
  ```
- **Quote Lifecycle (`DentalQuoteStatus`):**
  `PROPOSED` → `APPROVED` → `PARTIALLY_SETTLED` *(optional per-item settlement)* → `COMPLETED`.

### 7.3 Scheduling `service_type` & Past-Slot Validation Alignment

- **PostgreSQL `service_type` Enum (Canonical Values):**
  `ADVISORY`, `MENTORSHIP`, `THERAPIES`, `RECRUITMENT_HR`, `APPOINTMENT`, `CLINICAL_REPORT`, **`DENTAL_PROCEDURE`**, **`ORTHODONTIC_TREATMENT`**.
  - Normalize legacy aliases (`ODONTOLOGY` / `DENTISTRY` → `DENTAL_PROCEDURE`; `ORTHODONTICS` → `ORTHODONTIC_TREATMENT`).
- **Clinical Linkage on `appointments`:** Include `dental_record_id` and `focus_teeth integer[]` (ISO 3950 FDI numbers).
- **Strict Future-Slot Guard:** Reject any new appointment where `scheduled_at <= now` (`PAST_DATETIME`) both in UI pickers (disabling past dates and suggesting the next 30-minute rounded slot) and on the server action / DB layer.

---

## 8. Two-Party Informed Consents & SHA-256 Cryptographic Sealing

### 8.1 Status Lifecycle & Immutability Guarantees

```mermaid
stateDiagram-v2
  [*] --> PENDING_PATIENT_SIGNATURE: Practitioner issues consent
  PENDING_PATIENT_SIGNATURE --> SIGNED: Patient or Legal Guardian signs & seals (SHA-256)
  PENDING_PATIENT_SIGNATURE --> DECLINED: Patient records informed refusal (decisionNote required)
  PENDING_PATIENT_SIGNATURE --> EXPIRED: Past expiresAt timestamp
  SIGNED --> REVOKED: Patient withdraws consent (original sha256Seal & signedAt PRESERVED)
```

### 8.2 Signer Legal Capacity (`ConsentSignerRole`) & Verification Methods

| Role Token | Label (EN) | Label (ES) | Required Validation Fields |
| :--- | :--- | :--- | :--- |
| `PATIENT` | Patient (Self) | Paciente (Titular) | `patientTypedName` (≥3 chars), `docConfirmation` (≥4 chars), `attested === true` |
| `LEGAL_GUARDIAN` | Legal Guardian / Parent | Representante Legal / Padre | `guardianName` (≥3 chars), `guardianDocument` (≥4 chars), `guardianRelationship` (non-blank), `docConfirmation` (≥4 chars), `attested === true` |

- **Verification Methods:** `CHAIRSIDE_KIOSK`, `PATIENT_PORTAL`, `LEGAL_GUARDIAN` *(Phase 2: `REMOTE_OTP_LINK`)*.
- **Mandatory Attestation Checkbox:** Must initialize **unchecked** (`false`).
  - **EN:** `"I attest that I read and understood the procedure, risks, alternatives, and freely grant informed consent."`
  - **ES:** `"Declaro haber leído y comprendido el procedimiento, riesgos, alternativas y otorgo consentimiento voluntario."`

### 8.3 Canonical SHA-256 Sealing Algorithm (`VITALIS-CONSENT-V3`)

Both Android and Next.js **must** produce the exact same 64-char lowercase hexadecimal SHA-256 digest from this pipe-delimited UTF-8 canonical string:

```text
VITALIS-CONSENT-V3|{consentId.trim()}|{signerRole}|{patientDocument.trim().toUpperCase()}|{effectiveSignerName.trim().toUpperCase()}|{(guardianDocument ?? "").trim().toUpperCase()}|{practitionerLicense.trim().toUpperCase()}|{procedureSummary.trim()}|{signedAtIso.trim()}
```

- Where `effectiveSignerName` = `guardianName.trim()` when `signerRole === "LEGAL_GUARDIAN"` (if provided), otherwise `patientTypedName.trim()`.
- On `REVOKED`: PostgreSQL trigger `trg_enforce_dental_consent_immutability` **must** forbid deleting the row, forbid modifying clinical terms, and preserve `signed_at` + `signature_hash` intact while appending `revocation_reason` and auditing `REVOKE_CONSENT`.

---

## 9. HL7 FHIR R4 Interoperability Bundle Export

Vitalis exports a self-contained HL7 FHIR R4 `Bundle` (`type: "collection"`, profile `http://hl7.org/fhir/StructureDefinition/Bundle`) aggregating 6 resource groups:

| # | FHIR `resourceType` | Source Domain | Coding System / Extension |
| :-: | :--- | :--- | :--- |
| 1 | `Patient` | `patients` | `identifier.system = "urn:vitalis:national-id"` |
| 2 | `Condition` | `clinical_records` (with `icd10Code`) | `coding.system = "http://hl7.org/fhir/sid/icd-10"` |
| 3 | `Observation` | Latest `odontogram_sessions` | `coding.system = "urn:iso:std:iso:3950"`, `code = "FDI-ODONTOGRAM"`, `component[]` per tooth/surface |
| 4 | `Observation` | `periodontal_tooth_records` | `code.text = "2017 AAP/EFP Periodontal Classification"`, `valueString` with Stage, Grade, MaxPD, MaxCAL, BoP% |
| 5 | `Observation` | `OrthodonticWorkup` | `code.text = "Orthodontic Cephalometric & VTO Workup"`, `valueString` with Angle R/L, Biotype, VERT, Total Discrepancy |
| 6 | `Consent` | `dental_informed_consents` | `status = "active"` when `SIGNED`, `verification[].extension[url="urn:vitalis:sha256-seal"]` |

---

## 10. TypeScript / Next.js / Zod / SQL Implementation Blueprint

### 10.1 Recommended Next.js File Layout

```text
lib/
├── types/dental.ts                         # All canonical enums & interfaces below
├── dental/
│   ├── iso3950.ts                          # Quadrants, areas 00–08/99, surface orientation, ADA formatter, session diff
│   ├── odontogram-palette.ts               # 15 conditions, exact hex tokens, resolveEffectivePaletteKey()
│   ├── standards-catalog.ts                # 12 WHO ICD-10-DA codes, 12 CDT tariffs, 11 Ricketts defaults
│   ├── periodontogram.ts                   # 2017 AAP/EFP classifyPeriodontogram() & depth color tokens
│   ├── orthodontics.ts                     # VERT biotype, McNamara diff, total discrepancy, Ricketts deviation
│   ├── consent-seal.ts                     # Canonical VITALIS-CONSENT-V3 SHA-256 (Web Crypto / Node crypto)
│   └── fhir-r4-export.ts                   # buildFhirR4PatientBundle()
├── schemas/dental.ts                       # Zod v4 schemas for all dental Server Actions
└── supabase/migrations/
    └── 20261201_dental_suite_parity.sql    # ISO 3950 widening + Periodontogram tables + RLS + ICD-10 column
app/
├── actions/
│   ├── dental-odontogram.ts                # Updated for 00–08/99 + icd10_code + surface notation pref
│   ├── dental-periodontogram.ts            # NEW: upsertPeriodontalToothAction, getPeriodontogramAction
│   └── dental-records.ts                   # Updated with Angle + VERT + Ricketts alerts
└── api/patients/[id]/fhir-bundle/route.ts  # NEW: RBAC-guarded HL7 FHIR R4 JSON export + audit log
components/dental/
├── fdi-svg-odontogram.tsx                  # Upgraded with 00–08/99 chip bar, ADA toggle, 15 overlays
├── periodontogram-panel.tsx                # NEW: 6-site probing matrix + live 2017 AAP/EFP banner
├── orthodontic-workup-form.tsx             # Upgraded with Angle + live VERT/McNamara/Ricketts alert header
└── consent-and-quotes-panel.tsx            # Synced 5-country CDT builder & V3 SHA-256 sealing
```

### 10.2 Shared TypeScript Domain Types (`lib/types/dental.ts`)

```ts
export type ToothSurface = 'V' | 'L' | 'P' | 'M' | 'D' | 'O' | 'I' | 'WHOLE';
export type SurfaceNotationStandard = 'ISO_FDI' | 'ADA_UNIVERSAL';
export type DentitionType = 'PERMANENT' | 'DECIDUOUS' | 'MIXED';
export type DentalFindingStatus = 'DIAGNOSED' | 'IN_PROGRESS' | 'COMPLETED';
export type DeltaChangeType = 'ADDED' | 'REMOVED' | 'STATUS_CHANGED';

export type TariffCountry = 'US' | 'VE' | 'AR' | 'CO' | 'BR';
export type CurrencyCode = 'USD' | 'USDT' | 'VES' | 'ARS' | 'COP' | 'USDC';
export type DentalQuoteStatus = 'PROPOSED' | 'APPROVED' | 'PARTIALLY_SETTLED' | 'COMPLETED';

export type ConsentSignerRole = 'PATIENT' | 'LEGAL_GUARDIAN';
export type DentalConsentStatus =
  | 'PENDING_PATIENT_SIGNATURE'
  | 'SIGNED'
  | 'DECLINED'
  | 'REVOKED'
  | 'EXPIRED';

export type AngleClass = 'CLASS_I' | 'CLASS_II_DIV_1' | 'CLASS_II_DIV_2' | 'CLASS_III';
export type FacialBiotype = 'Brachyfacial' | 'Mesofacial' | 'Dolichofacial';
export type MillerMobilityGrade = 0 | 1 | 2 | 3;
export type GlickmanFurcationGrade = 0 | 1 | 2 | 3 | 4;

export interface ToothSurfaceOrientation {
  top: ToothSurface;
  bottom: ToothSurface;
  left: ToothSurface;
  right: ToothSurface;
  center: ToothSurface;
}

export interface DentalConditionCatalogItem {
  id: string;
  code: string;
  nameEn: string;
  nameEs: string;
  paletteKey: string;
  appliesToWholeTooth: boolean;
  defaultIcd10Code: string | null;
}

export interface OdontogramEntry {
  toothFdi: number; // 11-48, 51-85, 00-08, 99
  surface: ToothSurface;
  conditionId: string;
  status: DentalFindingStatus;
  icd10Code?: string | null;
  notes?: string;
}

export interface OdontogramDelta {
  toothFdi: number;
  surface: ToothSurface;
  conditionId: string;
  changeType: DeltaChangeType;
  previousStatus?: DentalFindingStatus;
  currentStatus?: DentalFindingStatus;
}

export interface RickettsMetric {
  key: string;
  labelEn: string;
  labelEs: string;
  unit: '°' | 'mm';
  normValue: number;
  tolerance: number;
  actualValue: number;
}

export interface OrthodonticWorkup {
  patientId: string;
  updatedAt: string;
  molarClassRight: AngleClass;
  molarClassLeft: AngleClass;
  canineClassRight: AngleClass;
  canineClassLeft: AngleClass;
  overjetMm: number;
  overbiteMm: number;
  midlineDeviation: string;
  crossbitePresent: boolean;
  facialPattern: FacialBiotype;
  facialProfile: 'Straight' | 'Convex' | 'Concave';
  facialAsymmetry: string;
  lipsAtRest: string;
  lipChinGroove: string;
  respiration: 'Nasal' | 'Oral' | 'Mixed';
  swallowing: string;
  lingualActivity: string;
  oralHabits: string;
  rickettsMetrics: RickettsMetric[];
  maxillaryLengthCoA: number;
  mandibularLengthCoGn: number;
  lowerFaceHeightAnsMe: number;
  verticalA: number;
  verticalPo: number;
  vertIndicator: number;
  dentalDiscrepancyMm: number;
  nanceLeewaySpaceMm: number;
  cephalometricDiscrepancyMm: number;
  vtoFacialAxisGoal: string;
  vtoIncisorApoGoal: string;
  vtoLowerLipEPlaneGoal: string;
  treatmentPlanSummary: string;
}

export interface PeriodontalToothRecord {
  toothFdi: number; // 11-48
  pdBuccal: [number, number, number];  // [MB, B, DB] 1..12
  pdLingual: [number, number, number]; // [ML, L/P, DL] 1..12
  recessionMm: number;                 // 0..10
  bleedingOnProbing: boolean;
  plaquePresent: boolean;
  mobilityGrade: MillerMobilityGrade;
  furcationGrade: GlickmanFurcationGrade;
}

export interface PeriodontalSummaryClassification {
  stageLabelEn: string;
  stageLabelEs: string;
  gradeLabel: string;
  maxPdMm: number;
  maxCalMm: number;
  bopPercentage: number;
  plaquePercentage: number;
  sitesAtOrAbove4Mm: number;
}
```

### 10.3 Pure Clinical Calculation Functions (`lib/dental/*.ts`)

```ts
import { createHash } from 'node:crypto';
import type {
  ConsentSignerRole,
  FacialBiotype,
  OdontogramDelta,
  OdontogramEntry,
  PeriodontalSummaryClassification,
  PeriodontalToothRecord,
  SurfaceNotationStandard,
  ToothSurface,
  ToothSurfaceOrientation,
} from '@/lib/types/dental';

// 1. ISO 3950 Anatomical Surface Orientation
export function getToothSurfaceOrientation(fdi: number): ToothSurfaceOrientation {
  if (fdi < 11 || fdi === 99) {
    return { top: 'V', bottom: 'L', left: 'D', right: 'M', center: 'O' };
  }
  const quadrant = Math.floor(fdi / 10);
  const unit = fdi % 10;
  const isAnterior = unit >= 1 && unit <= 3;
  const isUpper = [1, 2, 5, 6].includes(quadrant);
  const isPatientRight = [1, 4, 5, 8].includes(quadrant);

  return {
    top: isUpper ? 'V' : 'L',
    bottom: isUpper ? 'P' : 'V',
    left: isPatientRight ? 'D' : 'M',
    right: isPatientRight ? 'M' : 'D',
    center: isAnterior ? 'I' : 'O',
  };
}

export function formatFdiCode(fdi: number): string {
  return fdi < 10 ? `0${fdi}` : String(fdi);
}

export function formatSurfaceCode(
  surface: ToothSurface,
  fdi: number,
  standard: SurfaceNotationStandard
): string {
  if (standard === 'ISO_FDI') return surface;
  const unit = fdi % 10;
  const isAnterior = fdi >= 11 && fdi <= 85 && unit >= 1 && unit <= 3;
  if (surface === 'V') return isAnterior ? 'F' : 'B';
  if (surface === 'P') return 'L';
  return surface;
}

// 2. Deterministic Odontogram Session Comparator
export function diffOdontogramSessions(
  baseline: OdontogramEntry[],
  comparison: OdontogramEntry[]
): OdontogramDelta[] {
  const keyOf = (e: OdontogramEntry) => `${e.toothFdi}:${e.surface}:${e.conditionId}`;
  const baseMap = new Map(baseline.map((e) => [keyOf(e), e]));
  const compMap = new Map(comparison.map((e) => [keyOf(e), e]));
  const allKeys = new Set([...baseMap.keys(), ...compMap.keys()]);
  const deltas: OdontogramDelta[] = [];

  for (const key of allKeys) {
    const prev = baseMap.get(key);
    const curr = compMap.get(key);
    if (!prev && curr) {
      deltas.push({
        toothFdi: curr.toothFdi,
        surface: curr.surface,
        conditionId: curr.conditionId,
        changeType: 'ADDED',
        currentStatus: curr.status,
      });
    } else if (prev && !curr) {
      deltas.push({
        toothFdi: prev.toothFdi,
        surface: prev.surface,
        conditionId: prev.conditionId,
        changeType: 'REMOVED',
        previousStatus: prev.status,
      });
    } else if (prev && curr && prev.status !== curr.status) {
      deltas.push({
        toothFdi: curr.toothFdi,
        surface: curr.surface,
        conditionId: curr.conditionId,
        changeType: 'STATUS_CHANGED',
        previousStatus: prev.status,
        currentStatus: curr.status,
      });
    }
  }
  return deltas.sort((a, b) => a.toothFdi - b.toothFdi);
}

// 3. Orthodontics Derived Formulas
export function computeVertBiotype(vertIndicator: number): FacialBiotype {
  if (vertIndicator >= 0.5) return 'Brachyfacial';
  if (vertIndicator <= -0.5) return 'Dolichofacial';
  return 'Mesofacial';
}

// 4. 2017 AAP/EFP Periodontogram Classifier
export function classifyPeriodontogram(
  records: PeriodontalToothRecord[]
): PeriodontalSummaryClassification {
  if (records.length === 0) {
    return {
      stageLabelEn: 'Periodontal Health',
      stageLabelEs: 'Salud Periodontal',
      gradeLabel: '—',
      maxPdMm: 0,
      maxCalMm: 0,
      bopPercentage: 0,
      plaquePercentage: 0,
      sitesAtOrAbove4Mm: 0,
    };
  }

  let maxPdMm = 0;
  let maxCalMm = 0;
  let bopCount = 0;
  let plaqueCount = 0;
  let sitesAtOrAbove4Mm = 0;
  let severeMobilityOrFurcation = false;

  for (const r of records) {
    const sites = [...r.pdBuccal, ...r.pdLingual];
    const toothMaxPd = Math.max(...sites);
    const toothMaxCal = toothMaxPd + r.recessionMm;
    if (toothMaxPd > maxPdMm) maxPdMm = toothMaxPd;
    if (toothMaxCal > maxCalMm) maxCalMm = toothMaxCal;
    if (r.bleedingOnProbing) bopCount += 1;
    if (r.plaquePresent) plaqueCount += 1;
    if (r.mobilityGrade >= 2 || r.furcationGrade >= 2) severeMobilityOrFurcation = true;
    sitesAtOrAbove4Mm += sites.filter((s) => s >= 4).length;
  }

  const bopPercentage = Math.trunc((bopCount * 100) / records.length);
  const plaquePercentage = Math.trunc((plaqueCount * 100) / records.length);

  let stageLabelEn: string;
  let stageLabelEs: string;
  if (maxPdMm <= 3 && maxCalMm <= 3 && bopPercentage < 10) {
    stageLabelEn = 'Periodontal Health';
    stageLabelEs = 'Salud Periodontal';
  } else if (maxPdMm <= 3 && maxCalMm <= 3 && bopPercentage >= 10) {
    stageLabelEn = 'Gingivitis (BoP ≥ 10%)';
    stageLabelEs = 'Gingivitis (BoP ≥ 10%)';
  } else if (maxCalMm >= 5 && (severeMobilityOrFurcation || maxPdMm >= 7)) {
    stageLabelEn = 'Stage IV Periodontitis';
    stageLabelEs = 'Periodontitis Estadio IV';
  } else if (maxCalMm >= 5 || maxPdMm >= 6) {
    stageLabelEn = 'Stage III Periodontitis';
    stageLabelEs = 'Periodontitis Estadio III';
  } else if ((maxCalMm >= 3 && maxCalMm <= 4) || maxPdMm === 5) {
    stageLabelEn = 'Stage II Periodontitis';
    stageLabelEs = 'Periodontitis Estadio II';
  } else {
    stageLabelEn = 'Stage I Periodontitis';
    stageLabelEs = 'Periodontitis Estadio I';
  }

  let gradeLabel: string;
  if (maxPdMm <= 3 && maxCalMm <= 3) gradeLabel = '—';
  else if (maxCalMm >= 6 || bopPercentage >= 40) gradeLabel = 'Grade C (Rapid)';
  else if (maxCalMm >= 4 || bopPercentage >= 20) gradeLabel = 'Grade B (Moderate)';
  else gradeLabel = 'Grade A (Slow)';

  return {
    stageLabelEn,
    stageLabelEs,
    gradeLabel,
    maxPdMm,
    maxCalMm,
    bopPercentage,
    plaquePercentage,
    sitesAtOrAbove4Mm,
  };
}

// 5. Canonical SHA-256 Informed Consent Seal (VITALIS-CONSENT-V3 — byte-identical to Android)
export function computeSha256ConsentSeal(params: {
  consentId: string;
  patientDocument: string;
  patientTypedName: string;
  practitionerLicense: string;
  procedureSummary: string;
  signedAtIso: string;
  signerRole?: ConsentSignerRole;
  guardianDocument?: string | null;
}): string {
  const canonical = [
    'VITALIS-CONSENT-V3',
    params.consentId.trim(),
    params.signerRole ?? 'PATIENT',
    params.patientDocument.trim().toUpperCase(),
    params.patientTypedName.trim().toUpperCase(),
    (params.guardianDocument ?? '').trim().toUpperCase(),
    params.practitionerLicense.trim().toUpperCase(),
    params.procedureSummary.trim(),
    params.signedAtIso.trim(),
  ].join('|');

  return createHash('sha256').update(canonical, 'utf8').digest('hex');
}
```

### 10.4 Zod v4 Validation Schemas (`lib/schemas/dental.ts`)

```ts
import { z } from 'zod';

const ISO_3950_VALID_CODES = new Set([
  0, 1, 2, 3, 4, 5, 6, 7, 8, 99,
  11, 12, 13, 14, 15, 16, 17, 18,
  21, 22, 23, 24, 25, 26, 27, 28,
  31, 32, 33, 34, 35, 36, 37, 38,
  41, 42, 43, 44, 45, 46, 47, 48,
  51, 52, 53, 54, 55, 61, 62, 63, 64, 65,
  71, 72, 73, 74, 75, 81, 82, 83, 84, 85,
]);

export const iso3950ToothSchema = z
  .number()
  .int()
  .refine((v) => ISO_3950_VALID_CODES.has(v), 'Invalid ISO 3950 tooth/area code');

export const odontogramEntrySchema = z.object({
  toothFdi: iso3950ToothSchema,
  surface: z.enum(['V', 'L', 'P', 'M', 'D', 'O', 'I', 'WHOLE']),
  conditionId: z.string().min(1),
  status: z.enum(['DIAGNOSED', 'IN_PROGRESS', 'COMPLETED']),
  icd10Code: z.string().regex(/^[A-Z]\d{2}(\.\d)?$/).nullable().optional(),
  notes: z.string().max(500).optional(),
});

const probingTripleSchema = z.tuple([
  z.number().int().min(1).max(12),
  z.number().int().min(1).max(12),
  z.number().int().min(1).max(12),
]);

export const periodontalToothSchema = z.object({
  patientId: z.string().uuid(),
  toothFdi: z.number().int().refine((v) =>
    (v >= 11 && v <= 18) || (v >= 21 && v <= 28) || (v >= 31 && v <= 38) || (v >= 41 && v <= 48),
    'Permanent ISO 3950 tooth (11–48) required for periodontogram'
  ),
  pdBuccal: probingTripleSchema,
  pdLingual: probingTripleSchema,
  recessionMm: z.number().int().min(0).max(10),
  bleedingOnProbing: z.boolean(),
  plaquePresent: z.boolean(),
  mobilityGrade: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  furcationGrade: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
});

export const signDentalConsentSchema = z
  .object({
    consentId: z.string().uuid(),
    signerRole: z.enum(['PATIENT', 'LEGAL_GUARDIAN']),
    patientTypedName: z.string().trim().min(3),
    docConfirmation: z.string().trim().min(4),
    guardianName: z.string().trim().optional(),
    guardianDocument: z.string().trim().optional(),
    guardianRelationship: z.string().trim().optional(),
    attested: z.literal(true),
    verificationMethod: z.enum(['CHAIRSIDE_KIOSK', 'PATIENT_PORTAL', 'LEGAL_GUARDIAN']),
  })
  .superRefine((data, ctx) => {
    if (data.signerRole === 'LEGAL_GUARDIAN') {
      if (!data.guardianName || data.guardianName.length < 3) {
        ctx.addIssue({ code: 'custom', path: ['guardianName'], message: 'Guardian name required' });
      }
      if (!data.guardianDocument || data.guardianDocument.length < 4) {
        ctx.addIssue({ code: 'custom', path: ['guardianDocument'], message: 'Guardian ID required' });
      }
      if (!data.guardianRelationship) {
        ctx.addIssue({ code: 'custom', path: ['guardianRelationship'], message: 'Relationship required' });
      }
    }
  });
```

### 10.5 PostgreSQL 17 Migration for Full Parity (`20261201_dental_suite_parity.sql`)

```sql
-- 1. Widen odontogram_entries.tooth_fdi to full ISO 3950 (00-08 areas/sextants, 11-85 teeth, 99 supernumerary)
ALTER TABLE public.odontogram_entries
  DROP CONSTRAINT IF EXISTS odontogram_entries_tooth_fdi_check;

ALTER TABLE public.odontogram_entries
  ADD CONSTRAINT odontogram_entries_tooth_fdi_check CHECK (
    tooth_fdi BETWEEN 0 AND 8
    OR tooth_fdi BETWEEN 11 AND 18
    OR tooth_fdi BETWEEN 21 AND 28
    OR tooth_fdi BETWEEN 31 AND 38
    OR tooth_fdi BETWEEN 41 AND 48
    OR tooth_fdi BETWEEN 51 AND 55
    OR tooth_fdi BETWEEN 61 AND 65
    OR tooth_fdi BETWEEN 71 AND 75
    OR tooth_fdi BETWEEN 81 AND 85
    OR tooth_fdi = 99
  );

-- 2. Add WHO ICD-10-DA code linkage on odontogram_entries & dental_conditions
ALTER TABLE public.dental_conditions
  ADD COLUMN IF NOT EXISTS default_icd10_code varchar(12),
  ADD COLUMN IF NOT EXISTS palette_key varchar(32);

ALTER TABLE public.odontogram_entries
  ADD COLUMN IF NOT EXISTS icd10_code varchar(12);

-- 3. Create 6-Point Periodontogram tables (2017 AAP/EFP)
CREATE TABLE IF NOT EXISTS public.periodontal_charts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE RESTRICT,
  dental_record_id uuid REFERENCES public.dental_records(id) ON DELETE SET NULL,
  practitioner_id uuid NOT NULL REFERENCES public.profiles(id),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  stage_label text NOT NULL,
  grade_label text NOT NULL,
  max_pd_mm smallint NOT NULL DEFAULT 0,
  max_cal_mm smallint NOT NULL DEFAULT 0,
  bop_percentage smallint NOT NULL DEFAULT 0,
  plaque_percentage smallint NOT NULL DEFAULT 0,
  sites_gte_4mm smallint NOT NULL DEFAULT 0,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE IF NOT EXISTS public.periodontal_tooth_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chart_id uuid NOT NULL REFERENCES public.periodontal_charts(id) ON DELETE CASCADE,
  tooth_fdi smallint NOT NULL CHECK (
    tooth_fdi BETWEEN 11 AND 18 OR tooth_fdi BETWEEN 21 AND 28
    OR tooth_fdi BETWEEN 31 AND 38 OR tooth_fdi BETWEEN 41 AND 48
  ),
  pd_mb smallint NOT NULL CHECK (pd_mb BETWEEN 1 AND 12),
  pd_b  smallint NOT NULL CHECK (pd_b  BETWEEN 1 AND 12),
  pd_db smallint NOT NULL CHECK (pd_db BETWEEN 1 AND 12),
  pd_ml smallint NOT NULL CHECK (pd_ml BETWEEN 1 AND 12),
  pd_l  smallint NOT NULL CHECK (pd_l  BETWEEN 1 AND 12),
  pd_dl smallint NOT NULL CHECK (pd_dl BETWEEN 1 AND 12),
  recession_mm smallint NOT NULL DEFAULT 0 CHECK (recession_mm BETWEEN 0 AND 10),
  bleeding_on_probing boolean NOT NULL DEFAULT false,
  plaque_present boolean NOT NULL DEFAULT false,
  mobility_grade smallint NOT NULL DEFAULT 0 CHECK (mobility_grade BETWEEN 0 AND 3),
  furcation_grade smallint NOT NULL DEFAULT 0 CHECK (furcation_grade BETWEEN 0 AND 4),
  max_pd_mm smallint GENERATED ALWAYS AS (GREATEST(pd_mb, pd_b, pd_db, pd_ml, pd_l, pd_dl)) STORED,
  max_cal_mm smallint GENERATED ALWAYS AS (GREATEST(pd_mb, pd_b, pd_db, pd_ml, pd_l, pd_dl) + recession_mm) STORED,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (chart_id, tooth_fdi)
);

-- Enable RLS (mirror dental_records practitioner assignment & patient read-only policies)
ALTER TABLE public.periodontal_charts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.periodontal_tooth_records ENABLE ROW LEVEL SECURITY;
```

---

## 11. Bilingual Dictionary (`next-intl` `en.json` / `es.json`)

Use these exact canonical keys under the `DentalSuite` namespace so Android and Web maintain 100% terminology consistency:

| Key | English (`en.json`) | Spanish (`es.json`) |
| :--- | :--- | :--- |
| `tabs.odontogram` | `Odontogram` | `Odontograma` |
| `tabs.ortho` | `Ortho Workup` | `Ortodoncia` |
| `tabs.perio` | `Periodontogram` | `Periodontograma` |
| `tabs.quotes` | `CDT Quotes` | `Presupuestos CDT` |
| `tabs.consents` | `Consents` | `Consentimientos` |
| `dentition.PERMANENT` | `Permanent (11–48)` | `Permanente (11–48)` |
| `dentition.DECIDUOUS` | `Deciduous (51–85)` | `Temporal (51–85)` |
| `dentition.MIXED` | `Mixed (11–85)` | `Mixta (11–85)` |
| `notation.ISO_FDI` | `ISO / FDI (V · L · P)` | `ISO / FDI (V · L · P)` |
| `notation.ADA_UNIVERSAL` | `ADA / US (B · F · L)` | `ADA / EE.UU. (B · F · L)` |
| `findingStatus.DIAGNOSED` | `Diagnosed` | `Diagnosticado` |
| `findingStatus.IN_PROGRESS` | `In Progress` | `En Proceso` |
| `findingStatus.COMPLETED` | `Completed` | `Completado` |
| `delta.ADDED` | `ADDED` | `NUEVO` |
| `delta.REMOVED` | `REMOVED` | `REMOVIDO` |
| `delta.STATUS_CHANGED` | `UPDATED` | `EVOLUCIÓN` |
| `perio.title` | `6-Point Periodontogram (2017 AAP/EFP)` | `Periodontograma 6 Puntos (AAP/EFP 2017)` |
| `perio.recession` | `Gingival Recession` | `Recesión Gingival` |
| `perio.bop` | `Bleeding on Probing (BoP)` | `Sangrado al Sondaje (BoP)` |
| `perio.plaque` | `Bacterial Plaque (O'Leary)` | `Placa Bacteriana (O'Leary)` |
| `perio.mobility` | `Tooth Mobility (Miller 0–3)` | `Movilidad Dental (Miller 0–3)` |
| `perio.furcation` | `Furcation Involvement (Glickman 0–4)` | `Lesión de Furca (Glickman 0–4)` |
| `quoteStatus.PROPOSED` | `Proposed` | `Propuesto` |
| `quoteStatus.APPROVED` | `Approved` | `Aprobado` |
| `quoteStatus.PARTIALLY_SETTLED` | `Partially Settled` | `Pago Parcial` |
| `quoteStatus.COMPLETED` | `Completed` | `Completado` |
| `consentStatus.PENDING_PATIENT_SIGNATURE` | `Pending Signature` | `Pendiente Firma` |
| `consentStatus.SIGNED` | `Sealed (SHA-256)` | `Sellado (SHA-256)` |
| `consentStatus.DECLINED` | `Declined` | `Rechazado` |
| `consentStatus.REVOKED` | `Revoked` | `Revocado` |
| `consentStatus.EXPIRED` | `Expired` | `Expirado` |
| `signerRole.PATIENT` | `Patient (Self)` | `Paciente (Titular)` |
| `signerRole.LEGAL_GUARDIAN` | `Legal Guardian / Parent` | `Representante Legal / Padre` |
| `serviceType.DENTAL_PROCEDURE` | `Dental Procedure` | `Procedimiento Dental` |
| `serviceType.ORTHODONTIC_TREATMENT` | `Orthodontic Treatment` | `Tratamiento de Ortodoncia` |

---

## 12. Clinical UX, Accessibility, Security & Testing Best Practices

### 12.1 Security, Privacy & Audit Governance
1. **Language-Agnostic Storage:** Store enum tokens (`DIAGNOSED`, `PERMANENT`, `WHOLE`, `LEGAL_GUARDIAN`, `DENTAL_PROCEDURE`) in Postgres; translate solely via `next-intl` at render time.
2. **AES-256-GCM PHI Encryption:** Encrypt free-text clinical notes (`odontogram_sessions.notes`, `dental_records.treatment_plan`, `dental_vto_plannings`, `periodontal_charts.notes`, `dental_informed_consents` PHI/guardian/revocation fields) prior to DB write using `lib/security/encryption.ts`.
3. **Immutable Audit Trail:** Every clinical mutation (`SAVE_ODONTOGRAM_SESSION`, `SAVE_ORTHO_WORKUP`, `UPDATE_PERIODONTOGRAM`, `CREATE_DENTAL_QUOTE`, `ADVANCE_DENTAL_QUOTE`, `ISSUE_CONSENT`, `SIGN_CONSENT`, `DECLINE_CONSENT`, `REVOKE_CONSENT`, `EXPORT_FHIR_BUNDLE`) must write to `security_audit_logs` with `actor_id`, `target_table`, `target_record_id`, and IP metadata.
4. **Constant-Time Hash Verification:** Verify SHA-256 consent seals on server download/audit using `crypto.timingSafeEqual`.

### 12.2 Chairside & Mobile-First Ergonomics
1. **Touch Targets:** Keep tooth cells, probing steppers, and consent checkboxes at **≥ 40–48px** interactive hit area (aligned with `docs/mobile-first-typography-and-touch-target-guide.md`) and inputs at `≥ 16px` font size on mobile to prevent iOS Safari zoom.
2. **Colorblind-Safe Semantics:** Never rely on fill color alone — pair status colors with stroke patterns (dashed `IN_PROGRESS`, solid emerald `COMPLETED`), geometric SVG symbols (cross, circle, triangle, vertical bars), and explicit text badges (`BoP+`, `M2`, `F1`, `ICD-10 K02.1`).
3. **Zero-Loss Drafts:** Track `isDirty` on odontogram and periodontogram editors and prompt before switching patients with unsaved changes.

### 12.3 Vitest Verification Checklist (Required Before Merging Web Upgrade)
- [ ] `iso3950.test.ts`: Verify `getToothSurfaceOrientation` across all 8 quadrants + areas `00–08`/`99`, `formatSurfaceCode` (`V→F` on `11`, `V→B` on `16`, `P→L` on `26`), and `diffOdontogramSessions` (`ADDED`, `REMOVED`, `STATUS_CHANGED`).
- [ ] `periodontogram.test.ts`: Verify all 6 2017 AAP/EFP stage boundaries (Health, Gingivitis `BoP=10%`, Stage I–IV including Stage IV via `M2`/`F2` or `MaxPD≥7`) and all 4 grades (`—`, `A`, `B`, `C`).
- [ ] `orthodontics.test.ts`: Verify `computeVertBiotype` at `-0.5`, `0.0`, `+0.5`, McNamara diff `CoGn - CoA`, and `totalDiscrepancyMm`.
- [ ] `consent-seal.test.ts`: Cross-platform vector test verifying Node `computeSha256ConsentSeal` produces the **exact 64-char hex digest** produced by Android's `DentalLogic.kt` for both `PATIENT` and `LEGAL_GUARDIAN`.
- [ ] `fhir-r4-export.test.ts`: Validate exported Bundle JSON contains `Patient`, `Condition` (`icd-10`), `Observation` (`urn:iso:std:iso:3950`, AAP/EFP, Ortho), and `Consent` (`urn:vitalis:sha256-seal`).
- [ ] `messages-parity.test.ts`: Confirm 100% key and ICU placeholder parity across `messages/en.json` and `messages/es.json`.
