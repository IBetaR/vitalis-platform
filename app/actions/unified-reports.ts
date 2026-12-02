"use server"

/**
 * @file unified-reports.ts
 * @description Authenticated Server Actions for loading decrypted report details,
 * auditing report exports/prints/shares, and dispatching Zero-PHI portal/email
 * notifications across Medical, Dental, and Psychology report domains.
 */

import { z } from "zod"
import {
  AUDIT_ACTIONS,
  logAuditEvent,
  requireActiveActor,
} from "@/lib/auth/server-guard"
import {
  dispatchDomainEvent,
  resolvePatientPortalUserId,
} from "@/lib/notifications/dispatch"
import {
  getDomainLabel,
  type ReportDomain,
  type ReportShareChannel,
  type UnifiedReportDetail,
} from "@/lib/reports/unified-reports-shared"
import { loadUnifiedReportDetailForActor } from "@/lib/reports/unified-reports-server"

const getDetailSchema = z.object({
  domain: z.enum(["MEDICAL", "DENTAL", "PSYCHOLOGY"]),
  reportId: z.string().trim().min(1),
})

const shareReportSchema = z.object({
  domain: z.enum(["MEDICAL", "DENTAL", "PSYCHOLOGY"]),
  reportId: z.string().trim().min(1),
  channel: z.enum([
    "PRINT",
    "DOWNLOAD_HTML",
    "DOWNLOAD_JSON",
    "DOWNLOAD_TXT",
    "EMAIL",
    "WHATSAPP",
    "TELEGRAM",
    "GOOGLE_DRIVE",
    "PORTAL_NOTIFICATION",
  ]),
  notifyPatientPortal: z.boolean().optional(),
  locale: z.string().optional(),
})

export async function getUnifiedReportDetailAction(input: {
  domain: ReportDomain
  reportId: string
}): Promise<UnifiedReportDetail> {
  const parsed = getDetailSchema.safeParse(input)
  if (!parsed.success) {
    throw new Error("Invalid report lookup parameters.")
  }
  return loadUnifiedReportDetailForActor(
    parsed.data.domain,
    parsed.data.reportId
  )
}

export async function recordReportExportOrShareAction(input: {
  domain: ReportDomain
  reportId: string
  channel: ReportShareChannel
  notifyPatientPortal?: boolean
  locale?: string
}): Promise<{
  success: boolean
  notifiedPortalUser: boolean
  reportCode: string
}> {
  const parsed = shareReportSchema.safeParse(input)
  if (!parsed.success) {
    throw new Error("Invalid report export/share payload.")
  }

  const { supabase, actor } = await requireActiveActor()
  const detail = await loadUnifiedReportDetailForActor(
    parsed.data.domain,
    parsed.data.reportId,
    { skipViewAudit: true }
  )

  const targetTable =
    parsed.data.domain === "DENTAL"
      ? "dental_reports"
      : parsed.data.domain === "PSYCHOLOGY"
        ? "psychology_reports"
        : "clinical_records"

  await logAuditEvent(
    supabase,
    {
      actionType: AUDIT_ACTIONS.EXPORT_CLINICAL_RECORD,
      targetTable,
      targetRecordId: detail.id,
      ipAddress: actor.ip_address,
      metadata: {
        domain: detail.domain,
        reportCode: detail.reportCode,
        channel: parsed.data.channel,
        patientId: detail.patient.id,
      },
    },
    actor.ip_address
  )

  let notifiedPortalUser = false
  const shouldNotifyPortal =
    parsed.data.notifyPatientPortal === true ||
    parsed.data.channel === "PORTAL_NOTIFICATION" ||
    parsed.data.channel === "EMAIL"

  if (shouldNotifyPortal) {
    const patientUserId = await resolvePatientPortalUserId(
      supabase,
      detail.patient.id
    )
    if (patientUserId && patientUserId !== actor.id) {
      const isEs = (parsed.data.locale ?? "es").startsWith("es")
      const dispatchRes = await dispatchDomainEvent({
        supabase,
        eventType: "CLINICAL_REPORT_SHARED",
        recipientUserIds: [patientUserId],
        actorUserId: actor.id,
        params: {
          reportCode: detail.reportCode,
          practitionerName: detail.practitioner.fullName,
          domainLabel: getDomainLabel(detail.domain, isEs),
        },
        actionUrl: `/dashboard/reports?domain=${detail.domain}&reportId=${detail.id}`,
        referenceTable: targetTable,
        referenceId: detail.id,
        dedupeKey: `report-share:${detail.domain}:${detail.id}:${new Date()
          .toISOString()
          .slice(0, 13)}`,
      })
      notifiedPortalUser = dispatchRes.dispatchedCount > 0
    }
  }

  return {
    success: true,
    notifiedPortalUser,
    reportCode: detail.reportCode,
  }
}
