export function PatientsOverview({
  clients,
}: {
  clients: Array<{ category: string; count: number }>
}) {
  return (
    <div className="rounded-xl border bg-card p-5 shadow-sm">
      <h3 className="mb-3 text-base font-semibold">Demografía de Pacientes</h3>
      <div className="space-y-2 text-sm">
        {clients.map((c, idx) => (
          <div
            key={idx}
            className="flex items-center justify-between border-b py-1 last:border-0"
          >
            <span className="text-muted-foreground">{c.category}</span>
            <span className="font-bold">{c.count}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
