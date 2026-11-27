"use client"

/**
 * @file recent-clinical-records.tsx
 * @description Recent clinical records table built with shadcn/ui Card, Table,
 * and Badge featuring soft teal accents and full i18n support.
 */

import { useTranslations } from "next-intl"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

export interface ClinicalRecordItem {
  id: string
  patient: string
  specialty: string
  session: number
  status: string
  date: string
}

interface RecentClinicalRecordsProps {
  records: ClinicalRecordItem[]
}

function getStatusBadgeClass(status: string): string {
  const upper = status.toUpperCase()
  if (upper === "COMPLETED" || upper === "SIGNED" || upper === "FINALIZED") {
    return "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
  }
  if (upper === "DRAFT" || upper === "IN_PROGRESS" || upper === "PENDING") {
    return "border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300"
  }
  return "border-border bg-secondary text-secondary-foreground"
}

export function RecentClinicalRecords({ records }: RecentClinicalRecordsProps) {
  const t = useTranslations("Dashboard")

  return (
    <Card className="overflow-hidden border-t-2 border-t-teal-500/70 shadow-2xs">
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
        <CardTitle className="flex items-center gap-2.5 text-sm font-semibold text-foreground sm:text-base">
          <img
            src="/icons/module-records.svg"
            alt=""
            width={28}
            height={28}
            aria-hidden="true"
            className="h-7 w-7 shrink-0"
          />
          <span>{t("recentRecordsTitle")}</span>
        </CardTitle>
        <Badge
          variant="outline"
          className="border-teal-500/30 bg-teal-500/10 font-mono text-[11px] text-teal-700 dark:text-teal-300"
        >
          {records.length}
        </Badge>
      </CardHeader>

      <CardContent className="p-0">
        {records.length === 0 ? (
          <p className="px-5 py-6 text-center text-xs text-muted-foreground">
            {t("noRecords")}
          </p>
        ) : (
          <Table className="text-xs">
            <TableHeader>
              <TableRow className="bg-teal-500/5 hover:bg-teal-500/5">
                <TableHead className="text-[11px] font-semibold uppercase">
                  {t("recentRecords.colPatient")}
                </TableHead>
                <TableHead className="text-[11px] font-semibold uppercase">
                  {t("recentRecords.colSpecialtySession")}
                </TableHead>
                <TableHead className="text-[11px] font-semibold uppercase">
                  {t("recentRecords.colStatus")}
                </TableHead>
                <TableHead className="text-right text-[11px] font-semibold uppercase">
                  {t("recentRecords.colDate")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {records.map((record) => (
                <TableRow key={record.id}>
                  <TableCell className="font-medium text-foreground">
                    {record.patient}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {record.specialty} ·{" "}
                    {t("recentRecords.sessionLabel", {
                      session: record.session,
                    })}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="outline"
                      className={`text-[10px] font-semibold ${getStatusBadgeClass(record.status)}`}
                    >
                      {record.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right text-muted-foreground tabular-nums">
                    {record.date}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}
