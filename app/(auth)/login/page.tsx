// vitalis-platform/app/(auth)/login/page.tsx
import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { LoginForm } from "@/components/auth/login-form"
import { AuthSidePanel } from "@/components/auth/auth-side-panel"
import { SiteFooter } from "@/components/layout/site-footer"
import { BrandLogo } from "@/components/layout/brand-logo"
import { sanitizeNextPath } from "@/lib/auth/redirect-utils"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Login")
  return {
    title: t("title"),
    description: t("subtitle"),
  }
}

interface LoginPageProps {
  searchParams: Promise<{ error?: string; next?: string }>
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const t = await getTranslations("Login")
  const resolvedParams = await searchParams
  const errorParam = resolvedParams?.error
  const safeRedirectTo = sanitizeNextPath(resolvedParams?.next, "/dashboard")

  return (
    <div className="flex min-h-svh flex-col bg-background">
      <div className="grid flex-1 lg:grid-cols-2">
        {/* Left: brand narrative panel */}
        <AuthSidePanel />

        {/* Right: form */}
        <div className="flex flex-col">
          <main className="flex flex-1 items-center justify-center p-6 md:p-10">
            <div className="w-full max-w-sm space-y-6">
              {/* Brand — visible only on mobile since panel is hidden */}
              <div className="lg:hidden">
                <BrandLogo size="md" showSubtitle />
              </div>

              <div className="space-y-2">
                <h1 className="text-2xl font-semibold tracking-tight">
                  {t("title")}
                </h1>
                <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
              </div>

              <LoginForm
                redirectTo={safeRedirectTo}
                initialError={errorParam}
              />

              <div className="text-center">
                <Link
                  href="/"
                  className="inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
                >
                  <ArrowLeft className="h-3 w-3" />
                  {t("backToHome")}
                </Link>
              </div>
            </div>
          </main>
        </div>
      </div>

      <SiteFooter variant="compact" />
    </div>
  )
}
