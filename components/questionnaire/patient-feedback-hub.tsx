"use client"

/**
 * @file patient-feedback-hub.tsx
 * @description Self-service Patient Portal tab embedding Vitalis's Care Tier &
 * Vouchers card alongside the schema-driven Universal Questionnaire presets.
 * Supports pre-linked post-appointment CSAT deep links (`?preset=...&appointment=...`).
 */

import { useEffect, useMemo, useState } from "react"
import { useLocale, useTranslations } from "next-intl"
import { AlertTriangle, HelpCircle, Send, Star } from "lucide-react"
import { submitQuestionnaireResponseAction } from "@/app/actions/questionnaires"
import { PatientLoyaltyCard } from "@/components/loyalty/patient-loyalty-card"
import { UniversalQuestionnaire } from "@/components/questionnaire/universal-questionnaire"
import type { PatientLoyaltySnapshot } from "@/lib/loyalty/types"
import { getVitalisQuestionnairePresets } from "@/lib/questionnaire/presets/vitalis"
import { cn } from "@/lib/utils"

export interface PatientFeedbackHubProps {
  patientId?: string
  primaryPractitionerId?: string
  loyalty?: PatientLoyaltySnapshot | null
  initialPresetSlug?: string | null
  linkedAppointmentId?: string | null
}

function getPurposeVisuals(purpose: string) {
  switch (purpose) {
    case "SATISFACTION":
      return {
        icon: (
          <Star
            className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400"
            aria-hidden
          />
        ),
        activeClass:
          "border-amber-500/45 bg-amber-500/10 ring-1 ring-amber-500/25 shadow-2xs",
      }
    case "FAQ_TRIAGE":
      return {
        icon: (
          <HelpCircle
            className="size-3.5 shrink-0 text-sky-600 dark:text-sky-400"
            aria-hidden
          />
        ),
        activeClass:
          "border-sky-500/45 bg-sky-500/10 ring-1 ring-sky-500/25 shadow-2xs",
      }
    case "COMPLAINT":
      return {
        icon: (
          <AlertTriangle
            className="size-3.5 shrink-0 text-rose-600 dark:text-rose-400"
            aria-hidden
          />
        ),
        activeClass:
          "border-rose-500/45 bg-rose-500/10 ring-1 ring-rose-500/25 shadow-2xs",
      }
    default:
      return {
        icon: (
          <Send
            className="size-3.5 shrink-0 text-teal-600 dark:text-teal-400"
            aria-hidden
          />
        ),
        activeClass:
          "border-teal-500/45 bg-teal-500/10 ring-1 ring-teal-500/25 shadow-2xs",
      }
  }
}

export function PatientFeedbackHub({
  patientId,
  primaryPractitionerId,
  loyalty = null,
  initialPresetSlug = null,
  linkedAppointmentId = null,
}: PatientFeedbackHubProps) {
  const locale = useLocale()
  const t = useTranslations("Questionnaires")
  const normalizedLocale: "es" | "en" = locale === "en" ? "en" : "es"

  const presets = useMemo(
    () => getVitalisQuestionnairePresets(normalizedLocale),
    [normalizedLocale]
  )
  const [activeSlug, setActiveSlug] = useState<string>(
    initialPresetSlug || presets[0]?.slug || "post-appointment-csat"
  )

  useEffect(() => {
    if (
      initialPresetSlug &&
      presets.some((p) => p.slug === initialPresetSlug)
    ) {
      setActiveSlug(initialPresetSlug)
    }
  }, [initialPresetSlug, presets])

  const activeDefinition =
    presets.find((p) => p.slug === activeSlug) ?? presets[0]

  const isLinkedAppointmentCsat =
    Boolean(linkedAppointmentId) &&
    activeDefinition?.slug === "post-appointment-csat"

  return (
    <div id="portal-feedback" className="min-w-0 scroll-mt-20 space-y-5">
      <PatientLoyaltyCard loyalty={loyalty} />

      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {presets.map((preset) => {
          const isSelected = preset.slug === activeDefinition?.slug
          const visuals = getPurposeVisuals(preset.purpose)

          return (
            <button
              key={preset.slug}
              type="button"
              aria-pressed={isSelected}
              onClick={() => setActiveSlug(preset.slug)}
              className={cn(
                "flex min-w-0 flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                isSelected
                  ? visuals.activeClass
                  : "border-border/70 bg-card hover:bg-muted/40"
              )}
            >
              <div className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-foreground">
                {visuals.icon}
                <span className="truncate">
                  {t(`purposes.${preset.purpose}`)}
                </span>
              </div>
              <p className="line-clamp-2 text-[11px] leading-snug text-muted-foreground">
                {preset.title}
              </p>
            </button>
          )
        })}
      </div>

      {activeDefinition && (
        <UniversalQuestionnaire
          key={`${activeDefinition.slug}-${normalizedLocale}-${linkedAppointmentId ?? "general"}`}
          definition={activeDefinition}
          context={{
            entityType: isLinkedAppointmentCsat
              ? "APPOINTMENT"
              : patientId
                ? "PATIENT"
                : "PORTAL",
            entityId: isLinkedAppointmentCsat
              ? (linkedAppointmentId ?? undefined)
              : patientId,
            assignedPractitionerId: primaryPractitionerId,
            routePath: "/dashboard#portal-feedback",
          }}
          onSubmitAction={submitQuestionnaireResponseAction}
        />
      )}
    </div>
  )
}
