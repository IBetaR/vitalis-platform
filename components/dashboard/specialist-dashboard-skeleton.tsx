/**
 * @file specialist-dashboard-skeleton.tsx
 * @description Loading skeleton fallbacks for SpecialistDashboardView and its financial analytics section.
 */

export function FinancialAnalyticsSkeleton() {
  return (
    <div
      aria-busy="true"
      className="space-y-4 rounded-xl border bg-card p-6 shadow-xs"
    >
      <div className="space-y-2">
        <div className="h-5 w-64 animate-pulse rounded-md bg-muted" />
        <div className="h-3.5 w-96 max-w-full animate-pulse rounded-md bg-muted/70" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="space-y-2.5 rounded-xl border bg-background/60 p-4"
          >
            <div className="h-3 w-20 animate-pulse rounded bg-muted" />
            <div className="h-6 w-28 animate-pulse rounded bg-muted" />
            <div className="h-3 w-16 animate-pulse rounded bg-muted/70" />
          </div>
        ))}
      </div>

      <div className="h-44 w-full animate-pulse rounded-xl bg-muted/50" />
    </div>
  )
}

export function SpecialistDashboardSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-6">
      {/* Welcome strip skeleton */}
      <div className="h-11 w-full animate-pulse rounded-xl border bg-muted/40" />

      {/* Header + QuickActions skeleton */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="h-7 w-60 animate-pulse rounded-md bg-muted" />
          <div className="h-4 w-80 max-w-full animate-pulse rounded-md bg-muted/70" />
        </div>
        <div className="flex gap-2">
          <div className="h-9 w-32 animate-pulse rounded-xl bg-muted" />
          <div className="h-9 w-32 animate-pulse rounded-xl bg-muted" />
        </div>
      </div>

      {/* KPI StatsGrid skeleton */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="space-y-2.5 rounded-xl border bg-card p-5 shadow-xs"
          >
            <div className="h-3.5 w-28 animate-pulse rounded bg-muted" />
            <div className="h-7 w-16 animate-pulse rounded bg-muted" />
            <div className="h-3 w-20 animate-pulse rounded bg-muted/70" />
          </div>
        ))}
      </div>

      {/* Financial Analytics skeleton */}
      <FinancialAnalyticsSkeleton />

      {/* Patients + Recent Records panels skeleton */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="h-72 animate-pulse rounded-xl border bg-card p-5 shadow-xs" />
        <div className="h-72 animate-pulse rounded-xl border bg-card p-5 shadow-xs" />
      </div>

      {/* Clinical Record Inspector skeleton */}
      <div className="h-64 animate-pulse rounded-xl border bg-card p-6 shadow-xs" />
    </div>
  )
}
