export function RecentClinicalRecords({
  workOrders,
}: {
  workOrders: Array<{
    id: string
    patient: string
    specialty: string
    session: number
    status: string
    date: string
  }>
}) {
  return (
    <div className="rounded-xl border bg-card p-5 shadow-sm">
      <h3 className="mb-4 text-base font-semibold">
        Expedientes Clínicos Recientes
      </h3>
      <div className="divide-y">
        {workOrders.map((order) => (
          <div
            key={order.id}
            className="flex items-center justify-between py-3 text-sm first:pt-0 last:pb-0"
          >
            <div>
              <p className="font-medium">
                {order.patient}{" "}
                <span className="text-xs font-normal text-muted-foreground">
                  ({order.id})
                </span>
              </p>
              <p className="text-xs text-muted-foreground">
                {order.specialty} • Sesión #{order.session}
              </p>
            </div>
            <div className="text-right">
              <span className="rounded bg-secondary px-2 py-1 text-xs font-semibold text-secondary-foreground">
                {order.status}
              </span>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {order.date}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
