"use client"

import { useTranslations } from "next-intl"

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

export function RecentClinicalRecords({ records }: RecentClinicalRecordsProps) {
  const t = useTranslations("Dashboard")

  return (
    <div className="rounded-xl border bg-card p-5 shadow-sm">
      <h3 className="mb-4 text-base font-semibold">
        {t("recentRecordsTitle") || "Recent Clinical Records"}
      </h3>
      <div className="divide-y">
        {records.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">
            {t("noRecords") || "No recent clinical records found."}
          </p>
        ) : (
          records.map((record) => (
            <div
              key={record.id}
              className="flex items-center justify-between py-3 text-sm first:pt-0 last:pb-0"
            >
              <div>
                <p className="font-medium">
                  {record.patient}{" "}
                  <span className="text-xs font-normal text-muted-foreground">
                    ({record.id})
                  </span>
                </p>
                <p className="text-xs text-muted-foreground">
                  {record.specialty} • Session #{record.session}
                </p>
              </div>
              <div className="text-right">
                <span className="rounded bg-secondary px-2 py-1 text-xs font-semibold text-secondary-foreground">
                  {record.status}
                </span>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {record.date}
                </p>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
