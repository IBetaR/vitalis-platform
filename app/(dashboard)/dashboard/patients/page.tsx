/**
 * @file page.tsx
 * @description Server Component for managing patient directory and institutional
 * records with Suspense streaming and internationalization support.
 */

import "server-only"
import { Suspense } from "react"
import { redirect } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { getCurrentUserServer } from "@/lib/api/auth-server"
import { getUserById } from "@/lib/api/users"
import { getPatientsServer } from "@/lib/api/patients-server"
import { PatientsDataTable } from "@/components/patients/patients-data-table"
import { PatientsDirectorySkeleton } from "@/components/patients/patients-directory-skeleton"
import { VitalisIcon } from "@/components/ui/vitalis-icon"

async function PatientsDirectoryStream({
  userId,
  role,
}: {
  userId: string
  role: string
}) {
  const patients = await getPatientsServer(userId, role)
  return <PatientsDataTable patients={patients} />
}

export default async function PatientsPage() {
  const sessionUser = await getCurrentUserServer()
  if (!sessionUser) redirect("/login")

  const fullUser = await getUserById(sessionUser.id)
  if (!fullUser) redirect("/login")

  const t = await getTranslations("Patients")

  return (
    <div className="flex flex-col gap-6 p-2">
      <div className="flex items-center gap-3">
        <VitalisIcon name="patients" size="lg" />
        <div className="flex flex-col gap-0.5">
          <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            {t("title")}
          </h1>
          <p className="text-xs text-muted-foreground sm:text-sm">
            {t("subtitle")}
          </p>
        </div>
      </div>

      <Suspense fallback={<PatientsDirectorySkeleton />}>
        <PatientsDirectoryStream userId={fullUser.id} role={fullUser.role} />
      </Suspense>
    </div>
  )
}
