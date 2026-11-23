/**
 * @file not-found.tsx
 * @description Localized App Router not-found fallback.
 */

import { getTranslations } from "next-intl/server"
import { NotFoundEmptyState } from "@/components/ui/not-found-empty-state"

export default async function NotFound() {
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