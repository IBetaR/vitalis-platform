/**
 * @file patient-workspace-skeleton.tsx
 * @description Loading skeletons for the patient clinical workspace tabs and
 * active panel while server or database data is resolving.
 */

"use client"

import React from "react"

export interface WorkspacePanelSkeletonProps {
  /** Show a taller multi-card layout when switching to the Dental Suite. */
  variant?: "clinical_history" | "dental_suite"
}

/**
 * Skeleton placeholder matching the active workspace tab panel.
 */
export function WorkspacePanelSkeleton({
  variant = "clinical_history",
}: WorkspacePanelSkeletonProps) {
  if (variant === "dental_suite") {
    return (
      <div
        aria-busy="true"
        aria-live="polite"
        className="w-full space-y-5 rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="h-6 w-48 animate-pulse rounded-md bg-muted" />
          <div className="flex gap-2">
            <div className="h-8 w-24 animate-pulse rounded-lg bg-muted" />
            <div className="h-8 w-24 animate-pulse rounded-lg bg-muted" />
            <div className="h-8 w-28 animate-pulse rounded-lg bg-muted" />
          </div>
        </div>

        <div className="grid gap-4 rounded-xl border border-border/70 bg-muted/30 p-4">
          <div className="h-4 w-56 animate-pulse rounded bg-muted" />
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
            {Array.from({ length: 16 }).map((_, idx) => (
              <div
                key={idx}
                className="h-16 animate-pulse rounded-lg border border-border/60 bg-card"
              />
            ))}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="h-36 animate-pulse rounded-xl border border-border/70 bg-muted/30 p-4" />
          <div className="h-36 animate-pulse rounded-xl border border-border/70 bg-muted/30 p-4" />
        </div>
      </div>
    )
  }

  return (
    <div
      aria-busy="true"
      aria-live="polite"
      className="w-full space-y-4 rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="h-8 w-32 animate-pulse rounded-lg bg-muted" />
        <div className="h-8 w-44 animate-pulse rounded-lg bg-muted" />
      </div>

      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div
            key={idx}
            className="space-y-2 rounded-xl border border-border/70 bg-background/60 p-4"
          >
            <div className="flex items-center justify-between gap-4">
              <div className="h-4 w-44 animate-pulse rounded bg-muted" />
              <div className="h-5 w-20 animate-pulse rounded-full bg-muted" />
            </div>
            <div className="h-3.5 w-3/4 animate-pulse rounded bg-muted" />
            <div className="h-3.5 w-1/2 animate-pulse rounded bg-muted" />
          </div>
        ))}
      </div>
    </div>
  )
}

/**
 * Full workspace skeleton (switcher bar + overview card + active panel) for
 * Server Component / streaming Suspense boundaries.
 */
export function PatientWorkspaceSkeleton() {
  return (
    <div aria-busy="true" aria-live="polite" className="w-full space-y-4">
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-3 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="h-10 w-44 animate-pulse rounded-xl bg-muted" />
          <div className="h-10 w-48 animate-pulse rounded-xl bg-muted" />
        </div>
        <div className="h-6 w-28 animate-pulse rounded-full bg-muted" />
      </div>

      <div className="h-20 w-full animate-pulse rounded-2xl border border-primary/20 bg-primary/5" />

      <WorkspacePanelSkeleton variant="clinical_history" />
    </div>
  )
}
