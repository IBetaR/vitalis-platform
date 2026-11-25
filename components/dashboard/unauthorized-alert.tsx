/**
 * @file unauthorized-alert.tsx
 * @description Client component to display an alert banner when unauthorized access is attempted.
 */

"use client"

import { useSearchParams, useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { useTranslations } from "next-intl"
import { ShieldAlert, X } from "lucide-react"

export function UnauthorizedAlert() {
  const t = useTranslations("Dashboard.unauthorizedAlert")
  const searchParams = useSearchParams()
  const router = useRouter()
  const [showAlert, setShowAlert] = useState(false)

  useEffect(() => {
    if (searchParams.get("error") === "unauthorized") {
      setShowAlert(true)
    }
  }, [searchParams])

  if (!showAlert) return null

  const handleDismiss = () => {
    setShowAlert(false)
    // Clean up the URL search parameter without reloading the page
    router.replace("/dashboard", { scroll: false })
  }

  return (
    <div
      role="alert"
      className="relative mb-4 flex items-center justify-between rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-destructive shadow-sm"
    >
      <div className="flex items-center gap-3">
        <ShieldAlert className="h-5 w-5 shrink-0" aria-hidden />
        <div>
          <h4 className="text-sm font-bold">{t("title")}</h4>
          <p className="text-xs opacity-90">{t("description")}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label={t("dismissAriaLabel")}
        className="rounded-lg p-1 text-destructive transition-colors hover:bg-destructive/15"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
    </div>
  )
}
