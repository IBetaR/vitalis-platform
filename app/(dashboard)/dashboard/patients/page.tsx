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
import {
  hasExecutiveClinicalAccess,
  resolveCrudScope,
  resolveSpecialtyCluster,
} from "@/lib/auth/permissions"
import { PatientsDataTable } from "@/components/patients/patients-data-table"
import { PatientsDirectorySkeleton } from "@/components/patients/patients-directory-skeleton"
import { VitalisIcon } from "@/components/ui/vitalis-icon"

async function PatientsDirectoryStream({
  userId,
  role,
  canCreate,
  specialtyCluster,
  isExecutive,
}: {
  userId: string
  role: string
  canCreate: boolean
  specialtyCluster: ReturnType<typeof resolveSpecialtyCluster>
  isExecutive: boolean
}) {
  const patients = await getPatientsServer(userId, role)
  return (
    <PatientsDataTable
      patients={patients}
      canCreate={canCreate}
      specialtyCluster={specialtyCluster}
      isExecutive={isExecutive}
    />
  )
}

export default async function PatientsPage() {
  const sessionUser = await getCurrentUserServer()
  if (!sessionUser) redirect("/login")

  const fullUser = await getUserById(sessionUser.id)
  if (!fullUser) redirect("/login")

  const t = await getTranslations("Patients")

  const actorContext = {
    id: fullUser.id,
    role: fullUser.role,
    specialty: fullUser.specialty,
    specialties: fullUser.specialties,
    is_active: fullUser.is_active,
    is_department_head: fullUser.is_department_head,
  }

  const patientsScope = resolveCrudScope(actorContext, "PATIENTS")
  const specialtyCluster = resolveSpecialtyCluster(
    fullUser.role,
    fullUser.specialty,
    fullUser.specialties
  )
  const isExecutive = hasExecutiveClinicalAccess(actorContext)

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
        <PatientsDirectoryStream
          userId={fullUser.id}
          role={fullUser.role}
          canCreate={patientsScope.canCreate}
          specialtyCluster={specialtyCluster}
          isExecutive={isExecutive}
        />
      </Suspense>
    </div>
  )
}
