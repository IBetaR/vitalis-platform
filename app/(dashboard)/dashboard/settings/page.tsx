/**
 * @file page.tsx
 * @description Authenticated Account & Security Settings page allowing any active
 * user (specialists, admins, staff, and patients) to review their account identity
 * and update their login password directly from the dashboard.
 */

import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { ShieldCheck } from "lucide-react"

import { getNotificationPreferencesAction } from "@/app/actions/notifications"
import { UpdatePasswordForm } from "@/components/auth/update-password-form"
import { NotificationPreferencesCard } from "@/components/notifications/notification-preferences-card"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { getCurrentUserServer } from "@/lib/api/auth-server"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Settings")
  return {
    title: t("title"),
    description: t("subtitle"),
  }
}

export default async function DashboardSettingsPage() {
  const currentUser = await getCurrentUserServer()
  if (!currentUser || !currentUser.is_active) {
    redirect("/login?error=account_inactive")
  }

  const [t, tAuth, prefsRes] = await Promise.all([
    getTranslations("Settings"),
    getTranslations("Auth"),
    getNotificationPreferencesAction(),
  ])

  return (
    <div className="mx-auto max-w-8xl space-y-6">
      <div className="flex items-center gap-3.5">
        <img
          src="/icons/module-settings.svg"
          alt=""
          width={40}
          height={40}
          aria-hidden="true"
          className="h-10 w-10 shrink-0"
        />
        <div className="space-y-0.5">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {t("title")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Account Identity Summary */}
        <Card className="border-t-2 border-t-sky-500/70 shadow-2xs">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2.5 text-sm font-semibold">
              <img
                src="/icons/module-portal.svg"
                alt=""
                width={28}
                height={28}
                aria-hidden="true"
                className="h-7 w-7 shrink-0"
              />
              <span>{t("accountCard.title")}</span>
            </CardTitle>
            <CardDescription className="text-xs">
              {t("accountCard.description")}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="space-y-3 rounded-xl border border-border/70 bg-muted/20 p-3.5">
              <div>
                <span className="text-[11px] text-muted-foreground">
                  {t("accountCard.fullName")}
                </span>
                <p className="mt-0.5 text-sm font-semibold text-foreground">
                  {currentUser.full_name}
                </p>
              </div>
              <Separator className="bg-border/60" />
              <div>
                <span className="text-[11px] text-muted-foreground">
                  {t("accountCard.email")}
                </span>
                <p className="mt-0.5 font-mono text-xs text-foreground">
                  {currentUser.email}
                </p>
              </div>
              <Separator className="bg-border/60" />
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant="outline"
                  className="border-sky-500/35 bg-sky-500/10 font-mono text-[10px] font-semibold text-sky-700 dark:text-sky-300"
                >
                  {currentUser.role}
                </Badge>
                {currentUser.specialty && (
                  <Badge
                    variant="outline"
                    className="border-teal-500/35 bg-teal-500/10 font-mono text-[10px] font-medium text-teal-700 dark:text-teal-300"
                  >
                    {currentUser.specialty}
                  </Badge>
                )}
                <Badge
                  variant="outline"
                  className="border-emerald-500/35 bg-emerald-500/10 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300"
                >
                  {t("accountCard.activeStatus")}
                </Badge>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl border border-border/60 bg-muted/30 p-3 text-muted-foreground">
              <ShieldCheck
                className="mt-0.5 h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400"
                aria-hidden
              />
              <p className="leading-relaxed">{tAuth("whitelistNotice")}</p>
            </div>
          </CardContent>
        </Card>

        {/* Password & Security Credentials */}
        <Card className="border-t-2 border-t-teal-500/70 shadow-2xs">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2.5 text-sm font-semibold">
              <img
                src="/icons/module-governance.svg"
                alt=""
                width={28}
                height={28}
                aria-hidden="true"
                className="h-7 w-7 shrink-0"
              />
              <span>{t("securityCard.title")}</span>
            </CardTitle>
            <CardDescription className="text-xs">
              {tAuth("updatePasswordSubheading")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <UpdatePasswordForm mode="settings" />
          </CardContent>
        </Card>

        {/* Notification Channels & Quiet Hours Preferences */}
        {prefsRes.success && prefsRes.data && (
          <NotificationPreferencesCard initialPreferences={prefsRes.data} />
        )}
      </div>
    </div>
  )
}
