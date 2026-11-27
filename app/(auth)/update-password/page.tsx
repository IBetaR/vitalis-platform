/**
 * @file page.tsx
 * @description Password update screen reached after verifying a Supabase recovery link
 * via `/auth/callback?next=/update-password`.
 */

import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { getTranslations } from "next-intl/server"

import { AuthRecoverySidePanel } from "@/components/auth/auth-recovery-side-panel"
import { UpdatePasswordForm } from "@/components/auth/update-password-form"
import { BrandLogo } from "@/components/layout/brand-logo"
import { createClient } from "@/lib/supabase/server"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Auth")
  return {
    title: `${t("updatePasswordTitle")} | Vitalis Platform`,
    description: t("updatePasswordSubheading"),
  }
}

export default async function UpdatePasswordPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/forgot-password")
  }

  const t = await getTranslations("Auth")

  return (
    <div className="grid min-h-svh w-full bg-background lg:grid-cols-2">
      <AuthRecoverySidePanel />

      <div className="flex flex-col items-center justify-center p-6 lg:p-10 xl:p-12">
        <div className="w-full max-w-sm space-y-6">
          <div className="lg:hidden">
            <BrandLogo size="md" showSubtitle />
          </div>

          <div className="space-y-2 text-left lg:text-center">
            <h1 className="text-2xl font-bold tracking-tight">
              {t("updatePasswordHeading")}
            </h1>
            <p className="text-xs text-muted-foreground">
              {t("updatePasswordSubheading")}
            </p>
          </div>

          <UpdatePasswordForm />
        </div>
      </div>
    </div>
  )
}
