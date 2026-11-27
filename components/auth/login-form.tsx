"use client"

import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Loader2, LogIn } from "lucide-react"
import { useTranslations } from "next-intl"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import {
  loginSchema,
  type LoginInput,
  type LoginOutput,
} from "@/lib/schemas/auth"
import { login, signInWithGoogle } from "@/lib/api/auth"
import { sanitizeNextPath } from "@/lib/auth/redirect-utils"
import { isRedirectError } from "next/dist/client/components/redirect-error"

interface LoginFormProps {
  redirectTo?: string
  initialError?: string
}

export function LoginForm({
  redirectTo = "/dashboard",
  initialError,
}: LoginFormProps) {
  const t = useTranslations("Login")
  const router = useRouter()
  const safeRedirectTo = sanitizeNextPath(redirectTo, "/dashboard")

  const getFormattedError = (error?: string) => {
    if (!error) return null
    let decoded = error
    try {
      decoded = decodeURIComponent(error)
    } catch {
      // Keep raw string if already decoded or malformed
    }
    if (decoded === "account_inactive") {
      return "This account has been deactivated. Please contact your system administrator."
    }
    if (decoded === "auth_callback_failed") {
      return "Authentication link expired or invalid. Please sign in again."
    }
    if (
      decoded.includes("Could not authenticate") ||
      decoded.includes("Database error")
    ) {
      return "Access Restricted: Your email account is not authorized on this practice whitelist registry node."
    }
    return decoded
  }

  const [serverError, setServerError] = useState<string | null>(() =>
    getFormattedError(initialError)
  )
  const [isGooglePending, startGoogleTransition] = useTransition()

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput, unknown, LoginOutput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
      remember: false,
    },
  })

  async function onSubmit(data: LoginOutput) {
    setServerError(null)
    try {
      await login(data)
      router.push(safeRedirectTo)
      router.refresh()
    } catch (err) {
      if (isRedirectError(err)) throw err
      const message =
        err instanceof Error ? err.message : "An unexpected error occurred"
      setServerError(message)
    }
  }

  const handleGoogleLogin = () => {
    setServerError(null)
    startGoogleTransition(async () => {
      try {
        await signInWithGoogle(safeRedirectTo)
      } catch (err) {
        if (isRedirectError(err)) {
          throw err
        }
        const message =
          err instanceof Error ? err.message : "Google sign-in failed"
        setServerError(message)
      }
    })
  }

  return (
    <div className="space-y-4">
      {serverError && (
        <Alert variant="destructive">
          <AlertDescription>{serverError}</AlertDescription>
        </Alert>
      )}

      {/* Google OAuth Button with Official Colors */}
      <Button
        type="button"
        variant="outline"
        className="w-full gap-2 font-medium"
        onClick={handleGoogleLogin}
        disabled={isSubmitting || isGooglePending}
        size="lg"
      >
        {isGooglePending ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <svg className="h-4 w-4" viewBox="0 0 24 24">
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
            />
          </svg>
        )}
        {t("continueWithGoogle") || "Continue with Google"}
      </Button>

      <div className="relative flex items-center py-2">
        <div className="grow border-t border-border"></div>
        <span className="mx-4 shrink text-xs text-muted-foreground uppercase">
          {t("orContinueWith") || "Or continue with"}
        </span>
        <div className="grow border-t border-border"></div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="space-y-2">
          <Label htmlFor="email">{t("email")}</Label>
          <Input
            id="email"
            type="email"
            placeholder={t("emailPlaceholder")}
            autoComplete="email"
            autoFocus
            disabled={isSubmitting || isGooglePending}
            aria-invalid={Boolean(errors.email)}
            {...register("email")}
          />
          {errors.email && (
            <p className="text-xs text-destructive">{errors.email.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">{t("password")}</Label>
            <a
              href="/forgot-password"
              className="text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              {t("forgot")}
            </a>
          </div>
          <Input
            id="password"
            type="password"
            placeholder={t("passwordPlaceholder")}
            autoComplete="current-password"
            disabled={isSubmitting || isGooglePending}
            aria-invalid={Boolean(errors.password)}
            {...register("password")}
          />
          {errors.password && (
            <p className="text-xs text-destructive">
              {errors.password.message}
            </p>
          )}
        </div>

        <label className="flex items-center gap-2 text-xs select-none">
          <input
            type="checkbox"
            className="h-3.5 w-3.5 rounded border-input"
            disabled={isSubmitting || isGooglePending}
            {...register("remember")}
          />
          <span className="text-muted-foreground">{t("remember")}</span>
        </label>

        <Button
          type="submit"
          className="w-full bg-teal-700 text-white hover:bg-teal-800"
          disabled={isSubmitting || isGooglePending}
          size="lg"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              {t("signingIn")}
            </>
          ) : (
            <>
              <LogIn className="mr-2 h-4 w-4" />
              {t("signIn")}
            </>
          )}
        </Button>
      </form>
    </div>
  )
}
