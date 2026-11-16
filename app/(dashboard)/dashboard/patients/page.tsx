/**
 * @file page.tsx
 * @description Server Component for managing patient directory and institutional records with internationalization support.
 */

import "server-only"
import { redirect } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { getCurrentUserServer } from "@/lib/api/auth-server"
import { getUserById } from "@/lib/api/users"
import { getPatientsServer } from "@/lib/api/patients-server"
import { PatientsDataTable } from "@/components/patients/patients-data-table"

export default async function PatientsPage() {
  const sessionUser = await getCurrentUserServer()
  if (!sessionUser) redirect("/login")

  const fullUser = await getUserById(sessionUser.id)
  if (!fullUser) redirect("/login")

  const t = await getTranslations("Patients")
  const patients = await getPatientsServer(fullUser.id, fullUser.role)

  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      <PatientsDataTable patients={patients} />
    </div>
  )
}
