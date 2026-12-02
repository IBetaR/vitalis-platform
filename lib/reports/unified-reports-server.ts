/**
 * @file unified-reports-server.ts
 * @description Server-only aggregation and AES-256-GCM detail hydration across
 * Medical (`clinical_records`), Dental/Orthodontics (`dental_reports`), and
 * Psychology (`psychology_reports`), enforcing strict RBAC, specialty isolation,
 * and Patient-own-finalized-report boundaries.
 */

import "server-only"

import {
  createClient as createSupabaseAdminClient,
  type SupabaseClient,
} from "@supabase/supabase-js"
import {
  AUDIT_ACTIONS,
  logAuditEvent,
  requireActiveActor,
} from "@/lib/auth/server-guard"
import {
  decryptClinicalData,
  decryptNullableClinicalData,
} from "@/lib/security/encryption"
import {
  resolveAccessibleReportDomains,
  type ReportDomain,
  type ReportDomainTab,
  type ReportsHubItem,
  type ReportViewerKind,
  type UnifiedReportDetail,
  type UnifiedReportSection,
} from "@/lib/reports/unified-reports-shared"

const DEDICATED_NON_MEDICAL_SPECIALTIES = new Set([
  "DENTISTRY",
  "ODONTOLOGY",
  "ORTHODONTICS",
  "PERIODONTICS",
  "ENDODONTICS",
  "ORAL_SURGERY",
  "PSYCHOLOGY",
  "PSYCHIATRY",
  "NEURODEVELOPMENT",
])

const PATIENT_VISIBLE_REPORT_STATUSES = new Set([
  "FINALIZED",
  "SIGNED",
  "AMENDED",
  "COMPLETED",
])

function createAdminReadClient(): SupabaseClient<any> | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  return createSupabaseAdminClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

function safeDecryptText(value?: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null
  try {
    const out = decryptNullableClinicalData(value)
    return out && out.trim() ? out.trim() : null
  } catch {
    return value.trim() || null
  }
}

function safeDecryptList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((item) => {
      if (typeof item !== "string" || !item.trim()) return ""
      try {
        return decryptClinicalData(item).trim()
      } catch {
        return item.trim()
      }
    })
    .filter(Boolean)
}

function safeDecryptMap(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {}
  const result: Record<string, string> = {}
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof val === "string" && val.trim()) {
      const dec = safeDecryptText(val)
      if (dec) result[key] = dec
    }
  }
  return result
}

function parseJsonObject(raw: unknown): Record<string, unknown> {
  if (!raw) return {}
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw)
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {}
    } catch {
      return {}
    }
  }
  if (typeof raw === "object" && !Array.isArray(raw)) {
    return raw as Record<string, unknown>
  }
  return {}
}

function computeSimpleAgeLabel(
  dateOfBirth?: string | null,
  referenceDate?: string | null
): string | null {
  if (!dateOfBirth) return null
  const dob = new Date(dateOfBirth)
  if (Number.isNaN(dob.getTime())) return null
  const ref = referenceDate ? new Date(referenceDate) : new Date()
  if (Number.isNaN(ref.getTime())) return null
  let years = ref.getUTCFullYear() - dob.getUTCFullYear()
  const monthDiff = ref.getUTCMonth() - dob.getUTCMonth()
  if (
    monthDiff < 0 ||
    (monthDiff === 0 && ref.getUTCDate() < dob.getUTCDate())
  ) {
    years -= 1
  }
  return years >= 0 ? `${years}` : null
}

export interface UnifiedReportsHubData {
  items: ReportsHubItem[]
  viewerKind: ReportViewerKind
  accessibleDomains: ReportDomain[]
  defaultDomainTab: ReportDomainTab
}

/**
 * Loads all permitted reports across Medical (`clinical_records`), Dental (`dental_reports`),
 * and Psychology (`psychology_reports`) for `/dashboard/reports`.
 */
export async function loadUnifiedReportsHubData(): Promise<UnifiedReportsHubData> {
  const { supabase, actor } = await requireActiveActor()
  const accessProfile = resolveAccessibleReportDomains(actor)
  const readClient: SupabaseClient<any> =
    createAdminReadClient() ?? (supabase as unknown as SupabaseClient<any>)

  let ownPatientId: string | null = null
  const assignedPatientIds = new Set<string>()

  if (accessProfile.viewerKind === "PATIENT") {
    const { data: ownPatient } = await readClient
      .from("patients")
      .select("id")
      .eq("user_id", actor.id)
      .is("deleted_at", null)
      .maybeSingle()

    if (!ownPatient?.id) {
      return {
        items: [],
        viewerKind: "PATIENT",
        accessibleDomains: accessProfile.domains,
        defaultDomainTab: accessProfile.defaultDomainTab,
      }
    }
    ownPatientId = String(ownPatient.id)
  } else if (accessProfile.viewerKind === "SPECIALIST") {
    const { data: assignments } = await readClient
      .from("patient_assignments")
      .select("patient_id")
      .eq("practitioner_id", actor.id)

    for (const row of assignments ?? []) {
      if (row.patient_id) assignedPatientIds.add(String(row.patient_id))
    }
  }

  const canSpecialistAccessRow = (
    practitionerId?: string | null,
    patientId?: string | null
  ) => {
    if (practitionerId && practitionerId === actor.id) return true
    if (patientId && assignedPatientIds.has(patientId)) return true
    return false
  }

  const wantsMedical = accessProfile.domains.includes("MEDICAL")
  const wantsDental = accessProfile.domains.includes("DENTAL")
  const wantsPsychology = accessProfile.domains.includes("PSYCHOLOGY")

  const [medicalRes, dentalRes, psychRes] = await Promise.all([
    wantsMedical
      ? (() => {
          let q = readClient
            .from("clinical_records")
            .select(
              `
              id,
              patient_id,
              practitioner_id,
              specialty,
              service_type,
              session_number,
              price,
              currency,
              is_paid,
              status,
              date,
              created_at,
              metadata,
              custom_metadata,
              patients (
                id,
                full_name,
                document_type,
                document_number
              )
            `
            )
            .order("created_at", { ascending: false })
            .limit(150)

          if (accessProfile.viewerKind === "PATIENT" && ownPatientId) {
            q = q.eq("patient_id", ownPatientId)
          }
          return q
        })()
      : Promise.resolve({ data: [] as any[] }),

    wantsDental
      ? (() => {
          let q = readClient
            .from("dental_reports")
            .select(
              `
              id,
              report_code,
              dental_record_id,
              patient_id,
              practitioner_id,
              specialty,
              report_type,
              session_number,
              evaluation_date,
              report_date,
              status,
              signed_at,
              signature_hash,
              record_snapshot,
              patients (
                id,
                full_name,
                document_type,
                document_number
              ),
              dental_records (
                record_code
              )
            `
            )
            .is("deleted_at", null)
            .order("report_date", { ascending: false })
            .limit(150)

          if (accessProfile.viewerKind === "PATIENT" && ownPatientId) {
            q = q.eq("patient_id", ownPatientId)
          }
          return q
        })()
      : Promise.resolve({ data: [] as any[] }),

    wantsPsychology
      ? (() => {
          let q = readClient
            .from("psychology_reports")
            .select(
              `
              id,
              report_code,
              psychology_record_id,
              patient_id,
              practitioner_id,
              session_number,
              report_type,
              evaluation_date,
              report_date,
              status,
              signed_at,
              signature_hash,
              record_snapshot,
              patients (
                id,
                full_name,
                document_type,
                document_number
              ),
              psychology_records (
                specialty,
                record_code
              )
            `
            )
            .is("deleted_at", null)
            .order("report_date", { ascending: false })
            .limit(150)

          if (accessProfile.viewerKind === "PATIENT" && ownPatientId) {
            q = q.eq("patient_id", ownPatientId)
          }
          return q
        })()
      : Promise.resolve({ data: [] as any[] }),
  ])

  const rawMedicalRows = (medicalRes.data ?? []) as any[]
  const rawDentalRows = (dentalRes.data ?? []) as any[]
  const rawPsychRows = (psychRes.data ?? []) as any[]

  const practitionerIds = new Set<string>()
  for (const r of [...rawMedicalRows, ...rawDentalRows, ...rawPsychRows]) {
    if (typeof r.practitioner_id === "string" && r.practitioner_id) {
      practitionerIds.add(r.practitioner_id)
    }
  }

  const practitionerMap = new Map<
    string,
    { fullName: string; specialty: string | null }
  >()
  if (practitionerIds.size > 0) {
    const { data: profiles } = await readClient
      .from("profiles")
      .select("id, full_name, specialty")
      .in("id", Array.from(practitionerIds))

    for (const p of profiles ?? []) {
      practitionerMap.set(String(p.id), {
        fullName: String(p.full_name ?? "Especialista"),
        specialty: p.specialty ? String(p.specialty) : null,
      })
    }
  }

  const items: ReportsHubItem[] = []

  // 1. Medical / Clinical Reports (`clinical_records`)
  for (const r of rawMedicalRows) {
    const rawSpec = String(r.specialty ?? "GENERAL_MEDICINE")
      .trim()
      .toUpperCase()
    if (DEDICATED_NON_MEDICAL_SPECIALTIES.has(rawSpec)) {
      continue
    }

    const statusUpper = String(r.status ?? "COMPLETED")
      .trim()
      .toUpperCase()
    if (accessProfile.viewerKind === "PATIENT") {
      if (statusUpper === "DRAFT" || statusUpper === "CANCELLED") continue
    } else if (accessProfile.viewerKind === "SPECIALIST") {
      if (!canSpecialistAccessRow(r.practitioner_id, r.patient_id)) continue
    }

    const patient = Array.isArray(r.patients) ? r.patients[0] : r.patients
    const meta = {
      ...parseJsonObject(r.custom_metadata),
      ...parseJsonObject(r.metadata),
    }
    const reportCode =
      typeof meta.report_code === "string" && meta.report_code.trim()
        ? meta.report_code.trim()
        : `MED-${String(r.id).slice(0, 8).toUpperCase()}`

    const docLabel =
      patient?.document_type && patient?.document_number
        ? `${patient.document_type}: ${patient.document_number}`
        : null

    const pract = r.practitioner_id
      ? practitionerMap.get(String(r.practitioner_id))
      : undefined

    const evalDate = String(r.date ?? r.created_at ?? "").slice(0, 10)
    const numericPrice = Number(r.price)

    items.push({
      id: String(r.id),
      domain: "MEDICAL",
      href:
        accessProfile.viewerKind === "PATIENT"
          ? `/dashboard/reports?domain=MEDICAL&reportId=${r.id}`
          : `/dashboard/patients/${r.patient_id}`,
      reportCode,
      patientId: String(r.patient_id),
      patientName: String(patient?.full_name ?? "—"),
      patientDocument: docLabel,
      practitionerId: r.practitioner_id ? String(r.practitioner_id) : null,
      practitionerName: pract?.fullName ?? "—",
      practitionerSpecialty: pract?.specialty ?? rawSpec,
      specialty: rawSpec || "GENERAL_MEDICINE",
      recordCode:
        typeof meta.record_code === "string" ? meta.record_code : null,
      sessionNumber: Math.max(1, Number(r.session_number ?? 1)),
      reportType: String(r.service_type ?? "CLINICAL_CONSULTATION"),
      evaluationDate: evalDate,
      status: statusUpper,
      isPaid: Boolean(r.is_paid),
      price: Number.isFinite(numericPrice) ? numericPrice : null,
      currency: typeof r.currency === "string" ? r.currency : "USD",
      isSigned: statusUpper === "COMPLETED" || statusUpper === "FINALIZED",
    })
  }

  // 2. Dental / Orthodontics / Periodontogram Reports (`dental_reports`)
  for (const r of rawDentalRows) {
    const statusUpper = String(r.status ?? "DRAFT")
      .trim()
      .toUpperCase()

    if (accessProfile.viewerKind === "PATIENT") {
      if (!PATIENT_VISIBLE_REPORT_STATUSES.has(statusUpper)) continue
    } else if (accessProfile.viewerKind === "SPECIALIST") {
      if (!canSpecialistAccessRow(r.practitioner_id, r.patient_id)) continue
    }

    const patient = Array.isArray(r.patients) ? r.patients[0] : r.patients
    const dentalRec = Array.isArray(r.dental_records)
      ? r.dental_records[0]
      : r.dental_records
    const snapshot = parseJsonObject(r.record_snapshot)
    const billing = parseJsonObject(snapshot.billing)

    const docLabel =
      patient?.document_type && patient?.document_number
        ? `${patient.document_type}: ${patient.document_number}`
        : null

    const pract = r.practitioner_id
      ? practitionerMap.get(String(r.practitioner_id))
      : undefined

    items.push({
      id: String(r.id),
      domain: "DENTAL",
      href:
        accessProfile.viewerKind === "PATIENT"
          ? `/dashboard/reports?domain=DENTAL&reportId=${r.id}`
          : `/dashboard/patients/${r.patient_id}`,
      reportCode: String(r.report_code ?? ""),
      patientId: String(r.patient_id),
      patientName: String(patient?.full_name ?? "—"),
      patientDocument: docLabel,
      practitionerId: r.practitioner_id ? String(r.practitioner_id) : null,
      practitionerName: pract?.fullName ?? "—",
      practitionerSpecialty:
        pract?.specialty ?? String(r.specialty ?? "DENTISTRY"),
      specialty: String(r.specialty ?? "DENTISTRY"),
      recordCode: dentalRec?.record_code ? String(dentalRec.record_code) : null,
      sessionNumber: Math.max(1, Number(r.session_number ?? 1)),
      reportType: String(r.report_type ?? "SOAP_CLINICAL"),
      evaluationDate: String(r.evaluation_date ?? r.report_date ?? "").slice(
        0,
        10
      ),
      status: statusUpper,
      isPaid: Boolean(billing.is_paid),
      price: typeof billing.price === "number" ? billing.price : null,
      currency: typeof billing.currency === "string" ? billing.currency : null,
      isSigned: Boolean(r.signature_hash || r.signed_at),
    })
  }

  // 3. Psychology / Psychiatry / Neurodevelopment Reports (`psychology_reports`)
  for (const r of rawPsychRows) {
    const statusUpper = String(r.status ?? "DRAFT")
      .trim()
      .toUpperCase()

    if (accessProfile.viewerKind === "PATIENT") {
      if (!PATIENT_VISIBLE_REPORT_STATUSES.has(statusUpper)) continue
    } else if (accessProfile.viewerKind === "SPECIALIST") {
      if (!canSpecialistAccessRow(r.practitioner_id, r.patient_id)) continue
    }

    const patient = Array.isArray(r.patients) ? r.patients[0] : r.patients
    const psychRec = Array.isArray(r.psychology_records)
      ? r.psychology_records[0]
      : r.psychology_records
    const snapshot = parseJsonObject(r.record_snapshot)
    const billing = parseJsonObject(snapshot.billing)

    const docLabel =
      patient?.document_type && patient?.document_number
        ? `${patient.document_type}: ${patient.document_number}`
        : null

    const pract = r.practitioner_id
      ? practitionerMap.get(String(r.practitioner_id))
      : undefined

    items.push({
      id: String(r.id),
      domain: "PSYCHOLOGY",
      href:
        accessProfile.viewerKind === "PATIENT"
          ? `/dashboard/reports?domain=PSYCHOLOGY&reportId=${r.id}`
          : `/dashboard/patients/${r.patient_id}/psychology`,
      reportCode: String(r.report_code ?? ""),
      patientId: String(r.patient_id),
      patientName: String(patient?.full_name ?? "—"),
      patientDocument: docLabel,
      practitionerId: r.practitioner_id ? String(r.practitioner_id) : null,
      practitionerName: pract?.fullName ?? "—",
      practitionerSpecialty:
        pract?.specialty ?? String(psychRec?.specialty ?? "PSYCHOLOGY"),
      specialty: String(psychRec?.specialty ?? "PSYCHOLOGY"),
      recordCode: psychRec?.record_code ? String(psychRec.record_code) : null,
      sessionNumber: Math.max(1, Number(r.session_number ?? 1)),
      reportType: String(r.report_type ?? "SESSION_REPORT"),
      evaluationDate: String(r.evaluation_date ?? r.report_date ?? "").slice(
        0,
        10
      ),
      status: statusUpper,
      isPaid: Boolean(billing.is_paid),
      price: typeof billing.price === "number" ? billing.price : null,
      currency: typeof billing.currency === "string" ? billing.currency : null,
      isSigned: Boolean(r.signature_hash || r.signed_at),
    })
  }

  items.sort((a, b) => b.evaluationDate.localeCompare(a.evaluationDate))

  return {
    items,
    viewerKind: accessProfile.viewerKind,
    accessibleDomains: accessProfile.domains,
    defaultDomainTab: accessProfile.defaultDomainTab,
  }
}

async function resolvePractitionerSummary(
  readClient: SupabaseClient<any>,
  practitionerId?: string | null,
  signatureObj?: Record<string, unknown>
): Promise<{
  id: string | null
  fullName: string
  title: string | null
  licenseCode: string | null
  practiceLocation: string | null
}> {
  const sigName =
    typeof signatureObj?.full_name === "string"
      ? signatureObj.full_name
      : typeof signatureObj?.name === "string"
        ? signatureObj.name
        : null
  const sigTitle =
    typeof signatureObj?.title === "string"
      ? signatureObj.title
      : typeof signatureObj?.credential_label === "string"
        ? signatureObj.credential_label
        : null
  const sigLicense =
    typeof signatureObj?.credential_code === "string"
      ? signatureObj.credential_code
      : typeof signatureObj?.license_number === "string"
        ? signatureObj.license_number
        : typeof signatureObj?.fpv_number === "string"
          ? signatureObj.fpv_number
          : null
  const sigLocation =
    typeof signatureObj?.practice_location === "string"
      ? signatureObj.practice_location
      : typeof signatureObj?.location === "string"
        ? signatureObj.location
        : null

  if (!practitionerId) {
    return {
      id: null,
      fullName: sigName ?? "Especialista",
      title: sigTitle,
      licenseCode: sigLicense,
      practiceLocation: sigLocation,
    }
  }

  const [{ data: profile }, { data: licenses }] = await Promise.all([
    readClient
      .from("profiles")
      .select("id, full_name, specialty")
      .eq("id", practitionerId)
      .maybeSingle(),
    readClient
      .from("practitioner_licenses")
      .select("credential_code, issuing_body, status")
      .eq("practitioner_id", practitionerId)
      .order("created_at", { ascending: false }),
  ])

  const activeLicense =
    (licenses ?? []).find((l: any) => l.status === "VERIFIED") ??
    (licenses ?? [])[0] ??
    null

  return {
    id: practitionerId,
    fullName: sigName || String(profile?.full_name ?? "Especialista"),
    title:
      sigTitle ||
      (profile?.specialty ? String(profile.specialty) : null),
    licenseCode:
      sigLicense ||
      (activeLicense?.credential_code
        ? String(activeLicense.credential_code)
        : null),
    practiceLocation: sigLocation,
  }
}

/**
 * Loads, authorizes, audits, and decrypts a single clinical report across
 * `MEDICAL`, `DENTAL`, or `PSYCHOLOGY` domains.
 */
export async function loadUnifiedReportDetailForActor(
  domain: ReportDomain,
  reportId: string,
  options?: { skipViewAudit?: boolean }
): Promise<UnifiedReportDetail> {
  const { supabase, actor } = await requireActiveActor()
  const accessProfile = resolveAccessibleReportDomains(actor)

  if (!accessProfile.domains.includes(domain)) {
    await logAuditEvent(
      supabase,
      {
        actionType: AUDIT_ACTIONS.FORBIDDEN_ACCESS,
        targetTable:
          domain === "DENTAL"
            ? "dental_reports"
            : domain === "PSYCHOLOGY"
              ? "psychology_reports"
              : "clinical_records",
        targetRecordId: reportId,
        ipAddress: actor.ip_address,
        metadata: {
          deniedOperation: "view_report_detail",
          domain,
          actorRole: actor.role,
          actorSpecialty: actor.specialty,
        },
      },
      actor.ip_address
    )
    throw new Error("Forbidden: report domain outside specialist scope.")
  }

  const readClient: SupabaseClient<any> =
    createAdminReadClient() ?? (supabase as unknown as SupabaseClient<any>)

  let ownPatientId: string | null = null
  if (accessProfile.viewerKind === "PATIENT") {
    const { data: ownPatient } = await readClient
      .from("patients")
      .select("id")
      .eq("user_id", actor.id)
      .is("deleted_at", null)
      .maybeSingle()

    if (!ownPatient?.id) {
      throw new Error("Forbidden: no linked patient record found.")
    }
    ownPatientId = String(ownPatient.id)
  }

  const assertRowAccess = async (
    targetTable: string,
    rowPatientId: string,
    rowPractitionerId: string | null,
    rowStatus: string,
    isMedicalRecord = false
  ) => {
    const statusUpper = rowStatus.trim().toUpperCase()
    if (accessProfile.viewerKind === "PATIENT") {
      const allowedStatus = isMedicalRecord
        ? statusUpper !== "DRAFT" && statusUpper !== "CANCELLED"
        : PATIENT_VISIBLE_REPORT_STATUSES.has(statusUpper)
      if (rowPatientId !== ownPatientId || !allowedStatus) {
        await logAuditEvent(
          supabase,
          {
            actionType: AUDIT_ACTIONS.FORBIDDEN_ACCESS,
            targetTable,
            targetRecordId: reportId,
            ipAddress: actor.ip_address,
            metadata: { deniedOperation: "patient_report_isolation" },
          },
          actor.ip_address
        )
        throw new Error("Forbidden: you can only access your own finalized reports.")
      }
      return
    }

    if (accessProfile.viewerKind === "SPECIALIST") {
      if (rowPractitionerId === actor.id) return
      const { data: assignment } = await readClient
        .from("patient_assignments")
        .select("id")
        .eq("patient_id", rowPatientId)
        .eq("practitioner_id", actor.id)
        .maybeSingle()

      if (!assignment) {
        await logAuditEvent(
          supabase,
          {
            actionType: AUDIT_ACTIONS.FORBIDDEN_ACCESS,
            targetTable,
            targetRecordId: reportId,
            ipAddress: actor.ip_address,
            metadata: { deniedOperation: "specialist_unassigned_report" },
          },
          actor.ip_address
        )
        throw new Error(
          "Forbidden: report belongs to an unassigned patient."
        )
      }
    }
  }

  if (domain === "DENTAL") {
    const { data: row, error } = await readClient
      .from("dental_reports")
      .select(
        `
        *,
        patients (
          id,
          full_name,
          document_type,
          document_number,
          date_of_birth,
          email,
          phone
        ),
        dental_records (
          record_code
        )
      `
      )
      .eq("id", reportId)
      .is("deleted_at", null)
      .maybeSingle()

    if (error || !row) {
      throw new Error("Dental report not found.")
    }

    await assertRowAccess(
      "dental_reports",
      String(row.patient_id),
      row.practitioner_id ? String(row.practitioner_id) : null,
      String(row.status ?? "DRAFT")
    )

    if (!options?.skipViewAudit) {
      await logAuditEvent(
        supabase,
        {
          actionType: AUDIT_ACTIONS.VIEW_SENSITIVE_RECORD,
          targetTable: "dental_reports",
          targetRecordId: reportId,
          ipAddress: actor.ip_address,
          metadata: { domain: "DENTAL", reportCode: row.report_code },
        },
        actor.ip_address
      )
    }

    const patient = Array.isArray(row.patients) ? row.patients[0] : row.patients
    const dentalRec = Array.isArray(row.dental_records)
      ? row.dental_records[0]
      : row.dental_records
    const sigObj = parseJsonObject(row.professional_signature)
    const snapshot = parseJsonObject(row.record_snapshot)
    const billing = parseJsonObject(snapshot.billing)
    const practitioner = await resolvePractitionerSummary(
      readClient,
      row.practitioner_id ? String(row.practitioner_id) : null,
      sigObj
    )

    const sections: UnifiedReportSection[] = []

    const codeBadges: string[] = [
      ...(Array.isArray(row.fdi_teeth_involved)
        ? row.fdi_teeth_involved.map((t: unknown) => `FDI ${String(t)}`)
        : []),
      ...(Array.isArray(row.icd10_codes)
        ? row.icd10_codes.map((c: unknown) => `CIE-10: ${String(c)}`)
        : []),
      ...(Array.isArray(row.snodent_codes)
        ? row.snodent_codes.map((c: unknown) => `SNODENT: ${String(c)}`)
        : []),
    ]

    const chiefComplaint = safeDecryptText(row.chief_complaint_encrypted)
    const subjectiveNotes = safeDecryptText(row.subjective_notes_encrypted)
    if (chiefComplaint || subjectiveNotes || codeBadges.length > 0) {
      sections.push({
        id: "subjective",
        titleEs: "1. Motivo de Consulta y Anamnesis (Subjetivo)",
        titleEn: "1. Chief Complaint & Subjective Notes",
        badges: codeBadges,
        keyValues: [
          ...(chiefComplaint
            ? [
                {
                  labelEs: "Motivo de Consulta",
                  labelEn: "Chief Complaint",
                  value: chiefComplaint,
                },
              ]
            : []),
          ...(subjectiveNotes
            ? [
                {
                  labelEs: "Evolución Subjetiva",
                  labelEn: "Subjective Notes",
                  value: subjectiveNotes,
                },
              ]
            : []),
        ],
      })
    }

    const objectiveFindings = safeDecryptText(row.objective_findings_encrypted)
    const radiographicFindings = safeDecryptText(
      row.radiographic_findings_encrypted
    )
    const periodontalSummary = safeDecryptText(
      row.periodontal_summary_encrypted
    )
    if (objectiveFindings || radiographicFindings || periodontalSummary) {
      sections.push({
        id: "objective",
        titleEs:
          "2. Hallazgos Clínicos, Radiográficos y Periodontograma (Objetivo)",
        titleEn: "2. Objective, Radiographic & Periodontal Findings",
        keyValues: [
          ...(objectiveFindings
            ? [
                {
                  labelEs: "Examen Clínico Intra/Extraoral",
                  labelEn: "Clinical Examination",
                  value: objectiveFindings,
                },
              ]
            : []),
          ...(radiographicFindings
            ? [
                {
                  labelEs: "Hallazgos Radiográficos / Imagenología",
                  labelEn: "Radiographic Findings",
                  value: radiographicFindings,
                },
              ]
            : []),
          ...(periodontalSummary
            ? [
                {
                  labelEs: "Resumen Periodontal (AAP/EFP)",
                  labelEn: "Periodontal Summary (AAP/EFP)",
                  value: periodontalSummary,
                },
              ]
            : []),
        ],
      })
    }

    const diagnosis = safeDecryptText(row.assessment_diagnosis_encrypted)
    const justification = safeDecryptText(row.clinical_justification_encrypted)
    const prognosis = safeDecryptText(row.prognosis_encrypted)
    if (diagnosis || justification || prognosis) {
      sections.push({
        id: "diagnosis",
        titleEs: "3. Diagnóstico Odontológico / Ortodóncico y Pronóstico",
        titleEn: "3. Dental / Orthodontic Assessment & Prognosis",
        content: diagnosis,
        keyValues: [
          ...(justification
            ? [
                {
                  labelEs: "Justificación Clínica",
                  labelEn: "Clinical Justification",
                  value: justification,
                },
              ]
            : []),
          ...(prognosis
            ? [
                {
                  labelEs: "Pronóstico",
                  labelEn: "Prognosis",
                  value: prognosis,
                },
              ]
            : []),
        ],
      })
    }

    const procedures = safeDecryptList(row.procedures_performed_encrypted)
    const treatmentPlan = safeDecryptText(row.treatment_plan_encrypted)
    if (procedures.length > 0 || treatmentPlan) {
      sections.push({
        id: "procedures_plan",
        titleEs: "4. Procedimientos Realizados y Plan de Tratamiento",
        titleEn: "4. Procedures Performed & Treatment Plan",
        content: treatmentPlan,
        items: procedures,
      })
    }

    const prescriptions = safeDecryptList(row.prescriptions_encrypted)
    const recommendations = safeDecryptList(row.recommendations_encrypted)
    const referralReason = safeDecryptText(row.referral_reason_encrypted)
    if (
      prescriptions.length > 0 ||
      recommendations.length > 0 ||
      row.referral_target_specialty ||
      referralReason
    ) {
      sections.push({
        id: "indications",
        titleEs: "5. Prescripciones, Indicaciones e Interconsulta",
        titleEn: "5. Prescriptions, Recommendations & Referrals",
        items: [...prescriptions, ...recommendations],
        keyValues: row.referral_target_specialty
          ? [
              {
                labelEs: `Derivación (${String(row.referral_target_specialty)})`,
                labelEn: `Referral (${String(row.referral_target_specialty)})`,
                value: referralReason ?? "Evaluación interdisciplinaria",
              },
            ]
          : undefined,
      })
    }

    const evalDate = String(row.evaluation_date ?? row.report_date ?? "").slice(
      0,
      10
    )

    return {
      id: String(row.id),
      domain: "DENTAL",
      href:
        accessProfile.viewerKind === "PATIENT"
          ? `/dashboard/reports?domain=DENTAL&reportId=${row.id}`
          : `/dashboard/patients/${row.patient_id}`,
      reportCode: String(row.report_code ?? ""),
      recordCode: dentalRec?.record_code ? String(dentalRec.record_code) : null,
      specialty: String(row.specialty ?? "DENTISTRY"),
      reportType: String(row.report_type ?? "SOAP_CLINICAL"),
      sessionNumber: Math.max(1, Number(row.session_number ?? 1)),
      evaluationDate: evalDate,
      reportDate: String(row.report_date ?? evalDate).slice(0, 10),
      status: String(row.status ?? "DRAFT").toUpperCase(),
      countryCode: row.country_code ? String(row.country_code) : null,
      regulatoryBody: row.regulatory_body ? String(row.regulatory_body) : null,
      patient: {
        id: String(row.patient_id),
        fullName: String(patient?.full_name ?? "—"),
        documentLabel:
          patient?.document_type && patient?.document_number
            ? `${patient.document_type}: ${patient.document_number}`
            : null,
        ageLabel:
          (row.patient_age_at_eval ? String(row.patient_age_at_eval) : null) ??
          computeSimpleAgeLabel(patient?.date_of_birth, evalDate),
        email: patient?.email ? String(patient.email) : null,
        phone: patient?.phone ? String(patient.phone) : null,
      },
      practitioner,
      billing: {
        isPaid: Boolean(billing.is_paid),
        price: typeof billing.price === "number" ? billing.price : null,
        currency: typeof billing.currency === "string" ? billing.currency : null,
      },
      signature: {
        isSigned: Boolean(row.signature_hash || row.signed_at),
        signedAt: row.signed_at ? String(row.signed_at) : null,
        signatureHash: row.signature_hash ? String(row.signature_hash) : null,
      },
      sections,
    }
  }

  if (domain === "PSYCHOLOGY") {
    const { data: row, error } = await readClient
      .from("psychology_reports")
      .select(
        `
        *,
        patients (
          id,
          full_name,
          document_type,
          document_number,
          date_of_birth,
          email,
          phone
        ),
        psychology_records (
          specialty,
          record_code
        )
      `
      )
      .eq("id", reportId)
      .is("deleted_at", null)
      .maybeSingle()

    if (error || !row) {
      // Legacy fallback: check if recordId belongs to a pre-migration clinical_records row
      const { data: legacyRow } = await readClient
        .from("clinical_records")
        .select("id")
        .eq("id", reportId)
        .maybeSingle()

      if (legacyRow?.id) {
        return loadClinicalRecordDetailHelper({
          supabase,
          readClient,
          actorIp: actor.ip_address,
          viewerKind: accessProfile.viewerKind,
          reportId,
          effectiveDomain: "PSYCHOLOGY",
          assertRowAccess,
          skipViewAudit: options?.skipViewAudit,
        })
      }
      throw new Error("Psychology report not found.")
    }

    await assertRowAccess(
      "psychology_reports",
      String(row.patient_id),
      row.practitioner_id ? String(row.practitioner_id) : null,
      String(row.status ?? "DRAFT")
    )

    if (!options?.skipViewAudit) {
      await logAuditEvent(
        supabase,
        {
          actionType: AUDIT_ACTIONS.VIEW_SENSITIVE_RECORD,
          targetTable: "psychology_reports",
          targetRecordId: reportId,
          ipAddress: actor.ip_address,
          metadata: { domain: "PSYCHOLOGY", reportCode: row.report_code },
        },
        actor.ip_address
      )
    }

    const patient = Array.isArray(row.patients) ? row.patients[0] : row.patients
    const psychRec = Array.isArray(row.psychology_records)
      ? row.psychology_records[0]
      : row.psychology_records
    const sigObj = parseJsonObject(row.professional_signature)
    const snapshot = parseJsonObject(row.record_snapshot)
    const billing = parseJsonObject(snapshot.billing)
    const practitioner = await resolvePractitionerSummary(
      readClient,
      row.practitioner_id ? String(row.practitioner_id) : null,
      sigObj
    )

    const sections: UnifiedReportSection[] = []

    const motive = safeDecryptText(row.motive_of_consultation)
    const appearance = safeDecryptText(row.physical_appearance)
    const behavior = safeDecryptText(row.behavior_during_evaluation)
    const explorationMethods = safeDecryptList(row.exploration_methods)
    const cognitiveMap = safeDecryptMap(row.cognitive_affective_areas)

    if (
      motive ||
      appearance ||
      behavior ||
      explorationMethods.length > 0 ||
      Object.keys(cognitiveMap).length > 0
    ) {
      sections.push({
        id: "exploration",
        titleEs: "1. Motivo de Consulta y Exploración Psicológica",
        titleEn: "1. Consultation Motive & Psychological Exploration",
        badges: explorationMethods,
        content: motive,
        keyValues: [
          ...(appearance
            ? [
                {
                  labelEs: "Apariencia Física",
                  labelEn: "Physical Appearance",
                  value: appearance,
                },
              ]
            : []),
          ...(behavior
            ? [
                {
                  labelEs: "Conducta Durante la Evaluación",
                  labelEn: "Behavior During Evaluation",
                  value: behavior,
                },
              ]
            : []),
          ...Object.entries(cognitiveMap).map(([k, v]) => ({
            labelEs: k.replace(/_/g, " "),
            labelEn: k.replace(/_/g, " "),
            value: v,
          })),
        ],
      })
    }

    const appliedTests = safeDecryptList(row.applied_tests)
    const testsSummary = safeDecryptText(row.tests_summary)
    if (appliedTests.length > 0 || testsSummary) {
      sections.push({
        id: "instruments",
        titleEs: "2. Instrumentos Aplicados y Resultados",
        titleEn: "2. Applied Instruments & Assessment Results",
        badges: appliedTests,
        content: testsSummary,
      })
    }

    const primaryDiagnosis = safeDecryptText(row.primary_diagnosis)
    const secondaryDiagnoses = safeDecryptList(row.secondary_diagnoses)
    if (primaryDiagnosis || secondaryDiagnoses.length > 0) {
      sections.push({
        id: "diagnostic_impression",
        titleEs: "3. Impresión Diagnóstica",
        titleEn: "3. Diagnostic Impression",
        content: primaryDiagnosis,
        items: secondaryDiagnoses,
      })
    }

    const conclusion = safeDecryptText(row.general_conclusion)
    const recommendations = safeDecryptList(row.recommendations)
    if (conclusion || recommendations.length > 0) {
      sections.push({
        id: "conclusions",
        titleEs: "4. Conclusiones y Recomendaciones",
        titleEn: "4. General Conclusion & Recommendations",
        content: conclusion,
        items: recommendations,
      })
    }

    const interventionMap = safeDecryptMap(row.intervention_areas)
    if (Object.keys(interventionMap).length > 0) {
      sections.push({
        id: "interventions",
        titleEs: "5. Áreas de Intervención y Seguimiento",
        titleEn: "5. Intervention Areas & Follow-Up",
        keyValues: Object.entries(interventionMap).map(([k, v]) => ({
          labelEs: k.replace(/_/g, " "),
          labelEn: k.replace(/_/g, " "),
          value: v,
        })),
      })
    }

    const evalDate = String(row.evaluation_date ?? row.report_date ?? "").slice(
      0,
      10
    )

    return {
      id: String(row.id),
      domain: "PSYCHOLOGY",
      href:
        accessProfile.viewerKind === "PATIENT"
          ? `/dashboard/reports?domain=PSYCHOLOGY&reportId=${row.id}`
          : `/dashboard/patients/${row.patient_id}/psychology`,
      reportCode: String(row.report_code ?? ""),
      recordCode: psychRec?.record_code ? String(psychRec.record_code) : null,
      specialty: String(psychRec?.specialty ?? "PSYCHOLOGY"),
      reportType: String(row.report_type ?? "SESSION_REPORT"),
      sessionNumber: Math.max(1, Number(row.session_number ?? 1)),
      evaluationDate: evalDate,
      reportDate: String(row.report_date ?? evalDate).slice(0, 10),
      status: String(row.status ?? "DRAFT").toUpperCase(),
      countryCode: row.country_code ? String(row.country_code) : null,
      regulatoryBody: row.regulatory_body ? String(row.regulatory_body) : null,
      patient: {
        id: String(row.patient_id),
        fullName: String(patient?.full_name ?? "—"),
        documentLabel:
          patient?.document_type && patient?.document_number
            ? `${patient.document_type}: ${patient.document_number}`
            : null,
        ageLabel:
          (row.patient_age_at_eval ? String(row.patient_age_at_eval) : null) ??
          computeSimpleAgeLabel(patient?.date_of_birth, evalDate),
        email: patient?.email ? String(patient.email) : null,
        phone: patient?.phone ? String(patient.phone) : null,
      },
      practitioner,
      billing: {
        isPaid: Boolean(billing.is_paid),
        price: typeof billing.price === "number" ? billing.price : null,
        currency: typeof billing.currency === "string" ? billing.currency : null,
      },
      signature: {
        isSigned: Boolean(row.signature_hash || row.signed_at),
        signedAt: row.signed_at ? String(row.signed_at) : null,
        signatureHash: row.signature_hash ? String(row.signature_hash) : null,
      },
      sections,
    }
  }

  // MEDICAL / General Clinical (`clinical_records`)
  return loadClinicalRecordDetailHelper({
    supabase,
    readClient,
    actorIp: actor.ip_address,
    viewerKind: accessProfile.viewerKind,
    reportId,
    effectiveDomain: "MEDICAL",
    assertRowAccess,
    skipViewAudit: options?.skipViewAudit,
  })
}

async function loadClinicalRecordDetailHelper(params: {
  supabase: Awaited<ReturnType<typeof requireActiveActor>>["supabase"]
  readClient: SupabaseClient<any>
  actorIp: string | null
  viewerKind: ReportViewerKind
  reportId: string
  effectiveDomain: ReportDomain
  assertRowAccess: (
    targetTable: string,
    rowPatientId: string,
    rowPractitionerId: string | null,
    rowStatus: string,
    isMedicalRecord?: boolean
  ) => Promise<void>
  skipViewAudit?: boolean
}): Promise<UnifiedReportDetail> {
  const {
    supabase,
    readClient,
    actorIp,
    viewerKind,
    reportId,
    effectiveDomain,
    assertRowAccess,
    skipViewAudit,
  } = params

  const { data: row, error } = await readClient
    .from("clinical_records")
    .select(
      `
      *,
      patients (
        id,
        full_name,
        document_type,
        document_number,
        date_of_birth,
        email,
        phone
      )
    `
    )
    .eq("id", reportId)
    .maybeSingle()

  if (error || !row) {
    throw new Error("Clinical report not found.")
  }

  await assertRowAccess(
    "clinical_records",
    String(row.patient_id),
    row.practitioner_id ? String(row.practitioner_id) : null,
    String(row.status ?? "COMPLETED"),
    true
  )

  if (!skipViewAudit) {
    await logAuditEvent(
      supabase,
      {
        actionType: AUDIT_ACTIONS.VIEW_SENSITIVE_RECORD,
        targetTable: "clinical_records",
        targetRecordId: reportId,
        ipAddress: actorIp,
        metadata: { domain: effectiveDomain, recordId: row.id },
      },
      actorIp
    )
  }

  const patient = Array.isArray(row.patients) ? row.patients[0] : row.patients
  const meta = {
    ...parseJsonObject(row.custom_metadata),
    ...parseJsonObject(row.metadata),
  }
  const credsObj = parseJsonObject(meta.practitioner_credentials)
  const practitioner = await resolvePractitionerSummary(
    readClient,
    row.practitioner_id ? String(row.practitioner_id) : null,
    credsObj
  )

  const diagnosis = safeDecryptText(row.diagnosis_summary ?? row.diagnosis)
  const clinicalNotes = safeDecryptText(row.clinical_notes)
  const treatmentPlan = safeDecryptText(meta.treatment_plan)
  const indications = Array.isArray(meta.recommendations)
    ? safeDecryptList(meta.recommendations)
    : []

  const sections: UnifiedReportSection[] = []

  if (diagnosis) {
    sections.push({
      id: "medical_diagnosis",
      titleEs: "1. Impresión Diagnóstica y Evaluación Clínica",
      titleEn: "1. Clinical Assessment & Diagnosis",
      content: diagnosis,
    })
  }

  if (clinicalNotes) {
    sections.push({
      id: "medical_notes",
      titleEs: "2. Evolución Clínica y Observaciones",
      titleEn: "2. Clinical Evolution & Observations",
      content: clinicalNotes,
    })
  }

  if (treatmentPlan || indications.length > 0) {
    sections.push({
      id: "medical_plan",
      titleEs: "3. Plan Terapéutico e Indicaciones",
      titleEn: "3. Treatment Plan & Clinical Indications",
      content: treatmentPlan,
      items: indications,
    })
  }

  const evalDate = String(row.date ?? row.created_at ?? "").slice(0, 10)
  const prefix = effectiveDomain === "PSYCHOLOGY" ? "FPV" : "MED"
  const reportCode =
    typeof meta.report_code === "string" && meta.report_code.trim()
      ? meta.report_code.trim()
      : `${prefix}-${String(row.id).slice(0, 8).toUpperCase()}`
  const numericPrice = Number(row.price)
  const statusUpper = String(row.status ?? "COMPLETED").toUpperCase()

  return {
    id: String(row.id),
    domain: effectiveDomain,
    href:
      viewerKind === "PATIENT"
        ? `/dashboard/reports?domain=${effectiveDomain}&reportId=${row.id}`
        : `/dashboard/patients/${row.patient_id}`,
    reportCode,
    recordCode:
      typeof meta.record_code === "string" ? meta.record_code : null,
    specialty: String(
      row.specialty ??
        (effectiveDomain === "PSYCHOLOGY" ? "PSYCHOLOGY" : "GENERAL_MEDICINE")
    ),
    reportType: String(row.service_type ?? "CLINICAL_CONSULTATION"),
    sessionNumber: Math.max(1, Number(row.session_number ?? 1)),
    evaluationDate: evalDate,
    reportDate: evalDate,
    status: statusUpper,
    countryCode:
      typeof meta.country_code === "string" ? meta.country_code : null,
    regulatoryBody:
      typeof meta.regulatory_body === "string" ? meta.regulatory_body : null,
    patient: {
      id: String(row.patient_id),
      fullName: String(patient?.full_name ?? "—"),
      documentLabel:
        patient?.document_type && patient?.document_number
          ? `${patient.document_type}: ${patient.document_number}`
          : null,
      ageLabel: computeSimpleAgeLabel(patient?.date_of_birth, evalDate),
      email: patient?.email ? String(patient.email) : null,
      phone: patient?.phone ? String(patient.phone) : null,
    },
    practitioner,
    billing: {
      isPaid: Boolean(row.is_paid),
      price: Number.isFinite(numericPrice) ? numericPrice : null,
      currency: typeof row.currency === "string" ? row.currency : "USD",
    },
    signature: {
      isSigned: statusUpper === "COMPLETED" || statusUpper === "FINALIZED",
      signedAt: row.created_at ? String(row.created_at) : null,
      signatureHash:
        typeof meta.signature_hash === "string" ? meta.signature_hash : null,
    },
    sections,
  }
}
