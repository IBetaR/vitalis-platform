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

export const APPOINTMENT_PAYMENT_METHODS: readonly PaymentMethodType[] = [
  "CASH",
  "BANK_TRANSFER",
  "BINANCE",
  "INSURANCE",
  "CORPORATE_AGREEMENT",
] as const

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
  status: string
  scheduledAt: string
  createdAt: string
  isAssignedToActor: boolean
  canManage: boolean
  dentalRecordId?: string | null
  dentalRecordCode?: string | null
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
