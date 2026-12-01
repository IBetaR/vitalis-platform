/**
 * @file fhir-r4-export.ts
 * @description Deterministic HL7 FHIR R4 Bundle (`type: "collection"`) builder
 * aggregating Patient, ICD-10-DA Conditions, ISO 3950 Odontogram, 2017 AAP/EFP
 * Periodontogram, Orthodontics Workup, and SHA-256 Sealed Consents.
 */

import { formatFdiCode } from "@/lib/dental/iso3950"
import { classifyPeriodontogram } from "@/lib/dental/periodontogram"
import { computeVertBiotype } from "@/lib/dental/orthodontics"
import type { PeriodontalToothRecord } from "@/lib/types/dental"

export interface FhirR4ExportInput {
  patient: {
    id: string
    full_name: string
    identification_number?: string | null
    date_of_birth?: string | null
    gender?: string | null
  }
  conditions?: Array<{
    id: string
    icd10Code: string
    display?: string | null
    recordedDate?: string | null
  }>
  odontogramEntries?: Array<{
    tooth_fdi: number
    surface: string
    condition_code?: string | null
    status: string
    icd10_code?: string | null
  }>
  odontogramRecordedAt?: string | null
  periodontalRecords?: PeriodontalToothRecord[]
  periodontalRecordedAt?: string | null
  orthodontics?: {
    molarClassRight?: string | null
    molarClassLeft?: string | null
    vertIndicator?: number | null
    totalDiscrepancyMm?: number | null
    updatedAt?: string | null
  } | null
  consents?: Array<{
    id: string
    status: string
    signed_at?: string | null
    signature_hash?: string | null
    procedure_description?: string | null
    signer_role?: string | null
  }>
  generatedAt?: string
}

export function buildFhirR4PatientBundle(input: FhirR4ExportInput) {
  const timestamp = input.generatedAt ?? new Date().toISOString()
  const entries: Array<{ fullUrl: string; resource: Record<string, unknown> }> = []

  // 1. Patient
  entries.push({
    fullUrl: `urn:uuid:${input.patient.id}`,
    resource: {
      resourceType: "Patient",
      id: input.patient.id,
      identifier: input.patient.identification_number
        ? [
            {
              system: "urn:vitalis:national-id",
              value: input.patient.identification_number,
            },
          ]
        : [],
      name: [{ text: input.patient.full_name }],
      ...(input.patient.date_of_birth
        ? { birthDate: input.patient.date_of_birth.slice(0, 10) }
        : {}),
      ...(input.patient.gender ? { gender: input.patient.gender.toLowerCase() } : {}),
    },
  })

  // 2. Conditions (WHO ICD-10-DA)
  for (const cond of input.conditions ?? []) {
    entries.push({
      fullUrl: `urn:uuid:condition-${cond.id}`,
      resource: {
        resourceType: "Condition",
        id: cond.id,
        clinicalStatus: {
          coding: [
            {
              system: "http://terminology.hl7.org/CodeSystem/condition-clinical",
              code: "active",
            },
          ],
        },
        code: {
          coding: [
            {
              system: "http://hl7.org/fhir/sid/icd-10",
              code: cond.icd10Code,
              ...(cond.display ? { display: cond.display } : {}),
            },
          ],
        },
        subject: { reference: `Patient/${input.patient.id}` },
        ...(cond.recordedDate ? { recordedDate: cond.recordedDate } : {}),
      },
    })
  }

  // 3. Observation — ISO 3950 Odontogram
  if (input.odontogramEntries && input.odontogramEntries.length > 0) {
    entries.push({
      fullUrl: `urn:uuid:odontogram-${input.patient.id}`,
      resource: {
        resourceType: "Observation",
        id: `odontogram-${input.patient.id}`,
        status: "final",
        code: {
          coding: [
            {
              system: "urn:iso:std:iso:3950",
              code: "FDI-ODONTOGRAM",
              display: "ISO 3950 FDI Dental Odontogram",
            },
          ],
        },
        subject: { reference: `Patient/${input.patient.id}` },
        effectiveDateTime: input.odontogramRecordedAt ?? timestamp,
        component: input.odontogramEntries.map((e) => ({
          code: {
            coding: [
              {
                system: "urn:iso:std:iso:3950",
                code: formatFdiCode(e.tooth_fdi),
              },
            ],
            text: `FDI ${formatFdiCode(e.tooth_fdi)} (${e.surface})`,
          },
          valueString: [
            e.condition_code ?? "FINDING",
            e.status,
            e.icd10_code ? `ICD-10:${e.icd10_code}` : null,
          ]
            .filter(Boolean)
            .join(" | "),
        })),
      },
    })
  }

  // 4. Observation — 2017 AAP/EFP Periodontogram
  if (input.periodontalRecords && input.periodontalRecords.length > 0) {
    const summary = classifyPeriodontogram(input.periodontalRecords)
    entries.push({
      fullUrl: `urn:uuid:periodontogram-${input.patient.id}`,
      resource: {
        resourceType: "Observation",
        id: `periodontogram-${input.patient.id}`,
        status: "final",
        code: {
          text: "2017 AAP/EFP Periodontal Classification",
        },
        subject: { reference: `Patient/${input.patient.id}` },
        effectiveDateTime: input.periodontalRecordedAt ?? timestamp,
        valueString: `${summary.stageLabelEn} | ${summary.gradeLabel} | MaxPD=${summary.maxPdMm}mm | MaxCAL=${summary.maxCalMm}mm | BoP=${summary.bopPercentage}% | Plaque=${summary.plaquePercentage}%`,
      },
    })
  }

  // 5. Observation — Orthodontics Workup
  if (input.orthodontics) {
    const vert = input.orthodontics.vertIndicator ?? 0
    const biotype = computeVertBiotype(vert)
    entries.push({
      fullUrl: `urn:uuid:orthodontics-${input.patient.id}`,
      resource: {
        resourceType: "Observation",
        id: `orthodontics-${input.patient.id}`,
        status: "final",
        code: {
          text: "Orthodontic Cephalometric & VTO Workup",
        },
        subject: { reference: `Patient/${input.patient.id}` },
        effectiveDateTime: input.orthodontics.updatedAt ?? timestamp,
        valueString: `Angle R=${input.orthodontics.molarClassRight ?? "CLASS_I"} L=${input.orthodontics.molarClassLeft ?? "CLASS_I"} | Biotype=${biotype} (VERT ${vert}) | TotalDiscrepancy=${input.orthodontics.totalDiscrepancyMm ?? 0}mm`,
      },
    })
  }

  // 6. Consent — Two-Party Informed Consents with SHA-256 Seal
  for (const consent of input.consents ?? []) {
    const fhirStatus =
      consent.status === "SIGNED"
        ? "active"
        : consent.status === "REVOKED" || consent.status === "DECLINED"
          ? "rejected"
          : consent.status === "EXPIRED"
            ? "inactive"
            : "proposed"

    entries.push({
      fullUrl: `urn:uuid:consent-${consent.id}`,
      resource: {
        resourceType: "Consent",
        id: consent.id,
        status: fhirStatus,
        scope: {
          coding: [
            {
              system: "http://terminology.hl7.org/CodeSystem/consentscope",
              code: "treatment",
              display: "Treatment",
            },
          ],
        },
        patient: { reference: `Patient/${input.patient.id}` },
        ...(consent.signed_at ? { dateTime: consent.signed_at } : {}),
        verification: [
          {
            verified: consent.status === "SIGNED",
            ...(consent.signed_at ? { verificationDate: consent.signed_at } : {}),
            extension: consent.signature_hash
              ? [
                  {
                    url: "urn:vitalis:sha256-seal",
                    valueString: consent.signature_hash,
                  },
                ]
              : [],
          },
        ],
      },
    })
  }

  return {
    resourceType: "Bundle",
    id: `vitalis-bundle-${input.patient.id}`,
    meta: {
      profile: ["http://hl7.org/fhir/StructureDefinition/Bundle"],
      lastUpdated: timestamp,
    },
    type: "collection",
    timestamp,
    total: entries.length,
    entry: entries,
  }
}
