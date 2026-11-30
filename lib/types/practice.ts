/**
 * @file practice.ts
 * @description Domain types for Clinical Practices/Clinics, practitioner linkage,
 * inventory/consumables/software pricing & stock movements, and billing discounts,
 * courtesy vouchers, donations (pro-bono), and referral/family/friends adjustments.
 */

import type { CurrencyCode } from "@/lib/types/financial"

export type PracticeRole =
  "OWNER" | "DIRECTOR" | "ASSOCIATE" | "SPECIALIST" | "ASSISTANT"

export type InventoryCategory =
  | "ORTHODONTICS"
  | "RESTORATIVE"
  | "ENDODONTICS"
  | "SURGERY_IMPLANTOLOGY"
  | "PROSTHODONTICS"
  | "PREVENTIVE_HYGIENE"
  | "PPE_STERILIZATION"
  | "DIAGNOSTICS_IMAGING"
  | "SOFTWARE_DIGITAL"
  | "GENERAL_CLINICAL"

export type InventoryItemType =
  | "CONSUMABLE"
  | "MATERIAL"
  | "SOFTWARE_FEE"
  | "EQUIPMENT_USAGE"
  | "SESSION_OVERHEAD"

export type InventoryMovementType =
  | "PURCHASE_RECEIPT"
  | "SESSION_CONSUMPTION"
  | "SESSION_REVERSAL"
  | "ADJUSTMENT"
  | "WASTE_EXPIRED"
  | "RETURN"

export type BillingAdjustmentType =
  | "REFERRAL"
  | "FAMILY_GROUP"
  | "FRIENDS"
  | "COURTESY_VOUCHER"
  | "DONATION_PRO_BONO"
  | "PROMOTIONAL"
  | "PARTNER_BENEFIT"

export type DiscountMode = "PERCENTAGE" | "FIXED_AMOUNT" | "FULL_WAIVER"

export interface PracticeRecord {
  id: string
  code: string
  name: string
  legal_name?: string | null
  tax_id?: string | null
  specialty_focus: string
  country_code: string
  city?: string | null
  address?: string | null
  phone?: string | null
  email?: string | null
  default_currency: CurrencyCode
  default_session_overhead_cost: number
  is_active: boolean
  created_by?: string | null
  created_at: string
  updated_at: string
  practitioners?: PracticePractitionerLink[]
}

/**
 * Lightweight summary projection of a `PracticeRecord` used by selectors,
 * headers, and the reusable `PracticeFormDialog` create/edit modal.
 */
export type PracticeSummary = Pick<
  PracticeRecord,
  | "id"
  | "code"
  | "name"
  | "tax_id"
  | "specialty_focus"
  | "country_code"
  | "city"
  | "default_currency"
  | "default_session_overhead_cost"
  | "is_active"
> &
  Partial<
    Pick<
      PracticeRecord,
      "legal_name" | "address" | "phone" | "email" | "practitioners"
    >
  >

export interface PracticePractitionerLink {
  id: string
  practice_id: string
  practitioner_id: string
  practitioner_name?: string | null
  practitioner_role?: string | null
  practitioner_specialty?: string | null
  role_in_practice: PracticeRole
  is_primary: boolean
  default_chair_label?: string | null
  revenue_share_pct: number
  is_active: boolean
  joined_at: string
}

export interface PracticeInventoryItem {
  id: string
  practice_id: string | null
  sku: string
  name_en: string
  name_es: string
  category: InventoryCategory
  item_type: InventoryItemType
  specialty_scope: string
  unit_of_measure: string
  supplier_name?: string | null
  supplier_sku?: string | null
  currency: CurrencyCode
  unit_cost: number
  markup_pct: number
  suggested_unit_price: number
  stock_quantity: number
  min_stock_threshold: number
  reorder_quantity: number
  track_inventory: boolean
  low_stock_price_multiplier: number
  monthly_license_cost?: number | null
  estimated_monthly_uses?: number | null
  notes?: string | null
  is_active: boolean
  last_cost_updated_at?: string
  created_at?: string
  updated_at?: string
}

export interface InventoryMovementRecord {
  id: string
  practice_id: string
  inventory_item_id: string
  item_sku?: string | null
  item_name?: string | null
  movement_type: InventoryMovementType
  quantity_delta: number
  unit_cost_snapshot: number
  reference_type?: string | null
  reference_id?: string | null
  notes?: string | null
  performed_by?: string | null
  created_at: string
}

export interface BillingDiscountCode {
  id: string
  practice_id: string | null
  code: string
  name: string
  description?: string | null
  adjustment_type: BillingAdjustmentType
  discount_mode: DiscountMode
  discount_value: number
  currency: CurrencyCode
  max_redemptions?: number | null
  redemption_count: number
  valid_from?: string | null
  valid_until?: string | null
  referred_by_patient_id?: string | null
  family_group_label?: string | null
  is_active: boolean
  created_by?: string | null
  created_at?: string
}

/** Applied discount, voucher, referral, family/friends, or pro-bono donation entry persisted on quotes, sessions, transactions, and invoices. */
export interface BillingAdjustmentEntry {
  id?: string
  discount_code_id?: string | null
  code?: string | null
  voucher_reference?: string | null
  label: string
  adjustment_type: BillingAdjustmentType
  discount_mode: DiscountMode
  discount_value: number
  amount_deducted: number
  reason?: string | null
  is_non_monetary_donation?: boolean
}
