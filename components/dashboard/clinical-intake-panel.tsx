"use client"

/**
 * @file clinical-intake-panel.tsx
 * @description Clinical Intake & Questionnaire Requests summary panel linking
 * directly to `/dashboard/questionnaires`.
 */

import Link from "next/link"
import { useTranslations } from "next-intl"
import { ArrowUpRight } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { VitalisIcon } from "@/components/ui/vitalis-icon"

export function ClinicalIntakePanel({
  items,
}: {
  summary?: unknown
  items: Array<{
    id: string
    patient_name: string
    specialty: string
    date: string
    status: string
  }>
}) {
  const t = useTranslations("Questionnaires")

  return (
    <Card className="border-t-2 border-t-teal-500/70 shadow-2xs">
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
          <VitalisIcon name="activity" size="sm" />
          <span>{t("pageTitle")}</span>
        </CardTitle>
        <Button asChild variant="outline" size="xs" className="gap-1">
          <Link href="/dashboard/questionnaires">
            <span>{t("triage.openCenterButton")}</span>
            <ArrowUpRight className="size-3" aria-hidden />
          </Link>
        </Button>
      </CardHeader>
      <CardContent className="space-y-2">
        {items.map((item) => (
          <div
            key={item.id}
            className="flex items-center justify-between rounded-lg border bg-muted/30 p-2.5 text-xs"
          >
            <div>
              <p className="font-medium text-foreground">{item.patient_name}</p>
              <p className="text-[11px] text-muted-foreground">
                {item.specialty} · {item.date}
              </p>
            </div>
            <Badge variant="secondary" className="text-[10px]">
              {item.status}
            </Badge>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}
