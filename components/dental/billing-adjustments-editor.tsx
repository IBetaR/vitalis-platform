"use client"

/**
 * @file billing-adjustments-editor.tsx
 * @description Reusable editor for applying Discounts, Referrals, Family Group /
 * Friends incentives, Courtesy Vouchers, and 100% Pro-Bono Donations (non-monetary)
 * to both Dental Treatment Quotes and Session Billing.
 */

import React, { useState } from "react"
import { useTranslations } from "next-intl"
import { Gift, HeartHandshake, Plus, Trash2 } from "lucide-react"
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

const CONTROL_CLASS =
  "rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"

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
        label:
          customReason.trim() ||
          t(`adjustmentTypes.${customType}`),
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
    <div className="space-y-2.5 rounded-lg border border-border/70 bg-muted/15 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
          <Gift className="h-3.5 w-3.5 text-primary" />
          {t("adjustmentsTitle", { count: adjustments.length })}
        </span>
        <button
          type="button"
          onClick={handleQuickDonation}
          className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
        >
          <HeartHandshake className="h-3.5 w-3.5" />
          {t("applyDonationWaiverButton")}
        </button>
      </div>

      {/* Saved Discount / Voucher Code Picker */}
      {discountCodes.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedCodeId}
            onChange={(e) => setSelectedCodeId(e.target.value)}
            className={`${CONTROL_CLASS} min-w-55 flex-1`}
          >
            <option value="">{t("selectSavedVoucherOption")}</option>
            {discountCodes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} · {c.name} (
                {c.discount_mode === "FULL_WAIVER"
                  ? "100%"
                  : c.discount_mode === "PERCENTAGE"
                    ? `-${c.discount_value}%`
                    : `-${c.discount_value} ${c.currency}`}
                )
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!selectedCodeId}
            onClick={handleApplySavedCode}
            className="inline-flex items-center gap-1 rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs font-medium hover:bg-muted disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            {t("applySavedVoucherButton")}
          </button>
        </div>
      )}

      {/* Custom Discount / Referral / Family / Friends / Courtesy Voucher Builder */}
      <div className="grid gap-2 sm:grid-cols-12">
        <select
          value={customType}
          onChange={(e) => {
            const next = e.target.value as BillingAdjustmentType
            setCustomType(next)
            if (next === "DONATION_PRO_BONO") {
              setCustomMode("FULL_WAIVER")
              setCustomValue(100)
            }
          }}
          className={`${CONTROL_CLASS} sm:col-span-3`}
        >
          {ADJUSTMENT_TYPES.map((tp) => (
            <option key={tp} value={tp}>
              {t(`adjustmentTypes.${tp}`)}
            </option>
          ))}
        </select>

        <select
          value={customMode}
          onChange={(e) => setCustomMode(e.target.value as DiscountMode)}
          className={`${CONTROL_CLASS} sm:col-span-2`}
        >
          <option value="PERCENTAGE">%</option>
          <option value="FIXED_AMOUNT">{currency}</option>
          <option value="FULL_WAIVER">100%</option>
        </select>

        <input
          type="number"
          min={0}
          step="0.01"
          disabled={customMode === "FULL_WAIVER"}
          value={customMode === "FULL_WAIVER" ? 100 : customValue}
          onChange={(e) => setCustomValue(Number(e.target.value))}
          className={`${CONTROL_CLASS} tabular-nums sm:col-span-2`}
        />

        <input
          type="text"
          value={customCode}
          onChange={(e) => setCustomCode(e.target.value.toUpperCase())}
          placeholder={t("voucherCodePlaceholder")}
          className={`${CONTROL_CLASS} font-mono uppercase sm:col-span-2`}
        />

        <input
          type="text"
          value={customReason}
          onChange={(e) => setCustomReason(e.target.value)}
          placeholder={t("adjustmentReasonPlaceholder")}
          className={`${CONTROL_CLASS} sm:col-span-2`}
        />

        <button
          type="button"
          onClick={handleAddCustomAdjustment}
          className="inline-flex items-center justify-center gap-1 rounded-lg border border-input bg-background px-2 py-1.5 text-xs font-medium hover:bg-muted sm:col-span-1"
          aria-label={t("addAdjustmentButton")}
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>

      {adjustments.length > 0 && (
        <div className="divide-y divide-border/60 rounded-lg border border-border/60 bg-background">
          {adjustments.map((adj, idx) => {
            const preview = appliedPreview[idx]
            return (
              <div
                key={adj.localId}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 text-xs"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                    {t(`adjustmentTypes.${adj.adjustmentType}`)}
                  </span>
                  {adj.code && (
                    <span className="font-mono text-[11px] font-semibold text-foreground">
                      {adj.code}
                    </span>
                  )}
                  <span className="text-muted-foreground">{adj.label}</span>
                </div>
                <div className="flex items-center gap-2 tabular-nums">
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    -{Number(preview?.amount_deducted ?? 0).toFixed(2)}{" "}
                    {currency}
                  </span>
                  <button
                    type="button"
                    aria-label={t("removeItemAriaLabel")}
                    onClick={() =>
                      onChange(
                        adjustments.filter((a) => a.localId !== adj.localId)
                      )
                    }
                    className="rounded p-0.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
