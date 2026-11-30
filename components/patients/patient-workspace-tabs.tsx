"use client"

/**
 * @file patient-workspace-tabs.tsx
 * @description Top-level tabbed switcher separating a patient's Multi-Specialty
 * Clinical History from the role-gated Dental & Orthodontics Suite, paired with
 * a contextual overview card, psychology workspace shortcut, specialty guardrails,
 * and persistent tab panels.
 */

import { Suspense, useMemo, useState, useTransition } from "react"
import Image from "next/image"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { ArrowUpRight } from "lucide-react"
import type { ClinicalRecordItem } from "@/lib/types/dashboard"
import { ClinicalRecordsTabs } from "@/components/patients/clinical-records-tabs"
import { OdontologyView } from "@/components/clinical/odontology-view"
import { WorkspacePanelSkeleton } from "@/components/patients/patient-workspace-skeleton"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

type PatientWorkspaceTab = "clinical_history" | "dental_suite"

export interface PatientWorkspaceTabsProps {
  records: ClinicalRecordItem[]
  patientId: string
  patientName: string
  practitionerName: string
  canViewDental: boolean
  canMutateDental: boolean
  /** Whether psychology records may be displayed (false for non-admin odontologists). */
  canViewPsychology?: boolean
  /** Whether to show the dedicated longitudinal psychology & F.P.V. reports shortcut. */
  canOpenPsychologyWorkspace?: boolean
  /** Initial workspace tab (`"dental_suite"` or `"clinical_history"`). */
  defaultTab?: PatientWorkspaceTab
  locale: "en" | "es"
  clinicalHistoryTitle: string
  totalRecordsLabel: string
  dentalTitle: string
}

function TotalRecordsBadge({ label, count }: { label: string; count: number }) {
  return (
    <span className="inline-flex w-fit shrink-0 items-center rounded-full bg-muted px-3 py-1 text-xs font-semibold text-muted-foreground tabular-nums">
      {label}: <strong className="ml-1 text-foreground">{count}</strong>
    </span>
  )
}

function PsychologyWorkspaceBanner({
  patientId,
  bannerTitle,
  ctaLabel,
}: {
  patientId: string
  bannerTitle: string
  ctaLabel: string
}) {
  return (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-violet-500/25 bg-violet-500/5 px-4 py-3">
      <div className="flex min-w-0 items-center gap-3 text-xs sm:text-sm">
        <Image
          src="/icons/module-psychology.svg"
          alt=""
          width={32}
          height={32}
          unoptimized
          aria-hidden="true"
          className="h-8 w-8 shrink-0"
        />
        <span className="font-medium text-foreground">{bannerTitle}</span>
      </div>
      <Button
        asChild
        size="sm"
        className="bg-teal-600 text-white hover:bg-teal-700"
      >
        <Link href={`/dashboard/patients/${patientId}/psychology`}>
          <span>{ctaLabel}</span>
          <ArrowUpRight className="ml-1.5 h-3.5 w-3.5" aria-hidden />
        </Link>
      </Button>
    </div>
  )
}

export function PatientWorkspaceTabs({
  records,
  patientId,
  patientName,
  practitionerName,
  canViewDental,
  canMutateDental,
  canViewPsychology = true,
  canOpenPsychologyWorkspace = false,
  defaultTab,
  locale,
  clinicalHistoryTitle,
  totalRecordsLabel,
  dentalTitle,
}: PatientWorkspaceTabsProps) {
  const t = useTranslations("PatientWorkspaceTabs")

  const safeRecords = useMemo(() => {
    if (canViewPsychology) return records
    return records.filter(
      (r) => String(r.specialty ?? "").toUpperCase() !== "PSYCHOLOGY"
    )
  }, [records, canViewPsychology])

  const initialTab: PatientWorkspaceTab =
    defaultTab ??
    (canViewDental && !canViewPsychology ? "dental_suite" : "clinical_history")

  const [activeTab, setActiveTab] = useState<PatientWorkspaceTab>(initialTab)
  // Track if dental_suite has ever been opened so it mounts once and stays cached while switching tabs
  const [hasOpenedDental, setHasOpenedDental] = useState<boolean>(
    initialTab === "dental_suite" && canViewDental
  )
  const [, startTransition] = useTransition()

  const handleTabChange = (nextTab: PatientWorkspaceTab) => {
    if (nextTab === activeTab) return
    if (nextTab === "dental_suite") {
      setHasOpenedDental(true)
    }
    startTransition(() => {
      setActiveTab(nextTab)
    })
  }

  const clinicalHistoryPanel = (
    <Suspense fallback={<WorkspacePanelSkeleton variant="clinical_history" />}>
      <ClinicalRecordsTabs
        records={safeRecords}
        patientId={patientId}
        patientName={patientName}
        practitionerName={practitionerName}
        canMutateDental={false}
      />
    </Suspense>
  )

  const psychologyBanner = canOpenPsychologyWorkspace ? (
    <PsychologyWorkspaceBanner
      patientId={patientId}
      bannerTitle={t("psychologyBannerTitle")}
      ctaLabel={t("openPsychologyWorkspace")}
    />
  ) : null

  // Fast path when user does not have dental workspace access
  if (!canViewDental) {
    return (
      <div className="w-full min-w-0 space-y-4">
        {psychologyBanner}

        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <h2 className="flex min-w-0 items-center gap-2.5 text-lg font-bold text-foreground sm:text-xl">
            <Image
              src="/icons/module-records.svg"
              alt=""
              width={32}
              height={32}
              unoptimized
              aria-hidden="true"
              className="h-8 w-8 shrink-0"
            />
            <span className="truncate">{clinicalHistoryTitle}</span>
          </h2>
          <TotalRecordsBadge
            label={totalRecordsLabel}
            count={safeRecords.length}
          />
        </div>
        {clinicalHistoryPanel}
      </div>
    )
  }

  const accessBadgeText = canMutateDental
    ? t("accessFullCrud")
    : t("accessReadOnly")

  const overviewContent =
    activeTab === "clinical_history"
      ? {
          title: t("historyOverviewTitle"),
          description: canViewPsychology
            ? t("historyOverviewFull")
            : t("historyOverviewScoped"),
          badge: null,
        }
      : {
          title: dentalTitle,
          description: t("dentalOverviewDescription"),
          badge: accessBadgeText,
        }

  return (
    <div className="w-full min-w-0 space-y-4">
      {psychologyBanner}

      {/* Top-Level Workspace Switcher Bar */}
      <div className="flex min-w-0 flex-col gap-3 rounded-2xl border bg-card p-3 shadow-2xs sm:flex-row sm:items-center sm:justify-between sm:px-4">
        <div
          role="tablist"
          aria-label={t("tablistAriaLabel")}
          className="flex min-w-0 flex-wrap items-center gap-2"
        >
          <button
            id="tab-clinical-history"
            type="button"
            role="tab"
            aria-selected={activeTab === "clinical_history"}
            aria-controls="panel-clinical-history"
            onClick={() => handleTabChange("clinical_history")}
            className={cn(
              "inline-flex min-w-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors sm:text-sm",
              activeTab === "clinical_history"
                ? "bg-primary text-primary-foreground shadow-2xs"
                : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            <Image
              src="/icons/module-records.svg"
              alt=""
              width={20}
              height={20}
              unoptimized
              aria-hidden="true"
              className={cn(
                "h-5 w-5 shrink-0 rounded-md",
                activeTab === "clinical_history" && "bg-white/90 p-0.5"
              )}
            />
            <span className="truncate">{clinicalHistoryTitle}</span>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums",
                activeTab === "clinical_history"
                  ? "bg-primary-foreground/20 text-primary-foreground"
                  : "bg-background text-foreground"
              )}
            >
              {safeRecords.length}
            </span>
          </button>

          <button
            id="tab-dental-suite"
            type="button"
            role="tab"
            aria-selected={activeTab === "dental_suite"}
            aria-controls="panel-dental-suite"
            onClick={() => handleTabChange("dental_suite")}
            className={cn(
              "inline-flex min-w-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors sm:text-sm",
              activeTab === "dental_suite"
                ? "bg-primary text-primary-foreground shadow-2xs"
                : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            <Image
              src="/icons/module-odontology.svg"
              alt=""
              width={20}
              height={20}
              unoptimized
              aria-hidden="true"
              className={cn(
                "h-5 w-5 shrink-0 rounded-md",
                activeTab === "dental_suite" && "bg-white/90 p-0.5"
              )}
            />
            <span className="truncate">{dentalTitle}</span>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                activeTab === "dental_suite"
                  ? "bg-primary-foreground/20 text-primary-foreground"
                  : "bg-background text-foreground"
              )}
            >
              {canMutateDental ? t("badgeCrud") : t("badgeReadOnly")}
            </span>
          </button>
        </div>

        <TotalRecordsBadge
          label={totalRecordsLabel}
          count={safeRecords.length}
        />
      </div>

      {/* Contextual Overview Card */}
      <div className="flex min-w-0 flex-col gap-2 rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between sm:text-sm">
        <div className="flex min-w-0 items-start gap-3">
          <Image
            src={
              activeTab === "clinical_history"
                ? "/icons/module-records.svg"
                : "/icons/module-odontology.svg"
            }
            alt=""
            width={36}
            height={36}
            unoptimized
            aria-hidden="true"
            className="mt-0.5 h-9 w-9 shrink-0"
          />
          <div className="min-w-0 space-y-0.5">
            <p className="font-semibold text-foreground">
              {overviewContent.title}
            </p>
            <p className="text-muted-foreground">
              {overviewContent.description}
            </p>
          </div>
        </div>

        {overviewContent.badge && (
          <span className="ml-7 w-fit shrink-0 rounded-full border bg-background px-3 py-1 text-xs font-semibold text-foreground sm:ml-0">
            {overviewContent.badge}
          </span>
        )}
      </div>

      {/* Persistent Tab Panels (avoids remounting & duplicate server action fetches on tab switch) */}
      <div
        id="panel-clinical-history"
        role="tabpanel"
        aria-labelledby="tab-clinical-history"
        hidden={activeTab !== "clinical_history"}
      >
        {clinicalHistoryPanel}
      </div>

      {hasOpenedDental && (
        <section
          id="panel-dental-suite"
          role="tabpanel"
          aria-labelledby="tab-dental-suite"
          aria-label={dentalTitle}
          hidden={activeTab !== "dental_suite"}
          className="w-full min-w-0 rounded-2xl border bg-card p-4 shadow-2xs sm:p-6"
        >
          <Suspense
            fallback={<WorkspacePanelSkeleton variant="dental_suite" />}
          >
            <OdontologyView
              patientId={patientId}
              patientName={patientName}
              practitionerName={practitionerName}
              canMutate={canMutateDental}
              locale={locale}
            />
          </Suspense>
        </section>
      )}
    </div>
  )
}
