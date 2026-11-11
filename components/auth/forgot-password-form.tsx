"use client"

import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { Loader2, ArrowLeft, MailCheck, ShieldCheck } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"

import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { requestPasswordReset } from "@/lib/api/auth"
import { cn } from "@/lib/utils"

const forgotSchema = z.object({
  email: z.string().email({ message: "Please enter a valid email address" }),
})

type ForgotInput = z.infer<typeof forgotSchema>

export function ForgotPasswordForm() {
  const t = useTranslations("Auth")
  const [serverError, setServerError] = useState<string | null>(null)
  const [isSubmitted, setIsSubmitted] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotInput>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: "" },
  })

  async function onSubmit(data: ForgotInput) {
    setServerError(null)
    setIsSubmitting(true)
    try {
      await requestPasswordReset(data.email)
      setIsSubmitted(true)
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : "Failed to send reset email"
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  if (isSubmitted) {
    return (
      <div className="space-y-6 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-teal-500/10 text-teal-700 dark:text-teal-300">
          <MailCheck className="h-6 w-6" />
        </div>
        <div className="space-y-2">
          <h3 className="text-lg font-semibold tracking-tight">
            {t("checkYourEmail") || "Check your email"}
          </h3>
          <p className="text-sm text-muted-foreground">
            {t("resetEmailSentDescription") ||
              "If your email is registered and authorized in the practice database, we have sent a password reset link to your inbox."}
          </p>
        </div>
        <Link
          href="/login"
          className={cn(buttonVariants({ variant: "outline" }), "w-full")}
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          {t("backToLogin") || "Back to login"}
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {serverError && (
        <Alert variant="destructive">
          <AlertDescription>{serverError}</AlertDescription>
        </Alert>
      )}

      <div className="flex items-start gap-3 rounded-xl border bg-muted/30 p-3 text-xs text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
        <p>
          {t("whitelistNotice") ||
            "Access to Vitalis Platform is governed by strict RLS and role-based access control managed by clinical administration."}
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="space-y-2">
          <Label htmlFor="email">{t("email") || "Email address"}</Label>
          <Input
            id="email"
            type="email"
            placeholder="name@example.com"
            autoComplete="email"
            autoFocus
            disabled={isSubmitting}
            aria-invalid={Boolean(errors.email)}
            {...register("email")}
          />
          {errors.email && (
            <p className="text-xs text-destructive">{errors.email.message}</p>
          )}
        </div>

        <Button
          type="submit"
          className="w-full bg-teal-700 text-white hover:bg-teal-800"
          disabled={isSubmitting}
          size="lg"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              {t("sendingResetLink") || "Sending reset link..."}
            </>
          ) : (
            t("sendResetInstructions") || "Send reset instructions"
          )}
        </Button>
      </form>

      <div className="text-center">
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {t("backToLogin") || "Back to login"}
        </Link>
      </div>
    </div>
  )
}
