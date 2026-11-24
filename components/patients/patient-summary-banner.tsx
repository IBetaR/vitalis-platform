/**
 * @file patient-summary-banner.tsx
 * @description Institutional header, corporate partner badge, actions, and
 * compact demographic + emergency contact bar for a patient profile.
 */

import Link from "next/link"
import {
  ArrowLeft,
  Building2,
  CreditCard,
  FileText,
  Mail,
  Phone,
  ShieldCheck,
} from "lucide-react"
import { PatientDetailHeader } from "@/components/patients/patient-detail-header"
import type { ComponentProps } from "react"

type PatientRecord = ComponentProps<typeof PatientDetailHeader>["patient"]

interface PatientSummaryBannerProps {
  patient: PatientRecord
  partnerName?: string | null
  isDentalSpecialist?: boolean
  actorSpecialty?: string | null
  canEditPatient?: boolean
  labels: {
    backToList: string
    partnerLabel: string
    corporateDefault: string
    emailLabel: string
    phoneLabel: string
    addressLabel: string
    emergencyContact: string
  }
}

export function PatientSummaryBanner({
  patient,
  partnerName,
  isDentalSpecialist = false,
  actorSpecialty,
  canEditPatient = true,
  labels,
}: PatientSummaryBannerProps) {
  const notAvailable = "N/A"
  const specialtyLabel = (patient.specialty || "PSYCHOLOGY").toUpperCase()

  const contactItems = [
    {
      key: "document",
      icon: CreditCard,
      label: patient.document_type || "DNI",
      value: patient.document_number || notAvailable,
      spanClass: "lg:col-span-2",
    },
    {
      key: "email",
      icon: Mail,
      label: labels.emailLabel,
      value: patient.email || notAvailable,
      spanClass: "lg:col-span-2",
    },
    {
      key: "phone",
      icon: Phone,
      label: labels.phoneLabel,
      value: patient.phone || notAvailable,
      spanClass: "lg:col-span-2",
    },
    {
      key: "address",
      icon: FileText,
      label: labels.addressLabel,
      value: patient.address || notAvailable,
      spanClass: "col-span-2 sm:col-span-1 lg:col-span-2",
    },
  ]

  const emergencyName = patient.emergency_contact_name || notAvailable
  const emergencyRelation = patient.emergency_contact_relation || notAvailable
  const emergencyPhone = patient.emergency_contact_phone || notAvailable

  return (
    <section
      aria-label={patient.full_name}
      className="flex flex-col gap-3.5 rounded-2xl border bg-card p-4 shadow-xs sm:p-5"
    >
      {/* Top Row: Back Link & Actions / Specialty */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <Link
          href="/dashboard/patients"
          className="inline-flex items-center gap-1.5 rounded-lg py-1 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{labels.backToList}</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {canEditPatient && (
            <PatientDetailHeader
              patient={patient}
              isDentalSpecialist={isDentalSpecialist}
              actorSpecialty={actorSpecialty}
            />
          )}
          <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-3 py-1 text-[11px] font-bold tracking-wide text-primary uppercase">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span>{specialtyLabel}</span>
          </span>
        </div>
      </div>

      {/* Middle Row: Patient Name & Corporate Partner Affiliation */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="min-w-0 truncate text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
          {patient.full_name}
        </h1>

        {patient.partner_id && (
          <div className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-lg border border-blue-500/20 bg-blue-500/10 px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-400">
            <Building2 className="h-3.5 w-3.5 shrink-0" />
            <span>
              {labels.partnerLabel
                .replace("{name}", partnerName || labels.corporateDefault)
                .replace(
                  "{code}",
                  patient.affiliation_code
                    ? `(${patient.affiliation_code})`
                    : ""
                )}
            </span>
          </div>
        )}
      </div>

      {/* Bottom Row: Demographic Fields & Emergency Contact */}
      <div className="grid grid-cols-2 gap-2.5 border-t pt-3 text-xs sm:grid-cols-3 lg:grid-cols-12 lg:items-stretch">
        {contactItems.map(({ key, icon: Icon, label, value, spanClass }) => (
          <div
            key={key}
            className={`min-w-0 space-y-0.5 rounded-xl bg-muted/30 px-2.5 py-2 ${spanClass}`}
          >
            <span className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
              <Icon className="h-3 w-3 shrink-0 text-primary" />
              <span className="truncate">{label}</span>
            </span>
            <p className="truncate font-semibold text-foreground" title={value}>
              {value}
            </p>
          </div>
        ))}

        <div className="col-span-2 flex min-w-0 flex-col justify-center space-y-0.5 rounded-xl border border-destructive/25 bg-destructive/5 px-3 py-2 sm:col-span-2 lg:col-span-4">
          <span className="flex items-center gap-1 text-[11px] font-bold text-destructive">
            <Phone className="h-3 w-3 shrink-0" />
            <span className="truncate">
              {labels.emergencyContact}: {emergencyName} ({emergencyRelation})
            </span>
          </span>
          <p
            className="truncate font-semibold text-foreground"
            title={emergencyPhone}
          >
            {emergencyPhone}
          </p>
        </div>
      </div>
    </section>
  )
}
