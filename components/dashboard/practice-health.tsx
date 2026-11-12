export function PracticeHealth({ items }: { items: Array<{ name: string; status: string; occupancy: string }> }) {
  return (
    <div className="rounded-xl border bg-card p-5 shadow-sm">
      <h3 className="font-semibold text-base mb-3">Estado de Consultorios e Infraestructura</h3>
      <div className="space-y-3">
        {items.map((item, idx) => (
          <div key={idx} className="flex items-center justify-between text-sm">
            <span className="font-medium">{item.name}</span>
            <div className="flex items-center gap-3">
              <span className="text-muted-foreground text-xs">Ocupación: {item.occupancy}</span>
              <span className="px-2 py-0.5 rounded text-xs bg-emerald-50 text-emerald-700 font-medium">{item.status}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}