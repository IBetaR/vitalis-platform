/**
 * @file clinical-record-dialog.tsx
 * @description Reusable dialog component wrapping the clinical record form for creating or editing secure health records with safe decryption handling.
 */

"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import {
  Plus,
  X,
  ShieldCheck,
  Brain,
  Stethoscope,
  FileText,
  Pencil,
} from "lucide-react"
import { useForm } from "react-hook-form"
import { Loader2 } from "lucide-react"
import { useTranslations } from "next-intl"
import { upsertClinicalRecordAction } from "@/app/actions/clinical-records"
import type {
  ClinicalRecordItem,
  PsychologyReportMetadata,
} from "@/lib/types/dashboard"

interface ClinicalRecordDialogProps {
  patientId: string
  specialty: string
  recordToEdit?: ClinicalRecordItem
  isOpen?: boolean
  onClose?: () => void
}

interface FormValues {
  session_number: number
  diagnosis: string
  clinical_notes: string
  educational_level?: string
  exploration_methods?: string
  motivating_reason?: string
  physical_appearance?: string
  behavioral_observation?: string
  cognitive_affective_areas?: string
  tests_applied_results?: string
  general_conclusion?: string
  recommendations?: string
}

export function ClinicalRecordDialog({
  patientId,
  specialty,
  recordToEdit,
  isOpen: externalIsOpen,
  onClose: externalOnClose,
}: ClinicalRecordDialogProps) {
  const t = useTranslations("ClinicalRecordForm")
  const [internalIsOpen, setInternalIsOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const router = useRouter()

  const isControlled = externalIsOpen !== undefined
  const isOpen = isControlled ? externalIsOpen : internalIsOpen
  const isPsychology = specialty === "PSYCHOLOGY"
  const isEditing = !!recordToEdit

  const handleClose = () => {
    if (isControlled && externalOnClose) {
      externalOnClose()
    } else {
      setInternalIsOpen(false)
    }
  }

  // Helper para detectar si una cadena es un hash cifrado AES (iv:tag:data)
  const cleanEncryptedText = (text?: string) => {
    if (!text) return ""
    // Patrón típico de cifrado AES de 3 partes separadas por dos puntos con formato hexadecimal
    const aesPattern = /^[0-9a-fA-F]{24}:[0-9a-fA-F]{32}:[0-9a-fA-F]+$/
    if (aesPattern.test(text.trim())) {
      return "" // Retorna vacío para que el especialista ingrese el texto actualizado legible
    }
    return text
  }

  const meta = (recordToEdit?.metadata || {}) as PsychologyReportMetadata

  const { register, handleSubmit, reset } = useForm<FormValues>({
    defaultValues: {
      session_number: recordToEdit?.session || 1,
      diagnosis: cleanEncryptedText(recordToEdit?.diagnosis),
      clinical_notes: cleanEncryptedText(recordToEdit?.clinical_notes),
      educational_level: meta.education_level || "",
      exploration_methods: Array.isArray(meta.exploration_methods)
        ? meta.exploration_methods.join(", ")
        : (meta.exploration_methods as string) ||
          "Entrevista clínica y observación",
      motivating_reason: meta.motive_of_consultation || "",
      physical_appearance: meta.physical_appearance || "",
      behavioral_observation: meta.behavior_during_evaluation || "",
      cognitive_affective_areas: "",
      tests_applied_results: meta.tests_summary || "",
      general_conclusion: meta.general_conclusion || "",
      recommendations: meta.recommendations
        ? meta.recommendations.join("\n")
        : "",
    },
  })

  // Sincronizar valores cuando cambia el registro a editar
  useEffect(() => {
    if (recordToEdit) {
      const m = (recordToEdit.metadata || {}) as PsychologyReportMetadata
      reset({
        session_number: recordToEdit.session || 1,
        diagnosis: cleanEncryptedText(recordToEdit.diagnosis),
        clinical_notes: cleanEncryptedText(recordToEdit.clinical_notes),
        educational_level: m.education_level || "",
        exploration_methods: Array.isArray(m.exploration_methods)
          ? m.exploration_methods.join(", ")
          : (m.exploration_methods as string) || "",
        motivating_reason: m.motive_of_consultation || "",
        physical_appearance: m.physical_appearance || "",
        behavioral_observation: m.behavior_during_evaluation || "",
        cognitive_affective_areas: "",
        tests_applied_results: m.tests_summary || "",
        general_conclusion: m.general_conclusion || "",
        recommendations: m.recommendations ? m.recommendations.join("\n") : "",
      })
    }
  }, [recordToEdit, reset])

  const onSubmit = async (values: FormValues) => {
    setLoading(true)
    setErrorMsg(null)

    try {
      const metadata = isPsychology
        ? {
            education_level: values.educational_level,
            exploration_methods: values.exploration_methods,
            motive_of_consultation: values.motivating_reason,
            physical_appearance: values.physical_appearance,
            behavior_during_evaluation: values.behavioral_observation,
            tests_summary: values.tests_applied_results,
            general_conclusion: values.general_conclusion,
            recommendations: values.recommendations
              ? values.recommendations.split("\n").filter(Boolean)
              : [],
          }
        : {}

      await upsertClinicalRecordAction({
        record_id: recordToEdit?.id,
        patient_id: patientId,
        specialty,
        session_number: Number(values.session_number),
        diagnosis: values.diagnosis,
        clinical_notes: values.clinical_notes,
        metadata,
      })

      reset()
      handleClose()
      router.refresh()
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to save clinical record."
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      {!isControlled &&
        (isEditing ? (
          <button
            onClick={() => setInternalIsOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border bg-background px-3.5 py-1.5 text-xs font-semibold text-foreground shadow-xs transition-colors hover:bg-muted"
          >
            <Pencil className="h-3.5 w-3.5 text-primary" /> Edit Record
          </button>
        ) : (
          <button
            onClick={() => setInternalIsOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-teal-800"
          >
            <Plus className="h-4 w-4" /> New Clinical Record
          </button>
        ))}

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-2 backdrop-blur-xs sm:p-4">
          <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border bg-card shadow-2xl sm:max-h-[88vh] sm:max-w-3xl lg:max-w-4xl">
            <div className="flex items-center justify-between border-b px-4 py-4 sm:px-6">
              <div className="flex items-center gap-2">
                {isPsychology ? (
                  <Brain className="h-5 w-5 text-teal-600" />
                ) : (
                  <Stethoscope className="h-5 w-5 text-primary" />
                )}
                <h3 className="text-sm font-bold text-foreground sm:text-base">
                  {isEditing ? "Edit Clinical Session Record" : t("titleNew")} (
                  {specialty})
                </h3>
              </div>
              <button
                onClick={handleClose}
                className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleSubmit(onSubmit)}
              className="space-y-4 overflow-y-auto p-4 text-xs sm:p-6 sm:text-sm"
            >
              {errorMsg && (
                <div className="rounded-xl bg-destructive/10 p-3 text-xs font-semibold text-destructive">
                  {errorMsg}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="font-medium text-foreground">
                    {t("sessionNumber")}
                  </label>
                  <input
                    type="number"
                    min={1}
                    {...register("session_number")}
                    className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>

                {isPsychology && (
                  <div className="space-y-1.5">
                    <label className="font-medium text-foreground">
                      Escolaridad / Nivel Educativo
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 5to Año de Secundaria"
                      {...register("educational_level")}
                      className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                    />
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="font-medium text-foreground">
                  {t("diagnosisSummary")} *
                </label>
                <input
                  type="text"
                  required
                  placeholder={t("diagnosisPlaceholder")}
                  {...register("diagnosis")}
                  className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                />
              </div>

              {isPsychology && (
                <div className="space-y-4 rounded-xl border bg-muted/20 p-3 sm:p-4">
                  <h4 className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-teal-700 uppercase">
                    <FileText className="h-4 w-4" /> {t("psychologySection")}
                  </h4>

                  <div className="space-y-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-muted-foreground">
                        {t("motivatingReason")}
                      </label>
                      <textarea
                        rows={2}
                        placeholder="Descripción breve del motivo de consulta..."
                        {...register("motivating_reason")}
                        className="w-full rounded-lg border bg-background p-2.5 text-xs focus:ring-2 focus:ring-primary focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-muted-foreground">
                          Métodos de Exploración
                        </label>
                        <input
                          type="text"
                          {...register("exploration_methods")}
                          className="w-full rounded-lg border bg-background px-3 py-2 text-xs focus:ring-2 focus:ring-primary focus:outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-muted-foreground">
                          Aspecto Físico y Presentación
                        </label>
                        <input
                          type="text"
                          {...register("physical_appearance")}
                          className="w-full rounded-lg border bg-background px-3 py-2 text-xs focus:ring-2 focus:ring-primary focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-muted-foreground">
                        Conducta Durante la Evaluación
                      </label>
                      <input
                        type="text"
                        {...register("behavioral_observation")}
                        className="w-full rounded-lg border bg-background px-3 py-2 text-xs focus:ring-2 focus:ring-primary focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-muted-foreground">
                        Pruebas Aplicadas y Resultados (Tests / Baterías)
                      </label>
                      <textarea
                        rows={2}
                        placeholder="Resumen de indicadores clínicos..."
                        {...register("tests_applied_results")}
                        className="w-full rounded-lg border bg-background p-2.5 text-xs focus:ring-2 focus:ring-primary focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-muted-foreground">
                          Conclusión General
                        </label>
                        <textarea
                          rows={2}
                          {...register("general_conclusion")}
                          className="w-full rounded-lg border bg-background p-2 text-xs focus:ring-2 focus:ring-primary focus:outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-muted-foreground">
                          Recomendaciones (Una por línea)
                        </label>
                        <textarea
                          rows={2}
                          placeholder="Recomendación 1&#10;Recomendación 2"
                          {...register("recommendations")}
                          className="w-full rounded-lg border bg-background p-2 text-xs focus:ring-2 focus:ring-primary focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="font-medium text-foreground">
                  {t("clinicalNotes")} *
                </label>
                <textarea
                  required
                  rows={5}
                  placeholder={t("clinicalNotesPlaceholder")}
                  {...register("clinical_notes")}
                  className="w-full rounded-xl border bg-background p-3.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                />
              </div>

              <div className="mt-6 flex items-center justify-end gap-3 border-t pt-4">
                <button
                  type="button"
                  onClick={handleClose}
                  className="rounded-xl border px-4 py-2.5 text-xs font-semibold transition-colors hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-xs font-semibold text-white shadow transition-colors hover:bg-teal-800 disabled:opacity-50"
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  {isEditing ? "Save Changes" : t("saveAndEncrypt")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}
