/**
 * @file tax-compliance.ts
 * @description Country-aware tax, IVA/VAT calculation, address resolution, and
 * compliance metadata builder for reusable invoice generation.
 */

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
  /** Percentage rate (e.g., 21 for 21% IVA). */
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
  US: {
    countryCode: "US",
    taxName: "Sales Tax / VAT",
    defaultTaxRate: 0,
    regulatoryAuthority: "IRS / State Tax Authority",
    legalNotice:
      "Commercial service invoice prepared for financial and tax reporting.",
  },
}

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
    "UNITED STATES": "US",
    USA: "US",
  }

  return map[trimmed] ?? trimmed.slice(0, 2)
}

/**
 * Resolves the governing country code from partner, patient, or practitioner address.
 */
export function resolveInvoiceCountryCode(params: {
  partnerAddress?: PartyAddressInfo | null
  patientAddress?: PartyAddressInfo | null
  practitionerAddress?: PartyAddressInfo | null
  fallbackCountry?: string
}): string {
  const candidate =
    params.partnerAddress?.countryCode ||
    params.patientAddress?.countryCode ||
    params.practitionerAddress?.countryCode ||
    params.fallbackCountry ||
    "AR"

  return normalizeCountryCode(candidate)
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

/**
 * Computes subtotal, tax amount, and total amount for a given country and tax rate.
 */
export function calculateInvoiceAmounts(params: {
  amount: number
  countryCode: string
  customTaxRate?: number | null
  pricesIncludeTax?: boolean
}) {
  const rule = getTaxRuleForCountry(params.countryCode)
  const rawRate =
    typeof params.customTaxRate === "number" &&
    Number.isFinite(params.customTaxRate) &&
    params.customTaxRate >= 0
      ? params.customTaxRate
      : rule.defaultTaxRate

  const rate = Number(rawRate.toFixed(3))
  const cleanAmount =
    Number.isFinite(Number(params.amount)) && Number(params.amount) >= 0
      ? Number(params.amount)
      : 0

  let subtotalAmount = cleanAmount
  let taxAmount = 0
  let totalAmount = cleanAmount

  if (rate > 0) {
    if (params.pricesIncludeTax) {
      totalAmount = Number(cleanAmount.toFixed(2))
      subtotalAmount = Number((totalAmount / (1 + rate / 100)).toFixed(2))
      taxAmount = Number((totalAmount - subtotalAmount).toFixed(2))
    } else {
      subtotalAmount = Number(cleanAmount.toFixed(2))
      taxAmount = Number((subtotalAmount * (rate / 100)).toFixed(2))
      totalAmount = Number((subtotalAmount + taxAmount).toFixed(2))
    }
  } else {
    subtotalAmount = Number(cleanAmount.toFixed(2))
    taxAmount = 0
    totalAmount = subtotalAmount
  }

  return {
    countryCode: rule.countryCode,
    taxName: rule.taxName,
    taxRate: rate,
    subtotalAmount,
    taxAmount,
    totalAmount,
    regulatoryAuthority: rule.regulatoryAuthority,
    legalNotice: rule.legalNotice,
  }
}
