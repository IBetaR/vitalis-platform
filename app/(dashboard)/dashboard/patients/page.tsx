import { getCurrentUserServer } from "@/lib/api/auth-server"
import { getUserById } from "@/lib/api/users"
import { getPatientsServer } from "@/lib/api/patients-server"
import { PatientsDataTable } from "@/components/patients/patients-data-table"
import { redirect } from "next/navigation"

export default async function PatientsPage() {
  const sessionUser = await getCurrentUserServer()
  if (!sessionUser) redirect("/login")

  const fullUser = await getUserById(sessionUser.id)
  if (!fullUser) redirect("/login")

  const patients = await getPatientsServer(fullUser.id, fullUser.role)

  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight">
          Patient Management
        </h1>
        <p className="text-sm text-muted-foreground">
          Institutional directory of patients, legal identification records, and
          clinical files.
        </p>
      </div>

      <PatientsDataTable patients={patients} />
    </div>
  )
}
