/**
 * @file appointments.ts
 * @description Zod validation schemas and input types for appointment mutations.
 */

import { z } from "zod"
import { APPOINTMENT_CURRENCIES } from "@/lib/types/appointments"

export const APPOINTMENT_STATUSES = [
  "SCHEDULED",
  "CONFIRMED",
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
] as const

export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number]

export const createAppointmentSchema = z.object({
  patientId: z.uuid(),
  practitionerId: z.uuid().optional(),
  serviceType: z.string().trim().min(1).max(60).default("APPOINTMENT"),
  status: z.enum(APPOINTMENT_STATUSES).default("SCHEDULED"),
  scheduledAt: z.string().min(1),
  price: z.coerce.number().min(0).max(1_000_000).default(0),
  currency: z.enum(APPOINTMENT_CURRENCIES).default("USD"),
  isPaid: z.boolean().default(false),
  partnerId: z.uuid().nullable().optional(),
  practiceId: z.uuid().nullable().optional(),
})

export const updateAppointmentSchema = z.object({
  id: z.uuid(),
  status: z.enum(APPOINTMENT_STATUSES).optional(),
  scheduledAt: z.string().min(1).optional(),
  price: z.coerce.number().min(0).max(1_000_000).optional(),
  currency: z.enum(APPOINTMENT_CURRENCIES).optional(),
  isPaid: z.boolean().optional(),
  serviceType: z.string().trim().min(1).max(60).optional(),
})

export type CreateAppointmentInput = z.infer<typeof createAppointmentSchema>
export type UpdateAppointmentInput = z.infer<typeof updateAppointmentSchema>
