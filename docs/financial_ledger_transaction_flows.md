# Financial Ledger & Transaction Flows

## Overview

In **Vitalis Platform**, the **Financial Ledger** is a consolidated, auditable record of all financial movements derived from clinical services, sessions, and direct clinical payments. Rather than maintaining an isolated accounting table disconnected from clinical care, every ledger entry (`public.financial_transactions`) is triggered by a validated clinical or administrative event and persisted using idempotent server actions (`app/actions/financial.ts`).

---

## Core Concepts

* **Financial Transaction (`public.financial_transactions`):** An immutable or state-tracked database record created when a clinical service is completed or a payment is recorded. Each transaction links the clinical context (service/session, patient, specialist) with payment metadata, amounts, and optional external payment gateway identifiers (`external_gateway_id`).
* **Financial Ledger:** The aggregated, role-scoped view rendered in executive and administrative views (`FinancialSummaryPanel` and the `financials` dashboard tab). It summarizes liquidity, monthly revenue, pending settlements, and historical transaction streams while enforcing Row Level Security (RLS) and Role-Based Access Control (RBAC).
* **Idempotency:** Ensures that retrying a payment submission or receiving duplicate webhook/gateway callbacks never creates duplicate entries in `public.financial_transactions`.

---

## When Financial Transactions Are Generated

A transaction is generated in `public.financial_transactions` under two primary entry points:

1. **Clinical Payment Recording (`recordClinicalPaymentAction`):** Triggered manually by an authorized practitioner, clinical assistant, or administrator when logging a patient payment for a consultation or clinical service.
2. **Service Completion Settlement (`processServiceCompletionAction`):** Executed directly when a clinical service/session is finalized, or delegated internally by `recordClinicalPaymentAction` to normalize payloads, enforce idempotency, and commit the ledger entry.

---

## End-to-End Interaction Sequence

The following sequence diagram illustrates how a user action flows through Next.js Server Actions, authentication/RBAC validation, idempotent normalization, and PostgreSQL persistence:

```mermaid
sequenceDiagram
    autonumber
    actor User as Specialist / Admin
    participant UI as Clinical / Billing UI
    participant PayAct as recordClinicalPaymentAction
    participant CompAct as processServiceCompletionAction
    participant Auth as getCurrentUserServer & RBAC
    participant DB as PostgreSQL (financial_transactions)

    User->>UI: Records payment or completes clinical service
    UI->>PayAct: Invoke recordClinicalPaymentAction(payload)
    PayAct->>Auth: Validate active session & user role
    alt Invalid session or unauthorized role
        Auth-->>PayAct: Reject request
        PayAct-->>UI: Return authorization error
    else Authorized
        PayAct->>CompAct: Delegate to processServiceCompletionAction(serviceData)
        CompAct->>CompAct: Validate schema & normalize idempotency key
        CompAct->>DB: Idempotent insert / upsert into financial_transactions
        alt Schema, constraint, or RLS failure
            DB-->>CompAct: Return txError
            CompAct-->>PayAct: Throw descriptive ledger error
            PayAct-->>UI: Display error (no duplicate entry created)
        else Persistence succeeded
            DB-->>CompAct: Confirm transaction record
            CompAct-->>PayAct: Return settled transaction data
            PayAct-->>UI: Revalidate path & refresh Financial Ledger UI
        end
    end
```

---

## Idempotency & Data Flow Architecture

To protect financial integrity across network retries and external payment gateways, `processServiceCompletionAction` branches based on the presence of an external gateway identifier:

```mermaid
flowchart TD
    A["Trigger: Clinical Service Completed or Payment Recorded"] --> B["recordClinicalPaymentAction()"]
    B --> C["processServiceCompletionAction()"]
    C --> D{"Does payload include\nexternal_gateway_id?"}
    D -- "Yes (External Gateway)" --> E["Apply unique index / onConflict\non external_gateway_id"]
    D -- "No (Manual / Internal Settlement)" --> F["Omit external key or store NULL\nto avoid partial unique index collisions"]
    E --> G["Write to public.financial_transactions"]
    F --> G
    G --> H{"Database write\nsucceeded?"}
    H -- "No" --> I["Throw controlled error &\nprevent partial state"]
    H -- "Yes" --> J["Commit immutable entry to Financial Ledger"]
    J --> K["Aggregate metrics in getDashboardData()"]
    K --> L["Render FinancialSummaryPanel & Audit Views"]
```

---

## Database & Governance Safeguards

1. **Schema & PostgREST Cache Alignment:** Any idempotency column referenced by `processServiceCompletionAction` (such as `external_gateway_id`) must exist on `public.financial_transactions` with a partial unique index (`WHERE external_gateway_id IS NOT NULL`), followed by `NOTIFY pgrst, 'reload schema';` so PostgREST recognizes the column immediately.
2. **Role-Based Access Control (RBAC) & RLS:**
   * `SYSTEM_ADMIN` and `CLINICAL_DIRECTOR` have full visibility across the institutional financial ledger.
   * `AUDITOR` roles can inspect ledger traceability and audit trails without altering clinical records.
   * `PSYCHOLOGIST` / `PHYSICIAN` roles only interact with services and settlements within their authorized clinical scope.
3. **Auditability:** Every ledger mutation and export is designed to align with `SecurityAuditLog` (`INSERT`, `UPDATE`, `EXPORT`) for institutional compliance.