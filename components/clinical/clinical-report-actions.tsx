/**
 * @file clinical-report-actions.tsx
 * @description Client action dropdown for Clinical & Specialty Reports, wired to
 * Vitalis's unified ReportDetailDialog for Sterile Print/PDF, Local Downloads,
 * Google Drive Export, and Zero-PHI Sharing (Email, WhatsApp, Telegram).
 */

"use client"

import { useState } from "react"
import { useTranslations } from "next-intl"
import {
  ChevronDown,
  CloudSync,
  Printer,
  Send,
  Sparkles,
} from "lucide-react"

import { FileTypeIcon } from "@/components/common/file-type-icon"
import {
  ReportDetailDialog,
  type ReportDialogInitialAction,
} from "@/components/reports/report-detail-dialog"
import type { ReportDomain } from "@/lib/reports/unified-reports-shared"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

interface ClinicalReportActionsProps {
  recordId: string
  patientName: string
  specialty: string
  domain?: ReportDomain
  onSuccess?: (message: string) => void
}

function inferReportDomain(specialty: string, explicit?: ReportDomain): ReportDomain {
  if (explicit) return explicit
  const upper = specialty.trim().toUpperCase()
  if (
    upper === "DENTISTRY" ||
    upper === "ODONTOLOGY" ||
    upper === "ORTHODONTICS" ||
    upper === "PERIODONTICS"
  ) {
    return "DENTAL"
  }
  if (
    upper === "PSYCHOLOGY" ||
    upper === "PSYCHIATRY" ||
    upper === "NEURODEVELOPMENT"
  ) {
    return "PSYCHOLOGY"
  }
  return "MEDICAL"
}

export function ClinicalReportActions({
  recordId,
  specialty,
  domain,
  onSuccess,
}: ClinicalReportActionsProps) {
  const t = useTranslations("ClinicalActions")
  const tHub = useTranslations("ReportsHub")
  const [dialogAction, setDialogAction] =
    useState<ReportDialogInitialAction | null>(null)

  const resolvedDomain = inferReportDomain(specialty, domain)

  const triggerModal = (action: ReportDialogInitialAction) => {
    setDialogAction(action)
    if (onSuccess) {
      onSuccess(t("successMessage", { action }))
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            className="inline-flex items-center gap-2 rounded-xl border-0 bg-linear-to-r from-teal-600 to-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-all hover:from-teal-700 hover:to-emerald-700"
          >
            <Sparkles className="h-4 w-4" />
            <span>{t("buttonLabel")}</span>
            <ChevronDown className="h-3.5 w-3.5 opacity-80" />
          </Button>
        </DropdownMenuTrigger>

        <DropdownMenuContent
          align="end"
          className="w-60 rounded-xl p-1 shadow-xl"
        >
          <DropdownMenuGroup>
            <DropdownMenuItem
              onClick={() => triggerModal("DOWNLOAD_HTML")}
              className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium"
            >
              <FileTypeIcon format="docx" size="sm" />
              <span>{tHub("actions.downloadHtml")}</span>
            </DropdownMenuItem>

            <DropdownMenuItem
              onClick={() => triggerModal("PRINT")}
              className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium"
            >
              <FileTypeIcon format="pdf" size="sm" />
              <span>{t("exportPdf")}</span>
            </DropdownMenuItem>

            <DropdownMenuItem
              onClick={() => triggerModal("SHARE")}
              className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium"
            >
              <CloudSync className="h-4 w-4 text-blue-500" />
              <span>{t("syncGoogleDrive")}</span>
            </DropdownMenuItem>

            <DropdownMenuItem
              onClick={() => triggerModal("SHARE")}
              className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium"
            >
              <Send className="h-4 w-4 text-emerald-600" />
              <span>{tHub("actions.shareChannels")}</span>
            </DropdownMenuItem>
          </DropdownMenuGroup>

          <DropdownMenuSeparator />

          <DropdownMenuGroup>
            <DropdownMenuItem
              onClick={() => triggerModal("PRINT")}
              className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium"
            >
              <Printer className="h-4 w-4 text-purple-600" />
              <span>{t("directPrint")}</span>
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <ReportDetailDialog
        open={dialogAction !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) setDialogAction(null)
        }}
        reportTarget={
          dialogAction
            ? {
                domain: resolvedDomain,
                reportId: recordId,
                initialAction: dialogAction,
              }
            : null
        }
      />
    </>
  )
}
