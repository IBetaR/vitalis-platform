"use server"

/**
 * @file dental-periodontogram.ts
 * @description Server Actions for 6-Point Periodontogram charting & 2017 AAP/EFP
 * staging/grading persistence with AES-256-GCM notes encryption and audit logging.
 */

import { revalidatePath } from "next/cache"
import { logAuditEvent, requireActiveActor } from "@/lib/auth/server-guard"
import { resolveCrudScope } from "@/lib/auth/permissions"
import { classifyPeriodontogram } from "@/lib/dental/periodontogram"
import { savePeriodontalChartSchema } from "@/lib/schemas/dental"
import {
  decryptClinicalData,
  encryptNullableClinicalData,
} from "@/lib/security/encryption"
import type {
  GlickmanFurcationGrade,
  MillerMobilityGrade,
  PeriodontalChartRecord,
  PeriodontalToothRecord,
} from "@/lib/types/dental"

function decryptNotesSafe(value?: string | null): string | null {
  if (!value) return null
  try {
    return decryptClinicalData(value)
  } catch {
    return value
  }
}

export async function getLatestPeriodontalChartAction(
  patientId: string
): Promise<PeriodontalChartRecord | null> {
  const { supabase, actor } = await requireActiveActor()
  const scope = resolveCrudScope(actor, "DENTAL_SUITE", {
    isAssignedToPatient: true,
  })
  if (!scope.canView) return null

  const { data: chart, error } = await supabase
    .from("periodontal_charts")
    .select("*")
    .eq("patient_id", patientId)
    .is("deleted_at", null)
    .order("recorded_at", { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error || !chart) return null

  const { data: rows } = await supabase
    .from("periodontal_tooth_records")
    .select("*")
    .eq("chart_id", chart.id)
    .order("tooth_fdi", { ascending: true })

  const records: PeriodontalToothRecord[] = (rows ?? []).map((r) => ({
    toothFdi: Number(r.tooth_fdi),
    pdBuccal: [Number(r.pd_mb), Number(r.pd_b), Number(r.pd_db)],
    pdLingual: [Number(r.pd_ml), Number(r.pd_l), Number(r.pd_dl)],
    recessionMm: Number(r.recession_mm ?? 0),
    bleedingOnProbing: Boolean(r.bleeding_on_probing),
    plaquePresent: Boolean(r.plaque_present),
    mobilityGrade: Number(r.mobility_grade ?? 0) as MillerMobilityGrade,
    furcationGrade: Number(r.furcation_grade ?? 0) as GlickmanFurcationGrade,
  }))

  return {
    id: chart.id,
    patient_id: chart.patient_id,
    dental_record_id: chart.dental_record_id ?? null,
    practitioner_id: chart.practitioner_id,
    recorded_at: chart.recorded_at,
    stage_label: chart.stage_label,
    grade_label: chart.grade_label,
    max_pd_mm: Number(chart.max_pd_mm ?? 0),
    max_cal_mm: Number(chart.max_cal_mm ?? 0),
    bop_percentage: Number(chart.bop_percentage ?? 0),
    plaque_percentage: Number(chart.plaque_percentage ?? 0),
    sites_gte_4mm: Number(chart.sites_gte_4mm ?? 0),
    notes: decryptNotesSafe(chart.notes),
    records,
  }
}

export async function savePeriodontalChartAction(rawInput: {
  patientId: string
  dentalRecordId?: string | null
  notes?: string | null
  records: PeriodontalToothRecord[]
}): Promise<{ ok: true; chart: PeriodontalChartRecord } | { ok: false; error: string }> {
  try {
    const { supabase, actor } = await requireActiveActor()
    const parsed = savePeriodontalChartSchema.safeParse(rawInput)
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid periodontogram payload.",
      }
    }

    const scope = resolveCrudScope(actor, "DENTAL_SUITE", {
      isAssignedToPatient: true,
    })
    if (!scope.canCreate) {
      return { ok: false, error: "Forbidden: insufficient dental privileges." }
    }

    const input = parsed.data
    const summary = classifyPeriodontogram(input.records)
    const encryptedNotes = encryptNullableClinicalData(input.notes ?? null)

    const { data: insertedChart, error: chartErr } = await supabase
      .from("periodontal_charts")
      .insert({
        patient_id: input.patientId,
        dental_record_id: input.dentalRecordId ?? null,
        practitioner_id: actor.id,
        stage_label: summary.stageLabelEn,
        grade_label: summary.gradeLabel,
        max_pd_mm: summary.maxPdMm,
        max_cal_mm: summary.maxCalMm,
        bop_percentage: summary.bopPercentage,
        plaque_percentage: summary.plaquePercentage,
        sites_gte_4mm: summary.sitesAtOrAbove4Mm,
        notes: encryptedNotes,
      })
      .select("*")
      .single()

    if (chartErr || !insertedChart) {
      return {
        ok: false,
        error: chartErr?.message ?? "Failed to save periodontal chart.",
      }
    }

    const toothRows = input.records.map((r) => ({
      chart_id: insertedChart.id,
      tooth_fdi: r.toothFdi,
      pd_mb: r.pdBuccal[0],
      pd_b: r.pdBuccal[1],
      pd_db: r.pdBuccal[2],
      pd_ml: r.pdLingual[0],
      pd_l: r.pdLingual[1],
      pd_dl: r.pdLingual[2],
      recession_mm: r.recessionMm,
      bleeding_on_probing: r.bleedingOnProbing,
      plaque_present: r.plaquePresent,
      mobility_grade: r.mobilityGrade,
      furcation_grade: r.furcationGrade,
    }))

    const { error: teethErr } = await supabase
      .from("periodontal_tooth_records")
      .insert(toothRows)

    if (teethErr) {
      return { ok: false, error: teethErr.message }
    }

    await logAuditEvent(
      supabase,
      {
        actionType: "UPDATE_PERIODONTOGRAM",
        targetTable: "periodontal_charts",
        targetRecordId: insertedChart.id,
        ipAddress: actor.ip_address,
        metadata: {
          patient_id: input.patientId,
          teeth_count: input.records.length,
          stage: summary.stageLabelEn,
          grade: summary.gradeLabel,
          max_pd_mm: summary.maxPdMm,
          max_cal_mm: summary.maxCalMm,
          bop_pct: summary.bopPercentage,
        },
      },
      actor.ip_address
    )

    revalidatePath(`/dashboard/patients/${input.patientId}`)

    return {
      ok: true,
      chart: {
        id: insertedChart.id,
        patient_id: insertedChart.patient_id,
        dental_record_id: insertedChart.dental_record_id ?? null,
        practitioner_id: insertedChart.practitioner_id,
        recorded_at: insertedChart.recorded_at,
        stage_label: summary.stageLabelEn,
        grade_label: summary.gradeLabel,
        max_pd_mm: summary.maxPdMm,
        max_cal_mm: summary.maxCalMm,
        bop_percentage: summary.bopPercentage,
        plaque_percentage: summary.plaquePercentage,
        sites_gte_4mm: summary.sitesAtOrAbove4Mm,
        notes: input.notes ?? null,
        records: input.records,
      },
    }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unexpected periodontogram error.",
    }
  }
}
