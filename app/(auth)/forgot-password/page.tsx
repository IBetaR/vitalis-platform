import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { ForgotPasswordForm } from "@/components/auth/forgot-password-form"
import { AuthRecoverySidePanel } from "@/components/auth/auth-recovery-side-panel"
import { BrandLogo } from "@/components/layout/brand-logo"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Auth")
  const title = t.has("forgotPasswordTitle")
    ? t("forgotPasswordTitle")
    : "Forgot Password"

  return {
    title: `${title} | Vitalis Platform`,
    description:
      "Secure clinical account recovery and credential reset workflow",
  }
}

export default async function ForgotPasswordPage() {
  const t = await getTranslations("Auth")

  const heading = t.has("forgotPasswordHeading")
    ? t("forgotPasswordHeading")
    : "Forgot password?"

  const subheading = t.has("forgotPasswordSubheading")
    ? t("forgotPasswordSubheading")
    : "Enter your email and we'll send you a secure link to reset your account credentials."

  return (
    <div className="grid min-h-screen w-full lg:grid-cols-2">
      {/* Security & Infrastructure Protection Side Panel */}
      <AuthRecoverySidePanel />

      {/* Form Container */}
      <div className="flex flex-col items-center justify-center p-6 lg:p-10 xl:p-12">
        <div className="w-full max-w-sm space-y-6">
          <div className="lg:hidden">
            <BrandLogo size="md" showSubtitle />
          </div>

          <div className="space-y-2 text-left lg:text-center">
            <h1 className="text-2xl font-bold tracking-tight">{heading}</h1>
            <p className="text-xs text-muted-foreground">{subheading}</p>
          </div>

          <ForgotPasswordForm />
        </div>
      </div>
    </div>
  )
}
