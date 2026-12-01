/**
 * @file dental.ts
 * @description Domain definitions, ISO 3950 (FDI) quadrant helpers, workspace
 * access policy, and session delta types for the Vitalis Platform Dental &
 * Orthodontics clinical suite.
 */

import type { CurrencyCode, PaymentMethodType } from "@/lib/types/financial"
import type {
  BillingAdjustmentEntry,
  InventoryItemType,
} from "@/lib/types/practice"

export type { CurrencyCode, PaymentMethodType }

/** Supported clinical specialties for the dental and orthodontic expedient. */
export type DentalSpecialty = "DENTISTRY" | "ORTHODONTICS"

/** Lifecycle status of a master dental or orthodontic expedient. */
export type DentalRecordStatus =
  "ACTIVE" | "ON_HOLD" | "COMPLETED" | "ABANDONED"

/** Lifecycle status of a dental treatment quote. */
export type DentalQuoteStatus =
  | "DRAFT"
  | "PROPOSED"
  | "APPROVED"
  | "PARTIALLY_SETTLED"
  | "COMPLETED"
  | "CANCELLED"

/** Lifecycle status of an individual line item within a dental treatment quote. */
export type DentalQuoteItemStatus =
  "PLANNED" | "AUTHORIZED" | "PERFORMED" | "INVOICED" | "CANCELLED"

/** Tooth surface codes including whole-tooth overlays. */
export type ToothSurface = "V" | "L" | "P" | "M" | "D" | "O" | "I" | "WHOLE"

/** Chairside surface display notation (`ISO_FDI` vs `ADA_UNIVERSAL`). */
export type SurfaceNotationStandard = "ISO_FDI" | "ADA_UNIVERSAL"

/** Five-zone anatomical surface orientation for a tooth diagram. */
export interface ToothSurfaceOrientation {
  top: ToothSurface
  bottom: ToothSurface
  left: ToothSurface
  right: ToothSurface
  center: ToothSurface
}

/** Angle anteroposterior molar/canine occlusion classification. */
export type AngleClass =
  | "CLASS_I"
  | "CLASS_II_DIV_1"
  | "CLASS_II_DIV_2"
  | "CLASS_III"

/** Ricketts VERT facial growth biotype. */
export type FacialBiotype = "Brachyfacial" | "Mesofacial" | "Dolichofacial"

/** Miller Tooth Mobility Index (0 = physiological to 3 = vertical depressibility). */
export type MillerMobilityGrade = 0 | 1 | 2 | 3

/** Glickman Furcation Involvement Index (0 = none to 4 = through-and-through visible). */
export type GlickmanFurcationGrade = 0 | 1 | 2 | 3 | 4

/** Per-tooth 6-site periodontal probing record (permanent dentition 11–48). */
export interface PeriodontalToothRecord {
  toothFdi: number
  pdBuccal: [number, number, number]
  pdLingual: [number, number, number]
  recessionMm: number
  bleedingOnProbing: boolean
  plaquePresent: boolean
  mobilityGrade: MillerMobilityGrade
  furcationGrade: GlickmanFurcationGrade
}

/** Computed 2017 AAP/EFP Periodontal Staging & Grading summary. */
export interface PeriodontalSummaryClassification {
  stageLabelEn: string
  stageLabelEs: string
  gradeLabel: string
  maxPdMm: number
  maxCalMm: number
  bopPercentage: number
  plaquePercentage: number
  sitesAtOrAbove4Mm: number
}

/** Persisted 6-point periodontogram chart with its per-tooth records. */
export interface PeriodontalChartRecord {
  id: string
  patient_id: string
  dental_record_id?: string | null
  practitioner_id: string
  recorded_at: string
  stage_label: string
  grade_label: string
  max_pd_mm: number
  max_cal_mm: number
  bop_percentage: number
  plaque_percentage: number
  sites_gte_4mm: number
  notes?: string | null
  records: PeriodontalToothRecord[]
}

/** Clinical progression status of an odontogram finding. */
export type DentalFindingStatus = "DIAGNOSED" | "IN_PROGRESS" | "COMPLETED"

/** Supported dentition classifications for FDI charting. */
export type DentitionType = "PERMANENT" | "DECIDUOUS" | "MIXED"

/** Supported country codes for regional dental procedure tariffs. */
export type TariffCountryCode = "AR" | "BR" | "CO" | "VE" | "US"

/** View and CRUD access flags for the Dental & Orthodontics workspace. */
export interface DentalWorkspaceAccess {
  /** Whether the active session profile can view the dental workspace. */
  canView: boolean
  /** Whether the active session profile can create, update, sign, or settle dental records. */
  canMutate: boolean
}

/** Minimal active profile shape required to evaluate dental workspace access. */
export interface DentalAccessProfile {
  id: string
  role?: string | null
  specialty?: string | null
  is_active?: boolean | null
}

/** Patient, record, and care-team assignment context for dental access checks. */
export interface DentalAccessContext {
  patientSpecialty?: string | null
  recordSpecialty?: string | null
  hasDentalRecord?: boolean
  isAssignedToPatient?: boolean
}

/** Catalog entry representing a standardized dental condition or finding. */
export interface DentalCondition {
  id: string
  code: string
  name_en: string
  name_es: string
  category: string
  color_hex: string
  applies_to_surface: boolean
  default_procedure_code?: string | null
  default_icd10_code?: string | null
  palette_key?: string | null
  is_active: boolean
}

/** Regional procedure tariff entry mapping CDT and local tariff codes. */
export interface DentalProcedureTariff {
  id: string
  internal_code: string
  cdt_code?: string | null
  local_tariff_code?: string | null
  country_code: TariffCountryCode
  name_en: string
  name_es: string
  category: string
  unit_price: number
  unit_cost: number
  currency: CurrencyCode
  is_active: boolean
}

/** 1:1 facial proportion and profile evaluation linked to a dental record. */
export interface DentalFacialAnalysis {
  id?: string
  dental_record_id: string
  facial_asymmetry?: string | null
  facial_height?: string | null
  facial_pattern?: string | null
  facial_profile?: string | null
  facial_width?: string | null
  maxillary_profile?: string | null
  mandibular_profile?: string | null
  lip_profile?: string | null
  lip_chin_groove?: string | null
  lips_at_rest?: string | null
  notes?: string | null
  updated_at?: string
}

/** 1:1 myofunctional evaluation linked to a dental record. */
export interface DentalFunctionalAnalysis {
  id?: string
  dental_record_id: string
  respiration?: string | null
  swallowing?: string | null
  commissural_activity?: string | null
  lingual_activity?: string | null
  upper_lip?: string | null
  lower_lip?: string | null
  masseter?: string | null
  mentonian?: string | null
  sucking_habit?: string | null
  notes?: string | null
  updated_at?: string
}

/** 1:1 Ricketts cephalometric measurements linked to a dental record. */
export interface DentalRickettsCephalogram {
  id?: string
  dental_record_id: string
  lj_facial_axis_norm: string
  lj_facial_axis_actual: number
  lj_facial_profile_norm: string
  lj_facial_profile_actual: number
  lj_mandibular_plane_norm: string
  lj_mandibular_plane_actual: number
  lj_inferior_face_height_norm: string
  lj_inferior_face_height_actual: number
  lj_mandibular_arc_norm: string
  lj_mandibular_arc_actual: number
  uj_facial_convexity_norm: string
  uj_facial_convexity_actual: number
  uj_maxillary_depth_norm: string
  uj_maxillary_depth_actual: number
  incisor_lower_a_apo_norm: string
  incisor_lower_a_apo_actual: number
  incisor_lower_inclination_norm: string
  incisor_lower_inclination_actual: number
  first_molar_upper_ptv_norm: string
  first_molar_upper_ptv_actual: number
  incisor_lower_a_plo_norm: string
  incisor_lower_a_plo_actual: number
  angle_interincisal_norm: string
  angle_interincisal_actual: number
  lower_lip_protection_norm: string
  lower_lip_protection_actual: number
  updated_at?: string
}

/** 1:1 McNamara skeletal measurements linked to a dental record. */
export interface DentalMcNamaraAnalysis {
  id?: string
  dental_record_id: string
  vertical_a_norm: string
  vertical_a_actual: number
  vertical_po_norm: string
  vertical_po_actual: number
  compose_rules?: string | null
  maxillary_length: number
  mandibular_length: number
  height: number
  skeletal_analysis?: string | null
  updated_at?: string
}

/** 1:1 facial biotype and discrepancy summary linked to a dental record. */
export interface DentalFacialType {
  id?: string
  dental_record_id: string
  facial_biotype?: string | null
  vert_indicator: number
  dental_discrepancy: number
  dental_discrepancy_notes?: string | null
  nance_free_space: number
  nance_free_space_notes?: string | null
  cephalometric_discrepancy: number
  cephalometric_discrepancy_notes?: string | null
  total_discrepancy?: number
  molar_class_right?: AngleClass | null
  molar_class_left?: AngleClass | null
  canine_class_right?: AngleClass | null
  canine_class_left?: AngleClass | null
  overjet_mm?: number | null
  overbite_mm?: number | null
  midline_deviation?: string | null
  crossbite_present?: boolean | null
  updated_at?: string
}

/** 1:1 Visual Treatment Objective (VTO) and APO space planning record. */
export interface DentalVtoPlanning {
  id?: string
  dental_record_id: string
  apo_items: Record<string, string>
  apo_total: number
  apo_net: number
  apo_hemiarch: number
  vto_facial_axis?: string | null
  vto_facial_convexity?: string | null
  vto_incisor_lower_a_apo?: string | null
  vto_lower_lip_e_plane?: string | null
  updated_at?: string
}

/** Lifecycle status of a two-party dental informed consent. */
export type DentalConsentStatus =
  | "DRAFT"
  | "PENDING_PATIENT_SIGNATURE"
  | "SIGNED"
  | "DECLINED"
  | "REVOKED"
  | "EXPIRED"

/** Channel used to verify the patient or legal guardian when signing consent. */
export type DentalConsentVerificationMethod =
  | "PORTAL_SESSION"
  | "CHAIRSIDE_KIOSK"
  | "MAGIC_LINK_OTP"
  | "LEGAL_GUARDIAN"

/** Legal capacity of the signing party on an informed consent. */
export type DentalConsentSignerRole = "PATIENT" | "LEGAL_GUARDIAN"

/** Signature authority engine (pluggable for future external QES providers). */
export type DentalSignatureProvider =
  | "NATIVE_VITALIS"
  | "DOCUMENSO"
  | "DOCUSIGN"
  | "ZAPSIGN"

/** Two-party digital informed consent record with canonical SHA-256 sealing. */
export interface DentalInformedConsent {
  id?: string
  dental_record_id: string
  patient_id: string
  practitioner_id: string
  treatment_place: string
  patient_name: string
  identification_number: string
  medical_staff_name: string
  medical_staff_license_code: string
  consent_main_content: string
  recommendations?: string | null
  indications?: string | null
  observations?: string | null
  still_on_treatment: boolean
  treatment_abandonment?: string | null
  consent_final_content: string
  give_consent: boolean
  status?: DentalConsentStatus
  signature_provider?: DentalSignatureProvider
  verification_method?: DentalConsentVerificationMethod | null
  signer_role?: DentalConsentSignerRole
  guardian_name?: string | null
  guardian_identification_number?: string | null
  guardian_relationship?: string | null
  practitioner_signed_at?: string | null
  practitioner_signature_hash?: string | null
  patient_signer_user_id?: string | null
  patient_typed_name?: string | null
  patient_ip_address?: string | null
  patient_user_agent?: string | null
  patient_decision_note?: string | null
  revoked_at?: string | null
  revocation_reason?: string | null
  expires_at?: string | null
  signed_at?: string | null
  signature_hash?: string | null
  created_at?: string
  updated_at?: string
}

/** Master dental and orthodontic expedient with optional normalized sub-analyses. */
export interface DentalRecord {
  id: string
  record_code: string
  record_identifier: string
  patient_id: string
  practitioner_id: string
  specialty: DentalSpecialty
  background_summary?: string | null
  treatment_start_date?: string | null
  treatment_plan?: string | null
  techniques: string[]
  equipments: string[]
  estimated_treatment_time?: string | null
  prognosis?: string | null
  status: DentalRecordStatus
  metadata: Record<string, unknown>
  created_at: string
  updated_at: string
  facial?: DentalFacialAnalysis | null
  functional?: DentalFunctionalAnalysis | null
  ricketts?: DentalRickettsCephalogram | null
  mcnamara?: DentalMcNamaraAnalysis | null
  facialType?: DentalFacialType | null
  vtoPlanning?: DentalVtoPlanning | null
  consents?: DentalInformedConsent[]
}

/** Individual tooth/surface finding input for an odontogram session. */
export interface OdontogramEntryInput {
  id?: string
  tooth_fdi: number
  surface: ToothSurface
  condition_id: string
  status: DentalFindingStatus
  notes?: string | null
}

/** Individual billable line item attached to a dental session (procedure, odontogram work, inventory material, or software fee). */
export interface DentalSessionBillingItem {
  id?: string
  source:
    | "APPOINTMENT_BASE"
    | "QUOTE_ITEM"
    | "TARIFF"
    | "INVENTORY"
    | "SOFTWARE_FEE"
    | "MATERIAL"
    | "CUSTOM"
  quote_item_id?: string | null
  tariff_id?: string | null
  inventory_item_id?: string | null
  item_type?: InventoryItemType | null
  code: string
  description: string
  tooth_fdi?: number | null
  surface?: ToothSurface | null
  quantity: number
  unit_price: number
  unit_cost?: number
  line_total: number
  coverage_pct?: number
}

/** Itemized session billing snapshot persisted on `odontogram_sessions.billing_summary`. */
export interface DentalSessionBillingSummary {
  practice_id?: string | null
  practice_name?: string | null
  appointment_base_price: number
  items_subtotal: number
  materials_cost_total?: number
  software_fee_total?: number
  gross_total: number
  discount_total?: number
  donation_waiver_total?: number
  net_billable_total?: number
  is_non_monetary?: boolean
  adjustments?: BillingAdjustmentEntry[]
  partner_id?: string | null
  partner_name?: string | null
  is_corporate_billing: boolean
  partner_coverage_pct: number
  partner_coverage_amount: number
  patient_copay_amount: number
  currency: CurrencyCode
  is_paid: boolean
  payment_method?: PaymentMethodType | null
  quote_id?: string | null
  quote_number?: string | null
  transaction_id?: string | null
  line_items: DentalSessionBillingItem[]
  updated_at?: string
}

/** Minimal B2B partner / insurance option for dental billing and quotes. */
export interface DentalBillingPartnerOption {
  id: string
  name: string
  entity_type: string
  tax_id?: string | null
}

/** Immutable odontogram session snapshot linked to a clinical record and optional practice/appointment/quote. */
export interface OdontogramSessionRecord {
  id: string
  dental_record_id: string
  clinical_record_id?: string | null
  practice_id?: string | null
  appointment_id?: string | null
  quote_id?: string | null
  partner_id?: string | null
  billing_summary?: DentalSessionBillingSummary | null
  patient_id: string
  practitioner_id: string
  session_number: number
  dentition_type: DentitionType
  session_notes?: string | null
  recorded_at: string
  entries: OdontogramEntryInput[]
}

/** Diff entry describing how a tooth/surface finding changed between two sessions. */
export interface OdontogramSessionDelta {
  key: string
  tooth_fdi: number
  surface: ToothSurface
  condition_id: string
  change_type: "ADDED" | "REMOVED" | "STATUS_CHANGED"
  previous_status?: DentalFindingStatus
  current_status?: DentalFindingStatus
}

/** Line item input / persisted row for a dental treatment quote. */
export interface DentalQuoteLineInput {
  id?: string
  quote_id?: string
  tariff_id?: string | null
  odontogram_entry_id?: string | null
  procedure_code: string
  description: string
  tooth_fdi?: number | null
  surface?: ToothSurface | null
  quantity: number
  unit_price: number
  unit_cost: number
  coverage_pct: number
  line_total?: number
  line_partner_share?: number
  line_patient_share?: number
  status?: DentalQuoteItemStatus
  settled_transaction_id?: string | null
}

/** Treatment quote with partner coverage, discounts/vouchers/donations, and patient copay totals. */
export interface DentalTreatmentQuote {
  id: string
  quote_number: string
  practice_id?: string | null
  dental_record_id: string
  patient_id: string
  practitioner_id: string
  partner_id?: string | null
  is_corporate_billing: boolean
  currency: CurrencyCode
  status: DentalQuoteStatus
  gross_amount: number
  discount_total?: number
  donation_waiver_total?: number
  net_amount?: number
  adjustments?: BillingAdjustmentEntry[]
  partner_coverage_amount: number
  patient_copay_amount: number
  estimated_cost_amount: number
  valid_until?: string | null
  created_at: string
  items: DentalQuoteLineInput[]
}

/** ISO 3950 (FDI) tooth numbering grouped by quadrant and dentition. */
export const FDI_QUADRANTS = {
  PERMANENT: {
    upperRight: [18, 17, 16, 15, 14, 13, 12, 11],
    upperLeft: [21, 22, 23, 24, 25, 26, 27, 28],
    lowerRight: [48, 47, 46, 45, 44, 43, 42, 41],
    lowerLeft: [31, 32, 33, 34, 35, 36, 37, 38],
  },
  DECIDUOUS: {
    upperRight: [55, 54, 53, 52, 51],
    upperLeft: [61, 62, 63, 64, 65],
    lowerRight: [85, 84, 83, 82, 81],
    lowerLeft: [71, 72, 73, 74, 75],
  },
} as const

const DENTAL_SPECIALTY_OR_ROLE_TOKENS = new Set([
  "ODONTOLOGY",
  "DENTISTRY",
  "ORTHODONTICS",
  "DENTIST",
  "ORTHODONTIST",
  "ODONTOLOGIST",
])

/**
 * Resolves view and CRUD access to the Dental & Orthodontics workspace using an
 * already-validated active session profile (`ServerUser` or `AuthUser`).
 *
 * @param profile - Active user profile (`is_active` must not be `false`).
 * @param context - Optional patient, record, or care-team assignment context.
 * @returns `{ canView, canMutate }` permissions for the dental workspace.
 */
export function getDentalWorkspaceAccess(
  profile: DentalAccessProfile | null | undefined,
  context: DentalAccessContext = {}
): DentalWorkspaceAccess {
  if (!profile?.id || profile.is_active === false) {
    return { canView: false, canMutate: false }
  }

  const role = (profile.role ?? "").trim().toUpperCase()
  const specialty = (profile.specialty ?? "").trim().toUpperCase()
  const patientSpec = (context.patientSpecialty ?? "").trim().toUpperCase()
  const recordSpec = (context.recordSpecialty ?? "").trim().toUpperCase()

  const isAdmin = role === "SYSTEM_ADMIN" || role === "CLINICAL_DIRECTOR"
  const isAuditor = role === "AUDITOR"
  const isDentalSpecialist =
    DENTAL_SPECIALTY_OR_ROLE_TOKENS.has(role) ||
    DENTAL_SPECIALTY_OR_ROLE_TOKENS.has(specialty)
  const isDentalContext =
    DENTAL_SPECIALTY_OR_ROLE_TOKENS.has(patientSpec) ||
    DENTAL_SPECIALTY_OR_ROLE_TOKENS.has(recordSpec) ||
    Boolean(context.hasDentalRecord)

  if (isAdmin || isDentalSpecialist) {
    return { canView: true, canMutate: true }
  }

  if (isAuditor && isDentalContext) {
    return { canView: true, canMutate: false }
  }

  if (context.isAssignedToPatient && isDentalContext) {
    return { canView: true, canMutate: true }
  }

  return { canView: false, canMutate: false }
}

/**
 * Resolves anatomical tooth surface labels (V, L, P, M, D, O, I) for the five
 * visual SVG zones of a given ISO 3950 (FDI) tooth code.
 *
 * @param fdi - ISO 3950 tooth number (11–48 permanent, 51–85 deciduous).
 * @returns Surface codes mapped to top, bottom, left, right, and center zones.
 */
export function getToothSurfaceOrientation(fdi: number): ToothSurfaceOrientation {
  if (fdi < 11 || fdi === 99) {
    return { top: "V", bottom: "L", left: "D", right: "M", center: "O" }
  }
  const quadrant = Math.floor(fdi / 10)
  const unit = fdi % 10
  const isAnterior = unit >= 1 && unit <= 3
  const center: ToothSurface = isAnterior ? "I" : "O"
  const isUpper =
    quadrant === 1 || quadrant === 2 || quadrant === 5 || quadrant === 6
  const top: ToothSurface = isUpper ? "V" : "L"
  const bottom: ToothSurface = isUpper ? "P" : "V"
  const isPatientRight =
    quadrant === 1 || quadrant === 4 || quadrant === 5 || quadrant === 8
  const left: ToothSurface = isPatientRight ? "D" : "M"
  const right: ToothSurface = isPatientRight ? "M" : "D"

  return { top, bottom, left, right, center }
}

/**
 * Computes deterministic additions, removals, and status transitions between a
 * baseline odontogram session and a comparison odontogram session.
 *
 * @param baseline - Earlier/reference odontogram entries.
 * @param comparison - Later/target odontogram entries.
 * @returns Sorted list of clinical deltas across teeth and surfaces.
 */
export function diffOdontogramSessions(
  baseline: OdontogramEntryInput[],
  comparison: OdontogramEntryInput[]
): OdontogramSessionDelta[] {
  const keyOf = (e: OdontogramEntryInput) =>
    `${e.tooth_fdi}:${e.surface}:${e.condition_id}`

  const baseMap = new Map<string, OdontogramEntryInput>()
  for (const item of baseline) {
    baseMap.set(keyOf(item), item)
  }

  const compMap = new Map<string, OdontogramEntryInput>()
  for (const item of comparison) {
    compMap.set(keyOf(item), item)
  }

  const allKeys = new Set<string>([...baseMap.keys(), ...compMap.keys()])
  const deltas: OdontogramSessionDelta[] = []

  for (const key of allKeys) {
    const prev = baseMap.get(key)
    const curr = compMap.get(key)

    if (!prev && curr) {
      deltas.push({
        key,
        tooth_fdi: curr.tooth_fdi,
        surface: curr.surface,
        condition_id: curr.condition_id,
        change_type: "ADDED",
        current_status: curr.status,
      })
    } else if (prev && !curr) {
      deltas.push({
        key,
        tooth_fdi: prev.tooth_fdi,
        surface: prev.surface,
        condition_id: prev.condition_id,
        change_type: "REMOVED",
        previous_status: prev.status,
      })
    } else if (prev && curr && prev.status !== curr.status) {
      deltas.push({
        key,
        tooth_fdi: curr.tooth_fdi,
        surface: curr.surface,
        condition_id: curr.condition_id,
        change_type: "STATUS_CHANGED",
        previous_status: prev.status,
        current_status: curr.status,
      })
    }
  }

  return deltas.sort((a, b) => a.tooth_fdi - b.tooth_fdi)
}
