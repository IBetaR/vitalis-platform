"use client"

/**
 * @file clinical-acronym-tooltip.tsx
 * @description Mobile-first, keyboard-accessible & tap-friendly clinical acronym
 * (sigla) tooltip powered by `next-intl` (`DentalGlossary` in en.json / es.json).
 * Works cleanly on both desktop (click/hover/focus) and chairside tablets/phones (tap).
 */

import React, { useState } from "react"
import { useTranslations } from "next-intl"
import { HelpCircle } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"

export type DentalAcronymKey =
  | "FDI"
  | "PD"
  | "CAL"
  | "BOP"
  | "OLEARY_PI"
  | "MB_B_DB"
  | "ML_L_DL"
  | "MILLER"
  | "GLICKMAN"
  | "AAP_EFP"
  | "ICD10_DA"
  | "SNODENT"
  | "CDT"
  | "CBCT"
  | "VTO"
  | "APO"
  | "VERT"
  | "IPR"
  | "COA_COGN"
  | "ANS_ME"
  | "E_PLANE"
  | "FHIR_R4"
  | "PHI"
  | "WHOLE"
  | "SURFACES_VBF"
  | "SURFACES_LP"

export interface ClinicalAcronymTooltipProps {
  acronym: DentalAcronymKey
  label?: string
  showIcon?: boolean
  className?: string
}

export function ClinicalAcronymTooltip({
  acronym,
  label,
  showIcon = true,
  className = "",
}: ClinicalAcronymTooltipProps) {
  const t = useTranslations("DentalGlossary")
  const [open, setOpen] = useState(false)

  const code = t(`${acronym}.code`)
  const title = t(`${acronym}.title`)
  const desc = t(`${acronym}.desc`)
  const standard = t(`${acronym}.standard`)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          onMouseEnter={() => setOpen(true)}
          onMouseLeave={() => setOpen(false)}
          aria-label={`${code}: ${title}`}
          className={`inline-flex cursor-help items-center gap-1 border-b border-dotted border-current/50 font-medium transition-colors hover:text-primary focus-visible:rounded-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${className}`}
        >
          <span>{label ?? code}</span>
          {showIcon && (
            <HelpCircle
              className="size-3.5 shrink-0 opacity-70"
              aria-hidden="true"
            />
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-72 space-y-2 p-3 text-left sm:w-80"
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
      >
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <Badge variant="secondary" className="font-mono text-xs font-semibold">
            {code}
          </Badge>
          <span className="font-mono text-xs text-muted-foreground">
            {standard}
          </span>
        </div>
        <div className="text-sm leading-snug font-semibold text-foreground">
          {title}
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">{desc}</p>
      </PopoverContent>
    </Popover>
  )
}
