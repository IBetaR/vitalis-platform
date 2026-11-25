# Financials & B2B Partners

## 1. Multi-Currency & Payment Model

- **Supported Currencies:** `USD`, `USDT`, `USDC`, `VES`, `ARS`, `COP`.
- **Payment Methods:** `CASH`, `BANK_TRANSFER`, `BINANCE`, `INSURANCE`, `CORPORATE_AGREEMENT`.
- **Service Types:** `APPOINTMENT`, `CLINICAL_REPORT`, `THERAPIES`, `ADVISORY`, `MENTORSHIP`, `RECRUITMENT_HR`, `DENTAL_PROCEDURE`, `ORTHODONTIC_TREATMENT`.

---

## 2. Ledger & Transaction Settlement Flow

```mermaid
sequenceDiagram
  participant UI as Clinical / Appointments / Quotes UI
  participant Action as Server Action (financial / appointments / dental)
  participant DB as PostgreSQL (financial_transactions)
  participant Trigger as DB Triggers

  UI->>Action: Record service payment or settle quote item
  Action->>DB: Insert/Upsert financial_transactions (unique reference_id)
  DB->>Trigger: trg_sync_financial_ledger_on_payment
  Trigger-->>DB: Update financial_ledgers balance per (owner_id, currency)
  DB->>Trigger: trg_auto_generate_invoice_on_payment
  Action-->>UI: Return transaction ID & audit confirmation
```

- **Idempotency:** `financial_transactions.reference_id` is `UNIQUE` (preventing duplicate charges per clinical record, appointment, or quote line), and `external_gateway_id` has a partial unique index for gateway webhook deduplication.
- **Profile Financial Analytics (`lib/financial/analytics.ts`, `app/actions/financial-profile.ts`):** Computes period windows (`day`, `week`, `month`, `custom`), settled earnings vs. pending receivables grouped by currency, and payment method breakdowns. Non-executive practitioners are strictly scoped to their own `owner_id` / `practitioner_id` (cross-profile attempts log `FORBIDDEN_ACCESS`).

---

## 3. Country-Aware Fiscal Invoicing (`lib/financial/tax-compliance.ts`)

`generateTransactionInvoiceAction` (`app/actions/financial.ts`) generates reusable fiscal invoice records in `public.invoices` with a partial unique index on `source_transaction_id`:

| Country | Tax | Default Rate | Authority |
| :--- | :--- | :---: | :--- |
| `AR` | IVA | 21% | ARCA / AFIP |
| `CO` | IVA | 19% | DIAN |
| `MX` | IVA | 16% | SAT |
| `CL` | IVA | 19% | SII |
| `UY` | IVA | 22% | DGI |
| `VE` | IVA | 16% | SENIAT |
| `US` | Sales Tax / VAT | 0% | IRS / State Tax Authority |

Governing country is resolved in priority order: Partner address → Patient address → Practitioner address → fallback (`AR`). Both tax-inclusive and tax-exclusive calculations store `subtotal_amount`, `tax_amount`, `total_amount`, itemized `line_items jsonb`, and `compliance_snapshot jsonb`.

---

## 4. B2B Partner Organizations & Batch Billing

Managed at `/dashboard/clients` (`app/actions/partners.ts`, `lib/api/partners-server.ts`, `components/partners/*`):

- **Entity Types (`partner_organizations`):** `INDIVIDUAL`, `CLINIC`, `HOSPITAL`, `SCHOOL`, `COMPANY`, `GOVERNMENT`, `CONSULTANCY`.
- **Patient Affiliation:** Patients link via `patients.partner_id` + `affiliation_code`. Corporate services flag `financial_transactions.is_corporate_billing = true` and `billed_to_partner_id`.
- **Atomic Monthly Batch Invoicing:** `generateBatchInvoiceAction()` invokes PostgreSQL RPC `generate_partner_invoice_atomic(p_partner_id, p_due_date)`, locking unbilled corporate transactions atomically and linking them to a generated partner batch invoice.

---

## 5. Planned Integrations (Roadmap — Not Yet Implemented)

To keep documentation aligned with actual code, the following items are tracked as future roadmap work rather than active features:
- **External Payment Webhooks:** Live Binance Pay checkout & signed webhook endpoint (`createBinancePayOrderAction` currently uses a mock checkout URL).
- **Omnichannel Scheduling & Notifications:** Google Calendar sync, transactional email/WhatsApp reminders, and OTP magic links for non-portal patient consents.
- **Document Storage & Export:** Private Supabase Storage buckets for signed consent PDFs and practitioner license certificates, plus server-side DOCX/PDF clinical report export routes.
