import { getTranslations } from "next-intl/server"
import { getAppointmentsWorkspaceData } from "@/lib/api/appointments-server"
import { AppointmentsManagementClient } from "@/components/appointments/appointments-management-client"

export default async function AppointmentsPage() {
  const t = await getTranslations("Appointments")
  const workspace = await getAppointmentsWorkspaceData()

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {t("title")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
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
