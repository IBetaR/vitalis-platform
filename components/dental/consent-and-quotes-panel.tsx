"use client"

/**
 * @file consent-and-quotes-panel.tsx
 * @description Backwards-compatible wrapper composing the dedicated
 * `DentalConsentsPanel` and `DentalQuotesPanel` components.
 */

import React from "react"
import { DentalConsentsPanel } from "@/components/dental/dental-consents-panel"
import { DentalQuotesPanel } from "@/components/dental/dental-quotes-panel"
import type {
  DentalBillingPartnerOption,
  DentalInformedConsent,
  DentalProcedureTariff,
  DentalTreatmentQuote,
} from "@/lib/types/dental"

export interface ConsentAndQuotesPanelProps {
  dentalRecordId: string
  patientId: string
  defaultPatientName: string
  defaultIdentificationNumber?: string
  defaultPractitionerName: string
  defaultPractitionerLicenseCode?: string
  defaultTreatmentPlace?: string
  consents: DentalInformedConsent[]
  quotes: DentalTreatmentQuote[]
  tariffs: DentalProcedureTariff[]
  partners?: DentalBillingPartnerOption[]
  defaultPartnerId?: string | null
  locale?: "en" | "es"
  onUpdated?: () => void
}

export function ConsentAndQuotesPanel({
  dentalRecordId,
  patientId,
  defaultPatientName,
  defaultIdentificationNumber = "",
  defaultPractitionerName,
  defaultPractitionerLicenseCode = "",
  defaultTreatmentPlace,
  consents,
  quotes,
  tariffs,
  partners,
  defaultPartnerId,
  onUpdated,
}: ConsentAndQuotesPanelProps) {
  return (
    <div className="grid gap-6 text-foreground lg:grid-cols-2">
      <DentalConsentsPanel
        dentalRecordId={dentalRecordId}
        patientId={patientId}
        defaultPatientName={defaultPatientName}
        defaultIdentificationNumber={defaultIdentificationNumber}
        defaultPractitionerName={defaultPractitionerName}
        defaultPractitionerLicenseCode={defaultPractitionerLicenseCode}
        defaultTreatmentPlace={defaultTreatmentPlace}
        consents={consents}
        onUpdated={onUpdated}
      />
      <DentalQuotesPanel
        dentalRecordId={dentalRecordId}
        patientId={patientId}
        quotes={quotes}
        tariffs={tariffs}
        partners={partners}
        defaultPartnerId={defaultPartnerId}
        onUpdated={onUpdated}
      />
    </div>
  )
}
