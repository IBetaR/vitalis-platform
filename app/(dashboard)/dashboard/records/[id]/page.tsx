import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { getCurrentUserServer } from "@/lib/api/auth-server"
import { getUserById } from "@/lib/api/users"
import { getClinicalRecordByIdServer } from "@/lib/api/clinical-records-server"
import { ClinicalRecordViewer } from "@/components/dashboard/clinical-record-viewer"
import { ClinicalRecordDialog } from "@/components/clinical/clinical-record-dialog" // <-- Importar el diálogo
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

  const record = await getClinicalRecordByIdServer(id)
  if (!record) notFound()

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 p-6">
      <div>
        <Link
          href={`/dashboard/patients/${record.patient_id}`}
          className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Patient Profile
        </Link>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="rounded-lg bg-primary/10 p-2 text-primary">
              <FileCheck className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">
                Clinical Record Inspection
              </h1>
              <p className="text-xs text-muted-foreground">
                Specialized institutional evaluation record for{" "}
                <span className="font-semibold text-foreground">
                  {record.patient}
                </span>
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-3">
            {/* Botón de Edición del Registro Clínico */}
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