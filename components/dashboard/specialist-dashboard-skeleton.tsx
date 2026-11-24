/**
 * @file specialist-dashboard-skeleton.tsx
 * @description Loading skeleton fallbacks for SpecialistDashboardView and its financial analytics section.
 */

import { Skeleton } from "@/components/ui/skeleton"

export function FinancialAnalyticsSkeleton() {
  return (
    <div
      aria-busy="true"
      className="space-y-4 rounded-xl border bg-card p-6 shadow-xs"
    >
      <div className="space-y-2">
        <Skeleton className="h-5 w-64 rounded-md" />
        <Skeleton className="h-3.5 w-96 max-w-full rounded-md" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="space-y-2.5 rounded-xl border bg-background/60 p-4"
          >
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-6 w-28" />
            <Skeleton className="h-3 w-16" />
          </div>
        ))}
      </div>

      <Skeleton className="h-44 w-full rounded-xl" />
    </div>
  )
}

export function SpecialistDashboardSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-6">
      {/* Welcome strip skeleton */}
      <Skeleton className="h-11 w-full rounded-xl border" />

      {/* Header + QuickActions skeleton */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-7 w-60 rounded-md" />
          <Skeleton className="h-4 w-80 max-w-full rounded-md" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-9 w-32 rounded-xl" />
          <Skeleton className="h-9 w-32 rounded-xl" />
        </div>
      </div>

      {/* KPI StatsGrid skeleton */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="space-y-2.5 rounded-xl border bg-card p-5 shadow-xs"
          >
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-7 w-16" />
            <Skeleton className="h-3 w-20" />
          </div>
        ))}
      </div>

      {/* Financial Analytics skeleton */}
      <FinancialAnalyticsSkeleton />

      {/* Patients + Recent Records panels skeleton */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-72 rounded-xl border bg-card p-5 shadow-xs" />
        <Skeleton className="h-72 rounded-xl border bg-card p-5 shadow-xs" />
      </div>

      {/* Clinical Record Inspector skeleton */}
      <Skeleton className="h-64 rounded-xl border bg-card p-6 shadow-xs" />
    </div>
  )
}