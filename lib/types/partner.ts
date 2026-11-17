/**
 * @file partner.ts
 * @description B2B Partner organizations and monthly batch invoicing definitions.
 */

import { PartnerEntityType, InvoiceStatus } from "./financial"

export interface PartnerOrganizationItem {
  id: string
  name: string
  entity_type: PartnerEntityType
  tax_id?: string | null
  contact_email?: string | null
  contact_phone?: string | null
  billing_address?: string | null
  is_active: boolean
  created_at: string
  active_patients_count?: number
  pending_invoice_amount?: number
}

export interface PartnerInvoiceItem {
  id: string
  partner_id: string
  invoice_number: string
  total_amount: number
  currency: string
  status: InvoiceStatus
  due_date: string
  issued_at: string
  paid_at?: string | null
}
