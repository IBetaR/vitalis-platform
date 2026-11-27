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

  const getIcon = (purpose: string) => {
    switch (purpose) {
      case "SATISFACTION":
        return <Star className="size-3.5 text-amber-600" aria-hidden />
      case "FAQ_TRIAGE":
        return <HelpCircle className="size-3.5 text-sky-600" aria-hidden />
      case "COMPLAINT":
        return <AlertTriangle className="size-3.5 text-rose-600" aria-hidden />
      default:
        return <Send className="size-3.5 text-teal-600" aria-hidden />
    }
  }

  return (
    <div id="portal-feedback" className="scroll-mt-20 space-y-5">
      <PatientLoyaltyCard loyalty={loyalty} />

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {presets.map((preset) => {
          const isSelected = preset.slug === activeDefinition?.slug
          return (
            <button
              key={preset.slug}
              type="button"
              onClick={() => setActiveSlug(preset.slug)}
              className={cn(
                "flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors",
                isSelected
                  ? "border-teal-500/45 bg-teal-500/10 shadow-2xs"
                  : "border-border/70 bg-card hover:bg-muted/40"
              )}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                {getIcon(preset.purpose)}
                <span>{t(`purposes.${preset.purpose}`)}</span>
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
