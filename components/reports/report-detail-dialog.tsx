"use client"

/**
 * @file report-detail-dialog.tsx
 * @description Full decrypted Clinical Report Viewer, Sterile A4 Print/PDF Engine,
 * Multi-Format Downloader (.html, .txt, .json), and Zero-PHI Multi-Channel Share
 * modal (Portal/Email, WhatsApp, Telegram, Google Drive) across Medical, Dental,
 * and Psychology domains.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useLocale, useTranslations } from "next-intl"
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FileJson,
  FileText,
  HardDrive,
  Loader2,
  Mail,
  MessageCircle,
  Printer,
  Send,
  ShieldCheck,
  Sparkles,
} from "lucide-react"
import { toast } from "sonner"

import {
  getUnifiedReportDetailAction,
  recordReportExportOrShareAction,
} from "@/app/actions/unified-reports"
import {
  buildPlainTextReportSummary,
  buildPrintableReportHtmlDocument,
  buildZeroPhiReportSharePayload,
  getDomainLabel,
  type ReportDomain,
  type UnifiedReportDetail,
} from "@/lib/reports/unified-reports-shared"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { VitalisIcon } from "@/components/ui/vitalis-icon"
import { cn } from "@/lib/utils"

export type ReportDialogInitialAction =
  | "VIEW"
  | "PRINT"
  | "DOWNLOAD_HTML"
  | "SHARE"

interface ReportDetailDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  reportTarget: {
    domain: ReportDomain
    reportId: string
    initialAction?: ReportDialogInitialAction
  } | null
}

function triggerBrowserDownload(
  filename: string,
  content: string,
  mimeType: string
) {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

function printStandaloneHtml(htmlDocument: string) {
  const iframe = document.createElement("iframe")
  iframe.style.position = "fixed"
  iframe.style.right = "0"
  iframe.style.bottom = "0"
  iframe.style.width = "0"
  iframe.style.height = "0"
  iframe.style.border = "0"
  iframe.setAttribute("aria-hidden", "true")
  document.body.appendChild(iframe)

  const doc = iframe.contentWindow?.document
  if (!doc || !iframe.contentWindow) {
    iframe.remove()
    const win = window.open("", "_blank", "noopener,noreferrer")
    if (win) {
      win.document.open()
      win.document.write(htmlDocument)
      win.document.close()
      win.focus()
      win.print()
    }
    return
  }

  doc.open()
  doc.write(htmlDocument)
  doc.close()

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
    } finally {
      setTimeout(() => iframe.remove(), 2500)
    }
  }, 250)
}

export function ReportDetailDialog({
  open,
  onOpenChange,
  reportTarget,
}: ReportDetailDialogProps) {
  const locale = useLocale()
  const isEs = locale.startsWith("es")
  const t = useTranslations("ReportsHub")

  const [detail, setDetail] = useState<UnifiedReportDetail | null>(null)
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [activePanel, setActivePanel] = useState<"REPORT" | "SHARE">("REPORT")
  const [recipientEmail, setRecipientEmail] = useState("")
  const [recipientPhone, setRecipientPhone] = useState("")
  const [copiedLink, setCopiedLink] = useState(false)
  const [busyChannel, setBusyChannel] = useState<string | null>(null)

  const autoTriggeredRef = useRef<string | null>(null)

  useEffect(() => {
    if (!open || !reportTarget) {
      setDetail(null)
      setErrorMsg(null)
      setActivePanel("REPORT")
      autoTriggeredRef.current = null
      return
    }

    let cancelled = false
    setLoading(true)
    setErrorMsg(null)
    if (reportTarget.initialAction === "SHARE") {
      setActivePanel("SHARE")
    } else {
      setActivePanel("REPORT")
    }

    getUnifiedReportDetailAction({
      domain: reportTarget.domain,
      reportId: reportTarget.reportId,
    })
      .then((res) => {
        if (cancelled) return
        setDetail(res)
        setRecipientEmail(res.patient.email ?? "")
        setRecipientPhone(res.patient.phone ?? "")
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setErrorMsg(
          err instanceof Error ? err.message : t("detail.loadError")
        )
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [open, reportTarget, t])

  const handlePrint = useCallback(
    async (targetDetail: UnifiedReportDetail) => {
      setBusyChannel("PRINT")
      try {
        const html = buildPrintableReportHtmlDocument(targetDetail, locale)
        printStandaloneHtml(html)
        await recordReportExportOrShareAction({
          domain: targetDetail.domain,
          reportId: targetDetail.id,
          channel: "PRINT",
          locale,
        })
      } catch {
        // Print UI already opened; non-fatal if audit call fails offline
      } finally {
        setBusyChannel(null)
      }
    },
    [locale]
  )

  const handleDownloadHtml = useCallback(
    async (targetDetail: UnifiedReportDetail) => {
      setBusyChannel("DOWNLOAD_HTML")
      try {
        const html = buildPrintableReportHtmlDocument(targetDetail, locale)
        const safeCode = targetDetail.reportCode.replace(/[^a-zA-Z0-9_-]/g, "_")
        triggerBrowserDownload(
          `${safeCode}-vitalis-report.html`,
          html,
          "text/html;charset=utf-8"
        )
        await recordReportExportOrShareAction({
          domain: targetDetail.domain,
          reportId: targetDetail.id,
          channel: "DOWNLOAD_HTML",
          locale,
        })
        toast.success(t("toasts.downloadedHtml"))
      } catch (err) {
        toast.error(err instanceof Error ? err.message : t("toasts.actionError"))
      } finally {
        setBusyChannel(null)
      }
    },
    [locale, t]
  )

  const handleDownloadTxt = useCallback(
    async (targetDetail: UnifiedReportDetail) => {
      setBusyChannel("DOWNLOAD_TXT")
      try {
        const txt = buildPlainTextReportSummary(targetDetail, locale)
        const safeCode = targetDetail.reportCode.replace(/[^a-zA-Z0-9_-]/g, "_")
        triggerBrowserDownload(
          `${safeCode}-vitalis-report.txt`,
          txt,
          "text/plain;charset=utf-8"
        )
        await recordReportExportOrShareAction({
          domain: targetDetail.domain,
          reportId: targetDetail.id,
          channel: "DOWNLOAD_TXT",
          locale,
        })
        toast.success(t("toasts.downloadedTxt"))
      } catch (err) {
        toast.error(err instanceof Error ? err.message : t("toasts.actionError"))
      } finally {
        setBusyChannel(null)
      }
    },
    [locale, t]
  )

  const handleDownloadJson = useCallback(
    async (targetDetail: UnifiedReportDetail) => {
      setBusyChannel("DOWNLOAD_JSON")
      try {
        const safeCode = targetDetail.reportCode.replace(/[^a-zA-Z0-9_-]/g, "_")
        const payload = JSON.stringify(
          {
            schema: "vitalis.clinical-report.v1",
            exportedAt: new Date().toISOString(),
            report: targetDetail,
          },
          null,
          2
        )
        triggerBrowserDownload(
          `${safeCode}-vitalis-report.json`,
          payload,
          "application/json;charset=utf-8"
        )
        await recordReportExportOrShareAction({
          domain: targetDetail.domain,
          reportId: targetDetail.id,
          channel: "DOWNLOAD_JSON",
          locale,
        })
        toast.success(t("toasts.downloadedJson"))
      } catch (err) {
        toast.error(err instanceof Error ? err.message : t("toasts.actionError"))
      } finally {
        setBusyChannel(null)
      }
    },
    [locale, t]
  )

  // Execute one-shot quick action if requested from the table row menu
  useEffect(() => {
    if (!detail || !reportTarget?.initialAction) return
    const triggerKey = `${detail.domain}:${detail.id}:${reportTarget.initialAction}`
    if (autoTriggeredRef.current === triggerKey) return
    autoTriggeredRef.current = triggerKey

    if (reportTarget.initialAction === "PRINT") {
      void handlePrint(detail)
    } else if (reportTarget.initialAction === "DOWNLOAD_HTML") {
      void handleDownloadHtml(detail)
    }
  }, [detail, reportTarget, handlePrint, handleDownloadHtml])

  const shareLinks = useMemo(() => {
    if (!detail) return null
    const originUrl =
      typeof window !== "undefined" ? window.location.origin : ""
    return buildZeroPhiReportSharePayload({
      reportCode: detail.reportCode,
      domain: detail.domain,
      reportId: detail.id,
      evaluationDate: detail.evaluationDate,
      practitionerName: detail.practitioner.fullName,
      recipientEmail,
      recipientPhone,
      originUrl,
      locale,
    })
  }, [detail, recipientEmail, recipientPhone, locale])

  const handleShareChannel = async (
    channel: "EMAIL" | "WHATSAPP" | "TELEGRAM" | "GOOGLE_DRIVE" | "PORTAL_NOTIFICATION"
  ) => {
    if (!detail || !shareLinks) return
    setBusyChannel(channel)
    try {
      const res = await recordReportExportOrShareAction({
        domain: detail.domain,
        reportId: detail.id,
        channel,
        notifyPatientPortal:
          channel === "EMAIL" || channel === "PORTAL_NOTIFICATION",
        locale,
      })

      if (channel === "PORTAL_NOTIFICATION") {
        if (res.notifiedPortalUser) {
          toast.success(t("toasts.portalNotified"))
        } else {
          toast.info(t("toasts.portalNoLinkedAccount"))
        }
        return
      }

      if (channel === "EMAIL") {
        if (res.notifiedPortalUser) {
          toast.success(t("toasts.emailAndPortalSent"))
        }
        window.location.href = shareLinks.mailtoHref
        return
      }

      if (channel === "WHATSAPP") {
        window.open(shareLinks.whatsappHref, "_blank", "noopener,noreferrer")
        toast.success(t("toasts.whatsappOpened"))
        return
      }

      if (channel === "TELEGRAM") {
        window.open(shareLinks.telegramHref, "_blank", "noopener,noreferrer")
        toast.success(t("toasts.telegramOpened"))
        return
      }

      if (channel === "GOOGLE_DRIVE") {
        const html = buildPrintableReportHtmlDocument(detail, locale)
        const safeCode = detail.reportCode.replace(/[^a-zA-Z0-9_-]/g, "_")
        const filename = `${safeCode}-vitalis-report.html`

        // Mobile / supported browsers: offer native OS share sheet with file (supports Drive app directly)
        if (typeof navigator !== "undefined" && "canShare" in navigator) {
          const file = new File([html], filename, { type: "text/html" })
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: `${detail.reportCode} — Vitalis`,
              files: [file],
            })
            toast.success(t("toasts.driveShared"))
            return
          }
        }

        triggerBrowserDownload(filename, html, "text/html;charset=utf-8")
        window.open(
          "https://drive.google.com/drive/my-drive",
          "_blank",
          "noopener,noreferrer"
        )
        toast.success(t("toasts.driveExported"))
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("toasts.actionError"))
    } finally {
      setBusyChannel(null)
    }
  }

  const handleCopyPortalLink = async () => {
    if (!shareLinks) return
    try {
      await navigator.clipboard.writeText(shareLinks.portalUrl)
      setCopiedLink(true)
      toast.success(t("toasts.linkCopied"))
      setTimeout(() => setCopiedLink(false), 2000)
    } catch {
      toast.error(t("toasts.actionError"))
    }
  }

  const domainIconName =
    detail?.domain === "DENTAL"
      ? detail.specialty === "ORTHODONTICS"
        ? "orthodontics"
        : "odontology"
      : detail?.domain === "PSYCHOLOGY"
        ? "psychology"
        : "records"

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90svh] w-[calc(100vw-1.25rem)] max-w-4xl flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
        <DialogHeader className="shrink-0 border-b bg-muted/30 px-4 py-3.5 sm:px-6">
          <div className="flex flex-wrap items-start justify-between gap-3 pr-6">
            <div className="flex items-center gap-3">
              <VitalisIcon name={domainIconName} size="md" active />
              <div>
                <DialogTitle className="flex flex-wrap items-center gap-2 font-display text-base font-bold tracking-tight sm:text-lg">
                  <span>
                    {detail ? detail.reportCode : t("detail.loadingTitle")}
                  </span>
                  {detail && (
                    <Badge variant="outline" className="font-mono text-[11px]">
                      {getDomainLabel(detail.domain, isEs)}
                    </Badge>
                  )}
                </DialogTitle>
                <DialogDescription className="text-xs">
                  {detail
                    ? `${detail.specialty} · ${t("detail.sessionLabel", {
                        number: detail.sessionNumber,
                      })} · ${detail.evaluationDate || "—"}`
                    : t("detail.decryptingSubtitle")}
                </DialogDescription>
              </div>
            </div>

            {detail && (
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant={activePanel === "REPORT" ? "default" : "outline"}
                  className="h-8 gap-1.5 text-xs"
                  onClick={() => setActivePanel("REPORT")}
                >
                  <FileText className="size-3.5" />
                  {t("detail.tabReport")}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={activePanel === "SHARE" ? "default" : "outline"}
                  className="h-8 gap-1.5 text-xs"
                  onClick={() => setActivePanel("SHARE")}
                >
                  <Send className="size-3.5" />
                  {t("detail.tabShareExport")}
                </Button>
              </div>
            )}
          </div>
        </DialogHeader>

        {/* Scrollable clinical body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          {loading && (
            <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
              <Loader2 className="size-7 animate-spin text-teal-600 dark:text-teal-400" />
              <p className="text-sm font-medium text-muted-foreground">
                {t("detail.decryptingSubtitle")}
              </p>
            </div>
          )}

          {!loading && errorMsg && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-5 text-center text-sm text-rose-700 dark:text-rose-300">
              {errorMsg}
            </div>
          )}

          {!loading && detail && activePanel === "REPORT" && (
            <div className="space-y-5">
              {/* Patient & Specialist Identification Grid */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border bg-muted/25 p-3.5">
                  <p className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                    {t("detail.patientCardTitle")}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-foreground">
                    {detail.patient.fullName}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    {detail.patient.documentLabel && (
                      <span className="font-mono">
                        {detail.patient.documentLabel}
                      </span>
                    )}
                    {detail.patient.ageLabel && (
                      <span>
                        {t("detail.ageLabel")}: {detail.patient.ageLabel}
                      </span>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border bg-muted/25 p-3.5">
                  <p className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                    {t("detail.specialistCardTitle")}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-foreground">
                    {detail.practitioner.fullName}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    {detail.practitioner.title && (
                      <span>{detail.practitioner.title}</span>
                    )}
                    {detail.practitioner.licenseCode && (
                      <span className="font-mono">
                        {detail.practitioner.licenseCode}
                        {detail.regulatoryBody
                          ? ` (${detail.regulatoryBody})`
                          : ""}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Clinical Content Sections */}
              {detail.sections.length === 0 ? (
                <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
                  {t("detail.emptySections")}
                </div>
              ) : (
                <div className="space-y-4">
                  {detail.sections.map((sec) => (
                    <section
                      key={sec.id}
                      className="rounded-xl border bg-card p-4 shadow-2xs"
                    >
                      <h3 className="border-b pb-2 font-display text-xs font-semibold tracking-wider text-teal-700 uppercase dark:text-teal-300">
                        {isEs ? sec.titleEs : sec.titleEn}
                      </h3>

                      {sec.badges && sec.badges.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {sec.badges.map((b, i) => (
                            <Badge
                              key={`${sec.id}-b-${i}`}
                              variant="secondary"
                              className="font-mono text-[11px]"
                            >
                              {b}
                            </Badge>
                          ))}
                        </div>
                      )}

                      {sec.content && (
                        <p className="mt-2.5 text-sm leading-relaxed whitespace-pre-line text-foreground/90">
                          {sec.content}
                        </p>
                      )}

                      {sec.keyValues && sec.keyValues.length > 0 && (
                        <dl className="mt-3 grid gap-2.5 sm:grid-cols-2">
                          {sec.keyValues.map((kv, idx) => (
                            <div
                              key={`${sec.id}-kv-${idx}`}
                              className="rounded-lg border bg-muted/20 p-2.5"
                            >
                              <dt className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                                {isEs ? kv.labelEs : kv.labelEn}
                              </dt>
                              <dd className="mt-1 text-xs leading-relaxed whitespace-pre-line text-foreground">
                                {kv.value}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      )}

                      {sec.items && sec.items.length > 0 && (
                        <ul className="mt-2.5 list-disc space-y-1 pl-5 text-sm text-foreground/90">
                          {sec.items.map((item, idx) => (
                            <li key={`${sec.id}-it-${idx}`}>{item}</li>
                          ))}
                        </ul>
                      )}
                    </section>
                  ))}
                </div>
              )}

              {/* Cryptographic Integrity Seal */}
              <div
                className={cn(
                  "flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5",
                  detail.signature.signatureHash
                    ? "border-teal-500/30 bg-teal-500/8"
                    : "border-amber-500/30 bg-amber-500/8"
                )}
              >
                <div className="flex items-start gap-2.5">
                  <ShieldCheck
                    className={cn(
                      "mt-0.5 size-4 shrink-0",
                      detail.signature.signatureHash
                        ? "text-teal-600 dark:text-teal-400"
                        : "text-amber-600 dark:text-amber-400"
                    )}
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold">
                      {detail.signature.signatureHash
                        ? t("detail.signedSealTitle")
                        : t("detail.draftSealTitle", { status: detail.status })}
                    </p>
                    {detail.signature.signatureHash && (
                      <p className="mt-0.5 font-mono text-[11px] break-all text-muted-foreground">
                        SHA-256: {detail.signature.signatureHash}
                      </p>
                    )}
                  </div>
                </div>
                {detail.signature.signedAt && (
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {detail.signature.signedAt.slice(0, 19).replace("T", " ")}
                  </span>
                )}
              </div>
            </div>
          )}

          {!loading && detail && activePanel === "SHARE" && shareLinks && (
            <div className="space-y-5">
              {/* Zero-PHI Governance Notice */}
              <div className="flex items-start gap-3 rounded-xl border border-teal-500/30 bg-teal-500/8 p-3.5 text-xs">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-teal-600 dark:text-teal-400" />
                <div className="space-y-1">
                  <p className="font-semibold text-foreground">
                    {t("share.zeroPhiTitle")}
                  </p>
                  <p className="text-muted-foreground">
                    {t("share.zeroPhiDescription")}
                  </p>
                </div>
              </div>

              {/* Recipient Contact Overrides for Email / WhatsApp */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="share-email" className="text-xs">
                    {t("share.recipientEmailLabel")}
                  </Label>
                  <Input
                    id="share-email"
                    type="email"
                    value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                    placeholder="paciente@ejemplo.com"
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="share-phone" className="text-xs">
                    {t("share.recipientPhoneLabel")}
                  </Label>
                  <Input
                    id="share-phone"
                    type="tel"
                    value={recipientPhone}
                    onChange={(e) => setRecipientPhone(e.target.value)}
                    placeholder="+54 9 11 5555-0000"
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              {/* Multi-Channel Send Grid */}
              <div>
                <p className="mb-2.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  {t("share.channelsHeading")}
                </p>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busyChannel !== null}
                    onClick={() => void handleShareChannel("EMAIL")}
                    className="h-auto justify-start gap-3 rounded-xl p-3 text-left"
                  >
                    <Mail className="size-4 shrink-0 text-sky-600 dark:text-sky-400" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold">
                        {t("share.sendEmailTitle")}
                      </div>
                      <div className="truncate text-[11px] text-muted-foreground">
                        {t("share.sendEmailDesc")}
                      </div>
                    </div>
                    <ExternalLink className="size-3.5 shrink-0 text-muted-foreground" />
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    disabled={busyChannel !== null}
                    onClick={() => void handleShareChannel("WHATSAPP")}
                    className="h-auto justify-start gap-3 rounded-xl p-3 text-left"
                  >
                    <MessageCircle className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold">
                        {t("share.sendWhatsappTitle")}
                      </div>
                      <div className="truncate text-[11px] text-muted-foreground">
                        {t("share.sendWhatsappDesc")}
                      </div>
                    </div>
                    <ExternalLink className="size-3.5 shrink-0 text-muted-foreground" />
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    disabled={busyChannel !== null}
                    onClick={() => void handleShareChannel("TELEGRAM")}
                    className="h-auto justify-start gap-3 rounded-xl p-3 text-left"
                  >
                    <Send className="size-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold">
                        {t("share.sendTelegramTitle")}
                      </div>
                      <div className="truncate text-[11px] text-muted-foreground">
                        {t("share.sendTelegramDesc")}
                      </div>
                    </div>
                    <ExternalLink className="size-3.5 shrink-0 text-muted-foreground" />
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    disabled={busyChannel !== null}
                    onClick={() => void handleShareChannel("GOOGLE_DRIVE")}
                    className="h-auto justify-start gap-3 rounded-xl p-3 text-left"
                  >
                    <HardDrive className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold">
                        {t("share.saveDriveTitle")}
                      </div>
                      <div className="truncate text-[11px] text-muted-foreground">
                        {t("share.saveDriveDesc")}
                      </div>
                    </div>
                    <ExternalLink className="size-3.5 shrink-0 text-muted-foreground" />
                  </Button>
                </div>
              </div>

              {/* Portal In-App Notification + Secure Link Copy */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-muted/25 p-3">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold">
                    {t("share.portalDirectTitle")}
                  </p>
                  <p className="truncate font-mono text-[11px] text-muted-foreground">
                    {shareLinks.portalUrl}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 gap-1.5 text-xs"
                    onClick={() => void handleCopyPortalLink()}
                  >
                    {copiedLink ? (
                      <Check className="size-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="size-3.5" />
                    )}
                    {t("share.copyLink")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={busyChannel !== null}
                    className="h-8 gap-1.5 text-xs"
                    onClick={() =>
                      void handleShareChannel("PORTAL_NOTIFICATION")
                    }
                  >
                    <Sparkles className="size-3.5" />
                    {t("share.notifyPortalBtn")}
                  </Button>
                </div>
              </div>

              {/* Local File Downloads */}
              <div>
                <p className="mb-2.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  {t("share.downloadsHeading")}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busyChannel !== null}
                    className="h-9 gap-1.5 text-xs"
                    onClick={() => void handleDownloadHtml(detail)}
                  >
                    <FileCode2 className="size-3.5 text-teal-600" />
                    {t("share.downloadHtmlBtn")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busyChannel !== null}
                    className="h-9 gap-1.5 text-xs"
                    onClick={() => void handleDownloadTxt(detail)}
                  >
                    <FileText className="size-3.5 text-slate-600 dark:text-slate-300" />
                    {t("share.downloadTxtBtn")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busyChannel !== null}
                    className="h-9 gap-1.5 text-xs"
                    onClick={() => void handleDownloadJson(detail)}
                  >
                    <FileJson className="size-3.5 text-indigo-600" />
                    {t("share.downloadJsonBtn")}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Clinical Action Footer */}
        {detail && (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t bg-muted/30 px-4 py-3 sm:px-6">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="default"
                disabled={busyChannel !== null}
                className="h-9 gap-1.5 text-xs"
                onClick={() => void handlePrint(detail)}
              >
                <Printer className="size-3.5" />
                {t("actions.printPdf")}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busyChannel !== null}
                className="h-9 gap-1.5 text-xs"
                onClick={() => void handleDownloadHtml(detail)}
              >
                <Download className="size-3.5" />
                {t("actions.download")}
              </Button>
              {activePanel !== "SHARE" && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="h-9 gap-1.5 text-xs"
                  onClick={() => setActivePanel("SHARE")}
                >
                  <Send className="size-3.5" />
                  {t("actions.shareSend")}
                </Button>
              )}
            </div>

            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-9 text-xs"
              onClick={() => onOpenChange(false)}
            >
              {t("actions.close")}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
