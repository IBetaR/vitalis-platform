export function ClinicalIntakePanel({
  summary,
  items,
}: {
  summary: unknown
  items: Array<unknown & { id: string; patient_name: string; specialty: string; date: string; status: string }>
}) {
  return (
    <div className="rounded-xl border bg-card p-5 shadow-sm">
      <h3 className="mb-3 text-base font-semibold">
        Admisión y Solicitudes Clínicas
      </h3>
      <div className="space-y-2">
        {items.map((item) => (
          <div
            key={item.id}
            className="flex items-center justify-between rounded-lg border bg-muted/30 p-2.5 text-sm"
          >
            <div>
              <p className="font-medium">{item.patient_name}</p>
              <p className="text-xs text-muted-foreground">
                {item.specialty} • {item.date}
              </p>
            </div>
            <span className="rounded bg-primary/10 px-2 py-1 text-xs font-medium text-primary">
              {item.status}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
