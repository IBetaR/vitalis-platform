/**
 * @file page.tsx
 * @description Staff & Clinical Governance Questionnaire Triage Inbox and CMS
 * Template Builder (`/dashboard/questionnaires`).
 */

import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { getLocale, getTranslations } from "next-intl/server"

import {
  listQuestionnaireResponsesAction,
  listQuestionnaireTemplatesAction,
} from "@/app/actions/questionnaires"
import { QuestionnaireTriageView } from "@/components/questionnaire/questionnaire-triage-view"
import { VitalisIcon } from "@/components/ui/vitalis-icon"
import { getCurrentUserServer } from "@/lib/api/auth-server"
import { hasExecutiveClinicalAccess } from "@/lib/auth/permissions"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Questionnaires")
  return {
    title: t("pageTitle"),
    description: t("pageSubtitle"),
  }
}

export default async function DashboardQuestionnairesPage({
  searchParams,
}: {
  searchParams?: Promise<{ response?: string }>
}) {
  const currentUser = await getCurrentUserServer()
  if (!currentUser || !currentUser.is_active) {
    redirect("/login?error=account_inactive")
  }

  const normalizedRole = String(currentUser.role ?? "")
    .trim()
    .toUpperCase()
  if (normalizedRole === "PATIENT" || normalizedRole === "CLIENT_VIEWER") {
    redirect("/dashboard#portal-feedback")
  }

  const rawLocale = await getLocale()
  const locale: "es" | "en" = rawLocale === "en" ? "en" : "es"
  const resolvedSearch = searchParams ? await searchParams : {}

  const [t, responsesRes, templatesRes] = await Promise.all([
    getTranslations("Questionnaires"),
    listQuestionnaireResponsesAction({ limit: 150 }),
    listQuestionnaireTemplatesAction(locale),
  ])

  const canManageTemplates = hasExecutiveClinicalAccess({
    id: currentUser.id,
    role: currentUser.role,
    is_active: currentUser.is_active,
    is_department_head: currentUser.is_department_head,
  })
  const canTriage = normalizedRole !== "AUDITOR"

  return (
    <div className="mx-auto max-w-8xl space-y-6">
      <div className="flex items-center gap-3.5">
        <VitalisIcon name="activity" size="lg" className="h-10 w-10 shrink-0" />
        <div className="space-y-0.5">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {t("pageTitle")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("pageSubtitle")}</p>
        </div>
      </div>

      <QuestionnaireTriageView
        initialResponses={
          responsesRes.success && responsesRes.data ? responsesRes.data : []
        }
        initialTemplates={
          templatesRes.success && templatesRes.data ? templatesRes.data : []
        }
        canManageTemplates={canManageTemplates}
        canTriage={canTriage}
        migrationPending={Boolean(
          responsesRes.migrationPending || templatesRes.migrationPending
        )}
        initialSelectedResponseId={resolvedSearch.response}
      />
    </div>
  )
}
