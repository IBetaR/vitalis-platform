"use client"

/**
 * @file platform-access-preview.tsx
 * @description Aesthetic role-selector preview panel ("I am a...") for the
 * Vitalis Platform profile selector route. Purely presentational—routes all roles to `/login`.
 */

import React, { useState } from "react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Shield,
  Stethoscope,
  User,
} from "lucide-react"
import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

type AestheticRole = "patient" | "specialist" | "admin"

interface RoleVisualConfig {
  id: AestheticRole
  icon: React.ComponentType<{ className?: string }>
  ringClass: string
  badgeClass: string
  iconBgClass: string
}

const ROLE_VISUALS: RoleVisualConfig[] = [
  {
    id: "patient",
    icon: User,
    ringClass: "border-sky-500/70 bg-sky-500/5 ring-2 ring-sky-500/20",
    badgeClass:
      "border-sky-500/30 bg-sky-500/15 text-sky-700 dark:text-sky-300",
    iconBgClass: "bg-sky-500/15 text-sky-600 dark:text-sky-300",
  },
  {
    id: "specialist",
    icon: Stethoscope,
    ringClass:
      "border-emerald-500/70 bg-emerald-500/5 ring-2 ring-emerald-500/20",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
    iconBgClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300",
  },
  {
    id: "admin",
    icon: Shield,
    ringClass: "border-amber-500/70 bg-amber-500/5 ring-2 ring-amber-500/20",
    badgeClass:
      "border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-amber-300",
    iconBgClass: "bg-amber-500/15 text-amber-600 dark:text-amber-300",
  },
]

export function PlatformAccessPreview({ className }: { className?: string }) {
  const t = useTranslations("ProfileSelector")
  const [selected, setSelected] = useState<AestheticRole>("specialist")

  const activeVisual =
    ROLE_VISUALS.find((r) => r.id === selected) ?? ROLE_VISUALS[1]
  const activeRoleLabel = t(`roles.${activeVisual.id}.label`)
  const activeRoleBadge = t(`roles.${activeVisual.id}.badge`)

  return (
    <section
      aria-label={t("eyebrow")}
      className={cn(
        "mx-auto w-full max-w-5xl rounded-2xl border border-border bg-card/90 p-5 shadow-xs backdrop-blur-xs sm:p-7",
        className
      )}
    >
      {/* Header */}
      <div className="flex flex-col justify-between gap-3 border-b border-border/70 pb-4 sm:flex-row sm:items-start">
        <div className="space-y-1">
          <span className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
            {t("eyebrow")}
          </span>
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            {t("heading")}
          </h1>
          <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground sm:text-sm">
            {t("subheading")}
          </p>
        </div>

        <span
          className={cn(
            "inline-flex w-fit shrink-0 items-center rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
            activeVisual.badgeClass
          )}
        >
          {activeRoleLabel} · {activeRoleBadge}
        </span>
      </div>

      {/* Role Selector Cards */}
      <div className="mt-5 grid gap-3.5 sm:grid-cols-3">
        {ROLE_VISUALS.map((role) => {
          const Icon = role.icon
          const isSelected = role.id === selected
          const highlights = [
            t(`roles.${role.id}.highlight1`),
            t(`roles.${role.id}.highlight2`),
            t(`roles.${role.id}.highlight3`),
          ]

          return (
            <button
              key={role.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => setSelected(role.id)}
              className={cn(
                "flex flex-col justify-between rounded-xl border p-4 text-left transition-all focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                isSelected
                  ? role.ringClass
                  : "border-border bg-background/60 hover:border-border/90 hover:bg-muted/40"
              )}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span
                    className={cn(
                      "inline-flex h-9 w-9 items-center justify-center rounded-lg",
                      isSelected
                        ? role.iconBgClass
                        : "bg-muted text-muted-foreground"
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden />
                  </span>
                  <span
                    className={cn(
                      "h-2.5 w-2.5 rounded-full transition-opacity",
                      isSelected
                        ? "bg-emerald-500 opacity-100"
                        : "bg-muted-foreground/30 opacity-40"
                    )}
                  />
                </div>

                <div>
                  <div className="text-sm font-semibold text-foreground">
                    {t(`roles.${role.id}.label`)}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {t(`roles.${role.id}.tagline`)}
                  </p>
                </div>
              </div>

              <ul className="mt-4 space-y-1.5 border-t border-border/60 pt-3 text-[11px] text-muted-foreground">
                {highlights.map((item) => (
                  <li key={item} className="flex items-start gap-1.5">
                    <CheckCircle2
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                      aria-hidden
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </button>
          )
        })}
      </div>

      {/* Unified Footer CTA -> /login */}
      <div className="mt-5 flex flex-col items-start justify-between gap-3 rounded-xl border border-border/70 bg-muted/40 px-4 py-3 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <Link
            href="/"
            className="inline-flex items-center gap-1 font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
            <span>{t("backToHome")}</span>
          </Link>
          <span className="hidden text-border sm:inline">|</span>
          <span>
            {t("selectedPreviewLabel")}{" "}
            <strong className="text-foreground">{activeRoleLabel}</strong>{" "}
            {t("unifiedSignInNote")}
          </span>
        </div>

        <Link
          href="/login"
          className={cn(
            buttonVariants({ size: "sm" }),
            "w-full gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700 sm:w-auto"
          )}
        >
          <span>{t("continueButton", { role: activeRoleLabel })}</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      </div>
    </section>
  )
}
