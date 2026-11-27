"use client"

/**
 * @file universal-questionnaire.tsx
 * @description Project-agnostic, schema-driven multi-step questionnaire UI
 * built on official `shadcn/ui` Base Questionnaire (`@/components/ui/questionnaire`).
 * Supports conditional branching, skip tracking, CSAT/risk scoring, AES-256-GCM
 * sensitive-note separation, and instant `FAQ_TRIAGE` guidance cards.
 */

import * as React from "react"
import { useTranslations } from "next-intl"
import {
  CheckCircle2,
  HelpCircle,
  MessageSquare,
  RotateCcw,
  ShieldCheck,
} from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item"
import { Label } from "@/components/ui/label"
import {
  Questionnaire,
  QuestionnaireActions,
  QuestionnaireChoice,
  QuestionnaireChoiceDescription,
  QuestionnaireChoices,
  QuestionnaireDescription,
  QuestionnaireError,
  QuestionnaireInput,
  QuestionnaireItem,
  QuestionnaireNext,
  QuestionnairePrevious,
  QuestionnaireProgress,
  QuestionnaireSkip,
  QuestionnaireSubmit,
  QuestionnaireTitle,
} from "@/components/ui/questionnaire"
import { VitalisIcon } from "@/components/ui/vitalis-icon"
import {
  computeQuestionnaireMetrics,
  getVisibleQuestions,
  partitionSubmissionAnswers,
  resolveMatchedFaqs,
} from "@/lib/questionnaire/scoring"
import type {
  QuestionnaireDefinition,
  SubmitQuestionnaireInput,
} from "@/lib/questionnaire/types"

export interface UniversalQuestionnaireProps {
  definition: QuestionnaireDefinition
  templateId?: string
  context?: SubmitQuestionnaireInput["context"]
  whatsappNumber?: string
  previewOnly?: boolean
  onSubmitAction?: (
    payload: SubmitQuestionnaireInput
  ) => Promise<{
    ok: boolean
    error?: string
    referenceId?: string
    migrationPending?: boolean
    rewardEarned?: {
      pointsAdded: number
      totalPoints: number
      newTier: string
      voucherCode: string | null
      discountValue: number | null
    }
  }>
}

export function UniversalQuestionnaire({
  definition,
  templateId,
  context = {},
  whatsappNumber,
  previewOnly = false,
  onSubmitAction,
}: UniversalQuestionnaireProps) {
  const t = useTranslations("Questionnaires")

  const [answers, setAnswers] = React.useState<
    Record<string, string | string[]>
  >({})
  const [skippedIds, setSkippedIds] = React.useState<Set<string>>(new Set())
  const [contactName, setContactName] = React.useState("")
  const [contactEmail, setContactEmail] = React.useState("")
  const [contactWhatsapp, setContactWhatsapp] = React.useState("")
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const [submitError, setSubmitError] = React.useState<string | null>(null)
  const [submitted, setSubmitted] = React.useState<{
    payload: SubmitQuestionnaireInput
    matchedFaqs: Array<{ question: string; answer: string }>
    referenceId?: string
    rewardEarned?: {
      pointsAdded: number
      totalPoints: number
      newTier: string
      voucherCode: string | null
      discountValue: number | null
    }
  } | null>(null)

  const visibleItems = React.useMemo(
    () => getVisibleQuestions(definition.items, answers),
    [definition.items, answers]
  )

  async function handleFormSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setSubmitError(null)
    setIsSubmitting(true)

    const { structuredAnswers, sensitiveNotes } = partitionSubmissionAnswers(
      definition.items,
      answers,
      skippedIds
    )
    const { computedScore, shouldEscalate } = computeQuestionnaireMetrics(
      definition,
      answers,
      skippedIds
    )
    const matchedFaqs = resolveMatchedFaqs(definition.items, answers)

    const payload: SubmitQuestionnaireInput = {
      templateId,
      projectKey: definition.projectKey,
      templateSlug: definition.slug,
      purpose: definition.purpose,
      locale: definition.locale,
      answers: structuredAnswers,
      sensitiveNotes,
      skippedQuestionIds: Array.from(skippedIds),
      computedScore,
      shouldEscalate,
      respondentName: contactName.trim() || undefined,
      respondentEmail: contactEmail.trim() || undefined,
      respondentWhatsapp: contactWhatsapp.trim() || undefined,
      context: {
        ...context,
        clientTimezone:
          context.clientTimezone ??
          (typeof Intl !== "undefined"
            ? Intl.DateTimeFormat().resolvedOptions().timeZone
            : undefined),
      },
    }

    if (previewOnly || !onSubmitAction) {
      setIsSubmitting(false)
      setSubmitted({ payload, matchedFaqs, referenceId: "PREVIEW" })
      return
    }

    const res = await onSubmitAction(payload)
    setIsSubmitting(false)

    if (!res.ok) {
      setSubmitError(res.error ?? t("errors.persistFailed"))
      return
    }

    setSubmitted({
      payload,
      matchedFaqs,
      referenceId: res.referenceId,
      rewardEarned: res.rewardEarned,
    })
  }

  function handleReset() {
    setAnswers({})
    setSkippedIds(new Set())
    setSubmitted(null)
    setSubmitError(null)
  }

  if (submitted) {
    const waDigits = whatsappNumber?.replace(/[^\d]/g, "")
    const waHref = waDigits
      ? `https://wa.me/${waDigits}?text=${encodeURIComponent(
          `${definition.title} (${definition.purpose})`
        )}`
      : null

    return (
      <Card className="border-t-2 border-t-emerald-500/70 shadow-2xs">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2.5 text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="size-5 shrink-0" aria-hidden />
            <CardTitle className="text-base">{t("completedTitle")}</CardTitle>
          </div>
          <CardDescription className="text-xs sm:text-sm">
            {t("completedBody")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {submitted.rewardEarned && submitted.rewardEarned.pointsAdded > 0 && (
            <Alert className="border-amber-500/35 bg-amber-500/10 py-3 text-amber-900 dark:text-amber-200">
              <AlertDescription className="space-y-1 text-xs">
                <p className="font-semibold">
                  {t("rewardPointsEarned", {
                    points: submitted.rewardEarned.pointsAdded,
                    total: submitted.rewardEarned.totalPoints,
                  })}
                </p>
                {submitted.rewardEarned.voucherCode && (
                  <p className="font-mono text-xs font-semibold">
                    {t("rewardVoucherUnlocked", {
                      discount: `${submitted.rewardEarned.discountValue ?? 5}% OFF`,
                      code: submitted.rewardEarned.voucherCode,
                    })}
                  </p>
                )}
              </AlertDescription>
            </Alert>
          )}

          {submitted.matchedFaqs.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-teal-700 dark:text-teal-300">
                {t("faqResolvedTitle")}
              </p>
              <div className="space-y-2">
                {submitted.matchedFaqs.map((faq) => (
                  <Item
                    key={faq.question}
                    variant="outline"
                    className="rounded-xl border-teal-500/30 bg-teal-500/5"
                  >
                    <ItemMedia variant="icon">
                      <HelpCircle
                        className="size-4 text-teal-600 dark:text-teal-400"
                        aria-hidden
                      />
                    </ItemMedia>
                    <ItemContent>
                      <ItemTitle className="text-xs font-semibold text-foreground">
                        {faq.question}
                      </ItemTitle>
                      <ItemDescription className="line-clamp-none text-xs leading-relaxed text-foreground/85 sm:text-sm">
                        {faq.answer}
                      </ItemDescription>
                    </ItemContent>
                  </Item>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {typeof submitted.payload.computedScore === "number" && (
              <Badge
                variant="outline"
                className="border-teal-500/35 bg-teal-500/10 font-mono text-xs text-teal-700 dark:text-teal-300"
              >
                {t("scoreLabel", { score: submitted.payload.computedScore })}
              </Badge>
            )}
            {submitted.referenceId && (
              <Badge variant="secondary" className="font-mono text-[11px]">
                #{submitted.referenceId.slice(0, 8).toUpperCase()}
              </Badge>
            )}
            {waHref && (
              <Button asChild size="sm" className="h-8 gap-1.5 text-xs">
                <a href={waHref} target="_blank" rel="noreferrer">
                  <MessageSquare className="size-3.5" aria-hidden />
                  <span>{t("whatsappCta")}</span>
                </a>
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleReset}
              className="h-8 gap-1.5 text-xs"
            >
              <RotateCcw className="size-3.5" aria-hidden />
              <span>{t("restart")}</span>
            </Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="border-t-2 border-t-teal-500/70 shadow-2xs">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <VitalisIcon name="activity" size="md" />
            <div>
              <CardTitle className="text-sm font-semibold sm:text-base">
                {definition.title}
              </CardTitle>
              {definition.subtitle && (
                <CardDescription className="mt-0.5 text-xs">
                  {definition.subtitle}
                </CardDescription>
              )}
            </div>
          </div>
          <Badge
            variant="outline"
            className="shrink-0 font-mono text-[10px] uppercase"
          >
            {t(`purposes.${definition.purpose}`)}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {definition.privacyNotice && (
          <Alert className="border-teal-500/25 bg-teal-500/5 py-2.5">
            <ShieldCheck
              className="size-4 text-teal-600 dark:text-teal-400"
              aria-hidden
            />
            <AlertDescription className="text-xs leading-relaxed">
              {definition.privacyNotice}
            </AlertDescription>
          </Alert>
        )}

        <Questionnaire shortcuts="letters" onSubmit={handleFormSubmit}>
          <QuestionnaireProgress />

          {visibleItems.map((item, idx) => {
            const isLast = idx === visibleItems.length - 1
            const isMultiple = item.kind === "multiple"
            const hasChoices =
              (item.kind === "single" ||
                item.kind === "multiple" ||
                item.kind === "hybrid") &&
              Array.isArray(item.choices) &&
              item.choices.length > 0
            const hasInput =
              item.kind === "freeform" ||
              item.kind === "hybrid" ||
              Boolean(item.input)

            return (
              <QuestionnaireItem
                key={item.id}
                name={item.name}
                required={item.required}
                multiple={isMultiple}
                onStatusChange={(status) => {
                  setSkippedIds((prev) => {
                    const next = new Set(prev)
                    if (status === "skipped") next.add(item.id)
                    else next.delete(item.id)
                    return next
                  })
                }}
              >
                <QuestionnaireTitle>{item.title}</QuestionnaireTitle>
                {item.description && (
                  <QuestionnaireDescription>
                    {item.description}
                  </QuestionnaireDescription>
                )}

                {hasChoices && (
                  <QuestionnaireChoices>
                    {item.choices!.map((choice) => {
                      const currentAnswer = answers[item.name]
                      const isChecked = isMultiple
                        ? Array.isArray(currentAnswer) &&
                          currentAnswer.includes(choice.value)
                        : currentAnswer === choice.value

                      return (
                        <QuestionnaireChoice
                          key={choice.id}
                          value={choice.value}
                          checked={isChecked}
                          onChange={(e) => {
                            const checked = e.target.checked
                            setAnswers((prev) => {
                              if (isMultiple) {
                                const current = Array.isArray(prev[item.name])
                                  ? (prev[item.name] as string[])
                                  : []
                                const updated = checked
                                  ? Array.from(new Set([...current, choice.value]))
                                  : current.filter((v) => v !== choice.value)
                                return { ...prev, [item.name]: updated }
                              }
                              return checked
                                ? { ...prev, [item.name]: choice.value }
                                : prev
                            })
                          }}
                        >
                          <span className="font-medium text-foreground">
                            {choice.label}
                          </span>
                          {choice.description && (
                            <QuestionnaireChoiceDescription>
                              {choice.description}
                            </QuestionnaireChoiceDescription>
                          )}
                        </QuestionnaireChoice>
                      )
                    })}
                  </QuestionnaireChoices>
                )}

                {hasInput && (
                  <div className="mt-1 space-y-1.5">
                    <Label
                      htmlFor={`q-input-${item.id}`}
                      className="text-xs text-muted-foreground"
                    >
                      {item.input?.label ?? item.title}
                    </Label>
                    <QuestionnaireInput
                      id={`q-input-${item.id}`}
                      aria-label={item.input?.label ?? item.title}
                      placeholder={item.input?.placeholder}
                      maxLength={item.input?.maxLength ?? 1000}
                      value={
                        typeof answers[item.name] === "string"
                          ? (answers[item.name] as string)
                          : ""
                      }
                      onChange={(e) => {
                        const val = e.target.value
                        setAnswers((prev) => ({ ...prev, [item.name]: val }))
                      }}
                    />
                  </div>
                )}

                {isLast && definition.collectContact?.enabled && (
                  <div className="mt-3 grid gap-3 rounded-xl border border-border/70 bg-muted/20 p-3 sm:grid-cols-2">
                    <div className="text-xs font-semibold sm:col-span-2">
                      {t("contactHeading")}
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="q-contact-name" className="text-xs">
                        {t("nameLabel")}
                      </Label>
                      <Input
                        id="q-contact-name"
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="q-contact-email" className="text-xs">
                        {t("emailLabel")}
                      </Label>
                      <Input
                        id="q-contact-email"
                        type="email"
                        required={definition.collectContact.requireEmail}
                        value={contactEmail}
                        onChange={(e) => setContactEmail(e.target.value)}
                      />
                    </div>
                    {definition.collectContact.showWhatsapp && (
                      <div className="space-y-1 sm:col-span-2">
                        <Label htmlFor="q-contact-wa" className="text-xs">
                          {t("whatsappLabel")}
                        </Label>
                        <Input
                          id="q-contact-wa"
                          value={contactWhatsapp}
                          onChange={(e) => setContactWhatsapp(e.target.value)}
                          placeholder="+54 / +58 ..."
                        />
                      </div>
                    )}
                  </div>
                )}

                <QuestionnaireError />

                <QuestionnaireActions>
                  <QuestionnairePrevious variant="outline" size="sm">
                    {t("prev")}
                  </QuestionnairePrevious>
                  {!item.required && (
                    <QuestionnaireSkip variant="ghost" size="sm">
                      {item.skipLabel ?? t("skip")}
                    </QuestionnaireSkip>
                  )}
                  <QuestionnaireNext size="sm">{t("next")}</QuestionnaireNext>
                  <QuestionnaireSubmit
                    size="sm"
                    disabled={isSubmitting}
                    className="bg-teal-700 text-white hover:bg-teal-800"
                  >
                    {isSubmitting ? t("submitting") : definition.submitLabel}
                  </QuestionnaireSubmit>
                </QuestionnaireActions>
              </QuestionnaireItem>
            )
          })}

          {submitError && (
            <p className="text-xs font-medium text-destructive" role="alert">
              {submitError}
            </p>
          )}
        </Questionnaire>
      </CardContent>
    </Card>
  )
}
