"use client"

/**
 * @file billing-adjustments-editor.tsx
 * @description Reusable shadcn/ui editor with soft violet accents for applying
 * Discounts, Referrals, Family Group / Friends incentives, Courtesy Vouchers,
 * and 100% Pro-Bono Donations (non-monetary) to Dental Quotes & Session Billing.
 */

import React, { useState } from "react"
import { useTranslations } from "next-intl"
import { Gift, HeartHandshake, Plus, Trash2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { CurrencyCode } from "@/lib/types/financial"
import type {
  BillingAdjustmentEntry,
  BillingAdjustmentType,
  BillingDiscountCode,
  DiscountMode,
} from "@/lib/types/practice"

export interface DraftBillingAdjustment {
  localId: string
  discountCodeId?: string | null
  code?: string | null
  voucherReference?: string | null
  label: string
  adjustmentType: BillingAdjustmentType
  discountMode: DiscountMode
  discountValue: number
  reason?: string | null
}

interface BillingAdjustmentsEditorProps {
  currency: CurrencyCode
  discountCodes: BillingDiscountCode[]
  adjustments: DraftBillingAdjustment[]
  appliedPreview: BillingAdjustmentEntry[]
  onChange: (next: DraftBillingAdjustment[]) => void
}

const ADJUSTMENT_TYPES: BillingAdjustmentType[] = [
  "REFERRAL",
  "FAMILY_GROUP",
  "FRIENDS",
  "COURTESY_VOUCHER",
  "DONATION_PRO_BONO",
  "PROMOTIONAL",
]

export function BillingAdjustmentsEditor({
  currency,
  discountCodes,
  adjustments,
  appliedPreview,
  onChange,
}: BillingAdjustmentsEditorProps) {
  const t = useTranslations("DentalSuite")
  const [selectedCodeId, setSelectedCodeId] = useState<string>("")
  const [customType, setCustomType] =
    useState<BillingAdjustmentType>("REFERRAL")
  const [customMode, setCustomMode] = useState<DiscountMode>("PERCENTAGE")
  const [customValue, setCustomValue] = useState<number>(10)
  const [customCode, setCustomCode] = useState<string>("")
  const [customVoucherRef, setCustomVoucherRef] = useState<string>("")
  const [customReason, setCustomReason] = useState<string>("")

  const handleApplySavedCode = () => {
    const matched = discountCodes.find((c) => c.id === selectedCodeId)
    if (!matched) return
    onChange([
      ...adjustments,
      {
        localId: `code-${matched.id}-${Date.now()}`,
        discountCodeId: matched.id,
        code: matched.code,
        voucherReference: matched.code,
        label: matched.name,
        adjustmentType: matched.adjustment_type,
        discountMode: matched.discount_mode,
        discountValue: matched.discount_value,
        reason: matched.description ?? matched.family_group_label ?? null,
      },
    ])
    setSelectedCodeId("")
  }

  const handleAddCustomAdjustment = () => {
    const isWaiver = customMode === "FULL_WAIVER"
    if (!isWaiver && customValue <= 0) return
    onChange([
      ...adjustments,
      {
        localId: `adj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        discountCodeId: null,
        code: customCode.trim().toUpperCase() || null,
        voucherReference: customVoucherRef.trim() || null,
        label: customReason.trim() || t(`adjustmentTypes.${customType}`),
        adjustmentType: customType,
        discountMode: customMode,
        discountValue: isWaiver ? 100 : customValue,
        reason: customReason.trim() || null,
      },
    ])
    setCustomCode("")
    setCustomVoucherRef("")
    setCustomReason("")
  }

  const handleQuickDonation = () => {
    onChange([
      ...adjustments,
      {
        localId: `donation-${Date.now()}`,
        discountCodeId: null,
        code: "PRO-BONO",
        voucherReference: `DON-${Date.now().toString(36).toUpperCase().slice(-5)}`,
        label: t("donationQuickLabel"),
        adjustmentType: "DONATION_PRO_BONO",
        discountMode: "FULL_WAIVER",
        discountValue: 100,
        reason: t("donationQuickReason"),
      },
    ])
  }

  return (
    <div className="min-w-0 space-y-3 overflow-hidden rounded-xl border border-violet-500/25 bg-violet-500/4 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-violet-700 uppercase dark:text-violet-300">
          <Gift className="h-3.5 w-3.5" />
          {t("adjustmentsTitle", { count: adjustments.length })}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleQuickDonation}
          className="h-7 gap-1.5 border-emerald-500/40 bg-emerald-500/10 px-2.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
        >
          <HeartHandshake className="h-3.5 w-3.5" />
          {t("applyDonationWaiverButton")}
        </Button>
      </div>

      {/* Saved Discount / Voucher Code Picker */}
      {discountCodes.length > 0 && (
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <Select
              value={selectedCodeId || "__NONE__"}
              onValueChange={(v) => setSelectedCodeId(v === "__NONE__" ? "" : v)}
            >
              <SelectTrigger className="h-8 w-full min-w-0 overflow-hidden bg-background text-xs [&>span]:truncate">
                <SelectValue placeholder={t("selectSavedVoucherOption")} />
              </SelectTrigger>
              <SelectContent
                position="popper"
                className="max-w-[min(92vw,32rem)]"
              >
                <SelectGroup>
                  <SelectItem value="__NONE__">
                    {t("selectSavedVoucherOption")}
                  </SelectItem>
                  {discountCodes.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.code} · {c.name} (
                      {c.discount_mode === "FULL_WAIVER"
                        ? "100%"
                        : c.discount_mode === "PERCENTAGE"
                          ? `-${c.discount_value}%`
                          : `-${c.discount_value} ${c.currency}`}
                      )
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!selectedCodeId}
            onClick={handleApplySavedCode}
            className="h-8 shrink-0 gap-1 text-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            {t("applySavedVoucherButton")}
          </Button>
        </div>
      )}

      {/* Custom Discount / Referral / Family / Friends / Courtesy Voucher Builder */}
      <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-12">
        <div className="min-w-0 sm:col-span-3">
          <Select
            value={customType}
            onValueChange={(v) => {
              const next = v as BillingAdjustmentType
              setCustomType(next)
              if (next === "DONATION_PRO_BONO") {
                setCustomMode("FULL_WAIVER")
                setCustomValue(100)
              }
            }}
          >
            <SelectTrigger className="h-8 w-full min-w-0 overflow-hidden bg-background text-xs [&>span]:truncate">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              <SelectGroup>
                {ADJUSTMENT_TYPES.map((tp) => (
                  <SelectItem key={tp} value={tp}>
                    {t(`adjustmentTypes.${tp}`)}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>

        <div className="min-w-0 sm:col-span-2">
          <Select
            value={customMode}
            onValueChange={(v) => setCustomMode(v as DiscountMode)}
          >
            <SelectTrigger className="h-8 w-full min-w-0 overflow-hidden bg-background text-xs [&>span]:truncate">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              <SelectGroup>
                <SelectItem value="PERCENTAGE">%</SelectItem>
                <SelectItem value="FIXED_AMOUNT">{currency}</SelectItem>
                <SelectItem value="FULL_WAIVER">100%</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>

        <Input
          type="number"
          min={0}
          step="0.01"
          disabled={customMode === "FULL_WAIVER"}
          value={customMode === "FULL_WAIVER" ? 100 : customValue}
          onChange={(e) => setCustomValue(Number(e.target.value))}
          className="h-8 bg-background text-xs tabular-nums sm:col-span-2"
        />

        <Input
          type="text"
          value={customCode}
          onChange={(e) => setCustomCode(e.target.value.toUpperCase())}
          placeholder={t("voucherCodePlaceholder")}
          className="h-8 bg-background font-mono text-xs uppercase sm:col-span-2"
        />

        <Input
          type="text"
          value={customReason}
          onChange={(e) => setCustomReason(e.target.value)}
          placeholder={t("adjustmentReasonPlaceholder")}
          className="h-8 bg-background text-xs sm:col-span-2"
        />

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleAddCustomAdjustment}
          aria-label={t("addAdjustmentButton")}
          className="h-8 bg-background sm:col-span-1"
        >
          <Plus className="h-3.5 w-3.5" />
        </Button>
      </div>

      {adjustments.length > 0 && (
        <div className="divide-y divide-border/60 rounded-lg border border-violet-500/20 bg-background">
          {adjustments.map((adj, idx) => {
            const preview = appliedPreview[idx]
            return (
              <div
                key={adj.localId}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge
                    variant="outline"
                    className="border-violet-500/35 bg-violet-500/10 text-[10px] font-semibold text-violet-700 dark:text-violet-300"
                  >
                    {t(`adjustmentTypes.${adj.adjustmentType}`)}
                  </Badge>
                  {adj.code && (
                    <Badge
                      variant="secondary"
                      className="font-mono text-[10px]"
                    >
                      {adj.code}
                    </Badge>
                  )}
                  <span className="text-muted-foreground">{adj.label}</span>
                </div>
                <div className="flex items-center gap-2 tabular-nums">
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    -{Number(preview?.amount_deducted ?? 0).toFixed(2)}{" "}
                    {currency}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t("removeItemAriaLabel")}
                    onClick={() =>
                      onChange(
                        adjustments.filter((a) => a.localId !== adj.localId)
                      )
                    }
                    className="h-6 w-6 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
