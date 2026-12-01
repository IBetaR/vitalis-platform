/**
 * @file route.ts
 * @description RBAC-guarded HL7 FHIR R4 Bundle (`application/fhir+json`) export
 * for a patient's Dental & Orthodontics clinical record, odontogram, periodontogram,
 * orthodontics workup, and SHA-256 sealed consents.
 */

import { NextResponse } from "next/server"
import { logAuditEvent, requireActiveActor } from "@/lib/auth/server-guard"
import { resolveCrudScope } from "@/lib/auth/permissions"
import { buildFhirR4PatientBundle } from "@/lib/dental/fhir-r4-export"
import type {
  GlickmanFurcationGrade,
  MillerMobilityGrade,
  PeriodontalToothRecord,
} from "@/lib/types/dental"

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: patientId } = await context.params
    const { supabase, actor } = await requireActiveActor()
    const scope = resolveCrudScope(actor, "DENTAL_SUITE", {
      isAssignedToPatient: true,
    })

    if (!scope.canView) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }

    const [
      { data: patient, error: patientErr },
      { data: latestSession },
      { data: latestPerio },
      { data: dentalRecord },
      { data: consents },
      { data: reports },
    ] = await Promise.all([
      supabase
        .from("patients")
        .select("id, full_name, identification_number, date_of_birth, gender")
        .eq("id", patientId)
        .is("deleted_at", null)
        .maybeSingle(),
      supabase
        .from("odontogram_sessions")
        .select("id, recorded_at, odontogram_entries(tooth_fdi, surface, status, icd10_code, dental_conditions(code))")
        .eq("patient_id", patientId)
        .order("recorded_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("periodontal_charts")
        .select("id, recorded_at, periodontal_tooth_records(*)")
        .eq("patient_id", patientId)
        .is("deleted_at", null)
        .order("recorded_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("dental_records")
        .select("id, updated_at, dental_facial_types(molar_class_right, molar_class_left, vert_indicator, total_discrepancy, updated_at)")
        .eq("patient_id", patientId)
        .is("deleted_at", null)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("dental_informed_consents")
        .select("id, status, signed_at, signature_hash, signer_role")
        .eq("patient_id", patientId)
        .order("created_at", { ascending: false })
        .limit(20),
      supabase
        .from("dental_reports")
        .select("id, icd10_codes, evaluation_date")
        .eq("patient_id", patientId)
        .is("deleted_at", null)
        .order("evaluation_date", { ascending: false })
        .limit(20),
    ])

    if (patientErr || !patient) {
      return NextResponse.json({ error: "Patient not found" }, { status: 404 })
    }

    const rawEntries = Array.isArray(latestSession?.odontogram_entries)
      ? latestSession.odontogram_entries
      : []

    const odontogramEntries = rawEntries.map((entry: Record<string, unknown>) => {
      const cond = entry.dental_conditions as { code?: string } | null | undefined
      return {
        tooth_fdi: Number(entry.tooth_fdi),
        surface: String(entry.surface ?? "WHOLE"),
        condition_code: cond?.code ?? null,
        status: String(entry.status ?? "DIAGNOSED"),
        icd10_code: (entry.icd10_code as string | null | undefined) ?? null,
      }
    })

    const rawPerioTeeth = Array.isArray(latestPerio?.periodontal_tooth_records)
      ? latestPerio.periodontal_tooth_records
      : []

    const periodontalRecords: PeriodontalToothRecord[] = rawPerioTeeth.map(
      (r: Record<string, unknown>) => ({
        toothFdi: Number(r.tooth_fdi),
        pdBuccal: [Number(r.pd_mb), Number(r.pd_b), Number(r.pd_db)],
        pdLingual: [Number(r.pd_ml), Number(r.pd_l), Number(r.pd_dl)],
        recessionMm: Number(r.recession_mm ?? 0),
        bleedingOnProbing: Boolean(r.bleeding_on_probing),
        plaquePresent: Boolean(r.plaque_present),
        mobilityGrade: Number(r.mobility_grade ?? 0) as MillerMobilityGrade,
        furcationGrade: Number(r.furcation_grade ?? 0) as GlickmanFurcationGrade,
      })
    )

    const facialTypeRaw = Array.isArray(dentalRecord?.dental_facial_types)
      ? dentalRecord?.dental_facial_types[0]
      : (dentalRecord?.dental_facial_types as Record<string, unknown> | null | undefined)

    const conditions = (reports ?? []).flatMap((rep) =>
      (Array.isArray(rep.icd10_codes) ? rep.icd10_codes : []).map(
        (code: string, idx: number) => ({
          id: `${rep.id}-${idx}`,
          icd10Code: code,
          recordedDate: rep.evaluation_date ?? null,
        })
      )
    )

    const bundle = buildFhirR4PatientBundle({
      patient,
      conditions,
      odontogramEntries,
      odontogramRecordedAt: latestSession?.recorded_at ?? null,
      periodontalRecords,
      periodontalRecordedAt: latestPerio?.recorded_at ?? null,
      orthodontics: facialTypeRaw
        ? {
            molarClassRight: (facialTypeRaw.molar_class_right as string | null) ?? null,
            molarClassLeft: (facialTypeRaw.molar_class_left as string | null) ?? null,
            vertIndicator:
              facialTypeRaw.vert_indicator !== undefined &&
              facialTypeRaw.vert_indicator !== null
                ? Number(facialTypeRaw.vert_indicator)
                : null,
            totalDiscrepancyMm:
              facialTypeRaw.total_discrepancy !== undefined &&
              facialTypeRaw.total_discrepancy !== null
                ? Number(facialTypeRaw.total_discrepancy)
                : null,
            updatedAt: (facialTypeRaw.updated_at as string | null) ?? null,
          }
        : null,
      consents: (consents ?? []).map((c) => ({
        id: c.id,
        status: c.status,
        signed_at: c.signed_at ?? null,
        signature_hash: c.signature_hash ?? null,
        signer_role: c.signer_role ?? null,
      })),
    })

    await logAuditEvent(
      supabase,
      {
        actionType: "EXPORT_FHIR_BUNDLE",
        targetTable: "patients",
        targetRecordId: patientId,
        ipAddress: actor.ip_address,
        metadata: {
          resource_count: bundle.total,
          standard: "HL7_FHIR_R4",
        },
      },
      actor.ip_address
    )

    return new NextResponse(JSON.stringify(bundle, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/fhir+json; charset=utf-8",
        "Content-Disposition": `attachment; filename="vitalis-fhir-r4-${patientId.slice(0, 8)}.json"`,
        "Cache-Control": "no-store",
      },
    })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to export FHIR R4 bundle" },
      { status: 500 }
    )
  }
}
