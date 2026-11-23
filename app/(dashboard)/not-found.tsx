/**
 * @file not-found.tsx
 * @description Authenticated dashboard-scoped not-found empty state.
 */

import { getTranslations } from "next-intl/server"
import { NotFoundEmptyState } from "@/components/ui/not-found-empty-state"

export default async function DashboardNotFound() {
  const t = await getTranslations("NotFound")

  return (
    <NotFoundEmptyState
      title={t("title")}
      description={t("description")}
      dashboardHref="/dashboard"
      dashboardLabel={t("dashboardAction")}
      backLabel={t("backAction")}
    />
  )
}
