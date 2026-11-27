"use client"

/**
 * @file notification-checkpoint.tsx
 * @description Shadcn AI Elements Checkpoint composition built on `Marker`
 * (`variant="separator"`) and `Button` (`size="xs"`). Used for chronological
 * day markers and interactive unread catch-up boundaries in notification feeds.
 */

import type * as React from "react"
import { Button } from "@/components/ui/button"
import { Marker, MarkerContent, MarkerIcon } from "@/components/ui/marker"
import { cn } from "@/lib/utils"

export interface NotificationCheckpointProps {
  label: string
  icon?: React.ReactNode
  actionLabel?: string
  actionAriaLabel?: string
  onAction?: () => void
  actionDisabled?: boolean
  className?: string
}

export function NotificationCheckpoint({
  label,
  icon,
  actionLabel,
  actionAriaLabel,
  onAction,
  actionDisabled = false,
  className,
}: NotificationCheckpointProps) {
  return (
    <Marker
      variant="separator"
      className={cn("py-1 text-[11px] font-medium", className)}
    >
      <MarkerContent className="inline-flex items-center gap-1.5">
        {icon && <MarkerIcon>{icon}</MarkerIcon>}
        <span>{label}</span>
        {actionLabel && onAction && (
          <Button
            type="button"
            variant="outline"
            size="xs"
            disabled={actionDisabled}
            aria-label={actionAriaLabel ?? actionLabel}
            onClick={onAction}
            className="ml-1"
          >
            {actionLabel}
          </Button>
        )}
      </MarkerContent>
    </Marker>
  )
}
