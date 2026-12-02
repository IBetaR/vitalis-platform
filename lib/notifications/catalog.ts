/**
 * @file catalog.ts
 * @description Strongly typed Vitalis Notification Event Catalog with
 * mechanical Zero-PHI parameter sanitization and allowlist validation.
 */

import { z } from "zod"
import type {
  ExternalDeliveryChannel,
  NotificationCategory,
  NotificationEventType,
  NotificationSeverity,
  SafeNotificationParams,
} from "@/lib/notifications/types"

/**
 * Keys that MUST NEVER enter notification params or external delivery payloads.
 * Enforced mechanically even if a caller passes an unexpected object shape.
 */
export const FORBIDDEN_PHI_PARAM_KEYS = new Set<string>([
  "diagnosis",
  "diagnosis_summary",
  "clinical_notes",
  "session_notes",
  "notes",
  "document_number",
  "identification_number",
  "dni",
  "passport",
  "tax_id",
  "consent_main_content",
  "recommendations",
  "indications",
  "password",
  "access_token",
  "refresh_token",
  "secret",
  "body_encrypted",
])

export interface NotificationEventDefinition {
  category: NotificationCategory
  defaultSeverity: NotificationSeverity
  titleKey: string
  bodyKey: string
  /** Optional external channels eligible when those adapters are enabled in future phases. */
  eligibleExternalChannels: ExternalDeliveryChannel[]
  bypassMute?: boolean
  bypassQuietHours?: boolean
  allowedParamKeys: readonly string[]
}

const safeParamValueSchema = z.union([
  z.string().max(160),
  z.number().finite(),
  z.boolean(),
])

export const NOTIFICATION_EVENT_CATALOG: Record<
  NotificationEventType,
  NotificationEventDefinition
> = {
  APPOINTMENT_CREATED: {
    category: "APPOINTMENT",
    defaultSeverity: "INFO",
    titleKey: "events.appointmentCreated.title",
    bodyKey: "events.appointmentCreated.body",
    eligibleExternalChannels: ["EMAIL", "GOOGLE_CALENDAR", "WHATSAPP"],
    allowedParamKeys: ["actorName", "dateLabel", "serviceType"],
  },
  APPOINTMENT_CONFIRMED: {
    category: "APPOINTMENT",
    defaultSeverity: "INFO",
    titleKey: "events.appointmentConfirmed.title",
    bodyKey: "events.appointmentConfirmed.body",
    eligibleExternalChannels: ["EMAIL", "GOOGLE_CALENDAR"],
    allowedParamKeys: ["actorName", "dateLabel"],
  },
  APPOINTMENT_CANCELLED: {
    category: "APPOINTMENT",
    defaultSeverity: "WARNING",
    titleKey: "events.appointmentCancelled.title",
    bodyKey: "events.appointmentCancelled.body",
    eligibleExternalChannels: ["EMAIL", "GOOGLE_CALENDAR", "WHATSAPP"],
    allowedParamKeys: ["actorName", "dateLabel"],
  },
  APPOINTMENT_RESCHEDULED: {
    category: "APPOINTMENT",
    defaultSeverity: "INFO",
    titleKey: "events.appointmentRescheduled.title",
    bodyKey: "events.appointmentRescheduled.body",
    eligibleExternalChannels: ["EMAIL", "GOOGLE_CALENDAR", "WHATSAPP"],
    allowedParamKeys: ["actorName", "dateLabel"],
  },
  APPOINTMENT_REMINDER_24H: {
    category: "APPOINTMENT",
    defaultSeverity: "ACTION_REQUIRED",
    titleKey: "events.appointmentReminder24h.title",
    bodyKey: "events.appointmentReminder24h.body",
    eligibleExternalChannels: [
      "EMAIL",
      "WHATSAPP",
      "WEB_PUSH",
      "GOOGLE_CALENDAR",
    ],
    allowedParamKeys: ["practitionerName", "dateLabel", "serviceType"],
  },
  APPOINTMENT_REMINDER_MANUAL: {
    category: "APPOINTMENT",
    defaultSeverity: "ACTION_REQUIRED",
    titleKey: "events.appointmentReminderManual.title",
    bodyKey: "events.appointmentReminderManual.body",
    eligibleExternalChannels: ["EMAIL", "WHATSAPP", "WEB_PUSH"],
    allowedParamKeys: ["practitionerName", "dateLabel", "serviceType"],
  },
  APPOINTMENT_COMPLETED_THANK_YOU: {
    category: "APPOINTMENT",
    defaultSeverity: "ACTION_REQUIRED",
    titleKey: "events.appointmentCompletedThankYou.title",
    bodyKey: "events.appointmentCompletedThankYou.body",
    eligibleExternalChannels: ["EMAIL", "WHATSAPP", "WEB_PUSH"],
    allowedParamKeys: ["practitionerName", "dateLabel"],
  },
  CONSENT_ISSUED: {
    category: "CONSENT",
    defaultSeverity: "ACTION_REQUIRED",
    titleKey: "events.consentIssued.title",
    bodyKey: "events.consentIssued.body",
    eligibleExternalChannels: ["EMAIL", "WHATSAPP", "WEB_PUSH"],
    bypassMute: true,
    allowedParamKeys: ["practitionerName"],
  },
  CONSENT_SIGNED: {
    category: "CONSENT",
    defaultSeverity: "INFO",
    titleKey: "events.consentSigned.title",
    bodyKey: "events.consentSigned.body",
    eligibleExternalChannels: ["EMAIL"],
    allowedParamKeys: ["signerName", "verificationMethod"],
  },
  CONSENT_DECLINED: {
    category: "CONSENT",
    defaultSeverity: "WARNING",
    titleKey: "events.consentDeclined.title",
    bodyKey: "events.consentDeclined.body",
    eligibleExternalChannels: ["EMAIL", "WEB_PUSH"],
    bypassMute: true,
    allowedParamKeys: ["signerName"],
  },
  CONSENT_REVOKED: {
    category: "CONSENT",
    defaultSeverity: "WARNING",
    titleKey: "events.consentRevoked.title",
    bodyKey: "events.consentRevoked.body",
    eligibleExternalChannels: ["EMAIL", "WEB_PUSH"],
    bypassMute: true,
    allowedParamKeys: ["signerName"],
  },
  QUOTE_PROPOSED: {
    category: "QUOTE",
    defaultSeverity: "ACTION_REQUIRED",
    titleKey: "events.quoteProposed.title",
    bodyKey: "events.quoteProposed.body",
    eligibleExternalChannels: ["EMAIL", "WHATSAPP", "WEB_PUSH"],
    bypassMute: true,
    allowedParamKeys: ["quoteNumber", "amountLabel"],
  },
  QUOTE_APPROVED: {
    category: "QUOTE",
    defaultSeverity: "INFO",
    titleKey: "events.quoteApproved.title",
    bodyKey: "events.quoteApproved.body",
    eligibleExternalChannels: ["EMAIL"],
    allowedParamKeys: ["quoteNumber", "actorName"],
  },
  QUOTE_DECLINED: {
    category: "QUOTE",
    defaultSeverity: "WARNING",
    titleKey: "events.quoteDeclined.title",
    bodyKey: "events.quoteDeclined.body",
    eligibleExternalChannels: ["EMAIL"],
    allowedParamKeys: ["quoteNumber", "actorName"],
  },
  QUOTE_ITEM_SETTLED: {
    category: "PAYMENT",
    defaultSeverity: "INFO",
    titleKey: "events.quoteItemSettled.title",
    bodyKey: "events.quoteItemSettled.body",
    eligibleExternalChannels: ["EMAIL"],
    allowedParamKeys: ["itemCode", "amountLabel"],
  },
  PAYMENT_SETTLED: {
    category: "PAYMENT",
    defaultSeverity: "INFO",
    titleKey: "events.paymentSettled.title",
    bodyKey: "events.paymentSettled.body",
    eligibleExternalChannels: ["EMAIL", "WEB_PUSH"],
    allowedParamKeys: ["amountLabel", "paymentMethod"],
  },
  INVOICE_GENERATED: {
    category: "PAYMENT",
    defaultSeverity: "INFO",
    titleKey: "events.invoiceGenerated.title",
    bodyKey: "events.invoiceGenerated.body",
    eligibleExternalChannels: ["EMAIL"],
    allowedParamKeys: ["invoiceNumber", "amountLabel"],
  },
  PRO_BONO_INVOICE_ISSUED: {
    category: "PAYMENT",
    defaultSeverity: "INFO",
    titleKey: "events.proBonoInvoiceIssued.title",
    bodyKey: "events.proBonoInvoiceIssued.body",
    eligibleExternalChannels: ["EMAIL"],
    allowedParamKeys: ["invoiceNumber"],
  },
  PAYMENT_RECONCILIATION_MISMATCH: {
    category: "ISSUE",
    defaultSeverity: "CRITICAL",
    titleKey: "events.paymentMismatch.title",
    bodyKey: "events.paymentMismatch.body",
    eligibleExternalChannels: ["EMAIL", "WEB_PUSH"],
    bypassMute: true,
    bypassQuietHours: true,
    allowedParamKeys: ["provider", "referenceCode"],
  },
  INVENTORY_LOW_STOCK: {
    category: "INVENTORY",
    defaultSeverity: "WARNING",
    titleKey: "events.inventoryLowStock.title",
    bodyKey: "events.inventoryLowStock.body",
    eligibleExternalChannels: ["EMAIL"],
    allowedParamKeys: ["sku", "remaining", "threshold"],
  },
  INVENTORY_INSUFFICIENT_WARNING: {
    category: "INVENTORY",
    defaultSeverity: "WARNING",
    titleKey: "events.inventoryInsufficient.title",
    bodyKey: "events.inventoryInsufficient.body",
    eligibleExternalChannels: ["EMAIL"],
    allowedParamKeys: ["itemsSummary"],
  },
  LICENSE_SUBMITTED: {
    category: "VALIDATION",
    defaultSeverity: "ACTION_REQUIRED",
    titleKey: "events.licenseSubmitted.title",
    bodyKey: "events.licenseSubmitted.body",
    eligibleExternalChannels: ["EMAIL"],
    allowedParamKeys: ["practitionerName", "credentialCode"],
  },
  LICENSE_VERIFIED: {
    category: "VALIDATION",
    defaultSeverity: "INFO",
    titleKey: "events.licenseVerified.title",
    bodyKey: "events.licenseVerified.body",
    eligibleExternalChannels: ["EMAIL"],
    allowedParamKeys: ["credentialCode"],
  },
  LICENSE_REJECTED: {
    category: "VALIDATION",
    defaultSeverity: "WARNING",
    titleKey: "events.licenseRejected.title",
    bodyKey: "events.licenseRejected.body",
    eligibleExternalChannels: ["EMAIL"],
    bypassMute: true,
    allowedParamKeys: ["credentialCode"],
  },
  PATIENT_PORTAL_LINKED: {
    category: "VALIDATION",
    defaultSeverity: "INFO",
    titleKey: "events.patientPortalLinked.title",
    bodyKey: "events.patientPortalLinked.body",
    eligibleExternalChannels: ["EMAIL"],
    allowedParamKeys: ["portalName"],
  },
  SECURITY_ALERT: {
    category: "ISSUE",
    defaultSeverity: "CRITICAL",
    titleKey: "events.securityAlert.title",
    bodyKey: "events.securityAlert.body",
    eligibleExternalChannels: ["EMAIL", "WEB_PUSH"],
    bypassMute: true,
    bypassQuietHours: true,
    allowedParamKeys: ["source", "summaryCode"],
  },
  QUESTIONNAIRE_SUBMITTED: {
    category: "MESSAGE",
    defaultSeverity: "INFO",
    titleKey: "events.questionnaireSubmitted.title",
    bodyKey: "events.questionnaireSubmitted.body",
    eligibleExternalChannels: ["EMAIL"],
    allowedParamKeys: ["purpose", "templateSlug", "referenceCode"],
  },
  QUESTIONNAIRE_ESCALATED: {
    category: "ISSUE",
    defaultSeverity: "CRITICAL",
    titleKey: "events.questionnaireEscalated.title",
    bodyKey: "events.questionnaireEscalated.body",
    eligibleExternalChannels: ["EMAIL", "WEB_PUSH"],
    bypassMute: true,
    bypassQuietHours: true,
    allowedParamKeys: ["purpose", "scoreLabel", "referenceCode"],
  },
  QUESTIONNAIRE_LOW_CSAT: {
    category: "VALIDATION",
    defaultSeverity: "WARNING",
    titleKey: "events.questionnaireLowCsat.title",
    bodyKey: "events.questionnaireLowCsat.body",
    eligibleExternalChannels: ["EMAIL", "WEB_PUSH"],
    bypassMute: true,
    allowedParamKeys: ["scoreLabel", "templateSlug", "referenceCode"],
  },
  QUESTIONNAIRE_RESOLVED: {
    category: "MESSAGE",
    defaultSeverity: "INFO",
    titleKey: "events.questionnaireResolved.title",
    bodyKey: "events.questionnaireResolved.body",
    eligibleExternalChannels: ["EMAIL", "WHATSAPP"],
    allowedParamKeys: ["purpose", "referenceCode"],
  },
  REWARD_UNLOCKED: {
    category: "QUOTE",
    defaultSeverity: "INFO",
    titleKey: "events.rewardUnlocked.title",
    bodyKey: "events.rewardUnlocked.body",
    eligibleExternalChannels: ["EMAIL", "WHATSAPP", "WEB_PUSH"],
    allowedParamKeys: ["tierLabel", "voucherCode", "discountLabel"],
  },
  CLINICAL_REPORT_SHARED: {
    category: "MESSAGE",
    defaultSeverity: "INFO",
    titleKey: "events.clinicalReportShared.title",
    bodyKey: "events.clinicalReportShared.body",
    eligibleExternalChannels: ["EMAIL", "WHATSAPP", "WEB_PUSH"],
    allowedParamKeys: ["reportCode", "practitionerName", "domainLabel"],
  },
}

/**
 * Strips any disallowed or PHI-bearing keys and validates all parameter values
 * against the event's explicit allowlist before storage or external queueing.
 *
 * @throws Error if a forbidden PHI key is explicitly passed.
 */
export function sanitizeNotificationParams(
  eventType: NotificationEventType,
  rawParams?: Record<string, unknown>
): SafeNotificationParams {
  if (!rawParams) return {}

  const definition = NOTIFICATION_EVENT_CATALOG[eventType]
  const allowed = new Set<string>(definition.allowedParamKeys)
  const sanitized: SafeNotificationParams = {}

  for (const [rawKey, rawValue] of Object.entries(rawParams)) {
    const normalizedKey = rawKey.trim().toLowerCase()
    if (FORBIDDEN_PHI_PARAM_KEYS.has(normalizedKey)) {
      throw new Error(
        `Zero-PHI Guard: Forbidden key "${rawKey}" cannot be included in notification params.`
      )
    }
    if (!allowed.has(rawKey)) {
      continue
    }
    const parsed = safeParamValueSchema.safeParse(rawValue)
    if (parsed.success) {
      sanitized[rawKey] =
        typeof parsed.data === "string" ? parsed.data.trim() : parsed.data
    }
  }

  return sanitized
}
