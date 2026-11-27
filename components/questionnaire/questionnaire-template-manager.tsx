"use client"

/**
 * @file questionnaire-template-manager.tsx
 * @description Self-service CMS template manager and interactive live preview
 * for `/dashboard/questionnaires` (Tab 2).
 */

import { useState, useTransition } from "react"
import { useTranslations } from "next-intl"
import { Eye, Plus, Save } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import {
  toggleQuestionnaireTemplatePublishedAction,
  upsertQuestionnaireTemplateAction,
} from "@/app/actions/questionnaires"
import { UniversalQuestionnaire } from "@/components/questionnaire/universal-questionnaire"
import {
  QUESTIONNAIRE_PURPOSES,
  type QuestionnairePurpose,
  type QuestionnaireTemplateRecord,
} from "@/lib/questionnaire/types"

export function QuestionnaireTemplateManager({
  initialTemplates,
  canManageTemplates,
}: {
  initialTemplates: QuestionnaireTemplateRecord[]
  canManageTemplates: boolean
}) {
  const t = useTranslations("Questionnaires")
  const [isPending, startTransition] = useTransition()
  const [templates, setTemplates] =
    useState<QuestionnaireTemplateRecord[]>(initialTemplates)
  const [previewTemplate, setPreviewTemplate] =
    useState<QuestionnaireTemplateRecord | null>(null)
  const [editing, setEditing] = useState<{
    slug: string
    purpose: QuestionnairePurpose
    locale: "es" | "en"
    title: string
    subtitle: string
    isPublished: boolean
    allowAnonymous: boolean
    definitionJson: string
  } | null>(null)
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err"
    msg: string
  } | null>(null)

  const openEditor = (tpl?: QuestionnaireTemplateRecord) => {
    setFeedback(null)
    if (tpl) {
      setEditing({
        slug: tpl.slug,
        purpose: tpl.purpose,
        locale: tpl.locale,
        title: tpl.title,
        subtitle: tpl.subtitle ?? "",
        isPublished: tpl.is_published,
        allowAnonymous: tpl.allow_anonymous,
        definitionJson: JSON.stringify(tpl.definition, null, 2),
      })
      return
    }
    setEditing({
      slug: "custom-feedback",
      purpose: "RECOMMENDATION",
      locale: "es",
      title: "Nueva Encuesta",
      subtitle: "",
      isPublished: true,
      allowAnonymous: false,
      definitionJson: JSON.stringify(
        {
          id: "custom-feedback-es",
          projectKey: "vitalis",
          slug: "custom-feedback",
          purpose: "RECOMMENDATION",
          locale: "es",
          title: "Nueva Encuesta",
          submitLabel: "Enviar",
          items: [
            {
              id: "q1",
              name: "feedback",
              kind: "freeform",
              required: true,
              title: "¿Qué sugerencia querés compartir?",
              input: { label: "Comentario", maxLength: 800, isSensitive: true },
            },
          ],
        },
        null,
        2
      ),
    })
  }

  const handleSaveTemplate = () => {
    if (!editing) return
    setFeedback(null)
    startTransition(async () => {
      const res = await upsertQuestionnaireTemplateAction({
        slug: editing.slug,
        purpose: editing.purpose,
        locale: editing.locale,
        title: editing.title,
        subtitle: editing.subtitle || null,
        isPublished: editing.isPublished,
        allowAnonymous: editing.allowAnonymous,
        definitionJson: editing.definitionJson,
      })
      if (!res.success || !res.data) {
        setFeedback({
          type: "err",
          msg: res.error ?? t("templates.saveError"),
        })
        return
      }
      const saved = res.data
      setTemplates((prev) => {
        const filtered = prev.filter(
          (item) => !(item.slug === saved.slug && item.locale === saved.locale)
        )
        return [{ ...saved, isPresetOnly: false }, ...filtered]
      })
      setEditing(null)
      setFeedback({ type: "ok", msg: t("templates.savedSuccess") })
    })
  }

  const handleTogglePublished = (tpl: QuestionnaireTemplateRecord) => {
    if (tpl.isPresetOnly || !canManageTemplates) return
    startTransition(async () => {
      const nextState = !tpl.is_published
      const res = await toggleQuestionnaireTemplatePublishedAction({
        id: tpl.id,
        isPublished: nextState,
      })
      if (res.success) {
        setTemplates((prev) =>
          prev.map((row) =>
            row.id === tpl.id ? { ...row, is_published: nextState } : row
          )
        )
      }
    })
  }

  return (
    <div className="space-y-4">
      <Card className="border-t-2 border-t-indigo-500/70 shadow-2xs">
        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
          <CardTitle className="text-sm font-semibold sm:text-base">
            {t("templates.title")}
          </CardTitle>
          {canManageTemplates && (
            <Button
              type="button"
              size="sm"
              onClick={() => openEditor()}
              className="h-8 gap-1.5 bg-teal-700 text-xs font-semibold text-white hover:bg-teal-800"
            >
              <Plus className="size-3.5" aria-hidden />
              <span>{t("templates.newButton")}</span>
            </Button>
          )}
        </CardHeader>

        <CardContent className="space-y-3">
          {feedback && (
            <Alert
              className={
                feedback.type === "ok"
                  ? "border-emerald-500/35 bg-emerald-500/10 py-2 text-emerald-700 dark:text-emerald-300"
                  : "border-destructive/35 bg-destructive/10 py-2 text-destructive"
              }
            >
              <AlertDescription className="text-xs">
                {feedback.msg}
              </AlertDescription>
            </Alert>
          )}

          <ul className="divide-y divide-border/70">
            {templates.map((tpl) => (
              <li
                key={`${tpl.slug}-${tpl.locale}`}
                className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-foreground">
                      {tpl.title}
                    </p>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {tpl.locale.toUpperCase()}
                    </Badge>
                    <Badge variant="secondary" className="text-[10px]">
                      {t(`purposes.${tpl.purpose}`)}
                    </Badge>
                    {tpl.isPresetOnly && (
                      <Badge
                        variant="outline"
                        className="border-sky-500/35 bg-sky-500/10 text-[10px] text-sky-700 dark:text-sky-300"
                      >
                        {t("templates.presetBadge")}
                      </Badge>
                    )}
                  </div>
                  <p className="font-mono text-[11px] text-muted-foreground">
                    {tpl.slug} · {tpl.definition.items.length}{" "}
                    {t("templates.questionsUnit")}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 self-end sm:self-center">
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => setPreviewTemplate(tpl)}
                    className="gap-1"
                  >
                    <Eye className="size-3" aria-hidden />
                    <span>{t("templates.previewButton")}</span>
                  </Button>
                  {canManageTemplates && (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={() => openEditor(tpl)}
                      >
                        {t("templates.customizeButton")}
                      </Button>
                      {!tpl.isPresetOnly && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          disabled={isPending}
                          onClick={() => handleTogglePublished(tpl)}
                        >
                          {tpl.is_published
                            ? t("templates.unpublishButton")
                            : t("templates.publishButton")}
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      {/* Live Preview Dialog */}
      <Dialog
        open={Boolean(previewTemplate)}
        onOpenChange={(open) => {
          if (!open) setPreviewTemplate(null)
        }}
      >
        <DialogContent size="lg" className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">
              {t("templates.previewDialogTitle")}
            </DialogTitle>
          </DialogHeader>
          {previewTemplate && (
            <UniversalQuestionnaire
              definition={previewTemplate.definition}
              previewOnly
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Template Editor Dialog */}
      <Dialog
        open={Boolean(editing)}
        onOpenChange={(open) => {
          if (!open) setEditing(null)
        }}
      >
        <DialogContent size="lg" className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">
              {t("templates.editorTitle")}
            </DialogTitle>
          </DialogHeader>

          {editing && (
            <div className="space-y-3 text-xs">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label htmlFor="tpl-slug">{t("templates.slugLabel")}</Label>
                  <Input
                    id="tpl-slug"
                    value={editing.slug}
                    onChange={(e) =>
                      setEditing({ ...editing, slug: e.target.value })
                    }
                    className="h-8 font-mono text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="tpl-purpose">
                    {t("templates.purposeLabel")}
                  </Label>
                  <Select
                    value={editing.purpose}
                    onValueChange={(v) =>
                      setEditing({
                        ...editing,
                        purpose: v as QuestionnairePurpose,
                      })
                    }
                  >
                    <SelectTrigger id="tpl-purpose" className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      {QUESTIONNAIRE_PURPOSES.map((p) => (
                        <SelectItem key={p} value={p}>
                          {t(`purposes.${p}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="tpl-locale">
                    {t("templates.localeLabel")}
                  </Label>
                  <Select
                    value={editing.locale}
                    onValueChange={(v) =>
                      setEditing({ ...editing, locale: v as "es" | "en" })
                    }
                  >
                    <SelectTrigger id="tpl-locale" className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      <SelectItem value="es">ES</SelectItem>
                      <SelectItem value="en">EN</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="tpl-title">{t("templates.titleLabel")}</Label>
                <Input
                  id="tpl-title"
                  value={editing.title}
                  onChange={(e) =>
                    setEditing({ ...editing, title: e.target.value })
                  }
                  className="h-8 text-xs"
                />
              </div>

              <div className="flex flex-wrap gap-4">
                <Label className="flex cursor-pointer items-center gap-2 text-xs">
                  <Checkbox
                    checked={editing.isPublished}
                    onCheckedChange={(v) =>
                      setEditing({ ...editing, isPublished: v === true })
                    }
                  />
                  <span>{t("templates.publishedLabel")}</span>
                </Label>
                <Label className="flex cursor-pointer items-center gap-2 text-xs">
                  <Checkbox
                    checked={editing.allowAnonymous}
                    onCheckedChange={(v) =>
                      setEditing({ ...editing, allowAnonymous: v === true })
                    }
                  />
                  <span>{t("templates.allowAnonymousLabel")}</span>
                </Label>
              </div>

              <div className="space-y-1">
                <Label htmlFor="tpl-json">{t("templates.jsonLabel")}</Label>
                <Textarea
                  id="tpl-json"
                  rows={12}
                  value={editing.definitionJson}
                  onChange={(e) =>
                    setEditing({ ...editing, definitionJson: e.target.value })
                  }
                  className="font-mono text-[11px]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setEditing(null)}
                >
                  {t("templates.cancelButton")}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={isPending}
                  onClick={handleSaveTemplate}
                  className="gap-1.5 bg-teal-700 text-white hover:bg-teal-800"
                >
                  <Save className="size-3.5" aria-hidden />
                  <span>{t("templates.saveButton")}</span>
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
