/**
 * @file regulatory-registries.ts
 * @description ISO-2 country catalog, health ministry authorities, specialty-scoped
 * credential types/scopes (Psychology, Dental/Orthodontics, Medical/Surgery/Internal Medicine),
 * and external registry connectors.
 */

export type LicenseSpecialtyCategory =
  "PSYCHOLOGY" | "DENTAL" | "MEDICAL" | "ALL"

export interface CredentialTypeOption {
  value: string
  labelKey: string
  categories: readonly ("PSYCHOLOGY" | "DENTAL" | "MEDICAL")[]
  defaultScopeKey: string
}

export interface CountryRegistryConfig {
  code: string
  nameEs: string
  nameEn: string
  defaultJurisdictionEs: string
  defaultJurisdictionEn: string
  defaultIssuingBody: string
  defaultVerificationUrl: string
  registries: Array<{
    value: string
    labelKey: string
    categories: readonly ("PSYCHOLOGY" | "DENTAL" | "MEDICAL")[]
    defaultIssuingBody: string
    verificationUrl: string
  }>
}

export const CREDENTIAL_TYPE_OPTIONS: readonly CredentialTypeOption[] = [
  // Psychology & Neurodevelopment
  {
    value: "FPV_LICENSE",
    labelKey: "FPV_LICENSE",
    categories: ["PSYCHOLOGY"],
    defaultScopeKey: "psychologyClinical",
  },
  {
    value: "NEURODEVELOPMENT_CREDENTIAL",
    labelKey: "NEURODEVELOPMENT_CREDENTIAL",
    categories: ["PSYCHOLOGY", "MEDICAL"],
    defaultScopeKey: "neurodevelopment",
  },
  // Dental & Orthodontics
  {
    value: "DENTAL_COLLEGE_LICENSE",
    labelKey: "DENTAL_COLLEGE_LICENSE",
    categories: ["DENTAL"],
    defaultScopeKey: "dentistryGeneral",
  },
  {
    value: "ORTHODONTICS_SPECIALTY",
    labelKey: "ORTHODONTICS_SPECIALTY",
    categories: ["DENTAL"],
    defaultScopeKey: "orthodontics",
  },
  // Medical (General Medicine, Internal Medicine, Surgery, Pediatrics)
  {
    value: "SACS_MPPS",
    labelKey: "SACS_MPPS",
    categories: ["PSYCHOLOGY", "DENTAL", "MEDICAL"],
    defaultScopeKey: "generalMedicine",
  },
  {
    value: "GENERAL_MEDICINE_LICENSE",
    labelKey: "GENERAL_MEDICINE_LICENSE",
    categories: ["MEDICAL"],
    defaultScopeKey: "generalMedicine",
  },
  {
    value: "INTERNAL_MEDICINE_BOARD",
    labelKey: "INTERNAL_MEDICINE_BOARD",
    categories: ["MEDICAL"],
    defaultScopeKey: "internalMedicine",
  },
  {
    value: "SURGERY_SPECIALTY_BOARD",
    labelKey: "SURGERY_SPECIALTY_BOARD",
    categories: ["MEDICAL"],
    defaultScopeKey: "surgery",
  },
  {
    value: "PEDIATRICS_BOARD",
    labelKey: "PEDIATRICS_BOARD",
    categories: ["MEDICAL"],
    defaultScopeKey: "pediatrics",
  },
  // Cross-specialty / National registrations
  {
    value: "NATIONAL_MATRICULA",
    labelKey: "NATIONAL_MATRICULA",
    categories: ["PSYCHOLOGY", "DENTAL", "MEDICAL"],
    defaultScopeKey: "generalMedicine",
  },
  {
    value: "PROVINCIAL_MATRICULA",
    labelKey: "PROVINCIAL_MATRICULA",
    categories: ["PSYCHOLOGY", "DENTAL", "MEDICAL"],
    defaultScopeKey: "generalMedicine",
  },
] as const

export const SCOPE_PRESET_KEYS = [
  "psychologyClinical",
  "neurodevelopment",
  "dentistryGeneral",
  "orthodontics",
  "generalMedicine",
  "internalMedicine",
  "surgery",
  "pediatrics",
] as const

export const COUNTRY_REGISTRIES: readonly CountryRegistryConfig[] = [
  {
    code: "VE",
    nameEs: "Venezuela (VE)",
    nameEn: "Venezuela (VE)",
    defaultJurisdictionEs: "República Bolivariana de Venezuela",
    defaultJurisdictionEn: "Bolivarian Republic of Venezuela",
    defaultIssuingBody:
      "Ministerio del Poder Popular para la Salud (MPPS) - SACS",
    defaultVerificationUrl: "http://www.sacs.gob.ve",
    registries: [
      {
        value: "SACS_MPPS",
        labelKey: "sacsMpps",
        categories: ["PSYCHOLOGY", "DENTAL", "MEDICAL"],
        defaultIssuingBody:
          "Ministerio del Poder Popular para la Salud (MPPS) - SACS",
        verificationUrl: "http://www.sacs.gob.ve",
      },
      {
        value: "FPV_REGISTRY",
        labelKey: "fpvRegistry",
        categories: ["PSYCHOLOGY"],
        defaultIssuingBody: "Federación de Psicólogos de Venezuela (F.P.V.)",
        verificationUrl: "https://fpv.org.ve",
      },
      {
        value: "COV_REGISTRY",
        labelKey: "covRegistry",
        categories: ["DENTAL"],
        defaultIssuingBody: "Colegio de Odontólogos de Venezuela (C.O.V.)",
        verificationUrl: "https://www.elcov.org",
      },
      {
        value: "FMM_REGISTRY",
        labelKey: "fmmRegistry",
        categories: ["MEDICAL"],
        defaultIssuingBody: "Federación Médica Venezolana (F.M.V.) / MPPS",
        verificationUrl: "http://www.sacs.gob.ve",
      },
    ],
  },
  {
    code: "AR",
    nameEs: "Argentina (AR)",
    nameEn: "Argentina (AR)",
    defaultJurisdictionEs: "República Argentina",
    defaultJurisdictionEn: "Argentine Republic",
    defaultIssuingBody: "Ministerio de Salud de la Nación - SISA / REFES",
    defaultVerificationUrl: "https://sisa.msal.gov.ar",
    registries: [
      {
        value: "SISA_REFES",
        labelKey: "sisaRefes",
        categories: ["PSYCHOLOGY", "DENTAL", "MEDICAL"],
        defaultIssuingBody: "Ministerio de Salud de la Nación - SISA / REFES",
        verificationUrl: "https://sisa.msal.gov.ar",
      },
      {
        value: "FEVA_COLEGIO_AR",
        labelKey: "colegioAr",
        categories: ["PSYCHOLOGY", "DENTAL", "MEDICAL"],
        defaultIssuingBody:
          "Colegio Profesional / Ministerio de Salud Provincial",
        verificationUrl: "https://sisa.msal.gov.ar",
      },
    ],
  },
  {
    code: "CO",
    nameEs: "Colombia (CO)",
    nameEn: "Colombia (CO)",
    defaultJurisdictionEs: "República de Colombia",
    defaultJurisdictionEn: "Republic of Colombia",
    defaultIssuingBody: "Ministerio de Salud y Protección Social - ReTHUS",
    defaultVerificationUrl:
      "https://web.sispro.gov.co/THS/Cliente/ConsultasPublicas/ConsultaPublicaDeTHXIdentificacion.aspx",
    registries: [
      {
        value: "RETHUS_CO",
        labelKey: "rethusCo",
        categories: ["PSYCHOLOGY", "DENTAL", "MEDICAL"],
        defaultIssuingBody: "Ministerio de Salud y Protección Social - ReTHUS",
        verificationUrl:
          "https://web.sispro.gov.co/THS/Cliente/ConsultasPublicas/ConsultaPublicaDeTHXIdentificacion.aspx",
      },
      {
        value: "COLPSIC_CO",
        labelKey: "colpsicCo",
        categories: ["PSYCHOLOGY"],
        defaultIssuingBody: "Colegio Colombiano de Psicólogos (COLPSIC)",
        verificationUrl: "https://www.colpsic.org.co",
      },
    ],
  },
  {
    code: "CL",
    nameEs: "Chile (CL)",
    nameEn: "Chile (CL)",
    defaultJurisdictionEs: "República de Chile",
    defaultJurisdictionEn: "Republic of Chile",
    defaultIssuingBody:
      "Superintendencia de Salud - Registro Nacional de Prestadores Individuales (RNPI)",
    defaultVerificationUrl: "https://rnpi.superdesalud.gob.cl",
    registries: [
      {
        value: "RNPI_CL",
        labelKey: "rnpiCl",
        categories: ["PSYCHOLOGY", "DENTAL", "MEDICAL"],
        defaultIssuingBody:
          "Superintendencia de Salud - Registro Nacional de Prestadores Individuales (RNPI)",
        verificationUrl: "https://rnpi.superdesalud.gob.cl",
      },
    ],
  },
  {
    code: "PE",
    nameEs: "Perú (PE)",
    nameEn: "Peru (PE)",
    defaultJurisdictionEs: "República del Perú",
    defaultJurisdictionEn: "Republic of Peru",
    defaultIssuingBody:
      "Ministerio de Salud del Perú (MINSA) / Colegio Profesional",
    defaultVerificationUrl: "https://www.gob.pe/minsa",
    registries: [
      {
        value: "MINSA_PE",
        labelKey: "minsaPe",
        categories: ["PSYCHOLOGY", "DENTAL", "MEDICAL"],
        defaultIssuingBody:
          "Ministerio de Salud del Perú (MINSA) - Registro Nacional",
        verificationUrl: "https://www.gob.pe/minsa",
      },
    ],
  },
  {
    code: "BR",
    nameEs: "Brasil (BR)",
    nameEn: "Brazil (BR)",
    defaultJurisdictionEs: "República Federativa do Brasil",
    defaultJurisdictionEn: "Federative Republic of Brazil",
    defaultIssuingBody: "Ministério da Saúde - CNES / Conselho Regional",
    defaultVerificationUrl: "https://cnes.datasus.gov.br",
    registries: [
      {
        value: "CNES_BR",
        labelKey: "cnesBr",
        categories: ["PSYCHOLOGY", "DENTAL", "MEDICAL"],
        defaultIssuingBody:
          "Ministério da Saúde - CNES / Conselho Profissional",
        verificationUrl: "https://cnes.datasus.gov.br",
      },
    ],
  },
  {
    code: "UY",
    nameEs: "Uruguay (UY)",
    nameEn: "Uruguay (UY)",
    defaultJurisdictionEs: "República Oriental del Uruguay",
    defaultJurisdictionEn: "Eastern Republic of Uruguay",
    defaultIssuingBody:
      "Ministerio de Salud Pública (MSP) - Habilitación Profesional",
    defaultVerificationUrl: "https://www.gub.uy/ministerio-salud-publica",
    registries: [
      {
        value: "MSP_UY",
        labelKey: "mspUy",
        categories: ["PSYCHOLOGY", "DENTAL", "MEDICAL"],
        defaultIssuingBody: "Ministerio de Salud Pública (MSP) - Uruguay",
        verificationUrl: "https://www.gub.uy/ministerio-salud-publica",
      },
    ],
  },
  {
    code: "PY",
    nameEs: "Paraguay (PY)",
    nameEn: "Paraguay (PY)",
    defaultJurisdictionEs: "República del Paraguay",
    defaultJurisdictionEn: "Republic of Paraguay",
    defaultIssuingBody:
      "Ministerio de Salud Pública y Bienestar Social (MSPBS)",
    defaultVerificationUrl: "https://www.mspbs.gov.py",
    registries: [
      {
        value: "MSPBS_PY",
        labelKey: "mspbsPy",
        categories: ["PSYCHOLOGY", "DENTAL", "MEDICAL"],
        defaultIssuingBody:
          "Ministerio de Salud Pública y Bienestar Social (MSPBS)",
        verificationUrl: "https://www.mspbs.gov.py",
      },
    ],
  },
  {
    code: "US",
    nameEs: "Estados Unidos (US)",
    nameEn: "United States (US)",
    defaultJurisdictionEs: "Estados Unidos de América",
    defaultJurisdictionEn: "United States of America",
    defaultIssuingBody: "National Provider Identifier (NPPES / State Board)",
    defaultVerificationUrl: "https://npiregistry.cms.hhs.gov",
    registries: [
      {
        value: "NPPES_NPI",
        labelKey: "nppesUs",
        categories: ["PSYCHOLOGY", "DENTAL", "MEDICAL"],
        defaultIssuingBody: "CMS NPPES National Provider Registry",
        verificationUrl: "https://npiregistry.cms.hhs.gov",
      },
    ],
  },
] as const

export function getCountryRegistryConfig(
  countryCode?: string | null
): CountryRegistryConfig {
  const upper = (countryCode ?? "VE").trim().toUpperCase()
  return (
    COUNTRY_REGISTRIES.find((c) => c.code === upper) ?? COUNTRY_REGISTRIES[0]
  )
}

export function resolveSpecialtyCategory(
  role?: string | null,
  specialty?: string | null,
  isAdminOrCompliance = false
): LicenseSpecialtyCategory {
  if (isAdminOrCompliance) return "ALL"

  const combined = `${role ?? ""} ${specialty ?? ""}`.trim().toUpperCase()
  if (/DENT|ODONT|ORTHO/.test(combined)) return "DENTAL"
  if (/PSYCH|NEURO/.test(combined)) return "PSYCHOLOGY"
  if (/MEDIC|SURG|INTERN|PEDIAT|PHYSICIAN|DOCTOR/.test(combined)) {
    return "MEDICAL"
  }
  return "ALL"
}

export function getFilteredCredentialTypes(
  category: LicenseSpecialtyCategory
): readonly CredentialTypeOption[] {
  if (category === "ALL") return CREDENTIAL_TYPE_OPTIONS
  return CREDENTIAL_TYPE_OPTIONS.filter((opt) =>
    (opt.categories as readonly string[]).includes(category)
  )
}
