export function SpecialtySnapshot({
  warehouses,
}: {
  warehouses: Array<{ specialty: string; active_records: number }>
}) {
  return (
    <div className="rounded-xl border bg-card p-5 shadow-sm">
      <h3 className="mb-3 text-base font-semibold">
        Registros por Especialidad
      </h3>
      <div className="space-y-2 text-sm">
        {warehouses.map((w, idx) => (
          <div
            key={idx}
            className="flex items-center justify-between border-b py-1 last:border-0"
          >
            <span className="text-muted-foreground">{w.specialty}</span>
            <span className="font-bold">{w.active_records}</span>
          </div>
        ))}
      </div>
    </div>
  )
}