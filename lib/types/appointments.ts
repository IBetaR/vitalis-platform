/**
 * @file appointments.ts
 * @description Shared client- and server-safe types and constants for appointments,
 * aligned with financial ledger, currency, payment method, and partner definitions.
 */

import type {
  CurrencyCode,
  PaymentStatus,
  PaymentMethodType,
  TransactionStatus,
  PartnerEntityType,
} from "@/lib/types/financial"

export const APPOINTMENT_CURRENCIES: readonly CurrencyCode[] = [
  "USD",
  "USDT",
  "VES",
  "ARS",
  "COP",
  "USDC",
] as const

export type AppointmentCurrency = CurrencyCode

export const APPOINTMENT_STATUSES = [
  "SCHEDULED",
  "CONFIRMED",
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
] as const

export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number]

export const APPOINTMENT_PAYMENT_METHODS: readonly PaymentMethodType[] = [
  "CASH",
  "BANK_TRANSFER",
  "BINANCE",
  "INSURANCE",
  "CORPORATE_AGREEMENT",
] as const

export type AppointmentConflictCode =
  | "PATIENT_APPOINTMENT_OVERLAP"
  | "PRACTITIONER_APPOINTMENT_OVERLAP"
  | "PATIENT_NOT_ASSIGNED"
  | "PATIENT_INVALID_STATUS_TRANSITION"
  | "UNKNOWN_ERROR"

export interface AppointmentMutationResult {
  ok: boolean
  appointmentId?: string
  errorCode?: AppointmentConflictCode
  message?: string
}

export interface AppointmentPaymentMeta {
  price: number
  currency: CurrencyCode
  isPaid: boolean
  paymentStatus: PaymentStatus
  paymentMethod?: PaymentMethodType | null
  transactionStatus?: TransactionStatus | null
  transactionId?: string | null
  externalReference?: string | null
  invoiceId?: string | null
  paidAt: string | null
  isCorporateBilling: boolean
  partnerId: string | null
  partnerName: string | null
  partnerEntityType?: PartnerEntityType | null
}

export interface AppointmentRecordItem extends AppointmentPaymentMeta {
  id: string
  patientId: string
  patientName: string
  patientDocument: string | null
  practitionerId: string
  practitionerName: string
  practitionerSpecialty: string | null
  serviceType: string
  status: AppointmentStatus | string
  scheduledAt: string
  createdAt: string
  isAssignedToActor: boolean
  canManage: boolean
  canConfirmOrCancel?: boolean
  dentalRecordId?: string | null
  dentalRecordCode?: string | null
  psychologyRecordId?: string | null
  focusTeeth?: number[]
  linkedOdontogramSessionCount?: number
}

export interface AppointmentPatientOption {
  id: string
  fullName: string
  documentNumber: string | null
  partnerId: string | null
  partnerName?: string | null
  specialty: string | null
}

export interface AppointmentPractitionerOption {
  id: string
  fullName: string
  role: string
  specialty: string | null
}

export interface AppointmentsWorkspaceData {
  appointments: AppointmentRecordItem[]
  patientOptions: AppointmentPatientOption[]
  practitionerOptions: AppointmentPractitionerOption[]
  canCreate: boolean
  canSelectAnyPractitioner: boolean
  actorId: string
  actorRole: string
}