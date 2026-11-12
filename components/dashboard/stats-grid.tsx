export function StatsGrid({
  kpis,
}: {
  kpis: Array<{ label: string; value: string; change: string }>
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {kpis.map((kpi, idx) => (
        <div key={idx} className="rounded-xl border bg-card p-4 shadow-sm">
          <p className="text-sm font-medium text-muted-foreground">
            {kpi.label}
          </p>
          <div className="mt-2 flex items-baseline justify-between">
            <h3 className="text-2xl font-bold tracking-tight">{kpi.value}</h3>
            <span className="rounded bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-600 dark:bg-emerald-950/50">
              {kpi.change}
            </span>
          </div>
        </div>
      ))}
    </div>
  )
}
