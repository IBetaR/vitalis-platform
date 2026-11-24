/**
 * @file psychology-dashboard-skeleton.tsx
 * @description Suspense loading skeleton matching PsychologyDashboardView's
 * specialty strip, compact header, KPI grid, 4-tab bar, collapsible patients strip,
 * and single-column F.P.V. reports list.
 */

import { Skeleton } from "@/components/ui/skeleton"

export function PsychologyDashboardSkeleton() {
  return (
    <div
      className="flex w-full flex-col gap-3.5 sm:gap-4"
      aria-busy="true"
      aria-live="polite"
    >
      {/* Compact Psychology Specialty Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-teal-600/20 bg-teal-600/5 px-3.5 py-2">
        <div className="flex items-center gap-2">
          <Skeleton className="h-4 w-4 rounded-md bg-teal-600/20" />
          <Skeleton className="h-4 w-48 sm:w-64" />
        </div>
        <div className="flex items-center gap-1.5">
          <Skeleton className="h-5 w-28 rounded-full bg-teal-600/20" />
          <Skeleton className="h-5 w-20 rounded-full" />
        </div>
      </div>

      {/* Compact Header + Scope-Gated Action Buttons */}
      <div className="flex flex-col gap-3 rounded-2xl border bg-card px-4 py-3 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <Skeleton className="h-6 w-52 sm:w-64" />
          <Skeleton className="h-3.5 w-40 sm:w-56" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Skeleton className="h-8 w-28 rounded-md" />
          <Skeleton className="h-8 w-28 rounded-md" />
          <Skeleton className="h-8 w-36 rounded-md bg-teal-600/20" />
        </div>
      </div>

      {/* KPI Summary Grid */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="space-y-2.5 rounded-2xl border bg-card p-4 shadow-2xs"
          >
            <div className="flex items-center justify-between">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-4 w-4 rounded-md" />
            </div>
            <Skeleton className="h-7 w-16" />
            <Skeleton className="h-3 w-32" />
          </div>
        ))}
      </div>

      {/* 4-Tab Bar */}
      <div className="space-y-3.5">
        <div className="inline-flex w-full gap-1.5 overflow-x-auto rounded-xl border bg-muted/40 p-1 sm:w-fit">
          <Skeleton className="h-7 w-32 rounded-lg bg-teal-600/15" />
          <Skeleton className="h-7 w-28 rounded-lg" />
          <Skeleton className="h-7 w-32 rounded-lg" />
          <Skeleton className="h-7 w-32 rounded-lg" />
        </div>

        {/* Collapsible Patients Strip */}
        <div className="flex items-center justify-between rounded-2xl border border-indigo-500/20 bg-card px-3.5 py-2.5 shadow-2xs">
          <Skeleton className="h-6 w-44 rounded-md" />
          <Skeleton className="h-6 w-24 rounded-md" />
        </div>

        {/* Full-Width F.P.V. Reports Card */}
        <div className="space-y-3 rounded-2xl border border-teal-600/20 bg-card p-4 shadow-2xs">
          <div className="flex items-center justify-between border-b pb-2.5">
            <div className="space-y-1.5">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-3 w-64" />
            </div>
            <Skeleton className="h-5 w-8 rounded-full" />
          </div>

          <div className="divide-y divide-border/70">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div
                key={idx}
                className="flex flex-wrap items-center justify-between gap-2.5 py-2.5 first:pt-0 last:pb-0"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-44 sm:w-56" />
                  <Skeleton className="h-3 w-32 sm:w-48" />
                </div>
                <div className="flex items-center gap-1.5">
                  <Skeleton className="h-7 w-24 rounded-lg bg-teal-600/15" />
                  <Skeleton className="h-7 w-20 rounded-lg" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Footer Strip */}
      <div className="flex items-center gap-1.5">
        <Skeleton className="h-3.5 w-3.5 rounded-full" />
        <Skeleton className="h-3 w-64" />
      </div>
    </div>
  )
}
