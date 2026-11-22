"use client"

/**
 * @file odontology-view.tsx
 * @description Clinical odontology and orthodontics workspace view combining
 * legacy metadata fallback support with live FDI odontogram charting, session
 * history comparison, orthodontic diagnostics, consents, and quotes.
 */

import React, {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useState,
  useTransition,
} from "react"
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
  getPatientIdentificationAction,
  upsertDentalRecordAction,
} from "@/app/actions/dental-records"
import {
  getDentalCatalogsAction,
  listOdontogramSessionsAction,
  saveDentalSessionAction,
} from "@/app/actions/dental-odontogram"
import { listDentalQuotesByPatientAction } from "@/app/actions/dental-quotes"
import { getLicensesByPractitionerServer } from "@/app/actions/practitioner-licenses"
import { FdiSvgOdontogram } from "@/components/dental/fdi-svg-odontogram"

const SessionComparator = lazy(() =>
  import("@/components/dental/session-comparator").then((m) => ({
    default: m.SessionComparator,
  }))
)
const OrthodonticWorkupForm = lazy(() =>
  import("@/components/dental/orthodontic-workup-form").then((m) => ({
    default: m.OrthodonticWorkupForm,
  }))
)
const ConsentAndQuotesPanel = lazy(() =>
  import("@/components/dental/consent-and-quotes-panel").then((m) => ({
    default: m.ConsentAndQuotesPanel,
  }))
)

type SuiteTab = "odontogram" | "comparator" | "orthodontics" | "consents_quotes"
type SavePulseState = "saving" | "saved" | "error" | null

const CONTROL_CLASS =
  "rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"

function OdontogramSuiteSkeleton() {
  return (
    <div aria-busy="true" aria-live="polite" className="space-y-4">
      <div className="grid gap-3 rounded-xl border border-border bg-card p-4 shadow-2xs md:grid-cols-5">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div
            key={idx}
            className="h-14 animate-pulse rounded-md bg-muted/80"
          />
        ))}
      </div>

      <div className="space-y-3 rounded-xl border border-border bg-muted/40 p-4">
        <div className="mx-auto h-4 w-48 animate-pulse rounded bg-muted" />
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
          {Array.from({ length: 16 }).map((_, idx) => (
            <div
              key={idx}
              className="h-16 animate-pulse rounded-lg border border-border/60 bg-card"
            />
          ))}
        </div>
      </div>

      <div className="h-20 animate-pulse rounded-xl border border-border bg-card p-4" />
    </div>
  )
}

function SubTabSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-live="polite"
      className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-2xs"
    >
      <div className="h-5 w-44 animate-pulse rounded bg-muted" />
      <div className="grid gap-4 md:grid-cols-2">
        <div className="h-32 animate-pulse rounded-lg bg-muted/70" />
        <div className="h-32 animate-pulse rounded-lg bg-muted/70" />
      </div>
    </div>
  )
}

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
  /** Optional patient identification number (DNI / ID / Passport). */
  patientIdentificationNumber?: string
  /** Optional practitioner display name for informed consents. */
  practitionerName?: string
  /** Optional practitioner license / matricula code for informed consents. */
  practitionerLicenseCode?: string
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
  patientIdentificationNumber = "",
  practitionerName = "Practitioner",
  practitionerLicenseCode = "",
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
  const [savePulse, setSavePulse] = useState<SavePulseState>(null)
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err"
    msg: string
  } | null>(null)

  const [record, setRecord] = useState<DentalRecord | null>(null)
  const [sessions, setSessions] = useState<OdontogramSessionRecord[]>([])
  const [quotes, setQuotes] = useState<DentalTreatmentQuote[]>([])
  const [conditions, setConditions] = useState<DentalCondition[]>([])
  const [tariffs, setTariffs] = useState<DentalProcedureTariff[]>([])
  const [resolvedPatientName, setResolvedPatientName] = useState<string>(
    patientName !== "Patient" ? patientName : ""
  )
  const [resolvedPatientIdNumber, setResolvedPatientIdNumber] =
    useState<string>(
      patientIdentificationNumber ||
        (data as { document_number?: string; identification_number?: string })
          .document_number ||
        (data as { document_number?: string; identification_number?: string })
          .identification_number ||
        ""
    )
  const [resolvedLicenseCode, setResolvedLicenseCode] = useState<string>(
    practitionerLicenseCode
  )

  useEffect(() => {
    if (patientName && patientName !== "Patient") {
      setResolvedPatientName(patientName)
    }
  }, [patientName])

  useEffect(() => {
    if (patientIdentificationNumber) {
      setResolvedPatientIdNumber(patientIdentificationNumber)
    }
  }, [patientIdentificationNumber])

  useEffect(() => {
    if (practitionerLicenseCode) {
      setResolvedLicenseCode(practitionerLicenseCode)
    }
  }, [practitionerLicenseCode])

  useEffect(() => {
    if (savePulse !== "saved" && savePulse !== "error") return
    const timer = window.setTimeout(() => {
      setSavePulse(null)
    }, 1400)
    return () => window.clearTimeout(timer)
  }, [savePulse])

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

  const applySuitePayload = useCallback(
    (
      payload: {
        recRes: Awaited<ReturnType<typeof getDentalRecordByPatientAction>>
        sessRes: Awaited<ReturnType<typeof listOdontogramSessionsAction>>
        quotesRes: Awaited<ReturnType<typeof listDentalQuotesByPatientAction>>
        catRes: Awaited<ReturnType<typeof getDentalCatalogsAction>>
        idRes?: Awaited<ReturnType<typeof getPatientIdentificationAction>>
      },
      options?: { replaceEntries?: boolean }
    ) => {
      const { recRes, sessRes, quotesRes, catRes, idRes } = payload

      if (idRes?.success && idRes.data) {
        if (idRes.data.fullName) {
          setResolvedPatientName((prev) => prev || idRes.data!.fullName!)
        }
        if (idRes.data.identificationNumber) {
          setResolvedPatientIdNumber(
            (prev) => prev || idRes.data!.identificationNumber!
          )
        }
      }
      if (recRes.success && recRes.data) {
        setRecord(recRes.data)
      }
      if (sessRes.success && sessRes.data) {
        setSessions(sessRes.data)
        if (sessRes.data[0]?.entries?.length) {
          const latestEntries = sessRes.data[0].entries
          setEntries((prev) =>
            options?.replaceEntries || prev.length === 0 ? latestEntries : prev
          )
          setDentitionType(sessRes.data[0].dentition_type)
        } else if (options?.replaceEntries) {
          setEntries([])
        }
      }
      if (quotesRes.success && quotesRes.data) {
        setQuotes(quotesRes.data)
      }
      if (catRes.success && catRes.data) {
        setConditions(catRes.data.conditions)
        setTariffs(catRes.data.tariffs)
        if (catRes.data.conditions[0]) {
          const fallbackId = catRes.data.conditions[0].id
          setSelectedConditionId((prev) => prev || fallbackId)
        }
      }
    },
    []
  )

  const hydrateSuite = useCallback(
    async (options?: { replaceEntries?: boolean }) => {
      if (!patientId) return
      setLoadingSuite(true)
      try {
        const [recRes, sessRes, quotesRes, catRes, idRes] = await Promise.all([
          getDentalRecordByPatientAction(patientId),
          listOdontogramSessionsAction(patientId),
          listDentalQuotesByPatientAction(patientId),
          getDentalCatalogsAction("AR"),
          getPatientIdentificationAction(patientId),
        ])
        applySuitePayload(
          { recRes, sessRes, quotesRes, catRes, idRes },
          options
        )

        if (!practitionerLicenseCode) {
          const pracId =
            recRes.success && recRes.data
              ? (recRes.data as { practitioner_id?: string | null })
                  .practitioner_id
              : null
          if (pracId) {
            const licenses = await getLicensesByPractitionerServer(pracId)
            const activeOrVerified =
              licenses.find((l) => l.status === "VERIFIED") ?? licenses[0]
            if (activeOrVerified?.credential_code) {
              setResolvedLicenseCode(String(activeOrVerified.credential_code))
            }
          }
        }
      } finally {
        setLoadingSuite(false)
      }
    },
    [patientId, practitionerLicenseCode, applySuitePayload]
  )

  useEffect(() => {
    let active = true
    if (!patientId) return

    const run = async () => {
      setLoadingSuite(true)
      try {
        const [recRes, sessRes, quotesRes, catRes, idRes] = await Promise.all([
          getDentalRecordByPatientAction(patientId),
          listOdontogramSessionsAction(patientId),
          listDentalQuotesByPatientAction(patientId),
          getDentalCatalogsAction("AR"),
          getPatientIdentificationAction(patientId),
        ])

        if (!active) return
        applySuitePayload(
          { recRes, sessRes, quotesRes, catRes, idRes },
          { replaceEntries: true }
        )

        if (!practitionerLicenseCode) {
          const pracId =
            recRes.success && recRes.data
              ? (recRes.data as { practitioner_id?: string | null })
                  .practitioner_id
              : null
          if (pracId) {
            const licenses = await getLicensesByPractitionerServer(pracId)
            if (!active) return
            const activeOrVerified =
              licenses.find((l) => l.status === "VERIFIED") ?? licenses[0]
            if (activeOrVerified?.credential_code) {
              setResolvedLicenseCode(String(activeOrVerified.credential_code))
            }
          }
        }
      } finally {
        if (active) {
          setLoadingSuite(false)
        }
      }
    }

    void run()
    return () => {
      active = false
    }
  }, [patientId, practitionerLicenseCode, applySuitePayload])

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
    setSavePulse("saving")
    startTransition(async () => {
      const dentalRecordId = await handleEnsureRecord()
      if (!dentalRecordId) {
        setSavePulse("error")
        return
      }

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
        setSavePulse("error")
      } else {
        setFeedback({ type: "ok", msg: tDental("sessionSaved") })
        await hydrateSuite({ replaceEntries: true })
        setSavePulse("saved")
      }
    })
  }

  const conditionMap = new Map(conditions.map((c) => [c.id, c]))
  const isInitialLoading =
    loadingSuite && sessions.length === 0 && conditions.length === 0

  const isSavingOdontogram =
    savePulse === "saving" || (isPending && savePulse !== null)
  const odontogramBorderClass = isSavingOdontogram
    ? "rounded-xl border-2 border-primary/80 ring-2 ring-primary/25 animate-pulse transition-all duration-300"
    : savePulse === "saved"
      ? "rounded-xl border-2 border-emerald-500 ring-2 ring-emerald-500/20 transition-all duration-300"
      : savePulse === "error"
        ? "rounded-xl border-2 border-destructive ring-2 ring-destructive/20 transition-all duration-300"
        : "rounded-xl border border-transparent transition-all duration-300"

  return (
    <div className="space-y-5 text-sm text-foreground">
      {/* Legacy / Quick Summary Header */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-border/70 bg-card/60 p-3">
          <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {tDental("targetToothLabel")}
          </span>
          <p className="mt-1 font-medium text-foreground tabular-nums">
            {selectedTooth ?? data.tooth_number ?? tDental("generalInspection")}
          </p>
        </div>
        <div className="rounded-xl border border-border/70 bg-card/60 p-3">
          <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {tDental("procedureTypeLabel")}
          </span>
          <p className="mt-1 font-medium text-foreground">
            {data.procedure_type || tDental("routineCheckup")}
          </p>
        </div>
      </div>

      <div>
        <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {tDental("notesAndPlanLabel")}
        </span>
        <p className="mt-1.5 rounded-xl border border-border/70 bg-muted/40 p-3 text-foreground/90">
          {data.treatment_plan || notes || tDental("noObservations")}
        </p>
      </div>

      {/* Full Dental & Orthodontics Suite when patientId is supplied */}
      {patientId && (
        <div className="space-y-4 border-t border-border pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="Odontology suite sections"
              className="inline-flex flex-wrap gap-1 rounded-xl border border-border/70 bg-muted/60 p-1"
            >
              {(
                [
                  ["odontogram", tDental("odontogramTab")],
                  ["comparator", tDental("comparatorTab")],
                  ["orthodontics", tDental("orthodonticsTab")],
                  ["consents_quotes", tDental("consentsQuotesTab")],
                ] as const
              ).map(([tabKey, label]) => {
                const isActive = activeTab === tabKey
                return (
                  <button
                    key={tabKey}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() =>
                      startTransition(() => {
                        setActiveTab(tabKey)
                      })
                    }
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-all focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
                      isActive
                        ? "bg-background text-foreground shadow-xs ring-1 ring-border"
                        : "text-muted-foreground hover:bg-background/50 hover:text-foreground"
                    }`}
                  >
                    {label}
                  </button>
                )
              })}
            </div>

            <div className="flex items-center gap-2">
              {!canMutate && (
                <span className="rounded-md border border-border bg-muted/70 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                  Read-only
                </span>
              )}
              {loadingSuite && (
                <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-primary" />
                  {tCommon("loading")}
                </span>
              )}
            </div>
          </div>

          {isInitialLoading ? (
            <OdontogramSuiteSkeleton />
          ) : (
            <div
              aria-busy={loadingSuite || isPending}
              className={`space-y-4 transition-opacity ${
                loadingSuite ? "opacity-75" : "opacity-100"
              }`}
            >
              {activeTab === "odontogram" && (
                <div className="space-y-4">
                  {/* Controls Bar (Write access only) */}
                  {canMutate && (
                    <div className="grid gap-3 rounded-xl border border-border bg-card p-4 shadow-2xs md:grid-cols-5">
                      <label className="space-y-1">
                        <span className="text-xs font-medium text-muted-foreground">
                          {tDental("dentition")}
                        </span>
                        <select
                          value={dentitionType}
                          onChange={(e) =>
                            setDentitionType(e.target.value as DentitionType)
                          }
                          className={CONTROL_CLASS + " w-full"}
                        >
                          <option value="PERMANENT">
                            {tDental("dentitionPermanent")}
                          </option>
                          <option value="DECIDUOUS">
                            {tDental("dentitionDeciduous")}
                          </option>
                          <option value="MIXED">
                            {tDental("dentitionMixed")}
                          </option>
                        </select>
                      </label>

                      <label className="space-y-1">
                        <span className="text-xs font-medium text-muted-foreground">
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
                          className={CONTROL_CLASS + " w-full tabular-nums"}
                        />
                      </label>

                      <label className="space-y-1">
                        <span className="text-xs font-medium text-muted-foreground">
                          {tDental("condition")}
                        </span>
                        <select
                          value={selectedConditionId}
                          onChange={(e) =>
                            setSelectedConditionId(e.target.value)
                          }
                          className={CONTROL_CLASS + " w-full"}
                        >
                          {conditions.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.code} -{" "}
                              {locale === "es" ? c.name_es : c.name_en}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="space-y-1">
                        <span className="text-xs font-medium text-muted-foreground">
                          {tDental("status")}
                        </span>
                        <select
                          value={findingStatus}
                          onChange={(e) =>
                            setFindingStatus(
                              e.target.value as DentalFindingStatus
                            )
                          }
                          className={CONTROL_CLASS + " w-full"}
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
                          className="w-full rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground shadow-2xs transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {tDental("applyFinding")}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className={odontogramBorderClass}>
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
                  </div>

                  {/* Active Session Entries */}
                  <div className="rounded-xl border border-border bg-card p-4 shadow-2xs">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                        {tDental("sessionFindings")} ({entries.length})
                      </span>
                      {canMutate && (
                        <input
                          type="text"
                          value={findingNotes}
                          onChange={(e) => setFindingNotes(e.target.value)}
                          placeholder={tDental("findingNotePlaceholder")}
                          className={CONTROL_CLASS + " w-60 py-1"}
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
                              className="inline-flex items-center gap-2 rounded-full border border-border bg-muted/60 px-3 py-1 text-xs text-foreground"
                            >
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/15 dark:ring-white/20"
                                style={{
                                  backgroundColor: cond?.color_hex ?? "#ef4444",
                                }}
                              />
                              <strong className="tabular-nums">
                                {entry.tooth_fdi}
                              </strong>
                              <span className="text-muted-foreground">
                                [{entry.surface}]
                              </span>
                              <span>{cond?.code ?? entry.condition_id}</span>
                              <span className="text-[10px] text-muted-foreground">
                                ({entry.status})
                              </span>
                              {canMutate && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveEntry(idx)}
                                  className="rounded-full px-0.5 text-muted-foreground transition-colors hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                                  aria-label={tDental("removeFinding")}
                                >
                                  x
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
                      <div className="grid gap-3 rounded-xl border border-border bg-card p-4 shadow-2xs md:grid-cols-3">
                        <input
                          type="text"
                          value={diagnosisSummary}
                          onChange={(e) => setDiagnosisSummary(e.target.value)}
                          placeholder={tForm("diagnosisPlaceholder")}
                          className={CONTROL_CLASS}
                        />
                        <input
                          type="text"
                          value={sessionNotes}
                          onChange={(e) => setSessionNotes(e.target.value)}
                          placeholder={tForm("clinicalNotesPlaceholder")}
                          className={CONTROL_CLASS}
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={sessionPrice}
                            onChange={(e) =>
                              setSessionPrice(Number(e.target.value))
                            }
                            placeholder={tForm("priceLabel")}
                            className={CONTROL_CLASS + " w-24 tabular-nums"}
                          />
                          <select
                            value={sessionCurrency}
                            onChange={(e) =>
                              setSessionCurrency(e.target.value as CurrencyCode)
                            }
                            className={CONTROL_CLASS}
                          >
                            <option value="USD">USD</option>
                            <option value="USDT">USDT</option>
                            <option value="USDC">USDC</option>
                            <option value="ARS">ARS</option>
                            <option value="VES">VES</option>
                            <option value="COP">COP</option>
                          </select>
                          <label className="flex cursor-pointer items-center gap-1.5 text-xs text-foreground">
                            <input
                              type="checkbox"
                              checked={sessionPaid}
                              onChange={(e) => setSessionPaid(e.target.checked)}
                              className="h-3.5 w-3.5 rounded border-input accent-primary"
                            />
                            {tDental("paidShort")}
                          </label>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <div>
                          {feedback && (
                            <span
                              className={`text-xs font-medium ${
                                feedback.type === "ok"
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-destructive dark:text-rose-400"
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
                          className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-2xs transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {isPending
                            ? tCommon("loading")
                            : tDental("saveSession")}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}

              {activeTab === "comparator" && (
                <Suspense fallback={<SubTabSkeleton />}>
                  <SessionComparator
                    sessions={sessions}
                    conditions={conditions}
                    locale={locale}
                  />
                </Suspense>
              )}

              {activeTab === "orthodontics" && record && (
                <Suspense fallback={<SubTabSkeleton />}>
                  <fieldset disabled={!canMutate} className="space-y-4">
                    <OrthodonticWorkupForm
                      record={record}
                      patientId={patientId}
                      locale={locale}
                      onSaved={() => void hydrateSuite()}
                    />
                  </fieldset>
                </Suspense>
              )}

              {activeTab === "orthodontics" && !record && (
                <div className="rounded-xl border border-border bg-card p-6 text-xs text-muted-foreground">
                  {tDental("requiresRecordForOrtho")}
                </div>
              )}

              {activeTab === "consents_quotes" && record && (
                <Suspense fallback={<SubTabSkeleton />}>
                  <fieldset disabled={!canMutate} className="space-y-4">
                    <ConsentAndQuotesPanel
                      dentalRecordId={record.id}
                      patientId={patientId}
                      defaultPatientName={resolvedPatientName || patientName}
                      defaultIdentificationNumber={resolvedPatientIdNumber}
                      defaultPractitionerName={practitionerName}
                      defaultPractitionerLicenseCode={resolvedLicenseCode}
                      consents={record.consents ?? []}
                      quotes={quotes}
                      tariffs={tariffs}
                      locale={locale}
                      onUpdated={() => void hydrateSuite()}
                    />
                  </fieldset>
                </Suspense>
              )}

              {activeTab === "consents_quotes" && !record && (
                <div className="rounded-xl border border-border bg-card p-6 text-xs text-muted-foreground">
                  {tDental("requiresRecordForConsentsQuotes")}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
