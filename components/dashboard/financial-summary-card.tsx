export function FinancialSummaryCard({
  summary,
}: {
  summary: { monthly_income: number; monthly_expenses: number }
}) {
  return (
    <div className="rounded-xl border bg-card p-5 shadow-sm">
      <h3 className="mb-3 text-base font-semibold">Balance Operativo</h3>
      <div className="space-y-3 text-sm">
        <div className="flex justify-between">
          <span className="text-muted-foreground">Ingresos del Periodo</span>
          <span className="font-medium text-emerald-600">
            +${summary.monthly_income}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">Gastos Operativos</span>
          <span className="font-medium text-rose-600">
            -${summary.monthly_expenses}
          </span>
        </div>
      </div>
    </div>
  )
}
