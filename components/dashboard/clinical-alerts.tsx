export function ClinicalAlerts({
  items,
}: {
  items: Array<{ name: string; stock: number; threshold: number }>
}) {
  return (
    <div className="rounded-xl border bg-card p-5 shadow-sm">
      <h3 className="mb-3 text-base font-semibold">
        Alertas de Inventario e Insumos
      </h3>
      <div className="space-y-2">
        {items.map((item, idx) => (
          <div
            key={idx}
            className="flex items-center justify-between rounded border bg-amber-50/50 p-2 text-sm dark:bg-amber-950/20"
          >
            <span className="font-medium text-amber-800 dark:text-amber-300">
              {item.name}
            </span>
            <span className="text-xs font-bold text-rose-600">
              Stock: {item.stock} (Mín: {item.threshold})
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
