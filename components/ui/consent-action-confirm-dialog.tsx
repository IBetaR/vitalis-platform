"use client"

/**
 * @file consent-action-confirm-dialog.tsx
 * @description Reusable, mobile-first AlertDialog that clearly explains the
 * clinical, legal, and audit consequences before finalizing an informed consent
 * action (Approve & Sign, Decline, Revoke, or Chairside Seal).
 */

import React from "react"
import { AlertTriangle, CheckCircle2, ShieldAlert, XCircle } from "lucide-react"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { VitalisIcon } from "@/components/ui/vitalis-icon"
import { cn } from "@/lib/utils"

export type ConsentActionTone = "sign" | "decline" | "revoke"

export interface ConsentActionConfirmDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  tone: ConsentActionTone
  title: string
  description: string
  impactHeading: string
  impactPoints: string[]
  cancelLabel: string
  confirmLabel: string
  isPending?: boolean
  onConfirm: () => void
}

const TONE_STYLES: Record<
  ConsentActionTone,
  {
    iconName: "consents" | "governance"
    boxClass: string
    headingClass: string
    bulletClass: string
    actionVariant: "default" | "destructive"
  }
> = {
  sign: {
    iconName: "consents",
    boxClass: "border-emerald-500/30 bg-emerald-500/6",
    headingClass: "text-emerald-800 dark:text-emerald-300",
    bulletClass: "text-emerald-600 dark:text-emerald-400",
    actionVariant: "default",
  },
  decline: {
    iconName: "governance",
    boxClass: "border-amber-500/35 bg-amber-500/8",
    headingClass: "text-amber-900 dark:text-amber-300",
    bulletClass: "text-amber-600 dark:text-amber-400",
    actionVariant: "destructive",
  },
  revoke: {
    iconName: "governance",
    boxClass: "border-rose-500/35 bg-rose-500/6",
    headingClass: "text-rose-800 dark:text-rose-300",
    bulletClass: "text-rose-600 dark:text-rose-400",
    actionVariant: "destructive",
  },
}

export function ConsentActionConfirmDialog({
  open,
  onOpenChange,
  tone,
  title,
  description,
  impactHeading,
  impactPoints,
  cancelLabel,
  confirmLabel,
  isPending = false,
  onConfirm,
}: ConsentActionConfirmDialogProps) {
  const style = TONE_STYLES[tone]

  const BulletIcon =
    tone === "sign"
      ? CheckCircle2
      : tone === "decline"
        ? AlertTriangle
        : ShieldAlert

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent size="lg" className="gap-5">
        <AlertDialogHeader className="place-items-start gap-2 text-left">
          <div className="flex items-start gap-3">
            <VitalisIcon
              name={style.iconName}
              size="md"
              className="mt-0.5 shrink-0"
            />
            <div className="min-w-0 space-y-1">
              <AlertDialogTitle className="text-base leading-snug font-bold text-foreground sm:text-lg">
                {title}
              </AlertDialogTitle>
              <AlertDialogDescription className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                {description}
              </AlertDialogDescription>
            </div>
          </div>
        </AlertDialogHeader>

        <div
          className={cn(
            "space-y-2.5 rounded-xl border p-3.5 text-xs sm:p-4 sm:text-sm",
            style.boxClass
          )}
        >
          <p className={cn("font-semibold", style.headingClass)}>
            {impactHeading}
          </p>
          <ul className="space-y-2 text-foreground/90">
            {impactPoints.map((point, index) => (
              <li key={index} className="flex items-start gap-2.5 leading-relaxed">
                <BulletIcon
                  className={cn("mt-0.5 h-4 w-4 shrink-0", style.bulletClass)}
                  aria-hidden
                />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>

        <AlertDialogFooter className="flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <AlertDialogCancel
            disabled={isPending}
            className="h-11 w-full text-sm font-medium sm:h-10 sm:w-auto sm:px-5"
          >
            {cancelLabel}
          </AlertDialogCancel>
          <AlertDialogAction
            variant={style.actionVariant}
            disabled={isPending}
            onClick={(e) => {
              e.preventDefault()
              onConfirm()
            }}
            className="h-11 w-full gap-2 text-sm font-semibold sm:h-10 sm:w-auto sm:px-5"
          >
            {tone === "sign" ? (
              <CheckCircle2 className="h-4 w-4" aria-hidden />
            ) : tone === "decline" ? (
              <XCircle className="h-4 w-4" aria-hidden />
            ) : (
              <ShieldAlert className="h-4 w-4" aria-hidden />
            )}
            <span>{confirmLabel}</span>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
