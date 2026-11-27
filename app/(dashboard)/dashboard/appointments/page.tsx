import { getTranslations } from "next-intl/server"
import { getAppointmentsWorkspaceData } from "@/lib/api/appointments-server"
import { AppointmentsManagementClient } from "@/components/appointments/appointments-management-client"
import { VitalisIcon } from "@/components/ui/vitalis-icon"

export default async function AppointmentsPage() {
  const t = await getTranslations("Appointments")
  const workspace = await getAppointmentsWorkspaceData()

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <VitalisIcon name="appointments" size="lg" />
          <div>
            <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              {t("title")}
            </h1>
            <p className="text-xs text-muted-foreground sm:text-sm">
              {t("subtitle")}
            </p>
          </div>
        </div>
        {workspace.appointments.length > 0 && (
          <span className="inline-flex items-center rounded-full border bg-muted/50 px-3 py-1 text-xs font-medium text-muted-foreground">
            {t("activeSchedule")}
          </span>
        )}
      </div>

      <AppointmentsManagementClient
        initialAppointments={workspace.appointments}
        patientOptions={workspace.patientOptions}
        practitionerOptions={workspace.practitionerOptions}
        canCreate={workspace.canCreate}
        canSelectAnyPractitioner={workspace.canSelectAnyPractitioner}
        actorId={workspace.actorId}
        actorRole={workspace.actorRole}
      />
    </div>
  )
}
