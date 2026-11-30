"use client"

/**
 * @file practice-form-dialog.tsx
 * @description Reusable dialog for creating or editing a clinical practice/clinic
 * via `upsertPracticeAction`.
 */

import React, { useEffect, useState, useTransition } from "react"
import { useTranslations } from "next-intl"
import { Building2, Loader2, Save } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { upsertPracticeAction } from "@/app/actions/practices"
import type { CurrencyCode } from "@/lib/types/financial"
import type { PracticeSummary } from "@/lib/types/practice"

const FALLBACK_SPECIALTY_FOCUSES = [
  "ODONTOLOGY",
  "MULTIDISCIPLINARY",
  "PSYCHOLOGY",
  "GENERAL_MEDICINE",
] as const

const CURRENCIES: CurrencyCode[] = ["USD", "USDT", "USDC", "ARS", "VES", "COP"]

function safeNumber(raw: string | number, fallback = 0): number {
  const parsed = Number(raw)
  return Number.isFinite(parsed) ? parsed : fallback
}

export interface PracticeFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** When provided, the dialog runs in edit mode for this practice; otherwise create mode. */
  practice?: PracticeSummary | null
  allowedFocuses?: readonly string[]
  defaultFocus?: string
  onSaved?: (savedId: string, isEdit: boolean) => void
}

export function PracticeFormDialog({
  open,
  onOpenChange,
  practice = null,
  allowedFocuses,
  defaultFocus = "ODONTOLOGY",
  onSaved,
}: PracticeFormDialogProps) {
  const t = useTranslations("Practices")
  const [isPending, startTransition] = useTransition()
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const isEdit = Boolean(practice?.id)
  const focusOptions =
    allowedFocuses && allowedFocuses.length > 0
      ? allowedFocuses
      : FALLBACK_SPECIALTY_FOCUSES

  const [name, setName] = useState("")
  const [code, setCode] = useState("")
  const [taxId, setTaxId] = useState("")
  const [city, setCity] = useState("")
  const [countryCode, setCountryCode] = useState("AR")
  const [specialtyFocus, setSpecialtyFocus] = useState<string>(defaultFocus)
  const [defaultCurrency, setDefaultCurrency] = useState<CurrencyCode>("USD")
  const [defaultSessionOverheadCost, setDefaultSessionOverheadCost] =
    useState<number>(6)

  useEffect(() => {
    if (!open) return
    setErrorMsg(null)
    if (practice) {
      setName(practice.name ?? "")
      setCode(practice.code ?? "")
      setTaxId(practice.tax_id ?? "")
      setCity(practice.city ?? "")
      setCountryCode((practice.country_code || "AR").toUpperCase())
      setSpecialtyFocus(practice.specialty_focus || defaultFocus)
      setDefaultCurrency(practice.default_currency || "USD")
      setDefaultSessionOverheadCost(
        safeNumber(practice.default_session_overhead_cost, 6)
      )
    } else {
      setName("")
      setCode("")
      setTaxId("")
      setCity("")
      setCountryCode("AR")
      setSpecialtyFocus(defaultFocus)
      setDefaultCurrency("USD")
      setDefaultSessionOverheadCost(6)
    }
  }, [open, practice, defaultFocus])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    setErrorMsg(null)

    startTransition(async () => {
      const res = await upsertPracticeAction({
        ...(practice?.id ? { id: practice.id } : {}),
        name: name.trim(),
        code: code.trim() || undefined,
        taxId: taxId.trim() || null,
        city: city.trim() || null,
        countryCode: countryCode.trim().toUpperCase() || "AR",
        specialtyFocus,
        defaultCurrency,
        defaultSessionOverheadCost: safeNumber(defaultSessionOverheadCost, 0),
      })

      if (!res.success || !res.data) {
        setErrorMsg(res.error ?? t("feedback.saveError"))
        return
      }

      onOpenChange(false)
      onSaved?.(res.data.id, isEdit)
    })
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!isPending) onOpenChange(nextOpen)
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto text-xs sm:max-w-lg">
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-sm font-bold">
              <Building2
                className="h-4 w-4 text-sky-600 dark:text-sky-400"
                aria-hidden
              />
              <span>
                {isEdit ? t("practiceForm.editTitle") : t("practiceForm.title")}
              </span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              {isEdit
                ? t("practiceForm.editDescription")
                : t("practiceForm.description")}
            </DialogDescription>
          </DialogHeader>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive"
            >
              {errorMsg}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">
                {t("practiceForm.nameLabel")}
              </Label>
              <Input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("practiceForm.namePlaceholder")}
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">
                {t("practiceForm.codeLabel")}
              </Label>
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder={t("practiceForm.codePlaceholder")}
                className="h-9 font-mono text-xs uppercase"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">
                {t("practiceForm.taxIdLabel")}
              </Label>
              <Input
                value={taxId}
                onChange={(e) => setTaxId(e.target.value)}
                placeholder={t("practiceForm.taxIdPlaceholder")}
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">
                {t("practiceForm.cityLabel")}
              </Label>
              <Input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder={t("practiceForm.cityPlaceholder")}
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">
                {t("practiceForm.specialtyLabel")}
              </Label>
              <Select value={specialtyFocus} onValueChange={setSpecialtyFocus}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  <SelectGroup>
                    {focusOptions.map((sp) => (
                      <SelectItem key={sp} value={sp}>
                        {t(`specialtyFocus.${sp}`)}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">
                  {t("practiceForm.countryLabel")}
                </Label>
                <Input
                  maxLength={2}
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value.toUpperCase())}
                  className="h-9 text-center font-mono text-xs uppercase"
                />
              </div>

              <div className="col-span-2 space-y-1">
                <Label className="text-[11px] text-muted-foreground">
                  {t("practiceForm.currencyLabel")}
                </Label>
                <Select
                  value={defaultCurrency}
                  onValueChange={(v) => setDefaultCurrency(v as CurrencyCode)}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    <SelectGroup>
                      {CURRENCIES.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1 sm:col-span-2">
              <Label className="text-[11px] text-muted-foreground">
                {t("practiceForm.overheadLabel")}
              </Label>
              <Input
                type="number"
                min={0}
                step="0.01"
                value={defaultSessionOverheadCost}
                onChange={(e) =>
                  setDefaultSessionOverheadCost(safeNumber(e.target.value, 0))
                }
                className="h-9 text-xs tabular-nums"
              />
            </div>
          </div>

          <Separator />

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isPending}
              onClick={() => onOpenChange(false)}
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isPending}
              className="gap-1.5"
            >
              {isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
              ) : (
                <Save className="h-3.5 w-3.5" aria-hidden />
              )}
              <span>
                {isEdit
                  ? t("practiceForm.updateButton")
                  : t("practiceForm.submitButton")}
              </span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
