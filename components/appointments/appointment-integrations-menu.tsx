"use client"

/**
 * @file appointment-integrations-menu.tsx
 * @description Compact UX entry point for planned external calendar, email,
 * and messaging request connectors, built with shadcn/ui DropdownMenu, Button, and Badge.
 */

import {
  CalendarSync,
  Mail,
  MessageSquareShare,
  ChevronDown,
  Sparkles,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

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
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-9 gap-1.5 rounded-xl bg-card px-3 text-xs font-medium shadow-2xs"
        >
          <CalendarSync className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
          <span>{labels.buttonLabel}</span>
          <Badge
            variant="secondary"
            className="rounded-full bg-amber-500/15 px-1.5 py-0 text-[10px] font-semibold text-amber-700 hover:bg-amber-500/15 dark:text-amber-300"
          >
            {labels.comingSoon}
          </Badge>
          <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-80 rounded-2xl p-2">
        <DropdownMenuLabel className="flex items-center justify-between px-2.5 py-1.5">
          <span className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
            {labels.menuTitle}
          </span>
          <Badge
            variant="secondary"
            className="gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-700 hover:bg-amber-500/15 dark:text-amber-300"
          >
            <Sparkles className="h-2.5 w-2.5" />
            {labels.comingSoon}
          </Badge>
        </DropdownMenuLabel>

        <DropdownMenuSeparator />

        <div className="my-1 space-y-1">
          {channels.map((ch) => {
            const Icon = ch.icon
            return (
              <DropdownMenuItem
                key={ch.key}
                onSelect={() => onSelectChannelPreview(ch.label)}
                className="flex cursor-pointer items-start gap-2.5 rounded-xl px-2.5 py-2"
              >
                <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${ch.iconClass}`} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-foreground">
                      {ch.label}
                    </span>
                    <Badge
                      variant="secondary"
                      className="shrink-0 rounded px-1.5 py-0 text-[10px] font-medium text-muted-foreground"
                    >
                      {labels.comingSoon}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                    {ch.desc}
                  </p>
                </div>
              </DropdownMenuItem>
            )
          })}
        </div>

        <DropdownMenuSeparator />

        <p className="px-2.5 pt-1.5 pb-1 text-[11px] text-muted-foreground">
          {labels.previewNotice}
        </p>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
