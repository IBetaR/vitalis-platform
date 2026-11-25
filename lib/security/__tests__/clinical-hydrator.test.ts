import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { hydrateClinicalRecordRow } from "@/lib/security/clinical-hydrator"
import { encryptClinicalData } from "@/lib/security/encryption"

const TEST_KEY = "c".repeat(64)

describe("lib/security/clinical-hydrator", () => {
  const originalKey = process.env.CLINICAL_ENCRYPTION_KEY

  beforeEach(() => {
    process.env.CLINICAL_ENCRYPTION_KEY = TEST_KEY
  })

  afterEach(() => {
    if (originalKey === undefined) {
      delete process.env.CLINICAL_ENCRYPTION_KEY
    } else {
      process.env.CLINICAL_ENCRYPTION_KEY = originalKey
    }
    vi.restoreAllMocks()
  })

  it("decrypts top-level clinical fields and nested metadata / custom_metadata fields", () => {
    const encryptedRow = {
      id: "rec-1",
      patient_id: "pat-1",
      session_number: 3,
      diagnosis_summary: encryptClinicalData("Trastorno adaptativo"),
      diagnosis: encryptClinicalData("F43.2"),
      clinical_notes: encryptClinicalData(
        "Paciente refiere mejoría del sueño."
      ),
      metadata: {
        treatment_plan: encryptClinicalData("TCC semanal por 8 sesiones"),
        general_data: {
          age: "11 años",
          consultation_reason: encryptClinicalData(
            "Dificultades de atención escolar"
          ),
        },
        practitioner_credentials: { name: "Dra. Ana" },
      },
      custom_metadata: {
        treatment_plan: encryptClinicalData("Plan complementario"),
        general_data: {
          consultation_reason: encryptClinicalData("Evaluación inicial"),
        },
      },
    }

    const hydrated = hydrateClinicalRecordRow(encryptedRow)

    expect(hydrated.id).toBe("rec-1")
    expect(hydrated.patient_id).toBe("pat-1")
    expect(hydrated.session_number).toBe(3)
    expect(hydrated.diagnosis_summary).toBe("Trastorno adaptativo")
    expect(hydrated.diagnosis).toBe("F43.2")
    expect(hydrated.clinical_notes).toBe("Paciente refiere mejoría del sueño.")
    expect(hydrated.metadata).toEqual({
      treatment_plan: "TCC semanal por 8 sesiones",
      general_data: {
        age: "11 años",
        consultation_reason: "Dificultades de atención escolar",
      },
      practitioner_credentials: { name: "Dra. Ana" },
    })
    expect(hydrated.custom_metadata).toEqual({
      treatment_plan: "Plan complementario",
      general_data: {
        consultation_reason: "Evaluación inicial",
      },
    })
  })

  it("does not mutate the original row or nested metadata objects", () => {
    const originalPlan = encryptClinicalData("Plan A")
    const originalReason = encryptClinicalData("Motivo B")
    const row = {
      id: "rec-immutable",
      diagnosis_summary: encryptClinicalData("Diag A"),
      metadata: {
        treatment_plan: originalPlan,
        general_data: {
          consultation_reason: originalReason,
        },
      },
    }

    const hydrated = hydrateClinicalRecordRow(row)

    expect(hydrated).not.toBe(row)
    expect(hydrated.metadata).not.toBe(row.metadata)
    expect(hydrated.metadata.general_data).not.toBe(row.metadata.general_data)
    expect(row.metadata.treatment_plan).toBe(originalPlan)
    expect(row.metadata.general_data.consultation_reason).toBe(originalReason)
  })

  it("preserves absent optional keys and handles null/undefined values cleanly", () => {
    const minimalRow: {
      id: string
      diagnosis_summary?: string | null
      diagnosis?: string | null
      clinical_notes?: string | null
      metadata?: unknown
    } = {
      id: "rec-minimal",
      diagnosis_summary: null,
      clinical_notes: undefined,
    }

    const hydrated = hydrateClinicalRecordRow(minimalRow)

    expect(hydrated.diagnosis_summary).toBeNull()
    expect("diagnosis" in hydrated).toBe(false)
    expect("metadata" in hydrated).toBe(false)
    expect("custom_metadata" in hydrated).toBe(false)
  })

  it("handles non-object metadata, arrays, primitives, and malformed nested general_data safely", () => {
    const cases: Array<Record<string, unknown>> = [
      { id: "1", metadata: null, custom_metadata: undefined },
      { id: "2", metadata: "raw-string", custom_metadata: 42 },
      { id: "3", metadata: ["item1", "item2"], custom_metadata: [] },
      {
        id: "4",
        metadata: {
          treatment_plan: 123,
          general_data: ["not-an-object"],
        },
      },
      {
        id: "5",
        metadata: {
          treatment_plan: null,
          general_data: {
            consultation_reason: null,
          },
        },
      },
    ]

    for (const row of cases) {
      expect(() => hydrateClinicalRecordRow(row)).not.toThrow()
    }

    expect(hydrateClinicalRecordRow(cases[0]).metadata).toBeNull()
    expect(hydrateClinicalRecordRow(cases[1]).metadata).toBe("raw-string")
    expect(hydrateClinicalRecordRow(cases[2]).metadata).toEqual([
      "item1",
      "item2",
    ])
    expect(hydrateClinicalRecordRow(cases[3]).metadata).toEqual({
      treatment_plan: 123,
      general_data: ["not-an-object"],
    })
  })

  it("handles mixed plaintext + encrypted fields and isolates corrupted ciphertexts", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const validSealed = encryptClinicalData("Valid note")
    const [iv, tag, cipher] = encryptClinicalData("Corrupted").split(":")
    const tampered = `${iv}:${tag}:${cipher[0] === "0" ? "1" : "0"}${cipher.slice(1)}`

    const hydrated = hydrateClinicalRecordRow({
      id: "rec-mixed",
      diagnosis_summary: "Legacy plaintext summary",
      clinical_notes: validSealed,
      metadata: {
        treatment_plan: tampered,
        general_data: {
          consultation_reason: encryptClinicalData("Valid reason"),
        },
      },
    })

    expect(hydrated.diagnosis_summary).toBe("Legacy plaintext summary")
    expect(hydrated.clinical_notes).toBe("Valid note")
    expect(hydrated.metadata.treatment_plan).toBe(
      "[Restricted Data / Decryption Error]"
    )
    expect(hydrated.metadata.general_data.consultation_reason).toBe(
      "Valid reason"
    )
    expect(errorSpy).toHaveBeenCalledTimes(1)
  })
})
