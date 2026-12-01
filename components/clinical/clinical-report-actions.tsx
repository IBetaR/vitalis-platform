/**
 * @file clinical-report-actions.tsx
 * @description Client component providing a dropdown menu
 * for AI and document actions using official shadcn/ui primitives.
 */

"use client"

import { useState } from "react"
import { useTranslations } from "next-intl"
import {
  Sparkles,
  Printer,
  CloudSync,
  Loader2,
  ChevronDown,
} from "lucide-react"

import { FileTypeIcon } from "@/components/common/file-type-icon"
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
  onSuccess?: (message: string) => void
}

export function ClinicalReportActions({
  recordId,
  patientName,
  specialty,
  onSuccess,
}: ClinicalReportActionsProps) {
  const t = useTranslations("ClinicalActions")
  const [loadingAction, setLoadingAction] = useState<string | null>(null)

  const handleAction = async (
    actionType: "docx" | "gdrive" | "print" | "pdf"
  ) => {
    setLoadingAction(actionType)

    try {
      if (actionType === "print") {
        window.print()
        setLoadingAction(null)
        return
      }

      const response = await fetch(
        `/api/clinical-records/${recordId}/actions`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: actionType, specialty }),
        }
      )

      if (!response.ok && actionType !== "docx") {
        throw new Error(`Failed to execute ${actionType} action.`)
      }

      if (actionType === "docx" || actionType === "pdf") {
        const blob = await response.blob()
        const url = window.URL.createObjectURL(blob)
        const a = document.createElement("a")
        a.href = url
        a.download = `Report_${patientName.replace(/\s+/g, "_")}_${recordId}.${
          actionType === "docx" ? "docx" : "pdf"
        }`
        document.body.appendChild(a)
        a.click()
        a.remove()
      }

      if (onSuccess) {
        onSuccess(t("successMessage", { action: actionType.toUpperCase() }))
      }
    } catch (err) {
      console.error(err)
      alert(err instanceof Error ? err.message : "Action failed.")
    } finally {
      setLoadingAction(null)
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          disabled={loadingAction !== null}
          className="inline-flex items-center gap-2 rounded-xl border-0 bg-linear-to-r from-teal-600 to-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-all hover:from-teal-700 hover:to-emerald-700"
        >
          {loadingAction ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          <span>{t("buttonLabel")}</span>
          <ChevronDown className="h-3.5 w-3.5 opacity-80" />
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        className="w-56 rounded-xl p-1 shadow-xl"
      >
        <DropdownMenuGroup>
          <DropdownMenuItem
            onClick={() => handleAction("gdrive")}
            className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium"
          >
            <CloudSync className="h-4 w-4 text-blue-500" />
            <span>{t("syncGoogleDrive")}</span>
          </DropdownMenuItem>

          <DropdownMenuItem
            onClick={() => handleAction("docx")}
            className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium"
          >
            <FileTypeIcon format="docx" size="sm" />
            <span>{t("exportDocx")}</span>
          </DropdownMenuItem>

          <DropdownMenuItem
            onClick={() => handleAction("pdf")}
            className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium"
          >
            <FileTypeIcon format="pdf" size="sm" />
            <span>{t("exportPdf")}</span>
          </DropdownMenuItem>
        </DropdownMenuGroup>

        <DropdownMenuSeparator />

        <DropdownMenuGroup>
          <DropdownMenuItem
            onClick={() => handleAction("print")}
            className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium"
          >
            <Printer className="h-4 w-4 text-purple-600" />
            <span>{t("directPrint")}</span>
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
