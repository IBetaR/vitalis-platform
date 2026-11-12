export function FinancialSummaryPanel({
  summary,
}: {
  summary: { total_balance: number; currency: string; monthly_income: number }
}) {
  return (
    <div className="rounded-xl border bg-linear-to-r from-primary/10 via-card to-card p-6 shadow-sm">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            Liquidez General
          </p>
          <h2 className="mt-1 text-3xl font-extrabold tracking-tight">
            {new Intl.NumberFormat("es-AR", {
              style: "currency",
              currency: summary.currency,
            }).format(summary.total_balance)}
          </h2>
        </div>
        <div className="flex gap-4 border-t pt-4 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-6">
          <div>
            <p className="text-xs text-muted-foreground">Ingresos Mensuales</p>
            <p className="text-lg font-bold text-emerald-600">
              +
              {new Intl.NumberFormat("es-AR", {
                style: "currency",
                currency: summary.currency,
              }).format(summary.monthly_income)}
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
