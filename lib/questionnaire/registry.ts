/**
 * @file registry.ts
 * @description Resolves active questionnaire templates by merging database CMS
 * overrides (`public.questionnaire_templates`) with built-in code presets.
 */

import { getVitalisQuestionnairePresets } from "@/lib/questionnaire/presets/vitalis"
import type {
  QuestionnaireDefinition,
  QuestionnaireTemplateRecord,
} from "@/lib/questionnaire/types"

export const DEFAULT_PROJECT_KEY = "vitalis"

export function getPresetDefinitions(
  locale: "es" | "en",
  projectKey: string = DEFAULT_PROJECT_KEY
): QuestionnaireDefinition[] {
  if (projectKey === "vitalis") {
    return getVitalisQuestionnairePresets(locale)
  }
  return getVitalisQuestionnairePresets(locale)
}

export function getPresetBySlug(
  slug: string,
  locale: "es" | "en",
  projectKey: string = DEFAULT_PROJECT_KEY
): QuestionnaireDefinition | null {
  return (
    getPresetDefinitions(locale, projectKey).find((p) => p.slug === slug) ??
    null
  )
}

/**
 * Merges DB-persisted templates over code presets (keyed by `slug:locale`) so
 * the platform always works immediately even before custom CMS templates exist.
 */
export function mergeTemplatesWithPresets(
  dbTemplates: QuestionnaireTemplateRecord[],
  locale: "es" | "en",
  projectKey: string = DEFAULT_PROJECT_KEY
): QuestionnaireTemplateRecord[] {
  const byKey = new Map<string, QuestionnaireTemplateRecord>()

  for (const preset of getPresetDefinitions(locale, projectKey)) {
    const key = `${preset.slug}:${preset.locale}`
    byKey.set(key, {
      id: preset.id,
      project_key: preset.projectKey,
      slug: preset.slug,
      purpose: preset.purpose,
      locale: preset.locale,
      title: preset.title,
      subtitle: preset.subtitle ?? null,
      definition: preset,
      is_published: true,
      allow_anonymous: preset.purpose === "FAQ_TRIAGE",
      created_by: null,
      created_at: new Date(0).toISOString(),
      updated_at: new Date(0).toISOString(),
      isPresetOnly: true,
    })
  }

  for (const row of dbTemplates) {
    const key = `${row.slug}:${row.locale}`
    byKey.set(key, { ...row, isPresetOnly: false })
  }

  return Array.from(byKey.values())
}
