"use client"

/**
 * @file notification-preferences-card.tsx
 * @description Mobile-first Notification Channels, Quiet Hours, and Category
 * Preferences card embedded in `/dashboard/settings`, supporting internal-first
 * controls today and pluggable external channels (Email, Web Push, WhatsApp).
 */

import { useState, useTransition } from "react"
import { useTranslations } from "next-intl"
import { Save } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { VitalisIcon } from "@/components/ui/vitalis-icon"
import { updateNotificationPreferencesAction } from "@/app/actions/notifications"
import type {
  NotificationCategory,
  NotificationPreferences,
} from "@/lib/notifications/types"

const MUTABLE_CATEGORIES: NotificationCategory[] = [
  "APPOINTMENT",
  "PAYMENT",
  "INVENTORY",
  "VALIDATION",
  "MESSAGE",
]

export function NotificationPreferencesCard({
  initialPreferences,
}: {
  initialPreferences: NotificationPreferences
}) {
  const t = useTranslations("Notifications.preferences")
  const tCat = useTranslations("Notifications.categories")
  const [isPending, startTransition] = useTransition()

  const [preferredLocale, setPreferredLocale] = useState<"en" | "es">(
    initialPreferences.preferred_locale
  )
  const [inAppEnabled, setInAppEnabled] = useState(
    initialPreferences.in_app_enabled
  )
  const [emailEnabled, setEmailEnabled] = useState(
    initialPreferences.email_enabled
  )
  const [emailDigestFrequency, setEmailDigestFrequency] = useState<
    "IMMEDIATE" | "DAILY" | "OFF"
  >(initialPreferences.email_digest_frequency)
  const [quietHoursEnabled, setQuietHoursEnabled] = useState(
    Boolean(initialPreferences.quiet_hours?.enabled)
  )
  const [quietHoursStart, setQuietHoursStart] = useState(
    initialPreferences.quiet_hours?.start ?? "22:00"
  )
  const [quietHoursEnd, setQuietHoursEnd] = useState(
    initialPreferences.quiet_hours?.end ?? "07:00"
  )
  const [mutedCategories, setMutedCategories] = useState<
    NotificationCategory[]
  >(initialPreferences.muted_categories ?? [])

  const [feedback, setFeedback] = useState<{
    type: "ok" | "err"
    msg: string
  } | null>(null)

  const toggleMutedCategory = (cat: NotificationCategory) => {
    setMutedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    )
  }

  const handleSave = () => {
    setFeedback(null)
    startTransition(async () => {
      const res = await updateNotificationPreferencesAction({
        preferredLocale,
        inAppEnabled,
        webPushEnabled: initialPreferences.web_push_enabled,
        emailEnabled,
        emailDigestFrequency,
        whatsappEnabled: initialPreferences.whatsapp_enabled,
        whatsappPhoneE164: initialPreferences.whatsapp_phone_e164,
        quietHoursEnabled,
        quietHoursStart,
        quietHoursEnd,
        quietHoursTimezone:
          initialPreferences.quiet_hours?.timezone ??
          "America/Argentina/Buenos_Aires",
        mutedCategories,
      })

      if (!res.success) {
        setFeedback({
          type: "err",
          msg: res.error ?? t("saveError"),
        })
        return
      }
      setFeedback({ type: "ok", msg: t("savedSuccess") })
    })
  }

  return (
    <Card className="border-t-2 border-t-violet-500/70 shadow-2xs lg:col-span-2">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2.5 text-sm font-semibold sm:text-base">
            <VitalisIcon name="activity" size="md" />
            <span>{t("title")}</span>
          </CardTitle>
          <Badge
            variant="outline"
            className="border-teal-500/35 bg-teal-500/10 text-[11px] font-medium text-teal-700 dark:text-teal-300"
          >
            {t("internalFirstBadge")}
          </Badge>
        </div>
        <CardDescription className="text-xs sm:text-sm">
          {t("description")}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-5 text-sm">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {/* In-App Channel */}
          <div className="flex items-start gap-3 rounded-xl border border-border/70 bg-muted/20 p-3.5">
            <Checkbox
              id="pref-in-app"
              checked={inAppEnabled}
              onCheckedChange={(v) => setInAppEnabled(v === true)}
              className="mt-0.5"
            />
            <div className="space-y-0.5">
              <Label htmlFor="pref-in-app" className="cursor-pointer font-semibold">
                {t("inAppLabel")}
              </Label>
              <p className="text-xs text-muted-foreground">{t("inAppHint")}</p>
            </div>
          </div>

          {/* Email Channel (Outbox-ready) */}
          <div className="flex items-start gap-3 rounded-xl border border-border/70 bg-muted/20 p-3.5">
            <Checkbox
              id="pref-email"
              checked={emailEnabled}
              onCheckedChange={(v) => setEmailEnabled(v === true)}
              className="mt-0.5"
            />
            <div className="space-y-0.5">
              <Label htmlFor="pref-email" className="cursor-pointer font-semibold">
                {t("emailLabel")}
              </Label>
              <p className="text-xs text-muted-foreground">{t("emailHint")}</p>
            </div>
          </div>

          {/* Preferred Background Notification Locale */}
          <div className="space-y-1.5 rounded-xl border border-border/70 bg-muted/20 p-3.5">
            <Label htmlFor="pref-locale" className="text-xs font-semibold">
              {t("localeLabel")}
            </Label>
            <Select
              value={preferredLocale}
              onValueChange={(v) => setPreferredLocale(v as "en" | "es")}
            >
              <SelectTrigger id="pref-locale" className="h-9 w-full bg-background text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectGroup>
                  <SelectItem value="es">Español (ES)</SelectItem>
                  <SelectItem value="en">English (EN)</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Digest Frequency & Quiet Hours */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 rounded-xl border border-border/70 bg-muted/15 p-3.5">
            <Label htmlFor="pref-digest" className="text-xs font-semibold">
              {t("digestLabel")}
            </Label>
            <Select
              value={emailDigestFrequency}
              onValueChange={(v) =>
                setEmailDigestFrequency(v as "IMMEDIATE" | "DAILY" | "OFF")
              }
            >
              <SelectTrigger id="pref-digest" className="h-9 w-full bg-background text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectGroup>
                  <SelectItem value="IMMEDIATE">
                    {t("digestImmediate")}
                  </SelectItem>
                  <SelectItem value="DAILY">{t("digestDaily")}</SelectItem>
                  <SelectItem value="OFF">{t("digestOff")}</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2.5 rounded-xl border border-border/70 bg-muted/15 p-3.5">
            <div className="flex items-center gap-2.5">
              <Checkbox
                id="pref-quiet-hours"
                checked={quietHoursEnabled}
                onCheckedChange={(v) => setQuietHoursEnabled(v === true)}
              />
              <Label
                htmlFor="pref-quiet-hours"
                className="cursor-pointer text-xs font-semibold"
              >
                {t("quietHoursLabel")}
              </Label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Input
                type="time"
                disabled={!quietHoursEnabled}
                value={quietHoursStart}
                onChange={(e) => setQuietHoursStart(e.target.value)}
                className="h-9 bg-background text-xs tabular-nums"
              />
              <Input
                type="time"
                disabled={!quietHoursEnabled}
                value={quietHoursEnd}
                onChange={(e) => setQuietHoursEnd(e.target.value)}
                className="h-9 bg-background text-xs tabular-nums"
              />
            </div>
          </div>
        </div>

        {/* Muted Non-Critical Categories */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-foreground">
            {t("mutedCategoriesLabel")}
          </p>
          <p className="text-xs text-muted-foreground">
            {t("mutedCategoriesHint")}
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            {MUTABLE_CATEGORIES.map((cat) => {
              const muted = mutedCategories.includes(cat)
              return (
                <Label
                  key={cat}
                  htmlFor={`mute-cat-${cat}`}
                  className="flex cursor-pointer items-center gap-2 rounded-lg border border-border/70 bg-muted/20 px-3 py-1.5 text-xs font-medium"
                >
                  <Checkbox
                    id={`mute-cat-${cat}`}
                    checked={muted}
                    onCheckedChange={() => toggleMutedCategory(cat)}
                  />
                  <span>{tCat(cat)}</span>
                </Label>
              )
            })}
          </div>
        </div>

        {feedback && (
          <Alert
            className={
              feedback.type === "ok"
                ? "border-emerald-500/35 bg-emerald-500/10 py-2.5 text-emerald-700 dark:text-emerald-300"
                : "border-destructive/35 bg-destructive/10 py-2.5 text-destructive"
            }
          >
            <AlertDescription className="text-xs font-medium">
              {feedback.msg}
            </AlertDescription>
          </Alert>
        )}

        <Separator />

        <div className="flex justify-end">
          <Button
            type="button"
            disabled={isPending}
            onClick={handleSave}
            className="h-9 w-full gap-1.5 bg-teal-700 text-xs font-semibold text-white hover:bg-teal-800 sm:w-auto"
          >
            <Save className="h-3.5 w-3.5" aria-hidden />
            <span>{isPending ? t("savingButton") : t("saveButton")}</span>
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
