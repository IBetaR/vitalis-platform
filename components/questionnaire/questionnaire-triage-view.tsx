"use client"

/**
 * @file questionnaire-triage-view.tsx
 * @description Staff & Governance Triage Inbox + Template Builder for
 * `/dashboard/questionnaires`. Composed with shadcn/ui AI Elements (`Trace` Queue,
 * `Item`, `Message`/`Bubble`, `Marker` Checkpoints) and VitalisIcon.
 */

import { useMemo, useState, useTransition } from "react"
import { useLocale, useTranslations } from "next-intl"
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Eye,
  Inbox,
  Lock,
  Save,
  ShieldAlert,
} from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Bubble, BubbleContent } from "@/components/ui/bubble"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Marker, MarkerContent } from "@/components/ui/marker"
import {
  Message,
  MessageContent,
  MessageHeader,
} from "@/components/ui/message"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace"
import { VitalisIcon } from "@/components/ui/vitalis-icon"
import { updateQuestionnaireTriageAction } from "@/app/actions/questionnaires"
import { QuestionnaireTemplateManager } from "@/components/questionnaire/questionnaire-template-manager"
import {
  QUESTIONNAIRE_PURPOSES,
  QUESTIONNAIRE_TRIAGE_STATUSES,
  type QuestionnairePurpose,
  type QuestionnaireResponseRecord,
  type QuestionnaireTemplateRecord,
  type QuestionnaireTriageStatus,
} from "@/lib/questionnaire/types"
import { cn } from "@/lib/utils"

export interface QuestionnaireTriageViewProps {
  initialResponses: QuestionnaireResponseRecord[]
  initialTemplates: QuestionnaireTemplateRecord[]
  canManageTemplates: boolean
  canTriage: boolean
  migrationPending?: boolean
  initialSelectedResponseId?: string
}

function triageBadgeClass(status: QuestionnaireTriageStatus): string {
  switch (status) {
    case "ESCALATED":
      return "border-rose-500/40 bg-rose-500/15 text-rose-800 dark:text-rose-300"
    case "RESOLVED":
      return "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
    case "REVIEWED":
      return "border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300"
    case "ARCHIVED":
      return "border-border bg-muted text-muted-foreground"
    default:
      return "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300"
  }
}

export function QuestionnaireTriageView({
  initialResponses,
  initialTemplates,
  canManageTemplates,
  canTriage,
  migrationPending = false,
  initialSelectedResponseId,
}: QuestionnaireTriageViewProps) {
  const t = useTranslations("Questionnaires")
  const locale = useLocale()
  const [isPending, startTransition] = useTransition()

  const [responses, setResponses] =
    useState<QuestionnaireResponseRecord[]>(initialResponses)
  const [purposeFilter, setPurposeFilter] = useState<
    QuestionnairePurpose | "ALL"
  >("ALL")
  const [statusFilter, setStatusFilter] = useState<
    QuestionnaireTriageStatus | "ALL"
  >("ALL")

  const initialSelected = useMemo(
    () =>
      initialSelectedResponseId
        ? (initialResponses.find((r) => r.id === initialSelectedResponseId) ??
          null)
        : null,
    [initialResponses, initialSelectedResponseId]
  )
  const [selectedResponse, setSelectedResponse] =
    useState<QuestionnaireResponseRecord | null>(initialSelected)
  const [draftStatus, setDraftStatus] = useState<QuestionnaireTriageStatus>(
    initialSelected?.triage_status ?? "REVIEWED"
  )
  const [draftNotes, setDraftNotes] = useState(
    initialSelected?.internal_notes ?? ""
  )
  const [triageFeedback, setTriageFeedback] = useState<{
    type: "ok" | "err"
    msg: string
  } | null>(null)

  const dateTimeFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale === "es" ? "es-AR" : "en-US", {
        dateStyle: "medium",
        timeStyle: "short",
      }),
    [locale]
  )

  const filteredResponses = useMemo(
    () =>
      responses.filter((r) => {
        if (purposeFilter !== "ALL" && r.purpose !== purposeFilter) return false
        if (statusFilter !== "ALL" && r.triage_status !== statusFilter) {
          return false
        }
        return true
      }),
    [responses, purposeFilter, statusFilter]
  )

  const escalatedQueue = useMemo(
    () => responses.filter((r) => r.triage_status === "ESCALATED"),
    [responses]
  )

  const kpis = useMemo(() => {
    const csatScores = responses
      .filter((r) => typeof r.computed_score === "number")
      .map((r) => Number(r.computed_score))
    const avgCsat =
      csatScores.length > 0
        ? Math.round(
            csatScores.reduce((acc, s) => acc + s, 0) / csatScores.length
          )
        : null
    const openRequests = responses.filter(
      (r) =>
        (r.purpose === "DOUBT_INQUIRY" || r.purpose === "SERVICE_REQUEST") &&
        (r.triage_status === "NEW" || r.triage_status === "REVIEWED")
    ).length
    return {
      avgCsat,
      escalatedCount: escalatedQueue.length,
      openRequests,
      total: responses.length,
    }
  }, [responses, escalatedQueue.length])

  const openInspector = (row: QuestionnaireResponseRecord) => {
    setSelectedResponse(row)
    setDraftStatus(row.triage_status)
    setDraftNotes(row.internal_notes ?? "")
    setTriageFeedback(null)
  }

  const handleSaveTriage = () => {
    if (!selectedResponse || !canTriage) return
    setTriageFeedback(null)
    startTransition(async () => {
      const res = await updateQuestionnaireTriageAction({
        responseId: selectedResponse.id,
        triageStatus: draftStatus,
        internalNotes: draftNotes,
      })
      if (!res.success) {
        setTriageFeedback({
          type: "err",
          msg: res.error ?? t("triage.saveError"),
        })
        return
      }
      setResponses((prev) =>
        prev.map((row) =>
          row.id === selectedResponse.id
            ? {
                ...row,
                triage_status: draftStatus,
                internal_notes: draftNotes.trim() || null,
                reviewed_at: new Date().toISOString(),
              }
            : row
        )
      )
      setSelectedResponse((prev) =>
        prev
          ? {
              ...prev,
              triage_status: draftStatus,
              internal_notes: draftNotes.trim() || null,
            }
          : null
      )
      setTriageFeedback({ type: "ok", msg: t("triage.savedSuccess") })
    })
  }

  return (
    <div className="space-y-5">
      {migrationPending && (
        <Alert className="border-amber-500/35 bg-amber-500/10 text-amber-900 dark:text-amber-300">
          <AlertDescription className="text-xs font-medium sm:text-sm">
            {t("migrationPendingNotice")}
          </AlertDescription>
        </Alert>
      )}

      {/* KPI Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-t-2 border-t-teal-500/70 shadow-2xs">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">{t("kpis.avgCsat")}</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">
              {kpis.avgCsat !== null ? `${kpis.avgCsat}/100` : "—"}
            </p>
          </CardContent>
        </Card>
        <Card className="border-t-2 border-t-rose-500/70 shadow-2xs">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">
              {t("kpis.escalated")}
            </p>
            <p className="mt-1 text-2xl font-bold text-rose-700 tabular-nums dark:text-rose-300">
              {kpis.escalatedCount}
            </p>
          </CardContent>
        </Card>
        <Card className="border-t-2 border-t-sky-500/70 shadow-2xs">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">
              {t("kpis.openRequests")}
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums">
              {kpis.openRequests}
            </p>
          </CardContent>
        </Card>
        <Card className="border-t-2 border-t-indigo-500/70 shadow-2xs">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">{t("kpis.total")}</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">{kpis.total}</p>
          </CardContent>
        </Card>
      </div>

      {/* Escalated Action Queue (shadcn AI Elements Trace / Queue) */}
      {escalatedQueue.length > 0 && (
        <Card className="border-t-2 border-t-rose-500/70 shadow-2xs">
          <CardContent className="pt-4">
            <Trace>
              <TraceCollapsible defaultOpen>
                <TraceCollapsibleTrigger>
                  <TraceLine status="error">
                    <TraceIcon>
                      <ShieldAlert className="size-3.5 text-rose-600" />
                    </TraceIcon>
                    <TraceTitle className="font-semibold text-foreground">
                      {t("triage.escalatedQueueTitle", {
                        count: escalatedQueue.length,
                      })}
                    </TraceTitle>
                  </TraceLine>
                </TraceCollapsibleTrigger>
                <TraceCollapsibleContent className="space-y-2">
                  {escalatedQueue.map((row) => (
                    <div
                      key={row.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-0.5"
                    >
                      <TraceLine status="error">
                        <TraceIcon>
                          <AlertTriangle className="size-3.5" />
                        </TraceIcon>
                        <TraceTitle className="text-foreground">
                          {t(`purposes.${row.purpose}`)} ·{" "}
                          {row.respondent_name || row.template_slug}
                        </TraceTitle>
                        <TraceDescription>
                          {row.computed_score !== null
                            ? `${row.computed_score}/100`
                            : `#${row.id.slice(0, 8).toUpperCase()}`}
                        </TraceDescription>
                      </TraceLine>
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={() => openInspector(row)}
                      >
                        {t("triage.inspectButton")}
                      </Button>
                    </div>
                  ))}
                </TraceCollapsibleContent>
              </TraceCollapsible>
            </Trace>
          </CardContent>
        </Card>
      )}

      {/* Main Two-Tab Workspace */}
      <Tabs defaultValue="inbox" className="space-y-4">
        <TabsList>
          <TabsTrigger value="inbox" className="gap-1.5 text-xs">
            <ClipboardList className="size-3.5" aria-hidden />
            <span>{t("tabs.inbox")}</span>
          </TabsTrigger>
          <TabsTrigger value="templates" className="gap-1.5 text-xs">
            <CheckCircle2 className="size-3.5" aria-hidden />
            <span>{t("tabs.templates")}</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="inbox">
          <Card className="border-t-2 border-t-teal-500/70 shadow-2xs">
            <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-center sm:justify-between">
              <CardTitle className="flex items-center gap-2.5 text-sm font-semibold sm:text-base">
                <VitalisIcon name="activity" size="md" />
                <span>{t("triage.inboxTitle")}</span>
              </CardTitle>

              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={purposeFilter}
                  onValueChange={(v) =>
                    setPurposeFilter(v as QuestionnairePurpose | "ALL")
                  }
                >
                  <SelectTrigger className="h-8 w-44 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    <SelectItem value="ALL">{t("filters.allPurposes")}</SelectItem>
                    {QUESTIONNAIRE_PURPOSES.map((p) => (
                      <SelectItem key={p} value={p}>
                        {t(`purposes.${p}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select
                  value={statusFilter}
                  onValueChange={(v) =>
                    setStatusFilter(v as QuestionnaireTriageStatus | "ALL")
                  }
                >
                  <SelectTrigger className="h-8 w-40 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    <SelectItem value="ALL">{t("filters.allStatuses")}</SelectItem>
                    {QUESTIONNAIRE_TRIAGE_STATUSES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {t(`triageStatuses.${s}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>

            <CardContent>
              {filteredResponses.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
                  <Inbox
                    className="size-9 text-muted-foreground/45"
                    aria-hidden
                  />
                  <p className="text-sm font-medium text-muted-foreground">
                    {t("triage.emptyInbox")}
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-border/70">
                  {filteredResponses.map((row) => (
                    <li
                      key={row.id}
                      className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-foreground">
                            {row.respondent_name || t("triage.anonymousLabel")}
                          </span>
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px] font-semibold",
                              triageBadgeClass(row.triage_status)
                            )}
                          >
                            {t(`triageStatuses.${row.triage_status}`)}
                          </Badge>
                          <Badge variant="secondary" className="text-[10px]">
                            {t(`purposes.${row.purpose}`)}
                          </Badge>
                          {row.computed_score !== null && (
                            <Badge
                              variant="outline"
                              className="font-mono text-[10px] tabular-nums"
                            >
                              {row.computed_score}/100
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          <span className="font-mono">{row.template_slug}</span>
                          {" · "}
                          <span className="tabular-nums">
                            {dateTimeFormatter.format(new Date(row.created_at))}
                          </span>
                        </p>
                      </div>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => openInspector(row)}
                        className="h-8 gap-1.5 self-end text-xs sm:self-center"
                      >
                        <Eye className="size-3.5" aria-hidden />
                        <span>{t("triage.inspectButton")}</span>
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="templates">
          <QuestionnaireTemplateManager
            initialTemplates={initialTemplates}
            canManageTemplates={canManageTemplates}
          />
        </TabsContent>
      </Tabs>

      {/* Response Detail Sheet (Message/Bubble + Checkpoint + Encrypted Notes + Triage) */}
      <Sheet
        open={Boolean(selectedResponse)}
        onOpenChange={(open) => {
          if (!open) setSelectedResponse(null)
        }}
      >
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          {selectedResponse && (
            <>
              <SheetHeader>
                <SheetTitle className="flex items-center gap-2 text-base">
                  <VitalisIcon name="activity" size="sm" />
                  <span>
                    {selectedResponse.respondent_name ||
                      t("triage.anonymousLabel")}
                  </span>
                </SheetTitle>
                <SheetDescription className="font-mono text-xs">
                  {selectedResponse.template_slug} · #
                  {selectedResponse.id.slice(0, 8).toUpperCase()}
                </SheetDescription>
              </SheetHeader>

              <div className="mt-5 space-y-4">
                <Marker variant="separator" className="text-[11px]">
                  <MarkerContent>{t("triage.answersSection")}</MarkerContent>
                </Marker>

                <div className="space-y-3">
                  {Object.entries(selectedResponse.answers).map(([k, v]) => (
                    <Message key={k} align="start">
                      <MessageContent className="gap-1">
                        <MessageHeader className="px-1 font-mono text-[10px] uppercase">
                          {k}
                        </MessageHeader>
                        <Bubble variant="outline" className="w-full max-w-full">
                          <BubbleContent className="w-full text-xs">
                            {Array.isArray(v) ? v.join(", ") : String(v)}
                          </BubbleContent>
                        </Bubble>
                      </MessageContent>
                    </Message>
                  ))}

                  {selectedResponse.sensitive_notes && (
                    <div className="space-y-1 rounded-xl border border-violet-500/30 bg-violet-500/5 p-3">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-violet-700 dark:text-violet-300">
                        <Lock className="size-3.5" aria-hidden />
                        <span>{t("triage.encryptedNotesLabel")}</span>
                      </div>
                      <p className="text-xs leading-relaxed whitespace-pre-wrap text-foreground">
                        {selectedResponse.sensitive_notes}
                      </p>
                    </div>
                  )}
                </div>

                {canTriage && (
                  <div className="space-y-3 border-t pt-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="triage-status" className="text-xs">
                        {t("triage.statusLabel")}
                      </Label>
                      <Select
                        value={draftStatus}
                        onValueChange={(v) =>
                          setDraftStatus(v as QuestionnaireTriageStatus)
                        }
                      >
                        <SelectTrigger id="triage-status" className="h-9 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent position="popper">
                          {QUESTIONNAIRE_TRIAGE_STATUSES.map((s) => (
                            <SelectItem key={s} value={s}>
                              {t(`triageStatuses.${s}`)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="triage-notes" className="text-xs">
                        {t("triage.internalNotesLabel")}
                      </Label>
                      <Textarea
                        id="triage-notes"
                        rows={3}
                        value={draftNotes}
                        onChange={(e) => setDraftNotes(e.target.value)}
                        placeholder={t("triage.internalNotesPlaceholder")}
                        className="text-xs"
                      />
                    </div>

                    {triageFeedback && (
                      <Alert
                        className={
                          triageFeedback.type === "ok"
                            ? "border-emerald-500/35 bg-emerald-500/10 py-2 text-emerald-700 dark:text-emerald-300"
                            : "border-destructive/35 bg-destructive/10 py-2 text-destructive"
                        }
                      >
                        <AlertDescription className="text-xs">
                          {triageFeedback.msg}
                        </AlertDescription>
                      </Alert>
                    )}

                    <Button
                      type="button"
                      disabled={isPending}
                      onClick={handleSaveTriage}
                      className="h-9 w-full gap-1.5 bg-teal-700 text-xs font-semibold text-white hover:bg-teal-800"
                    >
                      <Save className="size-3.5" aria-hidden />
                      <span>
                        {isPending
                          ? t("triage.savingButton")
                          : t("triage.saveButton")}
                      </span>
                    </Button>
                  </div>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  )
}
