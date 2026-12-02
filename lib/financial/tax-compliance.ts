/**
 * @file tax-compliance.ts
 * @description Country-aware tax, IVA/VAT calculation, fiscal/healthcare regime
 * resolution (General VAT vs Monotributo vs Healthcare Exempt), penny-exact
 * multi-line invoice reconciliation, and compliance metadata helpers.
 */

import type { InvoiceLineItemRecord } from "@/lib/types/financial-analytics"

export type NormalizedTaxRegime =
  | "GENERAL"
  | "MONOTRIBUTO"
  | "EXEMPT_HEALTHCARE"
  | "SIMPLIFIED"

export interface PartyAddressInfo {
  name: string | null
  taxId?: string | null
  taxCondition?: string | null
  countryCode?: string | null
  stateOrProvince?: string | null
  city?: string | null
  postalCode?: string | null
  addressLine?: string | null
}

export interface TaxRuleConfig {
  countryCode: string
  taxName: string
  /** Standard VAT/IVA percentage rate (e.g., 21 for 21% IVA). */
  defaultTaxRate: number
  regulatoryAuthority: string
  legalNotice: string
}

const COUNTRY_TAX_RULES: Record<string, TaxRuleConfig> = {
  AR: {
    countryCode: "AR",
    taxName: "IVA",
    defaultTaxRate: 21,
    regulatoryAuthority: "ARCA / AFIP",
    legalNotice:
      "Fiscal invoice record generated for tax, accounting, and audit compliance.",
  },
  CO: {
    countryCode: "CO",
    taxName: "IVA",
    defaultTaxRate: 19,
    regulatoryAuthority: "DIAN",
    legalNotice: "Billing record prepared for DIAN tax and compliance audit.",
  },
  MX: {
    countryCode: "MX",
    taxName: "IVA",
    defaultTaxRate: 16,
    regulatoryAuthority: "SAT",
    legalNotice:
      "Tax billing record prepared for SAT and accounting compliance.",
  },
  CL: {
    countryCode: "CL",
    taxName: "IVA",
    defaultTaxRate: 19,
    regulatoryAuthority: "SII",
    legalNotice:
      "Tax billing record prepared for SII and financial compliance audit.",
  },
  UY: {
    countryCode: "UY",
    taxName: "IVA",
    defaultTaxRate: 22,
    regulatoryAuthority: "DGI",
    legalNotice:
      "Tax billing record prepared for DGI and accounting compliance.",
  },
  VE: {
    countryCode: "VE",
    taxName: "IVA",
    defaultTaxRate: 16,
    regulatoryAuthority: "SENIAT",
    legalNotice:
      "Fiscal billing record prepared for SENIAT and audit compliance.",
  },
  PE: {
    countryCode: "PE",
    taxName: "IGV",
    defaultTaxRate: 18,
    regulatoryAuthority: "SUNAT",
    legalNotice:
      "Fiscal billing record prepared for SUNAT and accounting compliance.",
  },
  ES: {
    countryCode: "ES",
    taxName: "IVA",
    defaultTaxRate: 21,
    regulatoryAuthority: "AEAT",
    legalNotice:
      "Fiscal billing record prepared for AEAT and accounting compliance.",
  },
  BR: {
    countryCode: "BR",
    taxName: "ISS / Tributos",
    defaultTaxRate: 0,
    regulatoryAuthority: "Receita Federal / Prefeitura",
    legalNotice:
      "Fiscal service billing record prepared for tax and audit compliance.",
  },
  US: {
    countryCode: "US",
    taxName: "Sales Tax / VAT",
    defaultTaxRate: 0,
    regulatoryAuthority: "IRS / State Tax Authority",
    legalNotice:
      "Commercial service invoice prepared for financial and tax reporting.",
  },
}

const ZERO_RATED_REGIME_TOKENS = new Set([
  "MONOTRIBUTO",
  "MONOTRIBUTISTA",
  "EXENTO",
  "EXEMPT",
  "IVA_EXENTO",
  "EXEMPT_HEALTHCARE",
  "HEALTH_EXEMPT",
  "NO_RESPONSABLE",
  "REGIMEN_SIMPLIFICADO",
  "SIMPLIFIED",
])

/**
 * Normalizes a 2-letter ISO country code or country name into uppercase ISO-2.
 */
export function normalizeCountryCode(raw?: string | null): string {
  if (!raw) return "AR"
  const trimmed = raw.trim().toUpperCase()
  if (trimmed.length === 2) return trimmed

  const map: Record<string, string> = {
    ARGENTINA: "AR",
    COLOMBIA: "CO",
    MEXICO: "MX",
    MÉXICO: "MX",
    CHILE: "CL",
    URUGUAY: "UY",
    VENEZUELA: "VE",
    PERU: "PE",
    PERÚ: "PE",
    SPAIN: "ES",
    ESPAÑA: "ES",
    BRAZIL: "BR",
    BRASIL: "BR",
    "UNITED STATES": "US",
    USA: "US",
  }

  return map[trimmed] ?? trimmed.slice(0, 2)
}

/**
 * Resolves the governing country code from partner, patient, or practitioner address,
 * or an explicit record country code.
 */
export function resolveInvoiceCountryCode(params: {
  explicitCountryCode?: string | null
  partnerAddress?: PartyAddressInfo | null
  patientAddress?: PartyAddressInfo | null
  practitionerAddress?: PartyAddressInfo | null
  fallbackCountry?: string
}): string {
  const candidate =
    params.explicitCountryCode ||
    params.partnerAddress?.countryCode ||
    params.patientAddress?.countryCode ||
    params.practitionerAddress?.countryCode ||
    params.fallbackCountry ||
    "AR"

  return normalizeCountryCode(candidate)
}

/**
 * Resolves normalized tax regime from practitioner/clinic `tax_regime`, `tax_condition`,
 * or explicit healthcare VAT-exemption flags.
 */
export function resolveEffectiveTaxRegime(params?: {
  taxRegime?: string | null
  taxCondition?: string | null
  isHealthcareExempt?: boolean
}): NormalizedTaxRegime {
  if (params?.isHealthcareExempt) {
    return "EXEMPT_HEALTHCARE"
  }

  const candidates = [params?.taxRegime, params?.taxCondition]
    .map((v) =>
      String(v ?? "")
        .trim()
        .toUpperCase()
        .replace(/[\s-]+/g, "_")
    )
    .filter(Boolean)

  for (const token of candidates) {
    if (token.includes("MONOTRIBUT")) return "MONOTRIBUTO"
    if (token.includes("SIMPLIFICAD") || token === "SIMPLIFIED") {
      return "SIMPLIFIED"
    }
    if (
      ZERO_RATED_REGIME_TOKENS.has(token) ||
      token.includes("EXENT") ||
      token.includes("EXEMPT") ||
      token.includes("NO_RESPONSABLE")
    ) {
      return "EXEMPT_HEALTHCARE"
    }
  }

  return "GENERAL"
}

/**
 * Returns the tax configuration for a country code.
 */
export function getTaxRuleForCountry(countryCode: string): TaxRuleConfig {
  const code = normalizeCountryCode(countryCode)
  return (
    COUNTRY_TAX_RULES[code] ?? {
      countryCode: code,
      taxName: "IVA / VAT",
      defaultTaxRate: 0,
      regulatoryAuthority: "National Tax Authority",
      legalNotice:
        "Invoice generated for legal, tax, compliance, and financial audit control.",
    }
  )
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

/**
 * Computes subtotal, tax amount, and total amount for a given country, fiscal regime,
 * and optional custom tax override.
 *
 * Invariant guaranteed: `roundMoney(subtotalAmount + taxAmount) === totalAmount`.
 */
export function calculateInvoiceAmounts(params: {
  amount: number
  countryCode: string
  taxRegime?: string | null
  taxCondition?: string | null
  isHealthcareExempt?: boolean
  customTaxRate?: number | null
  pricesIncludeTax?: boolean
}) {
  const rule = getTaxRuleForCountry(params.countryCode)
  const resolvedRegime = resolveEffectiveTaxRegime({
    taxRegime: params.taxRegime,
    taxCondition: params.taxCondition,
    isHealthcareExempt: params.isHealthcareExempt,
  })

  const isZeroRatedRegime =
    resolvedRegime === "MONOTRIBUTO" ||
    resolvedRegime === "EXEMPT_HEALTHCARE" ||
    resolvedRegime === "SIMPLIFIED"

  const hasExplicitCustomRate =
    typeof params.customTaxRate === "number" &&
    Number.isFinite(params.customTaxRate) &&
    params.customTaxRate >= 0

  const rawRate = hasExplicitCustomRate
    ? (params.customTaxRate as number)
    : isZeroRatedRegime
      ? 0
      : rule.defaultTaxRate

  const rate = Number(rawRate.toFixed(3))
  const cleanAmount =
    Number.isFinite(Number(params.amount)) && Number(params.amount) >= 0
      ? roundMoney(Number(params.amount))
      : 0

  let subtotalAmount = cleanAmount
  let taxAmount = 0
  let totalAmount = cleanAmount

  if (rate > 0) {
    if (params.pricesIncludeTax) {
      totalAmount = cleanAmount
      subtotalAmount = roundMoney(totalAmount / (1 + rate / 100))
      taxAmount = roundMoney(totalAmount - subtotalAmount)
    } else {
      subtotalAmount = cleanAmount
      taxAmount = roundMoney(subtotalAmount * (rate / 100))
      totalAmount = roundMoney(subtotalAmount + taxAmount)
    }
  } else {
    subtotalAmount = cleanAmount
    taxAmount = 0
    totalAmount = subtotalAmount
  }

  const effectiveTaxName =
    rate === 0 && isZeroRatedRegime
      ? resolvedRegime === "MONOTRIBUTO"
        ? `${rule.taxName} (Monotributo 0%)`
        : `${rule.taxName} Exento`
      : rule.taxName

  return {
    countryCode: rule.countryCode,
    taxRegime: resolvedRegime,
    taxName: effectiveTaxName,
    taxRate: rate,
    subtotalAmount,
    taxAmount,
    totalAmount,
    regulatoryAuthority: rule.regulatoryAuthority,
    legalNotice: rule.legalNotice,
  }
}

export interface RawInvoiceLineInput {
  description: string
  quantity?: number
  unitSubtotal?: number
}

/**
 * Builds `InvoiceLineItemRecord[]` and reconciles any `$0.01` rounding remainder
 * on the final line item so that line-item sums match invoice header totals to the cent.
 */
export function buildPennyReconciledInvoiceLines(params: {
  rawItems?: RawInvoiceLineInput[] | null
  fallbackDescription: string
  subtotalAmount: number
  taxRate: number
  taxAmount: number
  totalAmount: number
}): InvoiceLineItemRecord[] {
  const items =
    params.rawItems && params.rawItems.length > 0
      ? params.rawItems
      : [
          {
            description: params.fallbackDescription,
            quantity: 1,
            unitSubtotal: params.subtotalAmount,
          },
        ]

  const hasExplicitUnitSubtotals = items.every(
    (it) =>
      typeof it.unitSubtotal === "number" && Number.isFinite(it.unitSubtotal)
  )

  const out: InvoiceLineItemRecord[] = items.map((item) => {
    const qty =
      Number.isFinite(Number(item.quantity)) && Number(item.quantity) > 0
        ? Number(item.quantity)
        : 1
    const rawUnitSub =
      typeof item.unitSubtotal === "number" &&
      Number.isFinite(item.unitSubtotal)
        ? item.unitSubtotal
        : params.subtotalAmount / (items.length * qty)

    const lineSubtotal = roundMoney(rawUnitSub * qty)
    const lineTax = roundMoney(lineSubtotal * (params.taxRate / 100))
    const lineTotal = roundMoney(lineSubtotal + lineTax)

    return {
      description: item.description?.trim() || params.fallbackDescription,
      quantity: qty,
      unit_subtotal: roundMoney(rawUnitSub),
      tax_rate: params.taxRate,
      tax_amount: lineTax,
      line_total: lineTotal,
    }
  })

  // Reconcile 1-cent rounding differences when items represent a decomposition of header subtotal/total
  if (!hasExplicitUnitSubtotals && out.length > 0) {
    const sumTax = roundMoney(out.reduce((acc, l) => acc + l.tax_amount, 0))
    const sumTotal = roundMoney(out.reduce((acc, l) => acc + l.line_total, 0))
    const taxDiff = roundMoney(params.taxAmount - sumTax)
    const totalDiff = roundMoney(params.totalAmount - sumTotal)

    if (Math.abs(taxDiff) <= 0.05 || Math.abs(totalDiff) <= 0.05) {
      const lastIdx = out.length - 1
      const last = out[lastIdx]
      out[lastIdx] = {
        ...last,
        tax_amount: roundMoney(Math.max(0, last.tax_amount + taxDiff)),
        line_total: roundMoney(Math.max(0, last.line_total + totalDiff)),
      }
    }
  }

  return out
}
