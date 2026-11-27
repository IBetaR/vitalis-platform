"use client"

/**
 * @file notification-bell-client.tsx
 * @description Mobile-first, real-time Notification Bell popover mounted inside
 * `AppHeader.notificationsSlot`. Built on shadcn/ui AI Elements (`MessageScroller`,
 * `Message`, `Bubble`, and `Marker` Checkpoint) with Supabase Realtime updates.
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

  const hasUrgentUnread = useMemo(
    () =>
      items.some(
        (i) =>
          !i.read_at &&
          (i.severity === "CRITICAL" || i.severity === "ACTION_REQUIRED")
      ),
    [items]
  )

  const handleOpenItem = (item: NotificationItem) => {
    const wasUnread = !item.read_at
    if (wasUnread) {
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
          className="relative h-9 w-9 rounded-lg"
        >
          <Bell className="h-4.5 w-4.5 text-foreground/80" aria-hidden />
          {unreadCount > 0 && (
            <span
              className={cn(
                "absolute -top-0.5 -right-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full px-1 font-mono text-[10px] font-bold text-white shadow-xs",
                hasUrgentUnread ? "bg-rose-600" : "bg-teal-600"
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
        className="w-[min(calc(100vw-1rem),25rem)] overflow-hidden rounded-xl border border-border p-0 shadow-lg"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-border/70 bg-muted/25 px-3.5 py-3">
          <div className="flex items-center gap-2">
            <VitalisIcon name="activity" size="sm" />
            <div>
              <p className="text-sm leading-none font-semibold text-foreground">
                {t("bellTitle")}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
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
              <CheckCheck className="h-3 w-3" aria-hidden />
              <span>{t("markAllRead")}</span>
            </Button>
          )}
        </div>

        {/* Filter Pills */}
        <div className="flex items-center justify-between gap-1.5 border-b border-border/60 bg-background px-3 py-2">
          <div className="flex items-center gap-1">
            {(
              [
                ["all", t("filters.all")],
                ["unread", t("filters.unread")],
                ["action", t("filters.actionRequired")],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={cn(
                  "rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors",
                  filter === key
                    ? "bg-teal-600/15 text-teal-800 dark:text-teal-200"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <Marker className="w-auto gap-1 text-[10px] text-emerald-700 dark:text-emerald-400">
            <MarkerIcon>
              <Radio className="size-3 animate-pulse" />
            </MarkerIcon>
            <MarkerContent className="sr-only sm:not-sr-only">
              Live
            </MarkerContent>
          </Marker>
        </div>

        {/* Chat / MessageScroller Feed */}
        <MessageScrollerProvider>
          <MessageScroller className="h-88">
            <MessageScrollerViewport className="px-3 py-2.5">
              <MessageScrollerContent className="gap-3">
                {filteredItems.length === 0 ? (
                  <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-10 text-center">
                    <Inbox
                      className="h-7 w-7 text-muted-foreground/50"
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
                                <MessageContent className="gap-1">
                                  <MessageHeader className="justify-between gap-2 px-1">
                                    <span
                                      className={cn(
                                        "truncate text-[11px] text-foreground",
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
                                        className="h-2 w-2 shrink-0 rounded-full bg-teal-600"
                                      />
                                    )}
                                  </MessageHeader>

                                  <Bubble
                                    variant={bubbleVariant}
                                    className="w-full max-w-full"
                                  >
                                    <BubbleContent asChild className="w-full">
                                      <button
                                        type="button"
                                        onClick={() => handleOpenItem(item)}
                                        className="w-full cursor-pointer text-left"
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
              <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
