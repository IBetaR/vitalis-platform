/**
 * @file page.tsx
 * @description Server Component for the patient's longitudinal psychology record
 * and F.P.V.-structured evaluation/session reports workspace.
 */

import "server-only"

import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { ArrowLeft, Lock } from "lucide-react"

import { getCurrentUserServer } from "@/lib/api/auth-server"
import { getPatientPsychologyWorkspace } from "@/lib/api/psychology"
import { resolveCrudScope } from "@/lib/auth/permissions"
import { PsychologyWorkspaceClient } from "@/components/psychology/psychology-workspace-client"

interface PatientPsychologyPageProps {
  params: Promise<{ id: string }>
}

export default async function PatientPsychologyPage({
  params,
}: PatientPsychologyPageProps) {
  const { id } = await params
  const currentUser = await getCurrentUserServer()

  if (!currentUser || currentUser.is_active === false) {
    redirect("/login")
  }

  const [workspace, tPatients, tPsych] = await Promise.all([
    getPatientPsychologyWorkspace(id, currentUser.id),
    getTranslations("Patients"),
    getTranslations("PsychologySuite"),
  ])

  if (!workspace) {
    notFound()
  }

  const scope = resolveCrudScope(currentUser, "PSYCHOLOGY_SUITE", {
    ownerPractitionerId: workspace.record?.practitioner_id ?? currentUser.id,
    isAssignedToPatient: true,
    recordSpecialty: workspace.record?.specialty ?? "PSYCHOLOGY",
  })

  return (
    <div className="mx-auto flex w-full min-w-0 flex-col gap-6 p-4 sm:p-6 lg:p-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/dashboard/patients/${id}`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          <span>{tPatients("backToList")}</span>
        </Link>

        {scope.isReadOnlyAudit && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-700 dark:text-amber-300">
            <Lock className="h-3.5 w-3.5" aria-hidden />
            <span>{tPsych("readOnlyAuditBadge")}</span>
          </span>
        )}
      </div>

      <PsychologyWorkspaceClient
        workspace={workspace}
        currentUserId={currentUser.id}
        scope={scope}
      />
    </div>
  )
}
