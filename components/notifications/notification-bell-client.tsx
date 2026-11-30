"use client"

/**
 * @file notification-bell-client.tsx
 * @description Mobile-first, real-time Notification Bell popover mounted inside
 * `AppHeader.notificationsSlot`. Built on shadcn/ui (`Popover`, `Badge`,
 * `Button`, `Separator`) + AI Elements (`MessageScroller`, `Message`, `Bubble`,
 * `Marker`) with Supabase Realtime updates, prop sync, and responsive sizing.
 */

import { useCallback, useEffect, useMemo, useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useLocale, useTranslations } from "next-intl"
import {
  Bell,
  CalendarDays,
  CheckCheck,
  ExternalLink,
  Inbox,
  Radio,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Bubble, BubbleContent } from "@/components/ui/bubble"
import { Button } from "@/components/ui/button"
import { Marker, MarkerContent, MarkerIcon } from "@/components/ui/marker"
import {
  Message,
  MessageAvatar,
  MessageContent,
  MessageFooter,
  MessageGroup,
  MessageHeader,
} from "@/components/ui/message"
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Separator } from "@/components/ui/separator"
import { VitalisIcon } from "@/components/ui/vitalis-icon"
import {
  getNotificationsFeedAction,
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/app/actions/notifications"
import { NotificationCheckpoint } from "@/components/notifications/notification-checkpoint"
import {
  groupNotificationsByDay,
  NOTIFICATION_CATEGORY_ICON,
  NOTIFICATION_SEVERITY_BADGE_CLASS,
  resolveNotificationBubbleVariant,
  resolveNotificationText,
} from "@/components/notifications/notification-ui-helpers"
import { createClient } from "@/lib/supabase/client"
import { cn } from "@/lib/utils"
import type { NotificationItem } from "@/lib/notifications/types"

export interface NotificationBellClientProps {
  userId: string
  initialItems: NotificationItem[]
  initialUnreadCount: number
}

type BellFilter = "all" | "unread" | "action"

export function NotificationBellClient({
  userId,
  initialItems,
  initialUnreadCount,
}: NotificationBellClientProps) {
  const t = useTranslations("Notifications")
  const locale = useLocale()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState<BellFilter>("all")
  const [items, setItems] = useState<NotificationItem[]>(initialItems)
  const [unreadCount, setUnreadCount] = useState<number>(initialUnreadCount)
  const [isPending, startTransition] = useTransition()

  // Keep local state synchronized when parent RSC re-renders (e.g., router.refresh())
  useEffect(() => {
    setItems(initialItems)
    setUnreadCount(initialUnreadCount)
  }, [initialItems, initialUnreadCount])

  const timeFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale === "es" ? "es-AR" : "en-US", {
        hour: "2-digit",
        minute: "2-digit",
      }),
    [locale]
  )

  const refreshFeed = useCallback(async () => {
    const res = await getNotificationsFeedAction({ limit: 15 })
    if (res.success && res.data) {
      setItems(res.data.items)
      setUnreadCount(res.data.unreadCount)
    }
  }, [])

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel(`notifications-bell-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `recipient_user_id=eq.${userId}`,
        },
        () => {
          void refreshFeed()
        }
      )
      .subscribe()

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void refreshFeed()
      }
    }
    document.addEventListener("visibilitychange", handleVisibility)

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility)
      void supabase.removeChannel(channel)
    }
  }, [userId, refreshFeed])

  const actionRequiredCount = useMemo(
    () =>
      items.filter(
        (i) =>
          !i.read_at &&
          (i.severity === "ACTION_REQUIRED" || i.severity === "CRITICAL")
      ).length,
    [items]
  )

  const filteredItems = useMemo(() => {
    if (filter === "unread") return items.filter((i) => !i.read_at)
    if (filter === "action") {
      return items.filter(
        (i) => i.severity === "ACTION_REQUIRED" || i.severity === "CRITICAL"
      )
    }
    return items
  }, [items, filter])

  const dayGroups = useMemo(
    () =>
      groupNotificationsByDay(filteredItems, locale, {
        today: t("checkpointToday"),
        yesterday: t("checkpointYesterday"),
      }),
    [filteredItems, locale, t]
  )

  const handleOpenItem = (item: NotificationItem) => {
    if (!item.read_at) {
      const nowIso = new Date().toISOString()
      setItems((prev) =>
        prev.map((row) =>
          row.id === item.id ? { ...row, read_at: nowIso } : row
        )
      )
      setUnreadCount((c) => Math.max(0, c - 1))
      startTransition(async () => {
        await markNotificationReadAction(item.id)
      })
    }
    setOpen(false)
    if (item.action_url) {
      router.push(item.action_url)
    }
  }

  const handleMarkAllRead = () => {
    if (unreadCount === 0 || isPending) return
    const nowIso = new Date().toISOString()
    setItems((prev) =>
      prev.map((row) => (row.read_at ? row : { ...row, read_at: nowIso }))
    )
    setUnreadCount(0)
    startTransition(async () => {
      await markAllNotificationsReadAction()
      router.refresh()
    })
  }

  const badgeLabel = unreadCount > 99 ? "99+" : String(unreadCount)

  const filterOptions: ReadonlyArray<{
    key: BellFilter
    label: string
    count?: number
  }> = [
    { key: "all", label: t("filters.all") },
    { key: "unread", label: t("filters.unread"), count: unreadCount },
    {
      key: "action",
      label: t("filters.actionRequired"),
      count: actionRequiredCount,
    },
  ]

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen)
        if (nextOpen) void refreshFeed()
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t("bellAriaLabel", { count: unreadCount })}
          className="relative size-9 rounded-lg"
        >
          <Bell className="size-4.5 text-foreground/80" aria-hidden />
          {unreadCount > 0 && (
            <span
              className={cn(
                "absolute -top-0.5 -right-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full px-1 font-mono text-[10px] font-bold text-white shadow-xs",
                actionRequiredCount > 0 ? "bg-rose-600" : "bg-teal-600"
              )}
            >
              {badgeLabel}
            </span>
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-[min(calc(100vw-1rem),26rem)] overflow-hidden rounded-xl border border-border p-0 shadow-lg"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-border/70 bg-muted/25 px-3.5 py-3">
          <div className="flex items-center gap-2.5">
            <VitalisIcon name="activity" size="sm" />
            <div>
              <p className="text-sm leading-none font-semibold text-foreground">
                {t("bellTitle")}
              </p>
              <p className="mt-1 text-[11px] leading-none text-muted-foreground">
                {unreadCount > 0
                  ? t("unreadCountLabel", { count: unreadCount })
                  : t("allCaughtUp")}
              </p>
            </div>
          </div>

          {unreadCount > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              disabled={isPending}
              onClick={handleMarkAllRead}
              className="gap-1 text-teal-700 hover:bg-teal-500/10 dark:text-teal-300"
            >
              <CheckCheck className="size-3.5" aria-hidden />
              <span>{t("markAllRead")}</span>
            </Button>
          )}
        </div>

        {/* Filter Pills & Realtime Status */}
        <div className="flex items-center justify-between gap-2 border-b border-border/60 bg-background px-3 py-2">
          <div
            role="group"
            aria-label={t("bellTitle")}
            className="flex items-center gap-1"
          >
            {filterOptions.map(({ key, label, count }) => {
              const isActive = filter === key
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setFilter(key)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-[11px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                    isActive
                      ? "bg-teal-600/15 text-teal-800 dark:text-teal-200"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  <span>{label}</span>
                  {typeof count === "number" && count > 0 && (
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-px font-mono text-[10px] leading-none tabular-nums",
                        isActive
                          ? "bg-teal-600/20 text-teal-900 dark:text-teal-100"
                          : "bg-muted text-muted-foreground"
                      )}
                    >
                      {count > 99 ? "99+" : count}
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          <Marker className="w-auto shrink-0 gap-1 text-[10px] text-emerald-700 dark:text-emerald-400">
            <MarkerIcon>
              <Radio className="size-3 animate-pulse" aria-hidden />
            </MarkerIcon>
            <MarkerContent className="sr-only sm:not-sr-only">
              {locale === "es" ? "En vivo" : "Live"}
            </MarkerContent>
          </Marker>
        </div>

        {/* MessageScroller Feed */}
        <MessageScrollerProvider>
          <MessageScroller className="h-[min(22rem,55dvh)]">
            <MessageScrollerViewport className="px-3 py-2.5">
              <MessageScrollerContent className="gap-3">
                {filteredItems.length === 0 ? (
                  <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-10 text-center">
                    <Inbox
                      className="size-7 text-muted-foreground/50"
                      aria-hidden
                    />
                    <p className="text-xs font-medium text-muted-foreground">
                      {t("emptyBell")}
                    </p>
                  </div>
                ) : (
                  <>
                    {unreadCount > 0 && filter === "all" && (
                      <MessageScrollerItem>
                        <NotificationCheckpoint
                          label={t("checkpointUnread", { count: unreadCount })}
                          actionLabel={t("markAllRead")}
                          onAction={handleMarkAllRead}
                          actionDisabled={isPending}
                        />
                      </MessageScrollerItem>
                    )}

                    {dayGroups.map((group) => (
                      <MessageScrollerItem key={group.key}>
                        <MessageGroup className="gap-2.5">
                          <NotificationCheckpoint
                            label={group.label}
                            icon={<CalendarDays className="size-3" />}
                          />

                          {group.items.map((item) => {
                            const isUnread = !item.read_at
                            const iconName =
                              NOTIFICATION_CATEGORY_ICON[item.category] ??
                              "activity"
                            const title = resolveNotificationText(
                              t,
                              item.title_key,
                              item.params,
                              item.event_type
                            )
                            const body = resolveNotificationText(
                              t,
                              item.body_key,
                              item.params,
                              ""
                            )
                            const parsedTs = Date.parse(item.created_at)
                            const formattedTime = Number.isNaN(parsedTs)
                              ? ""
                              : timeFormatter.format(new Date(parsedTs))
                            const bubbleVariant =
                              resolveNotificationBubbleVariant(item)

                            return (
                              <Message key={item.id} align="start">
                                <MessageAvatar className="mt-0.5 self-start bg-transparent">
                                  <VitalisIcon name={iconName} size="md" />
                                </MessageAvatar>
                                <MessageContent className="min-w-0 gap-1">
                                  <MessageHeader className="justify-between gap-2 px-1">
                                    <span
                                      className={cn(
                                        "truncate text-xs text-foreground",
                                        isUnread
                                          ? "font-semibold"
                                          : "font-medium"
                                      )}
                                    >
                                      {title}
                                    </span>
                                    {isUnread && (
                                      <span
                                        aria-hidden
                                        className="size-2 shrink-0 rounded-full bg-teal-600"
                                      />
                                    )}
                                  </MessageHeader>

                                  <Bubble
                                    variant={bubbleVariant}
                                    className="w-full max-w-full transition-opacity hover:opacity-90"
                                  >
                                    <BubbleContent asChild className="w-full">
                                      <button
                                        type="button"
                                        onClick={() => handleOpenItem(item)}
                                        className="w-full cursor-pointer rounded-md text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                                      >
                                        <p className="line-clamp-2 text-[11px] leading-relaxed">
                                          {body || title}
                                        </p>
                                      </button>
                                    </BubbleContent>
                                  </Bubble>

                                  <MessageFooter className="gap-1.5 px-1">
                                    {item.severity !== "INFO" && (
                                      <Badge
                                        variant="outline"
                                        className={cn(
                                          "h-4 px-1.5 text-[9px] font-semibold",
                                          NOTIFICATION_SEVERITY_BADGE_CLASS[
                                            item.severity
                                          ]
                                        )}
                                      >
                                        {t(`severity.${item.severity}`)}
                                      </Badge>
                                    )}
                                    {formattedTime && (
                                      <span className="text-[10px] text-muted-foreground tabular-nums">
                                        {formattedTime}
                                      </span>
                                    )}
                                  </MessageFooter>
                                </MessageContent>
                              </Message>
                            )
                          })}
                        </MessageGroup>
                      </MessageScrollerItem>
                    ))}
                  </>
                )}
              </MessageScrollerContent>
            </MessageScrollerViewport>
            <MessageScrollerButton
              direction="start"
              aria-label={t("scrollToLatest")}
            />
          </MessageScroller>
        </MessageScrollerProvider>

        <Separator />

        {/* Footer */}
        <div className="bg-muted/15 p-2">
          <Button
            asChild
            variant="ghost"
            size="sm"
            onClick={() => setOpen(false)}
            className="h-8 w-full justify-center gap-1.5 text-xs font-semibold text-teal-700 hover:bg-teal-500/10 dark:text-teal-300"
          >
            <Link href="/dashboard/notifications">
              <span>{t("viewAllButton")}</span>
              <ExternalLink className="size-3.5" aria-hidden />
            </Link>
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
