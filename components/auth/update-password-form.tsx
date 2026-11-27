"use client"

/**
 * @file update-password-form.tsx
 * @description Authenticated credential reset form reached via `/auth/callback?next=/update-password`.
 */

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { ArrowRight, CheckCircle2, KeyRound, Loader2 } from "lucide-react"
import { useTranslations } from "next-intl"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { updatePassword } from "@/lib/api/auth"
import {
  updatePasswordSchema,
  type UpdatePasswordInput,
} from "@/lib/schemas/auth"
import { cn } from "@/lib/utils"

interface UpdatePasswordFormProps {
  mode?: "recovery" | "settings"
}

export function UpdatePasswordForm({
  mode = "recovery",
}: UpdatePasswordFormProps) {
  const t = useTranslations("Auth")
  const router = useRouter()
  const [serverError, setServerError] = useState<string | null>(null)
  const [isUpdated, setIsUpdated] = useState(false)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<UpdatePasswordInput>({
    resolver: zodResolver(updatePasswordSchema),
    defaultValues: {
      password: "",
      confirmPassword: "",
    },
  })

  async function onSubmit(data: UpdatePasswordInput) {
    setServerError(null)
    setIsUpdated(false)
    try {
      await updatePassword(data.password)
      setIsUpdated(true)
      if (mode === "settings") {
        reset()
      }
      router.refresh()
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : t("updatePasswordError")
      )
    }
  }

  if (isUpdated && mode === "recovery") {
    return (
      <div className="space-y-6 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-teal-500/10 text-teal-700 dark:text-teal-300">
          <CheckCircle2 className="h-6 w-6" aria-hidden />
        </div>
        <div className="space-y-2">
          <h3 className="text-lg font-semibold tracking-tight">
            {t("passwordUpdatedHeading")}
          </h3>
          <p className="text-sm text-muted-foreground">
            {t("passwordUpdatedDescription")}
          </p>
        </div>
        <Link
          href="/dashboard"
          className={cn(
            buttonVariants({ size: "lg" }),
            "w-full bg-teal-700 text-white hover:bg-teal-800"
          )}
        >
          <span>{t("continueToDashboard")}</span>
          <ArrowRight className="ml-2 h-4 w-4" aria-hidden />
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

      {isUpdated && mode === "settings" && (
        <Alert className="border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4" aria-hidden />
          <AlertDescription className="text-xs font-medium">
            {t("passwordUpdatedDescription")}
          </AlertDescription>
        </Alert>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="space-y-2">
          <Label htmlFor="new-password">{t("newPasswordLabel")}</Label>
          <Input
            id="new-password"
            type="password"
            placeholder="••••••••"
            autoComplete="new-password"
            autoFocus
            disabled={isSubmitting}
            aria-invalid={Boolean(errors.password)}
            {...register("password")}
          />
          {errors.password && (
            <p className="text-xs text-destructive">
              {errors.password.message}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="confirm-password">{t("confirmPasswordLabel")}</Label>
          <Input
            id="confirm-password"
            type="password"
            placeholder="••••••••"
            autoComplete="new-password"
            disabled={isSubmitting}
            aria-invalid={Boolean(errors.confirmPassword)}
            {...register("confirmPassword")}
          />
          {errors.confirmPassword && (
            <p className="text-xs text-destructive">
              {errors.confirmPassword.message}
            </p>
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
              <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
              {t("updatingPassword")}
            </>
          ) : (
            <>
              <KeyRound className="mr-2 h-4 w-4" aria-hidden />
              {t("updatePasswordButton")}
            </>
          )}
        </Button>
      </form>
    </div>
  )
}
