/**
 * @file page.tsx
 * @description Server Component for patient detail view with edit capabilities and internationalization support.
 */

import "server-only"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { getCurrentUserServer } from "@/lib/api/auth-server"
import { getUserById } from "@/lib/api/users"
import { getPatientByIdServer } from "@/lib/api/patients-server"
import { ClinicalRecordsTabs } from "@/components/patients/clinical-records-tabs"
import { PatientDetailHeader } from "@/components/patients/patient-detail-header"
import {
  ArrowLeft,
  FileText,
  Phone,
  ShieldCheck,
  Mail,
  CreditCard,
} from "lucide-react"

interface PatientDetailPageProps {
  params: Promise<{ id: string }>
}

export default async function PatientDetailPage({
  params,
}: PatientDetailPageProps) {
  const { id } = await params
  const sessionUser = await getCurrentUserServer()
  if (!sessionUser) redirect("/login")

  const fullUser = await getUserById(sessionUser.id)
  if (!fullUser) redirect("/login")

  const t = await getTranslations("Patients")
  const { patient, records } = await getPatientByIdServer(id)
  if (!patient) notFound()

  return (
    <div className="max-w-8xl mx-auto flex w-full flex-col gap-4 p-4 sm:gap-6 sm:p-6 lg:p-4">
      {/* 1. Cabecera Institucional, Datos Resumidos y Botón de Edición */}
      <div className="flex flex-col gap-4 rounded-2xl border bg-card p-4 shadow-sm sm:p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Link
            href="/dashboard/patients"
            className="inline-flex w-fit items-center gap-1.5 py-1 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" /> {t("backToList")}
          </Link>
          <div className="flex items-center gap-2.5">
            <PatientDetailHeader patient={patient} />
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-3.5 py-1 text-xs font-bold tracking-wide text-primary uppercase">
              <ShieldCheck className="h-3.5 w-3.5" />
              {patient.specialty || "PSYCHOLOGY"}
            </span>
          </div>
        </div>

        <div className="space-y-1">
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            {patient.full_name}
          </h1>
        </div>

        {/* Barra Compacta de Datos Demográficos y Emergencia */}
        <div className="grid grid-cols-2 gap-3 border-t pt-3 text-xs sm:grid-cols-3 lg:grid-cols-6">
          <div className="space-y-0.5">
            <span className="flex items-center gap-1 font-medium text-muted-foreground">
              <CreditCard className="h-3 w-3 text-primary" />{" "}
              {patient.document_type || "DNI"}
            </span>
            <span className="block truncate font-semibold text-foreground">
              {patient.document_number}
            </span>
          </div>

          <div className="space-y-0.5">
            <span className="flex items-center gap-1 font-medium text-muted-foreground">
              <Mail className="h-3 w-3 text-primary" /> Email
            </span>
            <span
              className="block truncate font-semibold text-foreground"
              title={patient.email || ""}
            >
              {patient.email || "N/A"}
            </span>
          </div>

          <div className="space-y-0.5">
            <span className="flex items-center gap-1 font-medium text-muted-foreground">
              <Phone className="h-3 w-3 text-primary" /> Phone
            </span>
            <span className="block truncate font-semibold text-foreground">
              {patient.phone || "N/A"}
            </span>
          </div>

          <div className="col-span-2 space-y-0.5 sm:col-span-1">
            <span className="flex items-center gap-1 font-medium text-muted-foreground">
              <FileText className="h-3 w-3 text-primary" /> Address
            </span>
            <span
              className="block truncate font-semibold text-foreground"
              title={patient.address || ""}
            >
              {patient.address || "N/A"}
            </span>
          </div>

          <div className="col-span-2 space-y-0.5 rounded-xl border border-destructive/20 bg-muted/40 p-2 sm:col-span-2">
            <span className="flex items-center gap-1 font-bold text-destructive">
              <Phone className="h-3 w-3" /> {t("emergencyContact")}:{" "}
              {patient.emergency_contact_name || "N/A"} (
              {patient.emergency_contact_relation || "N/A"})
            </span>
            <span className="block font-semibold text-foreground">
              {patient.emergency_contact_phone || "N/A"}
            </span>
          </div>
        </div>
      </div>

      {/* 2. Área Principal: Pestañas de Expedientes Clínicos */}
      <div className="w-full space-y-4">
        <div className="flex items-center justify-between px-2">
          <h2 className="flex items-center gap-2 text-lg font-bold text-muted-foreground sm:text-xl">
            <FileText className="h-5 w-5 text-primary" /> {t("clinicalHistory")}
          </h2>
          <span className="inline-flex items-center rounded-full bg-muted px-3 py-1 text-xs font-semibold text-muted-foreground">
            Total Records:{" "}
            <strong className="ml-1 text-foreground">{records.length}</strong>
          </span>
        </div>

        <ClinicalRecordsTabs records={records} />
      </div>
    </div>
  )
}
