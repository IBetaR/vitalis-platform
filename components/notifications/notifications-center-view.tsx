"use client"

/**
 * @file notifications-center-view.tsx
 * @description Full mobile-first Notifications Center page view composed with
 * shadcn/ui AI Elements:
 * - **Chat / MessageScroller** for anchored scrolling & jump-to-latest
 * - **Message & Bubble** for structured notification turns
 * - **Checkpoint (`Marker` + `Button`)** for day & unread catch-up dividers
 * - **Queue (`Trace` / `TraceCollapsible`)** for actionable pending vs. completed tasks
 * - **Confirmation (`Item` + `Button`)** for human-in-the-loop action prompts
 */

import { useEffect, useMemo, useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useLocale, useTranslations } from "next-intl"
import {
  AlertTriangle,
  Archive,
  ArrowUpRight,
  CalendarDays,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock,
  Inbox,
  Radio,
  ShieldAlert,
  SlidersHorizontal,
} from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Bubble, BubbleContent } from "@/components/ui/bubble"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item"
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
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace"
import { VitalisIcon } from "@/components/ui/vitalis-icon"
import {
  archiveNotificationAction,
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
import { cn } from "@/lib/utils"
import type {
  NotificationCategory,
  NotificationItem,
} from "@/lib/notifications/types"

export interface NotificationsCenterViewProps {
  initialItems: NotificationItem[]
  initialUnreadCount: number
  migrationPending?: boolean
}

const CATEGORY_FILTERS: Array<NotificationCategory | "ALL"> = [
  "ALL",
  "APPOINTMENT",
  "CONSENT",
  "QUOTE",
  "PAYMENT",
  "INVENTORY",
  "VALIDATION",
  "ISSUE",
]

export function NotificationsCenterView({
  initialItems,
  initialUnreadCount,
  migrationPending = false,
}: NotificationsCenterViewProps) {
  const t = useTranslations("Notifications")
  const locale = useLocale()
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  const [items, setItems] = useState<NotificationItem[]>(initialItems)
  const [unreadCount, setUnreadCount] = useState<number>(initialUnreadCount)
  const [selectedCategory, setSelectedCategory] = useState<
    NotificationCategory | "ALL"
  >("ALL")
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    setItems(initialItems)
  }, [initialItems])

  useEffect(() => {
    setUnreadCount(initialUnreadCount)
  }, [initialUnreadCount])

  const dateTimeFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale === "es" ? "es-AR" : "en-US", {
        dateStyle: "medium",
        timeStyle: "short",
      }),
    [locale]
  )

  const filteredItems = useMemo(
    () =>
      items.filter((item) => {
        if (unreadOnly && item.read_at) return false
        if (selectedCategory !== "ALL" && item.category !== selectedCategory) {
          return false
        }
        return true
      }),
    [items, selectedCategory, unreadOnly]
  )

  const dayGroups = useMemo(
    () =>
      groupNotificationsByDay(filteredItems, locale, {
        today: t("checkpointToday"),
        yesterday: t("checkpointYesterday"),
      }),
    [filteredItems, locale, t]
  )

  const { pendingActionQueue, resolvedActionQueue } = useMemo(() => {
    const actionable = items.filter(
      (i) => i.severity === "ACTION_REQUIRED" || i.severity === "CRITICAL"
    )
    return {
      pendingActionQueue: actionable.filter((i) => !i.read_at),
      resolvedActionQueue: actionable.filter((i) => Boolean(i.read_at)),
    }
  }, [items])

  const handleMarkRead = (id: string) => {
    const target = items.find((row) => row.id === id)
    if (!target || target.read_at) return
    const nowIso = new Date().toISOString()
    setItems((prev) =>
      prev.map((row) => (row.id === id ? { ...row, read_at: nowIso } : row))
    )
    setUnreadCount((c) => Math.max(0, c - 1))
    startTransition(async () => {
      await markNotificationReadAction(id)
    })
  }

  const handleArchive = (item: NotificationItem) => {
    setItems((prev) => prev.filter((row) => row.id !== item.id))
    if (!item.read_at) {
      setUnreadCount((c) => Math.max(0, c - 1))
    }
    startTransition(async () => {
      await archiveNotificationAction(item.id)
    })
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

  return (
    <div className="min-w-0 space-y-5">
      {migrationPending && (
        <Alert className="border-amber-500/35 bg-amber-500/10 text-amber-900 dark:text-amber-300">
          <AlertDescription className="text-xs font-medium sm:text-sm">
            {t("migrationPendingNotice")}
          </AlertDescription>
        </Alert>
      )}

      {/* Action Queue built on shadcn AI Elements Trace / Queue pattern */}
      {(pendingActionQueue.length > 0 || resolvedActionQueue.length > 0) && (
        <Card className="min-w-0 border-t-2 border-t-violet-500/75 shadow-2xs">
          <CardContent className="space-y-3 pt-4">
            <Trace>
              {pendingActionQueue.length > 0 && (
                <TraceCollapsible defaultOpen>
                  <TraceCollapsibleTrigger>
                    <TraceLine status="pending">
                      <TraceIcon>
                        <Clock className="size-3.5 text-violet-600 dark:text-violet-400" />
                      </TraceIcon>
                      <TraceTitle className="font-semibold text-foreground">
                        {t("queuePending", {
                          count: pendingActionQueue.length,
                        })}
                      </TraceTitle>
                    </TraceLine>
                  </TraceCollapsibleTrigger>
                  <TraceCollapsibleContent className="space-y-2">
                    {pendingActionQueue.map((item) => {
                      const title = resolveNotificationText(
                        t,
                        item.title_key,
                        item.params,
                        item.event_type
                      )
                      const parsedTs = Date.parse(item.created_at)
                      const formattedTs = Number.isNaN(parsedTs)
                        ? ""
                        : dateTimeFormatter.format(new Date(parsedTs))
                      return (
                        <div
                          key={item.id}
                          className="flex flex-wrap items-center justify-between gap-2 py-0.5"
                        >
                          <TraceLine
                            status={
                              item.severity === "CRITICAL" ? "error" : undefined
                            }
                          >
                            <TraceIcon>
                              {item.severity === "CRITICAL" ? (
                                <ShieldAlert className="size-3.5 text-rose-600 dark:text-rose-400" />
                              ) : (
                                <AlertTriangle className="size-3.5 text-violet-600 dark:text-violet-400" />
                              )}
                            </TraceIcon>
                            <TraceTitle className="text-foreground">
                              {title}
                            </TraceTitle>
                            {mounted && formattedTs && (
                              <TraceDescription>{formattedTs}</TraceDescription>
                            )}
                          </TraceLine>
                          <div className="flex items-center gap-1.5">
                            {item.action_url && (
                              <Button
                                asChild
                                variant="outline"
                                size="xs"
                                onClick={() => handleMarkRead(item.id)}
                              >
                                <Link href={item.action_url}>
                                  <span>{t("openAction")}</span>
                                  <ArrowUpRight
                                    className="size-3"
                                    aria-hidden
                                  />
                                </Link>
                              </Button>
                            )}
                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              onClick={() => handleMarkRead(item.id)}
                            >
                              <Check className="size-3" aria-hidden />
                              <span>{t("markRead")}</span>
                            </Button>
                          </div>
                        </div>
                      )
                    })}
                  </TraceCollapsibleContent>
                </TraceCollapsible>
              )}

              {resolvedActionQueue.length > 0 && (
                <TraceCollapsible>
                  <TraceCollapsibleTrigger>
                    <TraceLine>
                      <TraceIcon>
                        <CheckCircle2 className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                      </TraceIcon>
                      <TraceTitle>
                        {t("queueResolved", {
                          count: resolvedActionQueue.length,
                        })}
                      </TraceTitle>
                    </TraceLine>
                  </TraceCollapsibleTrigger>
                  <TraceCollapsibleContent className="space-y-1.5">
                    {resolvedActionQueue.slice(0, 8).map((item) => {
                      const title = resolveNotificationText(
                        t,
                        item.title_key,
                        item.params,
                        item.event_type
                      )
                      return (
                        <TraceLine key={item.id}>
                          <TraceIcon>
                            <Check className="size-3 text-emerald-600 dark:text-emerald-400" />
                          </TraceIcon>
                          <TraceTitle>{title}</TraceTitle>
                        </TraceLine>
                      )
                    })}
                  </TraceCollapsibleContent>
                </TraceCollapsible>
              )}
            </Trace>
          </CardContent>
        </Card>
      )}

      {/* Main Feed built on shadcn AI Elements Chat (MessageScroller) + Message + Bubble + Checkpoint + Confirmation (Item) */}
      <Card className="min-w-0 border-t-2 border-t-teal-500/75 shadow-2xs">
        <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 space-y-1">
            <CardTitle className="flex flex-wrap items-center gap-2 text-sm font-semibold sm:text-base">
              <VitalisIcon name="activity" size="md" />
              <span>{t("centerTitle")}</span>
              <Badge
                variant="outline"
                className="border-teal-500/35 bg-teal-500/10 font-mono text-xs text-teal-700 tabular-nums dark:text-teal-300"
              >
                {unreadCount} {t("unreadShort")}
              </Badge>
            </CardTitle>
            <Marker className="text-[11px]">
              <MarkerIcon>
                <Radio className="size-3 text-emerald-600 dark:text-emerald-400" />
              </MarkerIcon>
              <MarkerContent>{t("checkpointRealtime")}</MarkerContent>
            </Marker>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant={unreadOnly ? "default" : "outline"}
              size="sm"
              aria-pressed={unreadOnly}
              onClick={() => setUnreadOnly((v) => !v)}
              className="h-8 text-xs"
            >
              {t("filters.unreadOnly")}
            </Button>
            {unreadCount > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isPending}
                onClick={handleMarkAllRead}
                className="h-8 gap-1.5 text-xs"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden />
                <span>{t("markAllRead")}</span>
              </Button>
            )}
            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-xs"
            >
              <Link href="/dashboard/settings">
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />
                <span>{t("preferencesLink")}</span>
              </Link>
            </Button>
          </div>
        </CardHeader>

        <CardContent className="min-w-0 space-y-4">
          {/* Category Filter Chips */}
          <div className="no-scrollbar flex flex-nowrap gap-1.5 overflow-x-auto border-b border-border/60 pb-3 sm:flex-wrap sm:overflow-visible">
            {CATEGORY_FILTERS.map((cat) => (
              <button
                key={cat}
                type="button"
                aria-pressed={selectedCategory === cat}
                onClick={() => setSelectedCategory(cat)}
                className={cn(
                  "shrink-0 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors sm:shrink",
                  selectedCategory === cat
                    ? "border-teal-500/40 bg-teal-500/12 text-teal-800 dark:text-teal-200"
                    : "border-border/70 bg-muted/30 text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                {t(`categories.${cat}`)}
              </button>
            ))}
          </div>

          {filteredItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
              <Inbox className="h-9 w-9 text-muted-foreground/45" aria-hidden />
              <p className="text-sm font-medium text-muted-foreground">
                {t("emptyCenter")}
              </p>
            </div>
          ) : (
            <MessageScrollerProvider>
              <MessageScroller className="max-h-[65vh] min-h-72">
                <MessageScrollerViewport className="pr-1">
                  <MessageScrollerContent className="gap-5 pb-4">
                    {unreadCount > 0 && !unreadOnly && (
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
                        <MessageGroup className="gap-4">
                          <NotificationCheckpoint
                            label={group.label}
                            icon={<CalendarDays className="size-3.5" />}
                          />

                          {group.items.map((item) => {
                            const isUnread = !item.read_at
                            const isConfirmationPrompt =
                              isUnread &&
                              (item.severity === "ACTION_REQUIRED" ||
                                item.severity === "CRITICAL")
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
                            const formattedTs = Number.isNaN(parsedTs)
                              ? ""
                              : dateTimeFormatter.format(new Date(parsedTs))
                            const bubbleVariant =
                              resolveNotificationBubbleVariant(item)

                            return (
                              <Message
                                key={item.id}
                                align="start"
                                className={cn(
                                  "rounded-xl px-2 py-1.5 transition-colors",
                                  isUnread &&
                                    "border-l-2 border-l-teal-500/70 bg-teal-500/3"
                                )}
                              >
                                <MessageAvatar className="mt-1 self-start bg-transparent">
                                  <VitalisIcon name={iconName} size="lg" />
                                </MessageAvatar>

                                <MessageContent className="min-w-0 gap-1.5">
                                  <MessageHeader className="flex-wrap gap-2 px-1">
                                    <span
                                      className={cn(
                                        "text-xs text-foreground sm:text-sm",
                                        isUnread
                                          ? "font-semibold"
                                          : "font-medium text-foreground/85"
                                      )}
                                    >
                                      {title}
                                    </span>
                                    <Badge
                                      variant="outline"
                                      className={cn(
                                        "text-[10px] font-semibold",
                                        NOTIFICATION_SEVERITY_BADGE_CLASS[
                                          item.severity
                                        ]
                                      )}
                                    >
                                      {t(`severity.${item.severity}`)}
                                    </Badge>
                                    <Badge
                                      variant="secondary"
                                      className="text-[10px]"
                                    >
                                      {t(`categories.${item.category}`)}
                                    </Badge>
                                  </MessageHeader>

                                  {isConfirmationPrompt ? (
                                    /* Confirmation pattern (shadcn Item + action buttons) */
                                    <Item
                                      variant="outline"
                                      className={cn(
                                        "rounded-xl border",
                                        item.severity === "CRITICAL"
                                          ? "border-rose-500/40 bg-rose-500/5"
                                          : "border-violet-500/35 bg-violet-500/5"
                                      )}
                                    >
                                      <ItemMedia variant="icon">
                                        {item.severity === "CRITICAL" ? (
                                          <ShieldAlert className="size-4 text-rose-600 dark:text-rose-400" />
                                        ) : (
                                          <AlertTriangle className="size-4 text-violet-600 dark:text-violet-400" />
                                        )}
                                      </ItemMedia>
                                      <ItemContent className="min-w-0">
                                        <ItemTitle className="text-xs font-semibold text-foreground">
                                          {t("confirmationRequired")}
                                        </ItemTitle>
                                        <ItemDescription className="line-clamp-none text-xs leading-relaxed text-foreground/85 sm:text-sm">
                                          {body || title}
                                        </ItemDescription>
                                      </ItemContent>
                                      <ItemActions className="flex-wrap">
                                        {item.action_url && (
                                          <Button
                                            asChild
                                            variant="default"
                                            size="sm"
                                            onClick={() =>
                                              handleMarkRead(item.id)
                                            }
                                            className="h-8 gap-1 bg-teal-700 text-xs text-white hover:bg-teal-800"
                                          >
                                            <Link href={item.action_url}>
                                              <span>{t("openAction")}</span>
                                              <ArrowUpRight
                                                className="h-3.5 w-3.5"
                                                aria-hidden
                                              />
                                            </Link>
                                          </Button>
                                        )}
                                        <Button
                                          type="button"
                                          variant="outline"
                                          size="sm"
                                          onClick={() =>
                                            handleMarkRead(item.id)
                                          }
                                          className="h-8 gap-1 text-xs"
                                        >
                                          <Check
                                            className="h-3.5 w-3.5"
                                            aria-hidden
                                          />
                                          <span>{t("markRead")}</span>
                                        </Button>
                                        <Button
                                          type="button"
                                          variant="ghost"
                                          size="icon-sm"
                                          aria-label={t("archiveAction")}
                                          onClick={() => handleArchive(item)}
                                          className="text-muted-foreground hover:text-foreground"
                                        >
                                          <Archive
                                            className="h-3.5 w-3.5"
                                            aria-hidden
                                          />
                                        </Button>
                                      </ItemActions>
                                    </Item>
                                  ) : (
                                    <Bubble
                                      variant={bubbleVariant}
                                      className="w-full max-w-full sm:max-w-[92%]"
                                    >
                                      <BubbleContent className="w-full px-3 py-2 text-xs leading-relaxed sm:text-sm">
                                        {body || title}
                                      </BubbleContent>
                                    </Bubble>
                                  )}

                                  <MessageFooter className="flex-wrap justify-between gap-2 px-1">
                                    {mounted && formattedTs && (
                                      <span className="text-[11px] text-muted-foreground tabular-nums">
                                        {formattedTs}
                                      </span>
                                    )}

                                    {!isConfirmationPrompt && (
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        {item.action_url && (
                                          <Button
                                            asChild
                                            variant="outline"
                                            size="xs"
                                            onClick={() => {
                                              if (isUnread)
                                                handleMarkRead(item.id)
                                            }}
                                            className="gap-1"
                                          >
                                            <Link href={item.action_url}>
                                              <span>{t("openAction")}</span>
                                              <ArrowUpRight
                                                className="size-3"
                                                aria-hidden
                                              />
                                            </Link>
                                          </Button>
                                        )}
                                        {isUnread && (
                                          <Button
                                            type="button"
                                            variant="ghost"
                                            size="xs"
                                            onClick={() =>
                                              handleMarkRead(item.id)
                                            }
                                            className="gap-1 text-teal-700 hover:bg-teal-500/10 dark:text-teal-300"
                                          >
                                            <Check
                                              className="size-3"
                                              aria-hidden
                                            />
                                            <span>{t("markRead")}</span>
                                          </Button>
                                        )}
                                        <Button
                                          type="button"
                                          variant="ghost"
                                          size="icon-xs"
                                          aria-label={t("archiveAction")}
                                          onClick={() => handleArchive(item)}
                                          className="text-muted-foreground hover:text-foreground"
                                        >
                                          <Archive
                                            className="size-3"
                                            aria-hidden
                                          />
                                        </Button>
                                      </div>
                                    )}
                                  </MessageFooter>
                                </MessageContent>
                              </Message>
                            )
                          })}
                        </MessageGroup>
                      </MessageScrollerItem>
                    ))}
                  </MessageScrollerContent>
                </MessageScrollerViewport>
                <MessageScrollerButton
                  direction="start"
                  aria-label={t("scrollToLatest")}
                />
              </MessageScroller>
            </MessageScrollerProvider>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
