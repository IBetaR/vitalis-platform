/**
 * @file page.tsx
 * @description Server component for individual clinical record detail inspection with server-side decryption and internationalization support.
 */

import "server-only"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { getCurrentUserServer } from "@/lib/api/auth-server"
import { getUserById } from "@/lib/api/users"
import { getClinicalRecordByIdServer } from "@/lib/api/clinical-records-server"
import { decryptClinicalData } from "@/lib/security/encryption"
import { ClinicalRecordViewer } from "@/components/dashboard/clinical-record-viewer"
import { ClinicalRecordDialog } from "@/components/clinical/clinical-record-dialog"
import { ArrowLeft, FileCheck } from "lucide-react"

interface RecordDetailPageProps {
  params: Promise<{ id: string }>
}

export default async function RecordDetailPage({
  params,
}: RecordDetailPageProps) {
  const { id } = await params
  const sessionUser = await getCurrentUserServer()
  if (!sessionUser) redirect("/login")

  const fullUser = await getUserById(sessionUser.id)
  if (!fullUser) redirect("/login")

  const t = await getTranslations("ClinicalRecordDetail")
  const rawRecord = await getClinicalRecordByIdServer(id)
  if (!rawRecord) notFound()

  // Helper to safely decrypt AES-256-GCM ciphertexts on the server
  const safeDecrypt = (text?: string) => {
    if (!text) return ""
    try {
      const aesPattern = /^[0-9a-fA-F]{24}:[0-9a-fA-F]{32}:[0-9a-fA-F]+$/
      if (aesPattern.test(text.trim())) {
        return decryptClinicalData(text)
      }
    } catch {
      // Return original text if not encrypted or decryption fails
    }
    return text
  }

  // Normalize and decrypt record fields for client components
  const decryptedDiagnosis = safeDecrypt(rawRecord.diagnosis || rawRecord.diagnosis_summary)
  const decryptedNotes = safeDecrypt(rawRecord.clinical_notes)
  const sessionNumber = rawRecord.session_number ?? rawRecord.session ?? 1
  const priceValue = rawRecord.price !== undefined ? Number(rawRecord.price) : 0
  const metadata = rawRecord.metadata || (rawRecord as any).custom_metadata || {}

  const record = {
    ...rawRecord,
    diagnosis: decryptedDiagnosis,
    diagnosis_summary: decryptedDiagnosis,
    clinical_notes: decryptedNotes,
    session_number: sessionNumber,
    session: sessionNumber,
    price: priceValue,
    service_type: rawRecord.service_type || "THERAPIES",
    metadata,
  }

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 p-6">
      <div>
        <Link
          href={`/dashboard/patients/${record.patient_id}`}
          className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> {t("backToPatient")}
        </Link>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="rounded-lg bg-primary/10 p-2 text-primary">
              <FileCheck className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">
                {t("title")}
              </h1>
              <p className="text-xs text-muted-foreground">
                {t("subtitle")}{" "}
                <span className="font-semibold text-foreground">
                  {record.patient}
                </span>
                {priceValue > 0 && (
                  <span className="ml-2 font-medium text-teal-700 dark:text-teal-400">
                    | Price: ${priceValue.toFixed(2)}
                  </span>
                )}
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-3">
            {/* Edit Clinical Record Dialog Trigger */}
            <ClinicalRecordDialog
              patientId={record.patient_id || ""}
              specialty={record.specialty}
              recordToEdit={record}
            />
            <span className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground uppercase">
              {record.specialty}
            </span>
          </div>
        </div>
      </div>

      <ClinicalRecordViewer record={record} />
    </div>
  )
}