/**
 * @file types.ts
 * @description Core domain types for Vitalis Platform's internal-first,
 * adapter-extensible Notifications & External Integrations system.
 */

export type NotificationCategory =
  | "APPOINTMENT"
  | "CONSENT"
  | "QUOTE"
  | "PAYMENT"
  | "INVENTORY"
  | "VALIDATION"
  | "ISSUE"
  | "MESSAGE"

export type NotificationSeverity =
  | "INFO"
  | "ACTION_REQUIRED"
  | "WARNING"
  | "CRITICAL"

export type NotificationChannel =
  | "IN_APP"
  | "WEB_PUSH"
  | "EMAIL"
  | "WHATSAPP"
  | "GOOGLE_CALENDAR"

export type ExternalDeliveryChannel = Exclude<NotificationChannel, "IN_APP">

export type NotificationEventType =
  | "APPOINTMENT_CREATED"
  | "APPOINTMENT_CONFIRMED"
  | "APPOINTMENT_CANCELLED"
  | "APPOINTMENT_RESCHEDULED"
  | "APPOINTMENT_REMINDER_24H"
  | "APPOINTMENT_REMINDER_MANUAL"
  | "APPOINTMENT_COMPLETED_THANK_YOU"
  | "CONSENT_ISSUED"
  | "CONSENT_SIGNED"
  | "CONSENT_DECLINED"
  | "CONSENT_REVOKED"
  | "QUOTE_PROPOSED"
  | "QUOTE_APPROVED"
  | "QUOTE_DECLINED"
  | "QUOTE_ITEM_SETTLED"
  | "PAYMENT_SETTLED"
  | "INVOICE_GENERATED"
  | "PRO_BONO_INVOICE_ISSUED"
  | "PAYMENT_RECONCILIATION_MISMATCH"
  | "INVENTORY_LOW_STOCK"
  | "INVENTORY_INSUFFICIENT_WARNING"
  | "LICENSE_SUBMITTED"
  | "LICENSE_VERIFIED"
  | "LICENSE_REJECTED"
  | "PATIENT_PORTAL_LINKED"
  | "SECURITY_ALERT"
  | "QUESTIONNAIRE_SUBMITTED"
  | "QUESTIONNAIRE_ESCALATED"
  | "QUESTIONNAIRE_LOW_CSAT"
  | "QUESTIONNAIRE_RESOLVED"
  | "REWARD_UNLOCKED"
  | "CLINICAL_REPORT_SHARED"

export type SafeNotificationParams = Record<string, string | number | boolean>

export interface QuietHoursConfig {
  enabled: boolean
  /** 24h HH:MM format, e.g. "22:00" */
  start: string
  /** 24h HH:MM format, e.g. "07:00" */
  end: string
  /** IANA timezone string, e.g. "America/Argentina/Buenos_Aires" */
  timezone?: string
}

export interface NotificationItem {
  id: string
  event_id: string
  recipient_user_id: string
  actor_user_id: string | null
  event_type: string
  category: NotificationCategory
  severity: NotificationSeverity
  title_key: string
  body_key: string
  params: SafeNotificationParams
  action_url: string | null
  reference_table: string | null
  reference_id: string | null
  dedupe_key: string | null
  group_key: string | null
  read_at: string | null
  archived_at: string | null
  created_at: string
}

export interface NotificationPreferences {
  user_id: string
  preferred_locale: "en" | "es"
  in_app_enabled: boolean
  web_push_enabled: boolean
  email_enabled: boolean
  email_digest_frequency: "IMMEDIATE" | "DAILY" | "OFF"
  whatsapp_enabled: boolean
  whatsapp_phone_e164: string | null
  whatsapp_opt_in_at: string | null
  quiet_hours: QuietHoursConfig | null
  muted_categories: NotificationCategory[]
  updated_at?: string
}

export interface DeliveryPayload {
  deliveryId: string
  notificationId: string
  recipientUserId: string
  eventType: NotificationEventType
  category: NotificationCategory
  severity: NotificationSeverity
  titleKey: string
  bodyKey: string
  params: SafeNotificationParams
  actionUrl: string | null
  locale: "en" | "es"
  idempotencyKey: string
}

export interface ChannelSendResult {
  status: "SENT" | "RETRYABLE_FAILURE" | "PERMANENT_FAILURE" | "SKIPPED"
  providerMessageId?: string
  errorCode?: string
  errorMessage?: string
}

export interface NotificationChannelAdapter {
  readonly channel: ExternalDeliveryChannel
  readonly providerKey: string
  isEnabled(): boolean
  send(payload: DeliveryPayload): Promise<ChannelSendResult>
}
