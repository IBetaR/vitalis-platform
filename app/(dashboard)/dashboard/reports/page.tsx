/**
 * @file page.tsx
 * @description Server Component for `/dashboard/reports` — unified clinical & specialty
 * reports hub across Medical (`clinical_records`), Dental & Orthodontics (`dental_reports`),
 * and Psychology (`psychology_reports`). Scoped automatically by session role/specialty:
 * - Patients (`PATIENT`, `CLIENT_VIEWER`): own finalized reports across all specialties
 * - Specialists: authored & assigned patient reports within their specialty domain(s)
 * - Directors / Admins / Dept Heads / Auditors: clinic-wide access across all domains
 */

import "server-only"

import Link from "next/link"
import { redirect } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { ArrowLeft, ShieldCheck } from "lucide-react"

import { getCurrentUserServer } from "@/lib/api/auth-server"
import { resolveReportsNavMeta } from "@/lib/constants/navigation"
import { loadUnifiedReportsHubData } from "@/lib/reports/unified-reports-server"
import type { ReportDomain } from "@/lib/reports/unified-reports-shared"
import { Badge } from "@/components/ui/badge"
import { VitalisIcon } from "@/components/ui/vitalis-icon"
import { ReportsHubClient } from "@/components/reports/reports-hub-client"

interface DashboardReportsPageProps {
  searchParams?: Promise<{
    domain?: string
    reportId?: string
  }>
}

function parseInitialDomain(raw?: string): ReportDomain | null {
  if (!raw) return null
  const upper = raw.trim().toUpperCase()
  if (upper === "MEDICAL" || upper === "DENTAL" || upper === "PSYCHOLOGY") {
    return upper
  }
  return null
}

export default async function DashboardReportsPage({
  searchParams,
}: DashboardReportsPageProps) {
  const currentUser = await getCurrentUserServer()

  if (!currentUser || currentUser.is_active === false) {
    redirect("/login")
  }

  const [resolvedParams, hubData, tHub, tNav] = await Promise.all([
    searchParams
      ? searchParams
      : Promise.resolve<{ domain?: string; reportId?: string }>({}),
    loadUnifiedReportsHubData(),
    getTranslations("ReportsHub"),
    getTranslations("Navigation"),
  ])

  const navMeta = resolveReportsNavMeta(
    currentUser.role,
    currentUser.specialty,
    Boolean(currentUser.is_department_head)
  )

  const initialDomain = parseInitialDomain(resolvedParams.domain)
  const initialReportId =
    typeof resolvedParams.reportId === "string" &&
    resolvedParams.reportId.trim().length > 0
      ? resolvedParams.reportId.trim()
      : null

  const subtitle =
    hubData.viewerKind === "PATIENT"
      ? tHub("page.patientSubtitle")
      : hubData.viewerKind === "EXECUTIVE"
        ? tHub("page.executiveSubtitle")
        : tHub("page.specialistSubtitle")

  const backHref =
    hubData.viewerKind === "PATIENT" ? "/dashboard" : "/dashboard/patients"
  const backLabel =
    hubData.viewerKind === "PATIENT"
      ? tHub("page.backToPortal")
      : tHub("page.backToPatients")

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-5">
        <div className="space-y-1.5">
          <Link
            href={backHref}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            {backLabel}
          </Link>

          <div className="flex flex-wrap items-center gap-3">
            <VitalisIcon name={navMeta.iconName} size="md" active />
            <h1 className="font-display text-2xl font-bold tracking-tight">
              {tNav(navMeta.labelKey)}
            </h1>
            <Badge variant="outline" className="font-mono text-xs">
              {hubData.items.length}
            </Badge>
          </div>

          <p className="max-w-2xl text-xs text-muted-foreground">{subtitle}</p>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="secondary" className="gap-1.5 text-xs">
            <ShieldCheck className="size-3.5 text-teal-600 dark:text-teal-400" />
            {tHub("page.securityBadge")}
          </Badge>
        </div>
      </div>

      <ReportsHubClient
        items={hubData.items}
        viewerKind={hubData.viewerKind}
        accessibleDomains={hubData.accessibleDomains}
        defaultDomainTab={hubData.defaultDomainTab}
        initialDomain={initialDomain}
        initialReportId={initialReportId}
      />
    </div>
  )
}
