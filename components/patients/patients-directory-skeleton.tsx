/**
 * @file patients-directory-skeleton.tsx
 * @description Loading skeleton for the patient directory toolbar and table
 * while server-side patient records are streaming from the database.
 */

"use client"

import React from "react"

export function PatientsDirectorySkeleton() {
  return (
    <div aria-busy="true" aria-live="polite" className="space-y-4">
      {/* Toolbar Skeleton */}
      <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
        <div className="h-10 w-full animate-pulse rounded-lg border border-border bg-muted/60 sm:w-96" />
        <div className="flex w-full items-center justify-between gap-4 sm:w-auto sm:justify-end">
          <div className="h-4 w-24 animate-pulse rounded bg-muted" />
          <div className="h-9 w-32 animate-pulse rounded-xl bg-muted" />
        </div>
      </div>

      {/* Table Skeleton */}
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
        <div className="border-b border-border bg-muted/50 px-4 py-3.5">
          <div className="grid grid-cols-7 gap-4">
            {Array.from({ length: 7 }).map((_, idx) => (
              <div key={idx} className="h-3.5 animate-pulse rounded bg-muted" />
            ))}
          </div>
        </div>

        <div className="divide-y divide-border">
          {Array.from({ length: 6 }).map((_, rowIdx) => (
            <div
              key={rowIdx}
              className="grid grid-cols-7 items-center gap-4 px-4 py-4"
            >
              <div className="space-y-1.5">
                <div className="h-4 w-32 animate-pulse rounded bg-muted" />
                <div className="h-3 w-40 animate-pulse rounded bg-muted/80" />
              </div>
              <div className="h-4 w-24 animate-pulse rounded bg-muted" />
              <div className="h-6 w-20 animate-pulse rounded-md bg-muted" />
              <div className="h-6 w-28 animate-pulse rounded-md bg-muted" />
              <div className="h-5 w-16 animate-pulse rounded-full bg-muted" />
              <div className="h-4 w-20 animate-pulse rounded bg-muted" />
              <div className="ml-auto h-8 w-24 animate-pulse rounded-lg bg-muted" />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
