"use client"

/**
 * @file quick-actions.tsx
 * @description Localized specialist quick actions toolbar built with shadcn/ui
 * Button primitives, integrated patient creation dialog, and direct clinical links.
 */

import { useState } from "react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { CalendarPlus, PackageCheck, ReceiptText, UserPlus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PatientCreateDialog } from "@/components/patients/patient-create-dialog"

export function QuickActions() {
  const t = useTranslations("Dashboard.quickActions")
  const [isPatientDialogOpen, setIsPatientDialogOpen] = useState(false)

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          className="h-8 gap-1.5 bg-teal-600 text-xs font-semibold text-white shadow-2xs hover:bg-teal-700 dark:bg-teal-600 dark:hover:bg-teal-500"
          onClick={() => setIsPatientDialogOpen(true)}
        >
          <UserPlus className="h-3.5 w-3.5" aria-hidden />
          {t("newPatient")}
        </Button>
        <Button
          asChild
          size="sm"
          variant="outline"
          className="h-8 gap-1.5 border-sky-500/35 bg-sky-500/5 text-xs font-medium text-sky-800 hover:bg-sky-500/15 dark:text-sky-300"
        >
          <Link href="/dashboard/appointments">
            <CalendarPlus className="h-3.5 w-3.5" aria-hidden />
            {t("appointments")}
          </Link>
        </Button>
        <Button
          asChild
          size="sm"
          variant="outline"
          className="h-8 gap-1.5 border-emerald-500/35 bg-emerald-500/5 text-xs font-medium text-emerald-800 hover:bg-emerald-500/15 dark:text-emerald-300"
        >
          <Link href="/dashboard/practices">
            <PackageCheck className="h-3.5 w-3.5" aria-hidden />
            {t("practicesInventory")}
          </Link>
        </Button>
        <Button
          asChild
          size="sm"
          variant="outline"
          className="h-8 gap-1.5 border-violet-500/35 bg-violet-500/5 text-xs font-medium text-violet-800 hover:bg-violet-500/15 dark:text-violet-300"
        >
          <Link href="/dashboard/invoices">
            <ReceiptText className="h-3.5 w-3.5" aria-hidden />
            {t("invoices")}
          </Link>
        </Button>
      </div>

      <PatientCreateDialog
        isOpen={isPatientDialogOpen}
        onClose={() => setIsPatientDialogOpen(false)}
      />
    </>
  )
}
