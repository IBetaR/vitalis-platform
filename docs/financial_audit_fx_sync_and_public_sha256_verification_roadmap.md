# Financial Audit, Multi-Currency USD FX Engine & Public SHA-256 Verification Roadmap

> **Document Status:** Architectural Analysis, Forensic Code Audit & Implementation Roadmap (No application code modified)  
> **Target Platform:** `vitalis-platform` (Next.js 16 App Router · TypeScript 7 · Supabase PostgreSQL RLS · Zero-PHI Governance)  
> **Prepared:** 2026-12-01

---

## 1. Request Classification & Priority Matrix

Your three requests map cleanly into three cohesive, high-impact platform pillars that should be implemented in strict dependency order (fixing ledger/invoice math **before** layering FX conversions on top, followed by public cryptographic verification):

| ID | Workstream | Category | Priority | Core Objective | Primary Affected Modules |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **WS-1** | **Financial, Tax, Currency & Balance Reconciliation Audit + Test Suite** | Financial Integrity & QA | **P0 — Critical** | Eliminate double-counted payments across Appointments / Sessions / Reports / Quotes, unify tax & IVA rules between DB triggers and Server Actions, fix missing `patient_id` / country resolution on specialty invoices, and enforce automated test invariants. | `app/actions/financial.ts`, `app/actions/appointments.ts`, `app/actions/dental-odontogram.ts`, `app/actions/dental-reports.ts`, `app/actions/psychology.ts`, `app/actions/dental-quotes.ts`, `lib/financial/tax-compliance.ts`, `lib/api/dashboard-server.ts`, SQL triggers |
| **WS-2** | **Multi-Currency FX Engine & `USD` Base Balance Sync (`USDT`/`USDC` 1:1, `ARS`, `VES`, `COP`)** | Treasury, Pricing & Integrations | **P1 — High** | Normalize all balances, inflows, outflows,conciliations, and price quotes to **`USD` as canonical base currency** (`USDT`/`USDC` at `1:1`; `ARS`, `VES`, `COP`, etc. via manual/mock rates first + pluggable cached external APIs like BCV, BCRA, DolarApi, Superfinanciera TRM). | `lib/financial/fx-engine.ts` *(new)*, `lib/financial/fx-providers/*` *(new)*, `app/actions/fx-rates.ts` *(new)*, `lib/api/dashboard-server.ts`, `app/actions/invoices-ledger.ts`, `/api/cron/fx-sync` *(new)* |
| **WS-3** | **Public Zero-PHI SHA-256 Signature & File Verification API + `/verify` Page** | Cryptographic Trust & Compliance | **P2 — High** | Provide a public REST endpoint (`GET /api/public/verify`) and public UI (`/verify` + QR code on printed reports) allowing anyone to verify report/consent/file authenticity, timestamp, and signing specialist credentials **exposing strictly Zero-PHI public metadata**. | `lib/security/document-signature.ts`, `app/api/public/verify/route.ts` *(new)*, `app/verify/page.tsx` *(new)*, `public_document_attestations` SQL view/RPC *(new)* |

---

## 2. Workstream 1 (P0): Forensic Audit of Invoices, Taxes, Currencies & Payment Balances

### 2.1 Current Payment & Invoicing Data Flow

```mermaid
flowchart TD
  subgraph Sources["Clinical Payment Entry Points"]
    APT["1. Appointments\n(app/actions/appointments.ts)"]
    CLN["2. Clinical Records\n(recordClinicalPaymentAction)"]
    ODO["3. Odontogram Sessions\n(app/actions/dental-odontogram.ts)"]
    DRP["4. Dental Reports\n(recordDentalReportPaymentAction)"]
    PRP["5. Psychology Reports\n(recordPsychologyReportPaymentAction)"]
    QTI["6. Dental Quote Items\n(settleDentalQuoteItemAction)"]
  end

  APT -->|"reference_id = appointment.id"| FTX[("financial_transactions")]
  CLN -->|"reference_id = clinical_record.id"| FTX
  ODO -->|"reference_id = appointment_id ?? session.id"| FTX
  DRP -->|"reference_id = dental_report.id"| FTX
  PRP -->|"reference_id = psychology_report.id"| FTX
  QTI -->|"reference_id = quote_item.id"| FTX

  FTX -->|"AFTER INSERT/UPDATE trigger\nsync_financial_ledger_on_payment()"| FLG[("financial_ledgers\n(owner_id, currency, balance_amount)")]
  FTX -->|"BEFORE INSERT/UPDATE trigger\nauto_generate_invoice_on_payment()"| INV_AUTO[("invoices\nHardcoded 0% IVA · 'AR' fallback")]
  FTX -->|"Manual UI call\ngenerateTransactionInvoiceAction()"| INV_APP[("invoices\n21%/19%/16% IVA via tax-compliance.ts")]
```

### 2.2 Seven Root-Cause Bugs Identified in the Current Codebase

Our code inspection pinpointed the exact reasons why balances, paid-service summations, tax rates, and invoice currencies show inconsistencies:

#### Bug 1 — Dual Invoice Generator Tax Divergence (`0%` DB Trigger vs `16%–22%` Server Action)
- **Where:** `lib/supabase/migrations/20261125_dental_session_billing_and_quotes_sync.sql` (lines 257–265) vs `app/actions/financial.ts` (lines 639–658 & 836–841).
- **What happens:**
  1. Whenever a payment is saved with `payment_status = 'PAID'`, the PostgreSQL trigger `auto_generate_invoice_on_payment()` immediately inserts an `invoices` row with **hardcoded `tax_rate = 0.000`, `tax_amount = 0.00`, `subtotal_amount = new.amount`, `total_amount = new.amount`, and default `country_code = 'AR'`**.
  2. When the specialist later clicks **"Generate Invoice"** (`generateTransactionInvoiceAction`), `findExistingInvoiceForTransaction()` finds that trigger-created `0%` invoice and **returns it unchanged (`reused: true`)**, completely skipping `calculateInvoiceAmounts()`!
  3. Conversely, for a `CORPORATE_AGREEMENT` (`PENDING`) transaction where the trigger did *not* run, `generateTransactionInvoiceAction()` runs `calculateInvoiceAmounts({ pricesIncludeTax: false })` and **adds `+21%` (AR), `+19%` (CO), or `+16%` (VE) on top of `tx.amount`**, making `invoices.total_amount = 121.00` while `financial_transactions.amount = 100.00`!
- **Healthcare Tax Nuance Missing:** Medical, dental, and psychological clinical services in AR (`Monotributo` / `IVA Exento Salud`), VE (`SENIAT Art. 19 LIVA — servicios médico-asistenciales y odontológicos exentos`), and CO (`Estatuto Tributario Art. 476`) are frequently **VAT-exempt (`0%`)**, whereas aesthetic procedures or B2B consulting may carry standard VAT, or clinic fees may be **tax-inclusive** (`pricesIncludeTax = true`). Tax mode must be deterministic and identical between SQL triggers and TypeScript actions.

#### Bug 2 — Double / Triple Counting of the Same Clinical Visit Across Appointment + Session + Report + Quote
- **Where:**
  - `app/actions/appointments.ts` (lines 227–264: `reference_id = appointmentId`)
  - `app/actions/dental-odontogram.ts` (lines 1013–1048: `reference_id = appointmentId ?? session.id`)
  - `app/actions/dental-reports.ts` (lines 516–534: `reference_id = report.id`)
  - `app/actions/psychology.ts` (lines 610–628: `reference_id = report.id`)
  - `app/actions/dental-quotes.ts` (lines 455–489: `reference_id = quoteItem.id`)
- **What happens:** A single real-world visit has an `appointment`, a `clinical_record` / `odontogram_session`, a `dental_report` / `psychology_report`, and optionally a `dental_treatment_quote_item`. Because Reports (`report.id`), Standalone Sessions (`session.id`), Clinical Records (`record.id`), Appointments (`appointment.id`), and Quote Items (`quote_item.id`) each use their **own table UUID** as `financial_transactions.reference_id`:
  - Marking the **Appointment** paid (`$60`) AND marking the **Psychology/Dental Report** for that same appointment paid (`$60`) inserts **two separate `PAID` rows** into `financial_transactions`, **crediting `+$120` instead of `+$60`** to `financial_ledgers` and `monthly_paid_income`!
  - Similarly, settling a **Quote Item** directly in the Budgets tab AND including that item inside an **Odontogram Session** bills it twice!
- **Required Fix:** Introduce a canonical **`billing_anchor_id`** resolution rule: if a Report or Session is linked to an `appointment_id` (or `odontogram_session_id`), payment settlement must **upsert against the shared canonical `reference_id` (and synchronize `is_paid` across the linked Appointment + Session + Report)** rather than spawning duplicate ledger transactions.

#### Bug 3 — Missing Patient & Country Resolution on Dental/Psychology/Quote Invoices (`financial.ts:680–708`)
- **Where:** `app/actions/financial.ts` lines 680–698.
- **What happens:** `generateTransactionInvoiceAction` only checks `if (tx.service_type === "APPOINTMENT") { ... from("appointments") } else { ... from("clinical_records").eq("id", tx.reference_id) }`.
  - When `tx.reference_id` is an `odontogram_sessions.id`, `dental_reports.id`, `psychology_reports.id`, or `dental_treatment_quote_items.id`, querying `clinical_records` returns `null`!
  - Result: **`patientId` becomes `null`** (so `invoices.patient_id` is stored as `NULL`, hiding the invoice from the Patient Portal!), and **`patientAddress` becomes `null`**, causing `resolveInvoiceCountryCode` to fall back to `"AR"` (`21%` IVA) even for Venezuelan (`VE`), Colombian (`CO`), or US (`US`) patients!

#### Bug 4 — Dashboard Total Balance Ignores Non-USD Buckets (`lib/api/dashboard-server.ts:376–389`)
- **Where:** `lib/api/dashboard-server.ts` lines 376–389 & 481–483.
- **What happens:**
  - `const usdBucket = currencyMap.get("USD") ?? balancesByCurrency[0]` — The top KPI cards (`total_balance`, `monthly_income`, `pending_receivables`) display **only** the `USD` bucket! Any paid `USDT` (Binance Pay), `USDC`, `ARS`, `VES`, or `COP` transactions are **completely excluded** from the main KPI totals (`$0.00` shown even if the specialist collected `1,500 USDT` and `800,000 ARS`!).
  - Additionally, `formattedPsychRecords` (lines 481–483) hardcodes `price: 0, currency: "USD", is_paid: false` instead of reading `record_snapshot.billing`.

#### Bug 5 — Incremental Ledger Drift on Transaction Delete, Void, or Refund
- **Where:** `sync_financial_ledger_on_payment()` trigger (`20261125_dental_session_billing_and_quotes_sync.sql` lines 28–102) & `app/actions/dental-odontogram.ts:897`.
- **What happens:** `sync_financial_ledger_on_payment()` only handles `INSERT` and `UPDATE` — there is **no `ON DELETE` trigger** on `financial_transactions`, and voiding an invoice does not consistently reverse `financial_ledgers.balance_amount`. Over time, `financial_ledgers.balance_amount` drifts from `SUM(amount)` of settled `financial_transactions`.

#### Bug 6 — Appointment Edit Wipes Out `payment_method` on `financial_transactions`
- **Where:** `app/actions/appointments.ts` line 244 (`payment_method: partnerId ? "CORPORATE_AGREEMENT" : null`).
- **What happens:** Editing an appointment's time or notes calls `syncAppointmentTransaction`, which overwrites `financial_transactions.payment_method` with `null`, erasing `BINANCE`, `CASH`, `BANK_TRANSFER`, or `CARD` metadata!

#### Bug 7 — Multi-Currency Corporate Partner Batch Invoicing (`generate_partner_invoice_atomic`)
- **Where:** `app/actions/financial.ts` lines 1099–1120 (`generate_partner_invoice_atomic` RPC).
- **What happens:** If a corporate partner has pending transactions across multiple currencies (e.g., `USD` + `VES` or `USD` + `ARS`), batching them without grouping by currency or converting via locked FX rates produces invalid cross-currency arithmetic.

---

### 2.3 Specification for the Automated Financial, Tax & Balance Audit Test Suite
Create `lib/financial/__tests__/tax-currency-and-ledger-audit.test.ts` covering:
1. **Country & Regime Tax Matrix**:
   - `AR` (`21%` Responsable Inscripto vs `0%` Monotributo / Healthcare Exempt), `VE` (`16%` SENIAT General vs `0%` Medical/Dental Exempt + IGTF `3%` foreign-currency/crypto option if applicable), `CO` (`19%` DIAN vs `0%` IPS Health Exempt), `MX` (`16%` SAT), `CL` (`19%` SII), `UY` (`22%` DGI), `US` (`0%` default).
   - Both `pricesIncludeTax: false` (exclusive) and `pricesIncludeTax: true` (inclusive) with 2-decimal rounding invariant: `subtotal_amount + tax_amount === total_amount` (zero penny-rounding drift across multi-line invoices!).
2. **Trigger vs Action Parity**:
   - Asserts that whether an invoice is generated at payment time or on-demand via `generateTransactionInvoiceAction`, `country_code`, `tax_rate`, `subtotal_amount`, `tax_amount`, `total_amount`, `currency`, and `patient_id` are **100% identical** across all 6 `ServiceType` origins (`APPOINTMENT`, `CLINICAL_REPORT`, `THERAPIES`, `DENTAL_PROCEDURE`, `ORTHODONTIC_TREATMENT`, `QUOTE_ITEM`).
3. **Currency Preservation Invariant**:
   - Verifies that settling a service in `USD`, `USDT`, `USDC`, `ARS`, `VES`, or `COP` preserves that exact currency on `financial_transactions.currency` and `invoices.currency`, while simultaneously recording `fx_rate_to_usd` and `amount_usd_equivalent`.
4. **Anti-Double-Counting & Linked Entity Sync**:
   - Paying an Appointment (`$80`) -> creating & finalizing a linked Session/Report -> updating payment from either view updates the **single canonical `financial_transactions` row** (`balance === $80`, never `$160`), and toggling `isPaid: true -> false` restores `balance === $0`.
5. **Ledger Reconciliation Invariant**:
   - Property test verifying `reconcilePractitionerLedger(practitionerId)` matches `SUM(confirmed_paid_inflows) - SUM(confirmed_outflows_or_refunds)` per currency down to `$0.01`.

---

## 3. Workstream 2 (P1): Multi-Currency FX Engine & `USD` Base Balance Sync

### 3.1 Monetary & Accounting Principles
1. **Canonical Base Currency (`USD`)**:
   - **`USD` -> `USD`**: Exact `1.00000000`.
   - **`USDT` / `USDC` -> `USD`**: Default **1:1 parity (`1.00000000`)** for clinical treasury consolidation (with optional configurable tolerance/market check via Binance/CoinGecko if accounting requires strict mark-to-market).
   - **Fiat Local Currencies (`ARS`, `VES`, `COP`, `MXN`, `CLP`, `UYU`, `BRL`, `PEN`, `EUR`)**: Converted using `rate_per_usd` (units of local currency per `1 USD`, e.g., `1 USD = 1,050.00 ARS`, `1 USD = 48.50 VES`, `1 USD = 4,150.00 COP`).
   - Formula: `amount_usd_equivalent = round(amount_local / rate_per_usd, 2)` (stored in `numeric(14,2)` alongside `fx_rate_per_usd numeric(18,8)`).
2. **Dual-Rate Accounting Best Practice (Historical Lock vs Live Valuation)**:
   - **At Transaction / Invoice / Outflow Settlement (Immutable Snapshot)**: Stamp `fx_rate_per_usd`, `fx_rate_source` (`MANUAL`, `BCV_OFICIAL`, `BCRA_OFICIAL`, `DOLARAPI_MEP`, `TRM_SUPERFINANCIERA`, etc.), `fx_rate_timestamp`, and `amount_usd_equivalent` directly onto `financial_transactions` and `invoices`. Past invoices **never** mutate when tomorrow's exchange rate moves!
   - **At Live Balance & Pricing Sync**: Convert current cash/bank `financial_ledgers` holdings in `ARS`/`VES`/`COP` to `USD` using the **current active rate** (cached external API or manual clinic rate) so the specialist sees both:
     - **Consolidated Total Balance in `USD`** (summing `USD + USDT + USDC + converted ARS + converted VES + converted COP`)
     - **Native Per-Currency Breakdown** (`ARS`, `VES`, `USDT`, `USD`, etc.) + unrealized FX delta if desired.

### 3.2 Researched External FX APIs Catalog (Ready for Adapter Integration)

Based on current public API availability across Latin America and global FX providers, the FX Engine should implement a **Provider Adapter Strategy** with the following verified endpoints:

| Currency / Jurisdiction | Recommended Primary API (Official / Local Standard) | Endpoint & Format | Auth / Key | Secondary / Fallback API | Notes for Vitalis |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`VES` (Venezuela — Bolívar)** | **DolarApi Venezuela (BCV Oficial Mirror)** | `GET https://ve.dolarapi.com/v1/dolares/oficial` *(JSON: `promedio`, `fechaActualizacion`)* + `GET /v1/historicos/dolares` | Free, MIT, No API key | Direct server-side BCV HTML parser (`https://www.bcv.org.ve` with TLS/timeout fallback) + Manual Override | BCV (`bcv.org.ve`) does not publish an official CORS-friendly JSON REST API; `ve.dolarapi.com` is the widely adopted open JSON mirror of the official BCV USD & EUR rates. |
| **`ARS` (Argentina — Peso)** | **BCRA Official API v1.0** *(Estadísticas Cambiarias)* **OR DolarApi Argentina** | BCRA: `GET https://api.bcra.gob.ar/estadisticascambiarias/v1.0/Cotizaciones` <br/> DolarApi: `GET https://dolarapi.com/v1/dolares/{oficial\|bolsa\|blue\|cripto}` | Free, Public JSON, No API key | `https://api.bluelytics.com.ar/v2/latest` + Manual Override | Clinics in Argentina often price/conciliate using either **Oficial**, **MEP (`bolsa`)**, or **Cripto**. Storing `rate_variant` (`OFICIAL` \| `MEP` \| `CRIPTO`) lets each practice/specialist choose their legal reference! |
| **`COP` (Colombia — Peso / TRM)** | **Datos Abiertos Colombia (Superfinanciera Official Socrata API)** | `GET https://www.datos.gov.co/resource/32sa-8pi3.json?$limit=1&$order=vigenciadesde DESC` | Free Public SODA JSON (Optional App Token) | **DolarApi Colombia**: `GET https://co.dolarapi.com/v1/trm` | Returns the exact legal daily **TRM** certified by Superintendencia Financiera de Colombia. |
| **`USD` / Global ISO-4217 (`MXN`, `CLP`, `UYU`, `BRL`, `EUR`)** | **ExchangeRate-API (Open Access)** / **Frankfurter (ECB)** | `GET https://open.er-api.com/v6/latest/USD` | Free Open Tier (No key) or Pro API Key | **OpenExchangeRates** (`https://openexchangerates.org/api/latest.json?app_id=...`) | Single request hydrates all secondary fiat currencies at once (`rates.ARS`, `rates.VES`, `rates.COP`, `rates.MXN`, `rates.CLP`, `rates.UYU`). |
| **`USDT` / `USDC` (Stablecoins)** | **1:1 Peg Rule (`1.00`)** *(Default)* | Static `1.00000000` | None | **Binance Public Spot API**: `GET https://api.binance.com/api/v3/ticker/price?symbol=USDCUSDT` | Default `1:1` per business requirement; optional peg-health alert if market deviates by `> 0.5%`. |

### 3.3 FX Architecture, Caching & Conciliation Flow

```mermaid
flowchart LR
  UI_PRICE["Price Quote / Service Fee\n(USD -> Local Currency)"] --> FX_SVC["FX Resolution Service\n(lib/financial/fx-engine.ts)"]
  INFLOW["Inflow / Payment Settlement\n(Appointment, Session, Report, Invoice)"] --> FX_SVC
  OUTFLOW["Outflow / Practice Expense /\nInventory Purchase"] --> FX_SVC
  DASH["Dashboard & Ledger\nUSD Consolidated Balance"] --> FX_SVC

  FX_SVC --> MODE{"Practice / System\nFX Mode"}
  MODE -->|"1. MANUAL / MOCK\n(Phase 1 Default)"| DB_RATES[("fx_exchange_rates\nManual rate + effective_at\n+ updated_by")]
  MODE -->|"2. AUTO_API_CACHED\n(Phase 2 Ready)"| CACHE{"Fresh in DB Cache?\n(TTL: 15m–6h)"}
  CACHE -->|"Hit"| DB_RATES
  CACHE -->|"Stale / Miss"| ADAPTERS["Provider Adapters\n• ve.dolarapi (BCV)\n• bcra.gob.ar / dolarapi (ARS)\n• datos.gov.co TRM (COP)\n• open.er-api.com (Global)"]
  ADAPTERS -->|"Success -> Upsert Cache\n+ Append fx_rate_history"| DB_RATES
  ADAPTERS -->|"Timeout / Offline ->\nFallback to Last Known Rate"| DB_RATES
```

### 3.4 Database Schema Additions for FX & Cashflow (`Inflows` + `Outflows`)
1. **`public.fx_exchange_rates`** *(Active rates + manual overrides + cache)*:
   - `id uuid primary key`
   - `practice_id uuid null` *(allows global platform default rates `practice_id IS NULL` AND per-clinic custom rate overrides!)*
   - `base_currency text not null default 'USD'`
   - `quote_currency text not null` (`USDT`, `USDC`, `ARS`, `VES`, `COP`, etc.)
   - `rate_variant text not null default 'OFFICIAL'` (`OFFICIAL`, `BCV`, `MEP`, `BLUE`, `TRM`, `PARITY_1_1`, `MANUAL`)
   - `rate_per_usd numeric(18,8) not null check (rate_per_usd > 0)`
   - `source_mode text not null default 'MANUAL'` (`MANUAL`, `MOCK`, `LIVE_API`)
   - `provider_key text null` (`ve_dolarapi_bcv`, `ar_bcra`, `ar_dolarapi_mep`, `co_datos_gov_trm`, `open_er_api`)
   - `fetched_at timestamptz not null default now()`
   - `expires_at timestamptz null`
   - `updated_by uuid null references public.profiles(id)`
2. **`public.fx_rate_history`** *(Immutable audit log of every manual change & API sync for historical conciliation)*.
3. **Extend `public.financial_transactions` & `public.invoices`**:
   - `direction text not null default 'INFLOW'` (`INFLOW` for clinical revenue, `OUTFLOW` for clinic expenses, supplier payments, refunds, or partner payouts!)
   - `fx_rate_per_usd numeric(18,8) not null default 1`
   - `fx_rate_source text not null default 'PARITY_1_1'`
   - `amount_usd_equivalent numeric(14,2) not null`
   - `reconciled_at timestamptz null`, `reconciled_by uuid null`

---

## 4. Workstream 3 (P2): Public Zero-PHI SHA-256 Verification API & `/verify` Portal

### 4.1 Architectural Feasibility Verdict
**Yes — 100% feasible and directly aligned with Vitalis's Zero-PHI architecture.**  
In fact, Vitalis **already computes deterministic canonical SHA-256 signatures** (`lib/security/document-signature.ts`) when finalizing:
- `dental_reports` (`signature_hash`, `report_code`, `signed_at`, `professional_signature`)
- `psychology_reports` (`signature_hash`, `report_code`, `signed_at`, `professional_signature`)
- `dental_informed_consents` (`signature_hash`, `signed_at`)

Extending this to `clinical_records` (when finalized) and `invoices` + downloaded report files creates a **universal institutional trust layer** so employers, schools, insurers, courts, or patients can verify authenticity without logging in and **without ever exposing PHI**.

### 4.2 Strict Zero-PHI Public Data Contract (What IS vs IS NOT Shown)

| Exposed Public Verification Metadata (Safe) | NEVER Exposed on Public Endpoint (Strictly Forbidden PHI/PII) |
| :--- | :--- |
| `verified: true \| false` | Patient full name or initials |
| `documentCategory`: `"DENTAL_REPORT" \| "PSYCHOLOGY_REPORT" \| "MEDICAL_REPORT" \| "INFORMED_CONSENT" \| "FISCAL_INVOICE"` | Patient DNI / Passport / Tax ID / Date of birth |
| `documentCode`: e.g. `DEN-2026-02-8F3A` or `FPV-2026-01-4C19` | Diagnoses (ICD-10, DSM-5, SNODENT), clinical notes, odontogram/periodontogram findings, or treatment plans |
| `status`: `"FINALIZED" \| "AMENDED" \| "REVOKED"` *(Note: `DRAFT` returns `verified: false`)* | Patient email, phone, or address |
| `issuedAt` / `signedAt` (UTC ISO-8601 timestamp) | Billing amounts, prices, or payment methods |
| `signer`: `{ fullName, professionalTitle, credentialCode, regulatoryBody, countryCode, licenseVerified: boolean }` | Internal database UUIDs (`patient_id`, `practitioner_id`, `appointment_id`) |
| `cryptographicSeal`: `{ algorithm: "SHA-256", canonicalSignatureHash, fileChecksumSha256? }` | Raw encrypted ciphertexts (`*_encrypted`) |

### 4.3 Three Verification Modes Supported Together

```mermaid
sequenceDiagram
  participant Verifier as External Verifier (School / Insurer / Patient)
  participant Browser as Browser WebCrypto (/verify UI)
  participant API as Public API (GET /api/public/verify)
  participant RPC as Supabase SECURITY DEFINER RPC\nverify_public_document_attestation()

  alt Mode A: QR Code or Report Code + SHA-256 Prefix/Hash
    Verifier->>API: GET /api/public/verify?code=DEN-2026-02-8F3A&hash=a1b2c3...
    API->>RPC: Rate-limit IP + query finalized attestation
    RPC-->>API: Zero-PHI attestation row (no patient tables joined!)
    API-->>Verifier: 200 OK { verified: true, signer, signedAt, status, signatureHash }
  else Mode B: Drag-and-Drop Downloaded Report File (.html / .json / .pdf)
    Verifier->>Browser: Drops downloaded report file onto /verify
    Note over Browser: File NEVER uploaded to server!\n1. Computes SHA-256 of file in browser\n2. Extracts embedded <meta name="vitalis-signature-hash">
    Browser->>API: GET /api/public/verify?hash=<64-char-hex>
    API->>RPC: Constant-time lookup by signature_hash or file_sha256
    RPC-->>API: Zero-PHI attestation row
    API-->>Browser: Verified badge + Signer License + Timestamp
  end
```

### 4.4 Security & Anti-Enumeration Guardrails for the Open API
1. **Database Isolation via `SECURITY DEFINER` Function or Materialized Attestation Table (`public_document_attestations`)**:
   - Anonymous callers **never** receive `SELECT` RLS permissions on `dental_reports`, `psychology_reports`, or `clinical_records`.
   - Instead, finalizing a document writes a strictly non-PHI row into `public.document_attestations` (containing *only* `document_code`, `document_type`, `status`, `signed_at`, `signer_name`, `signer_credential`, `regulatory_body`, `country_code`, `signature_hash`, `export_html_sha256`, `superseded_by_code`). Even in a worst-case bug, that table physically contains zero patient PHI!
2. **Anti-Enumeration**:
   - Querying by `code` alone (`DEN-2026-02-8F3A`) requires **either** the full 64-character `signature_hash` **or** at least an 8-character cryptographic verification code (`sig=<first-12-hex>`) printed next to the QR code on the PDF/HTML sheet, preventing brute-force scraping of sequential report codes.
3. **Rate Limiting & CORS**:
   - Token-bucket IP rate limit (e.g., `30 requests / minute / IP`), `Cache-Control: public, max-age=60` for immutable finalized hashes, and clean JSON OpenAPI schema (`GET /api/public/verify`) usable by third-party institutional systems.
4. **Printable QR & Meta Tag**:
   - Embed `<meta name="vitalis-report-code" content="..." />` and `<meta name="vitalis-signature-hash" content="..." />` plus a scannable verification footer URL (`/verify?code=...&sig=...`) in `buildPrintableReportHtmlDocument()`.

---

## 5. Phased Implementation Roadmap & Step-by-Step Action Checklist

Use this checklist directly in upcoming sessions to implement each phase cleanly and incrementally:

### Phase 1 — Financial, Tax, Currency & Balance Reconciliation Fix + Audit Suite (P0) — ✅ COMPLETED
- [x] **1.1 Unify Canonical `billing_anchor_id` Across Clinical Entities**
  - [x] Update `recordDentalReportPaymentAction` (`app/actions/dental-reports.ts`) and `recordPsychologyReportPaymentAction` (`app/actions/psychology.ts`) so that when `report.appointment_id` (or `odontogram_session_id`) is present, payment settlement targets the shared canonical `reference_id` and syncs `is_paid`, `price`, and `currency` across the linked Appointment + Session + Report instead of inserting a duplicate `financial_transactions` row.
  - [x] Prevent double-settlement between `settleDentalQuoteItemAction` (`app/actions/dental-quotes.ts`) and `odontogram_sessions` itemized quote billing by checking `quote_item.status === 'INVOICED'` / `settled_transaction_id`.
  - [x] Fix `app/actions/appointments.ts` (`syncAppointmentTransaction` line 244) so editing an appointment preserves existing `financial_transactions.payment_method` and `payment_reference`.
- [x] **1.2 Fix Patient, Country & Tax Resolution Across All Service Types**
  - [x] Update `generateTransactionInvoiceAction` (`app/actions/financial.ts` lines 680–708) to resolve `patient_id` and `country_code` across **all** `reference_id` sources: `appointments`, `clinical_records`, `odontogram_sessions`, `dental_reports`, `psychology_reports`, and `dental_treatment_quote_items`.
  - [x] Add `tax_regime` / `is_healthcare_vat_exempt` support in `lib/financial/tax-compliance.ts` (`EXEMPT_HEALTHCARE` `0%`, `MONOTRIBUTO` `0%`, `GENERAL_VAT` `21%/19%/16%/22%`, plus `pricesIncludeTax` flag) and align `auto_generate_invoice_on_payment()` SQL trigger with `tax-compliance.ts` so DB auto-invoices and manual invoices produce identical subtotal/tax/total numbers.
- [x] **1.3 Ledger Integrity Trigger & Reconciliation RPC**
  - [x] Add `AFTER DELETE` handling and `VOID` / `REFUNDED` status reversal to `sync_financial_ledger_on_payment()`.
  - [x] Create SQL RPC `reconcile_financial_ledgers(p_owner_id uuid default null)` that recalculates `financial_ledgers.balance_amount` from authoritative settled `financial_transactions` (`INFLOW - OUTFLOW`) and returns any repaired drift delta.
  - [x] Fix `lib/api/dashboard-server.ts` (`formattedPsychRecords`) to hydrate `price`, `currency`, and `is_paid` from `record_snapshot.billing`.
- [x] **1.4 Build the Financial & Tax Audit Vitest Suite**
  - [x] Create `lib/financial/__tests__/tax-currency-and-ledger-audit.test.ts` testing:
    - [x] Country tax rules (`AR`, `VE`, `CO`, `MX`, `CL`, `UY`, `US`), VAT-exempt health services, and tax-inclusive vs tax-exclusive penny accuracy.
    - [x] Invoice currency preservation (`USD`, `USDT`, `USDC`, `ARS`, `VES`, `COP`) and corporate batch currency grouping.
    - [x] Zero double-counting when registering/updating payments across Appointment <-> Session <-> Report <-> Quote Item.
    - [x] Ledger balance equality against `SUM(paid inflows) - SUM(outflows/refunds)`.

### Phase 2 — Multi-Currency FX Engine & `USD` Base Balance Sync (P1)
- [ ] **2.1 Database Migration (`fx_exchange_rates`, `fx_rate_history` & USD Snapshot Columns)**
  - [ ] Create migration `lib/supabase/migrations/20261202_fx_rates_and_usd_base_sync.sql` adding `fx_exchange_rates`, `fx_rate_history`, and `direction`, `fx_rate_per_usd`, `fx_rate_source`, `amount_usd_equivalent` on `financial_transactions` and `invoices`.
  - [ ] Seed sensible initial manual/mock rates (`USD = 1`, `USDT = 1`, `USDC = 1`, `ARS`, `VES`, `COP`) so offline/local environments work out-of-the-box.
- [ ] **2.2 Core FX Service & Manual/Mock Configuration UI**
  - [ ] Create `lib/financial/fx-engine.ts` (`convertToUsd`, `convertFromUsd`, `resolveActiveFxRate` with `USDT`/`USDC` 1:1 parity rule).
  - [ ] Build Server Actions (`app/actions/fx-rates.ts`) and an **FX Rates & Currency Sync** panel in `/dashboard/invoices` (and Practice Settings) allowing admins/specialists to set manual rates, choose rate variant (`BCV`, `OFICIAL`, `MEP`, `TRM`), or click **"Sync Live Rates"**.
  - [ ] Enable pricing helper in Appointment / Session / Quote dialogs: set base price in `USD` and auto-calculate `ARS` / `VES` / `COP` equivalent at the current active rate.
- [ ] **2.3 External FX Provider Adapters, Caching & Cron Sync**
  - [ ] Implement `lib/financial/fx-providers/`:
    - [ ] `ve-bcv-dolarapi.ts` (`https://ve.dolarapi.com/v1/dolares/oficial`)
    - [ ] `ar-dolarapi-bcra.ts` (`https://dolarapi.com/v1/dolares` & `https://api.bcra.gob.ar/estadisticascambiarias/v1.0/Cotizaciones`)
    - [ ] `co-trm-socrata.ts` (`https://www.datos.gov.co/resource/32sa-8pi3.json` + `co.dolarapi.com/v1/trm` fallback)
    - [ ] `global-open-er.ts` (`https://open.er-api.com/v6/latest/USD`)
  - [ ] Add TTL cache (`stale-while-revalidate`), timeout/circuit-breaker fallback to last known rate, and `/api/cron/fx-sync/route.ts` for scheduled refreshes.
- [ ] **2.4 Consolidated `USD` Dashboard & Conciliation Views**
  - [ ] Upgrade `lib/api/dashboard-server.ts`, `app/actions/financial-profile.ts`, and `app/actions/invoices-ledger.ts` so `total_balance`, `monthly_income`, `monthly_outflows`, and `pending_receivables` aggregate **all currencies into `USD` base** (`USD + USDT + USDC + ARS/rate + VES/rate + COP/rate`) while still displaying per-currency sub-ledgers.
  - [ ] Add unit tests in `lib/financial/__tests__/fx-engine-and-providers.test.ts`.

### Phase 3 — Public Zero-PHI SHA-256 Verification API & `/verify` Portal (P2)
- [ ] **3.1 Public Attestation Ledger & `SECURITY DEFINER` Verification RPC**
  - [ ] Create migration `lib/supabase/migrations/20261203_public_document_attestations.sql` with `public.document_attestations` (Zero-PHI columns only) + trigger/backfill from finalized `dental_reports`, `psychology_reports`, `dental_informed_consents`, and finalized `clinical_records` / `invoices`.
  - [ ] Extend `lib/security/document-signature.ts` to support `"MEDICAL_REPORT"` and `"FISCAL_INVOICE"` document types and embed `<meta name="vitalis-signature-hash">` + verification URL into `buildPrintableReportHtmlDocument()`.
- [ ] **3.2 Open Verification REST API (`GET /api/public/verify`)**
  - [ ] Implement `app/api/public/verify/route.ts` with IP rate-limiting, constant-time SHA-256 verification, anti-enumeration check (`hash` or `code + sig`), and strict Zero-PHI JSON schema response.
- [ ] **3.3 Public Verification Portal (`/verify`)**
  - [ ] Build `app/verify/page.tsx` (accessible without login, bilingual `ES`/`EN`) supporting:
    1. URL auto-verification (`/verify?code=...&sig=...` from printed report QR/link)
    2. Manual Code + SHA-256 Hash input
    3. Client-side WebCrypto file dropzone (computes SHA-256 locally in browser without uploading PHI files to the server!)
  - [ ] Add security & Zero-PHI leakage tests in `lib/security/__tests__/public-verification.test.ts`.

### Phase 4 — Final End-to-End Regression & Documentation Sign-off
- [ ] Update `docs/financial-and-partners.md` and `docs/security-rbac-and-compliance.md` with the final deployed SQL migration order and API reference.
- [ ] Run full `pnpm typecheck` and `pnpm test` verification across all suites.
