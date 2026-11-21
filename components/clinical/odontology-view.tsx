/**
 * @file odontology-view.tsx
 * @description Clinical odontology and orthodontics workspace view combining
 * legacy metadata fallback support with live FDI odontogram charting, session
 * history comparison, orthodontic diagnostics, consents, and quotes.
 */

"use client"

import React, { useCallback, useEffect, useState, useTransition } from "react"
import { useTranslations } from "next-intl"
import type { GeneralOrOdontologyMetadata } from "@/lib/types/dashboard"
import type {
  CurrencyCode,
  DentalCondition,
  DentalFindingStatus,
  DentalProcedureTariff,
  DentalRecord,
  DentalTreatmentQuote,
  DentitionType,
  OdontogramEntryInput,
  OdontogramSessionRecord,
  ToothSurface,
} from "@/lib/types/dental"
import {
  getDentalRecordByPatientAction,
  upsertDentalRecordAction,
} from "@/app/actions/dental-records"
import {
  getDentalCatalogsAction,
  listOdontogramSessionsAction,
  saveDentalSessionAction,
} from "@/app/actions/dental-odontogram"
import { listDentalQuotesByPatientAction } from "@/app/actions/dental-quotes"
import { FdiSvgOdontogram } from "@/components/dental/fdi-svg-odontogram"
import { SessionComparator } from "@/components/dental/session-comparator"
import { OrthodonticWorkupForm } from "@/components/dental/orthodontic-workup-form"
import { ConsentAndQuotesPanel } from "@/components/dental/consent-and-quotes-panel"

type SuiteTab = "odontogram" | "comparator" | "orthodontics" | "consents_quotes"

/** Props for `OdontologyView`. */
export interface OdontologyViewProps {
  /** Legacy or record-level odontology metadata summary. */
  metadata?: GeneralOrOdontologyMetadata
  /** Legacy or clinical session notes fallback. */
  notes?: string
  /** Optional patient UUID to hydrate full database-backed suite data. */
  patientId?: string
  /** Optional patient display name for informed consents. */
  patientName?: string
  /** Optional practitioner display name for informed consents. */
  practitionerName?: string
  /** Whether the active session profile can perform CRUD mutations (`false` for read-only audit). */
  canMutate?: boolean
  /** Optional locale (`en` or `es`). */
  locale?: "en" | "es"
}

/**
 * Renders the clinical odontology view and, when `patientId` is provided,
 * provides full FDI odontogram charting, session history, orthodontic workups,
 * informed consents, and treatment quotes.
 */
export function OdontologyView({
  metadata,
  notes,
  patientId,
  patientName = "Patient",
  practitionerName = "Practitioner",
  canMutate = true,
  locale = "en",
}: OdontologyViewProps) {
  const tCommon = useTranslations("Common")
  const tForm = useTranslations("ClinicalRecordForm")
  const tDental = useTranslations("DentalSuite")

  const data = metadata ?? {}
  const [activeTab, setActiveTab] = useState<SuiteTab>("odontogram")
  const [isPending, startTransition] = useTransition()
  const [loadingSuite, setLoadingSuite] = useState(false)
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err"
    msg: string
  } | null>(null)

  const [record, setRecord] = useState<DentalRecord | null>(null)
  const [sessions, setSessions] = useState<OdontogramSessionRecord[]>([])
  const [quotes, setQuotes] = useState<DentalTreatmentQuote[]>([])
  const [conditions, setConditions] = useState<DentalCondition[]>([])
  const [tariffs, setTariffs] = useState<DentalProcedureTariff[]>([])

  // Active odontogram editing state
  const [dentitionType, setDentitionType] = useState<DentitionType>("PERMANENT")
  const [selectedTooth, setSelectedTooth] = useState<number | null>(
    typeof data.tooth_number === "number" ? data.tooth_number : 11
  )
  const [selectedSurface, setSelectedSurface] = useState<ToothSurface | null>(
    "WHOLE"
  )
  const [selectedConditionId, setSelectedConditionId] = useState<string>("")
  const [findingStatus, setFindingStatus] =
    useState<DentalFindingStatus>("DIAGNOSED")
  const [findingNotes, setFindingNotes] = useState<string>("")
  const [entries, setEntries] = useState<OdontogramEntryInput[]>([])
  const [diagnosisSummary, setDiagnosisSummary] = useState<string>(
    data.procedure_type || tDental("defaultDiagnosis")
  )
  const [sessionNotes, setSessionNotes] = useState<string>(
    data.treatment_plan || notes || ""
  )
  const [sessionPrice, setSessionPrice] = useState<number>(0)
  const [sessionCurrency, setSessionCurrency] = useState<CurrencyCode>("USD")
  const [sessionPaid, setSessionPaid] = useState<boolean>(false)

  const hydrateSuite = useCallback(async () => {
    if (!patientId) return
    setLoadingSuite(true)
    try {
      const [recRes, sessRes, quotesRes, catRes] = await Promise.all([
        getDentalRecordByPatientAction(patientId),
        listOdontogramSessionsAction(patientId),
        listDentalQuotesByPatientAction(patientId),
        getDentalCatalogsAction("AR"),
      ])

      if (recRes.success && recRes.data) {
        setRecord(recRes.data)
      }
      if (sessRes.success && sessRes.data) {
        setSessions(sessRes.data)
        if (sessRes.data[0]?.entries?.length) {
          setEntries(sessRes.data[0].entries)
          setDentitionType(sessRes.data[0].dentition_type)
        }
      }
      if (quotesRes.success && quotesRes.data) {
        setQuotes(quotesRes.data)
      }
      if (catRes.success && catRes.data) {
        setConditions(catRes.data.conditions)
        setTariffs(catRes.data.tariffs)
        if (!selectedConditionId && catRes.data.conditions[0]) {
          setSelectedConditionId(catRes.data.conditions[0].id)
        }
      }
    } finally {
      setLoadingSuite(false)
    }
  }, [patientId, selectedConditionId])

  useEffect(() => {
    void hydrateSuite()
  }, [hydrateSuite])

  const handleSelectSurface = (toothFdi: number, surface: ToothSurface) => {
    if (!canMutate) return
    setSelectedTooth(toothFdi)
    setSelectedSurface(surface)
  }

  const handleApplyFinding = () => {
    if (!canMutate || !selectedTooth || !selectedConditionId) return
    const surface: ToothSurface = selectedSurface ?? "WHOLE"
    const nextEntry: OdontogramEntryInput = {
      tooth_fdi: selectedTooth,
      surface,
      condition_id: selectedConditionId,
      status: findingStatus,
      notes: findingNotes.trim() || null,
    }

    setEntries((prev) => {
      const filtered = prev.filter(
        (item) =>
          !(
            item.tooth_fdi === nextEntry.tooth_fdi &&
            item.surface === nextEntry.surface &&
            item.condition_id === nextEntry.condition_id
          )
      )
      return [...filtered, nextEntry]
    })
    setFindingNotes("")
  }

  const handleRemoveEntry = (index: number) => {
    if (!canMutate) return
    setEntries((prev) => prev.filter((_, i) => i !== index))
  }

  const handleEnsureRecord = async (): Promise<string | null> => {
    if (!patientId || !canMutate) return null
    if (record?.id) return record.id

    const created = await upsertDentalRecordAction({
      patientId,
      specialty: "DENTISTRY",
      backgroundSummary: notes ?? null,
      treatmentPlan: data.treatment_plan ?? notes ?? null,
      status: "ACTIVE",
    })
    if (!created.success || !created.data) {
      setFeedback({
        type: "err",
        msg: created.error ?? tDental("initRecordError"),
      })
      return null
    }
    setRecord(created.data)
    return created.data.id
  }

  const handleSaveSession = () => {
    if (!patientId || !canMutate) return
    setFeedback(null)
    startTransition(async () => {
      const dentalRecordId = await handleEnsureRecord()
      if (!dentalRecordId) return

      const res = await saveDentalSessionAction({
        dentalRecordId,
        patientId,
        specialty: record?.specialty ?? "DENTISTRY",
        dentitionType,
        diagnosisSummary:
          diagnosisSummary.trim() || tDental("defaultDiagnosis"),
        sessionNotes,
        entries,
        billing:
          sessionPrice > 0
            ? {
                price: sessionPrice,
                currency: sessionCurrency,
                isPaid: sessionPaid,
              }
            : undefined,
      })

      if (!res.success) {
        setFeedback({ type: "err", msg: res.error ?? tForm("toastError") })
      } else {
        setFeedback({ type: "ok", msg: tDental("sessionSaved") })
        await hydrateSuite()
      }
    })
  }

  const conditionMap = new Map(conditions.map((c) => [c.id, c]))

  return (
    <div className="space-y-5 text-sm">
      {/* Legacy / Quick Summary Header */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <span className="font-semibold text-foreground/80">
            {tDental("targetToothLabel")}:
          </span>
          <p className="mt-1 text-muted-foreground">
            {selectedTooth ?? data.tooth_number ?? tDental("generalInspection")}
          </p>
        </div>
        <div>
          <span className="font-semibold text-foreground/80">
            {tDental("procedureTypeLabel")}:
          </span>
          <p className="mt-1 text-muted-foreground">
            {data.procedure_type || tDental("routineCheckup")}
          </p>
        </div>
      </div>

      <div>
        <span className="font-semibold text-foreground/80">
          {tDental("notesAndPlanLabel")}:
        </span>
        <p className="mt-1 rounded-lg bg-muted/40 p-3 text-muted-foreground">
          {data.treatment_plan || notes || tDental("noObservations")}
        </p>
      </div>

      {/* Full Dental & Orthodontics Suite when patientId is supplied */}
      {patientId && (
        <div className="space-y-4 border-t border-border pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ["odontogram", tDental("odontogramTab")],
                  ["comparator", tDental("comparatorTab")],
                  ["orthodontics", tDental("orthodonticsTab")],
                  ["consents_quotes", tDental("consentsQuotesTab")],
                ] as const
              ).map(([tabKey, label]) => (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => setActiveTab(tabKey)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    activeTab === tabKey
                      ? "bg-foreground text-background"
                      : "bg-muted text-foreground/80 hover:bg-muted/80"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {loadingSuite && (
              <span className="text-xs text-muted-foreground">
                {tCommon("loading")}
              </span>
            )}
          </div>

          {activeTab === "odontogram" && (
            <div className="space-y-4">
              {/* Controls Bar (Write access only) */}
              {canMutate && (
                <div className="grid gap-3 rounded-xl border border-border bg-card p-4 md:grid-cols-5">
                  <label className="space-y-1">
                    <span className="text-xs text-muted-foreground">
                      {tDental("dentition")}
                    </span>
                    <select
                      value={dentitionType}
                      onChange={(e) =>
                        setDentitionType(e.target.value as DentitionType)
                      }
                      className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs"
                    >
                      <option value="PERMANENT">
                        {tDental("dentitionPermanent")}
                      </option>
                      <option value="DECIDUOUS">
                        {tDental("dentitionDeciduous")}
                      </option>
                      <option value="MIXED">{tDental("dentitionMixed")}</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-xs text-muted-foreground">
                      {tDental("tooth")} / {tDental("surface")} (
                      {selectedTooth ?? "-"} / {selectedSurface ?? "WHOLE"})
                    </span>
                    <input
                      type="number"
                      value={selectedTooth ?? ""}
                      onChange={(e) =>
                        setSelectedTooth(Number(e.target.value) || null)
                      }
                      placeholder="FDI (e.g. 16)"
                      className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="text-xs text-muted-foreground">
                      {tDental("condition")}
                    </span>
                    <select
                      value={selectedConditionId}
                      onChange={(e) => setSelectedConditionId(e.target.value)}
                      className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs"
                    >
                      {conditions.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.code} — {locale === "es" ? c.name_es : c.name_en}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-xs text-muted-foreground">
                      {tDental("status")}
                    </span>
                    <select
                      value={findingStatus}
                      onChange={(e) =>
                        setFindingStatus(e.target.value as DentalFindingStatus)
                      }
                      className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs"
                    >
                      <option value="DIAGNOSED">DIAGNOSED</option>
                      <option value="IN_PROGRESS">IN_PROGRESS</option>
                      <option value="COMPLETED">COMPLETED</option>
                    </select>
                  </label>

                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={handleApplyFinding}
                      className="w-full rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90"
                    >
                      {tDental("applyFinding")}
                    </button>
                  </div>
                </div>
              )}

              <FdiSvgOdontogram
                dentitionType={dentitionType}
                entries={entries}
                conditions={conditions}
                selectedTooth={canMutate ? selectedTooth : null}
                selectedSurface={canMutate ? selectedSurface : null}
                locale={locale}
                readOnly={!canMutate}
                onSelectSurface={handleSelectSurface}
              />

              {/* Active Session Entries */}
              <div className="rounded-xl border border-border bg-card p-4">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-muted-foreground uppercase">
                    {tDental("sessionFindings")} ({entries.length})
                  </span>
                  {canMutate && (
                    <input
                      type="text"
                      value={findingNotes}
                      onChange={(e) => setFindingNotes(e.target.value)}
                      placeholder={tDental("findingNotePlaceholder")}
                      className="w-60 rounded-md border border-input bg-background px-2.5 py-1 text-xs"
                    />
                  )}
                </div>
                {entries.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {entries.map((entry, idx) => {
                      const cond = conditionMap.get(entry.condition_id)
                      return (
                        <span
                          key={`${entry.tooth_fdi}-${entry.surface}-${entry.condition_id}-${idx}`}
                          className="inline-flex items-center gap-2 rounded-full border border-border bg-muted/50 px-3 py-1 text-xs"
                        >
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{
                              backgroundColor: cond?.color_hex ?? "#ef4444",
                            }}
                          />
                          <strong className="tabular-nums">
                            {entry.tooth_fdi}
                          </strong>
                          <span>[{entry.surface}]</span>
                          <span>{cond?.code ?? entry.condition_id}</span>
                          <span className="text-[10px] text-muted-foreground">
                            ({entry.status})
                          </span>
                          {canMutate && (
                            <button
                              type="button"
                              onClick={() => handleRemoveEntry(idx)}
                              className="text-muted-foreground hover:text-destructive"
                              aria-label={tDental("removeFinding")}
                            >
                              ×
                            </button>
                          )}
                        </span>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Session Clinical Note & Optional Billing (Write access only) */}
              {canMutate && (
                <>
                  <div className="grid gap-3 rounded-xl border border-border bg-card p-4 md:grid-cols-3">
                    <input
                      type="text"
                      value={diagnosisSummary}
                      onChange={(e) => setDiagnosisSummary(e.target.value)}
                      placeholder={tForm("diagnosisPlaceholder")}
                      className="rounded-md border border-input bg-background px-3 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={sessionNotes}
                      onChange={(e) => setSessionNotes(e.target.value)}
                      placeholder={tForm("clinicalNotesPlaceholder")}
                      className="rounded-md border border-input bg-background px-3 py-1.5 text-xs"
                    />
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={sessionPrice}
                        onChange={(e) =>
                          setSessionPrice(Number(e.target.value))
                        }
                        placeholder={tForm("priceLabel")}
                        className="w-24 rounded-md border border-input bg-background px-2.5 py-1.5 text-xs tabular-nums"
                      />
                      <select
                        value={sessionCurrency}
                        onChange={(e) =>
                          setSessionCurrency(e.target.value as CurrencyCode)
                        }
                        className="rounded-md border border-input bg-background px-2 py-1.5 text-xs"
                      >
                        <option value="USD">USD</option>
                        <option value="USDT">USDT</option>
                        <option value="USDC">USDC</option>
                        <option value="ARS">ARS</option>
                        <option value="VES">VES</option>
                        <option value="COP">COP</option>
                      </select>
                      <label className="flex items-center gap-1 text-xs">
                        <input
                          type="checkbox"
                          checked={sessionPaid}
                          onChange={(e) => setSessionPaid(e.target.checked)}
                        />
                        {tDental("paidShort")}
                      </label>
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <div>
                      {feedback && (
                        <span
                          className={`text-xs font-medium ${
                            feedback.type === "ok"
                              ? "text-emerald-600"
                              : "text-destructive"
                          }`}
                        >
                          {feedback.msg}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={handleSaveSession}
                      className="rounded-lg bg-foreground px-4 py-2 text-xs font-semibold text-background hover:opacity-90 disabled:opacity-50"
                    >
                      {isPending ? tCommon("loading") : tDental("saveSession")}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {activeTab === "comparator" && (
            <SessionComparator
              sessions={sessions}
              conditions={conditions}
              locale={locale}
            />
          )}

          {activeTab === "orthodontics" && record && (
            <fieldset disabled={!canMutate} className="space-y-4">
              <OrthodonticWorkupForm
                record={record}
                patientId={patientId}
                locale={locale}
                onSaved={() => void hydrateSuite()}
              />
            </fieldset>
          )}

          {activeTab === "orthodontics" && !record && (
            <div className="rounded-xl border border-border bg-card p-6 text-xs text-muted-foreground">
              {tDental("requiresRecordForOrtho")}
            </div>
          )}

          {activeTab === "consents_quotes" && record && (
            <fieldset disabled={!canMutate} className="space-y-4">
              <ConsentAndQuotesPanel
                dentalRecordId={record.id}
                patientId={patientId}
                defaultPatientName={patientName}
                defaultPractitionerName={practitionerName}
                consents={record.consents ?? []}
                quotes={quotes}
                tariffs={tariffs}
                locale={locale}
                onUpdated={() => void hydrateSuite()}
              />
            </fieldset>
          )}

          {activeTab === "consents_quotes" && !record && (
            <div className="rounded-xl border border-border bg-card p-6 text-xs text-muted-foreground">
              {tDental("requiresRecordForConsentsQuotes")}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
