"use client"

/**
 * @file appointment-integrations-menu.tsx
 * @description Compact UX entry point for planned external calendar, email,
 * and messaging request connectors, clearly badged as coming soon.
 */

import { useState } from "react"
import {
  CalendarSync,
  Mail,
  MessageSquareShare,
  ChevronDown,
  Sparkles,
} from "lucide-react"

export interface AppointmentIntegrationsLabels {
  buttonLabel: string
  comingSoon: string
  menuTitle: string
  googleCalendar: string
  googleCalendarDesc: string
  gmail: string
  gmailDesc: string
  messaging: string
  messagingDesc: string
  previewNotice: string
}

interface AppointmentIntegrationsMenuProps {
  labels: AppointmentIntegrationsLabels
  onSelectChannelPreview: (channelName: string) => void
}

export function AppointmentIntegrationsMenu({
  labels,
  onSelectChannelPreview,
}: AppointmentIntegrationsMenuProps) {
  const [open, setOpen] = useState(false)

  const channels = [
    {
      key: "googleCalendar",
      label: labels.googleCalendar,
      desc: labels.googleCalendarDesc,
      icon: CalendarSync,
      iconClass: "text-sky-600 dark:text-sky-400",
    },
    {
      key: "gmail",
      label: labels.gmail,
      desc: labels.gmailDesc,
      icon: Mail,
      iconClass: "text-rose-600 dark:text-rose-400",
    },
    {
      key: "messaging",
      label: labels.messaging,
      desc: labels.messagingDesc,
      icon: MessageSquareShare,
      iconClass: "text-emerald-600 dark:text-emerald-400",
    },
  ]

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="inline-flex items-center gap-1.5 rounded-xl border bg-card px-3 py-2 text-xs font-medium text-foreground shadow-2xs transition-colors hover:bg-muted"
      >
        <CalendarSync className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
        <span>{labels.buttonLabel}</span>
        <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
          {labels.comingSoon}
        </span>
        <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-30"
            aria-hidden="true"
            onClick={() => setOpen(false)}
          />
          <div
            role="menu"
            className="absolute right-0 z-40 mt-2 w-80 rounded-2xl border bg-card p-2 shadow-xl"
          >
            <div className="flex items-center justify-between border-b px-2.5 py-2">
              <span className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                {labels.menuTitle}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                <Sparkles className="h-2.5 w-2.5" />
                {labels.comingSoon}
              </span>
            </div>

            <div className="my-1 space-y-1">
              {channels.map((ch) => {
                const Icon = ch.icon
                return (
                  <button
                    key={ch.key}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpen(false)
                      onSelectChannelPreview(ch.label)
                    }}
                    className="flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-muted/70"
                  >
                    <Icon
                      className={`mt-0.5 h-4 w-4 shrink-0 ${ch.iconClass}`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-foreground">
                          {ch.label}
                        </span>
                        <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                          {labels.comingSoon}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                        {ch.desc}
                      </p>
                    </div>
                  </button>
                )
              })}
            </div>

            <p className="border-t px-2.5 pt-2 pb-1 text-[11px] text-muted-foreground">
              {labels.previewNotice}
            </p>
          </div>
        </>
      )}
    </div>
  )
}
