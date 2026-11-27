/**
 * @file scoring.ts
 * @description Pure, unit-testable conditional branching, CSAT scoring,
 * escalation rules, and instant FAQ answer resolution for the Universal
 * Questionnaire Engine.
 */

import type {
  QuestionItemDef,
  QuestionnaireDefinition,
} from "@/lib/questionnaire/types"

export const LOW_CSAT_ESCALATION_THRESHOLD = 60

export function evaluateQuestionCondition(
  item: QuestionItemDef,
  answers: Record<string, string | string[]>
): boolean {
  if (!item.condition) return true
  const raw = answers[item.condition.dependsOnQuestionName]
  if (!raw) return false

  if (item.condition.operator === "equals") {
    return Array.isArray(raw)
      ? raw.includes(item.condition.value)
      : raw === item.condition.value
  }
  if (item.condition.operator === "includes") {
    return Array.isArray(raw)
      ? raw.includes(item.condition.value)
      : raw.includes(item.condition.value)
  }
  return Array.isArray(raw)
    ? !raw.includes(item.condition.value)
    : raw !== item.condition.value
}

export function getVisibleQuestions(
  items: QuestionItemDef[],
  answers: Record<string, string | string[]>
): QuestionItemDef[] {
  return items.filter((item) => evaluateQuestionCondition(item, answers))
}

export function resolveMatchedFaqs(
  items: QuestionItemDef[],
  answers: Record<string, string | string[]>
): Array<{ question: string; answer: string }> {
  const hits: Array<{ question: string; answer: string }> = []
  const visible = getVisibleQuestions(items, answers)

  for (const item of visible) {
    const selected = answers[item.name]
    if (!selected || !item.choices) continue
    const vals = Array.isArray(selected) ? selected : [selected]
    for (const choice of item.choices) {
      if (vals.includes(choice.value) && choice.faqAnswer) {
        hits.push({ question: item.title, answer: choice.faqAnswer })
      }
    }
  }

  return hits
}

export function computeQuestionnaireMetrics(
  definition: Pick<QuestionnaireDefinition, "purpose" | "items">,
  answers: Record<string, string | string[]>,
  skippedIds: ReadonlySet<string> = new Set()
): {
  computedScore: number | undefined
  shouldEscalate: boolean
} {
  let scoreSum = 0
  let weightCount = 0
  let shouldEscalate = definition.purpose === "COMPLAINT"

  const visible = getVisibleQuestions(definition.items, answers)

  for (const item of visible) {
    if (skippedIds.has(item.id)) continue
    const raw = answers[item.name]
    if (!raw || !item.choices) continue
    const selected = Array.isArray(raw) ? raw : [raw]

    for (const choice of item.choices) {
      if (selected.includes(choice.value)) {
        if (typeof choice.scoreWeight === "number") {
          scoreSum += choice.scoreWeight
          weightCount += 1
        }
        if (choice.escalate) {
          shouldEscalate = true
        }
      }
    }
  }

  const computedScore =
    weightCount > 0 ? Math.round(scoreSum / weightCount) : undefined

  if (
    definition.purpose === "SATISFACTION" &&
    typeof computedScore === "number" &&
    computedScore < LOW_CSAT_ESCALATION_THRESHOLD
  ) {
    shouldEscalate = true
  }

  return { computedScore, shouldEscalate }
}

/**
 * Strips hidden or skipped questions and separates sensitive freeform fields
 * from non-sensitive structured answers before persistence.
 */
export function partitionSubmissionAnswers(
  items: QuestionItemDef[],
  rawAnswers: Record<string, string | string[]>,
  skippedIds: ReadonlySet<string>
): {
  structuredAnswers: Record<string, string | string[]>
  sensitiveNotes: string | undefined
} {
  const visible = getVisibleQuestions(items, rawAnswers)
  const structuredAnswers: Record<string, string | string[]> = {}
  const sensitiveParts: string[] = []

  for (const item of visible) {
    if (skippedIds.has(item.id)) continue
    const value = rawAnswers[item.name]
    if (value === undefined) continue

    if (item.input?.isSensitive && typeof value === "string") {
      const trimmed = value.trim()
      if (trimmed.length > 0) {
        sensitiveParts.push(`${item.title}: ${trimmed}`)
      }
      continue
    }

    if (Array.isArray(value)) {
      const cleaned = value.map((v) => v.trim()).filter(Boolean)
      if (cleaned.length > 0) structuredAnswers[item.name] = cleaned
    } else if (typeof value === "string" && value.trim().length > 0) {
      structuredAnswers[item.name] = value.trim()
    }
  }

  return {
    structuredAnswers,
    sensitiveNotes:
      sensitiveParts.length > 0 ? sensitiveParts.join("\n\n") : undefined,
  }
}
