"use client"

/**
 * @file odontology-view.tsx
 * @description Modular Clinical Odontology & Orthodontics workspace orchestrator.
 * Composes `DentalContextStrip`, `DentalSuiteTabsBar`, `DentalReportFormDialog`,
 * and 5 separated tab views:
 * - Tab 1: `DentalOdontogramTab` (FDI Odontogram + `DentalSessionBillingCard` + `DentalSavedSessionsCard`)
 * - Tab 2: `SessionComparator` (lazy)
 * - Tab 3: `OrthodonticWorkupForm` (lazy)
 * - Tab 4: `DentalQuotesPanel` (lazy)
 * - Tab 5: `DentalConsentsPanel` (lazy)
 */

import React, {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
  useTransition,
} from "react"
import { useLocale, useTranslations } from "next-intl"
import { FilePlus2 } from "lucide-react"
import { FileTypeIcon } from "@/components/common/file-type-icon"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import { VitalisIcon, type VitalisIconName } from "@/components/ui/vitalis-icon"
import { DentalContextStrip } from "@/components/dental/dental-context-strip"
import { ClinicalAcronymTooltip } from "@/components/dental/clinical-acronym-tooltip"
import { DentalSuiteTabsBar } from "@/components/dental/dental-suite-tabs-bar"
import { DentalOdontogramTab } from "@/components/dental/dental-odontogram-tab"
import {
  DentalReportFormDialog,
  type DentalReportSessionSeed,
} from "@/components/dental/dental-report-form-dialog"
import {
  roundCurrency,
  toOdontologyCurrency,
  type EditableSessionLine,
  type SavePulseState,
  type SuiteTab,
} from "@/components/dental/dental-suite-shared"
import type { DraftBillingAdjustment } from "@/components/dental/billing-adjustments-editor"
import { calculateBillingWithAdjustments } from "@/lib/financial/billing-adjustments"
import {
  getDentalRecordByPatientAction,
  getPatientIdentificationAction,
  upsertDentalRecordAction,
} from "@/app/actions/dental-records"
import {
  getDentalBillingPartnersAction,
  getDentalCatalogsAction,
  listOdontogramSessionsAction,
  saveDentalSessionAction,
} from "@/app/actions/dental-odontogram"
import {
  getDentalPracticeBillingContextAction,
  type DentalPracticeBillingContext,
} from "@/app/actions/practices"
import { listDentalQuotesByPatientAction } from "@/app/actions/dental-quotes"
import { getLicensesByPractitionerServer } from "@/app/actions/practitioner-licenses"
import {
  createAppointmentAction,
  listPatientAppointmentsForOdontologyAction,
  type PatientOdontologyAppointmentOption,
} from "@/app/actions/appointments"
import type { GeneralOrOdontologyMetadata } from "@/lib/types/dashboard"
import type {
  CurrencyCode,
  DentalBillingPartnerOption,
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
import type { PaymentMethodType } from "@/lib/types/financial"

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
const DentalQuotesPanel = lazy(() =>
  import("@/components/dental/dental-quotes-panel").then((m) => ({
    default: m.DentalQuotesPanel,
  }))
)
const DentalConsentsPanel = lazy(() =>
  import("@/components/dental/dental-consents-panel").then((m) => ({
    default: m.DentalConsentsPanel,
  }))
)
const PeriodontogramPanel = lazy(() =>
  import("@/components/dental/periodontogram-panel").then((m) => ({
    default: m.PeriodontogramPanel,
  }))
)
const DentalSessionsManagerPanel = lazy(() =>
  import("@/components/dental/dental-sessions-manager-panel").then((m) => ({
    default: m.DentalSessionsManagerPanel,
  }))
)

function OdontogramSuiteSkeleton() {
  return (
    <div aria-busy="true" aria-live="polite" className="space-y-4">
      <div className="grid gap-3 rounded-xl border border-border bg-card p-4 shadow-2xs md:grid-cols-5">
        {Array.from({ length: 5 }).map((_, idx) => (
          <Skeleton key={idx} className="h-14 rounded-lg" />
        ))}
      </div>

      <div className="space-y-3 rounded-xl border border-border bg-muted/40 p-4">
        <Skeleton className="mx-auto h-4 w-48" />
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
          {Array.from({ length: 16 }).map((_, idx) => (
            <Skeleton key={idx} className="h-16 rounded-lg" />
          ))}
        </div>
      </div>

      <Skeleton className="h-20 rounded-xl" />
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
      <Skeleton className="h-5 w-44" />
      <div className="grid gap-4 md:grid-cols-2">
        <Skeleton className="h-32 rounded-lg" />
        <Skeleton className="h-32 rounded-lg" />
      </div>
    </div>
  )
}

function EmptyRecordNoticeCard({
  iconName,
  borderClass,
  message,
}: {
  iconName: VitalisIconName
  borderClass: string
  message: string
}) {
  return (
    <Card className={`border-t-2 shadow-2xs ${borderClass}`}>
      <CardContent className="flex items-center gap-3 p-6 text-xs text-muted-foreground sm:text-sm">
        <VitalisIcon name={iconName} size="md" />
        <p>{message}</p>
      </CardContent>
    </Card>
  )
}

export interface OdontologyViewProps {
  metadata?: GeneralOrOdontologyMetadata
  notes?: string
  patientId?: string
  appointmentId?: string
  patientName?: string
  patientIdentificationNumber?: string
  practitionerName?: string
  practitionerLicenseCode?: string
  canMutate?: boolean
  locale?: "en" | "es"
}

export function OdontologyView({
  metadata,
  notes,
  patientId,
  appointmentId,
  patientName,
  patientIdentificationNumber = "",
  practitionerName,
  practitionerLicenseCode = "",
  canMutate = true,
  locale: propLocale,
}: OdontologyViewProps) {
  const activeLocale = useLocale()
  const locale: "en" | "es" =
    propLocale ?? (activeLocale === "es" ? "es" : "en")
  const tForm = useTranslations("ClinicalRecordForm")
  const tDental = useTranslations("DentalSuite")

  const dateFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale === "es" ? "es-AR" : "en-US", {
        dateStyle: "medium",
      }),
    [locale]
  )

  const fallbackPatientName = patientName || tDental("defaultPatientName")
  const fallbackPractitionerName =
    practitionerName || tDental("defaultPractitionerName")

  const data = metadata ?? {}
  const [activeTab, setActiveTab] = useState<SuiteTab>("odontogram")
  const [isPending, startTransition] = useTransition()
  const [loadingSuite, setLoadingSuite] = useState(false)
  const [creatingAppointment, setCreatingAppointment] = useState(false)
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
  const [partners, setPartners] = useState<DentalBillingPartnerOption[]>([])
  const [patientDefaultPartnerId, setPatientDefaultPartnerId] = useState<
    string | null
  >(null)
  const [practiceContext, setPracticeContext] =
    useState<DentalPracticeBillingContext>({
      practices: [],
      defaultPracticeId: null,
      inventoryItems: [],
      discountCodes: [],
    })
  const [selectedPracticeId, setSelectedPracticeId] = useState<string>("")
  const [selectedInventoryItemId, setSelectedInventoryItemId] =
    useState<string>("")
  const [sessionAdjustments, setSessionAdjustments] = useState<
    DraftBillingAdjustment[]
  >([])
  const [patientAppointments, setPatientAppointments] = useState<
    PatientOdontologyAppointmentOption[]
  >([])
  const [selectedAppointmentId, setSelectedAppointmentId] = useState<string>(
    appointmentId ?? ""
  )

  const [resolvedPatientName, setResolvedPatientName] =
    useState<string>(fallbackPatientName)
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

  const [reportDialog, setReportDialog] = useState<{
    open: boolean
    seed: DentalReportSessionSeed | null
  }>({ open: false, seed: null })

  useEffect(() => {
    if (appointmentId) setSelectedAppointmentId(appointmentId)
  }, [appointmentId])

  useEffect(() => {
    if (patientName) setResolvedPatientName(patientName)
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
    const timer = window.setTimeout(() => setSavePulse(null), 1400)
    return () => window.clearTimeout(timer)
  }, [savePulse])

  // Odontogram charting state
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

  // Session billing, budget & partner state
  const [selectedQuoteId, setSelectedQuoteId] = useState<string>("")
  const [appointmentBasePrice, setAppointmentBasePrice] = useState<number>(0)
  const [sessionItems, setSessionItems] = useState<EditableSessionLine[]>([])
  const [sessionCurrency, setSessionCurrency] = useState<CurrencyCode>("USD")
  const [sessionPaid, setSessionPaid] = useState<boolean>(false)
  const [sessionPartnerId, setSessionPartnerId] = useState<string>("")
  const [sessionCoveragePct, setSessionCoveragePct] = useState<number>(0)
  const [sessionPaymentMethod, setSessionPaymentMethod] = useState<string>("")

  // Quick-add procedure / material controls
  const [selectedSessionTariffId, setSelectedSessionTariffId] =
    useState<string>("")
  const [customItemCode, setCustomItemCode] = useState("MAT-01")
  const [customItemDesc, setCustomItemDesc] = useState("")
  const [customItemQty, setCustomItemQty] = useState(1)
  const [customItemUnitPrice, setCustomItemUnitPrice] = useState(0)

  const defaultDiagnosisLabel =
    data.procedure_type || tDental("defaultDiagnosis")

  const billingTotals = useMemo(() => {
    const safeBase = Math.max(0, Number(appointmentBasePrice) || 0)
    const itemsSubtotal = roundCurrency(
      sessionItems.reduce(
        (acc, item) =>
          acc + Math.max(1, item.quantity) * Math.max(0, item.unitPrice),
        0
      )
    )
    const grossTotal = roundCurrency(safeBase + itemsSubtotal)
    const effectiveCoverage = sessionPartnerId
      ? Math.min(100, Math.max(0, Number(sessionCoveragePct) || 0))
      : 0
    const adjSummary = calculateBillingWithAdjustments({
      grossTotal,
      adjustments: sessionAdjustments.map((a) => ({
        id: a.localId,
        discountCodeId: a.discountCodeId ?? null,
        code: a.code ?? null,
        voucherReference: a.voucherReference ?? null,
        label: a.label,
        adjustmentType: a.adjustmentType,
        discountMode: a.discountMode,
        discountValue: a.discountValue,
        reason: a.reason ?? null,
      })),
      isCorporateBilling: Boolean(sessionPartnerId),
      partnerCoveragePct: effectiveCoverage,
    })
    return {
      appointmentBase: safeBase,
      itemsSubtotal,
      grossTotal,
      discountTotal: adjSummary.discountTotal,
      donationWaiverTotal: adjSummary.donationWaiverTotal,
      totalAdjustments: adjSummary.totalAdjustments,
      netBillableTotal: adjSummary.netBillableTotal,
      isNonMonetary: adjSummary.isNonMonetary,
      appliedAdjustments: adjSummary.appliedAdjustments,
      effectiveCoverage,
      partnerAmount: adjSummary.partnerCoverageAmount,
      patientCopay: adjSummary.patientCopayAmount,
    }
  }, [
    appointmentBasePrice,
    sessionItems,
    sessionAdjustments,
    sessionPartnerId,
    sessionCoveragePct,
  ])

  const applyAppointmentAutofill = useCallback(
    (apt: PatientOdontologyAppointmentOption) => {
      setAppointmentBasePrice(Number(apt.price ?? 0))
      setSessionCurrency(toOdontologyCurrency(apt.currency))
      setSessionPaid(Boolean(apt.isPaid))
      if (
        apt.serviceType &&
        apt.serviceType !== "APPOINTMENT" &&
        (!diagnosisSummary || diagnosisSummary === defaultDiagnosisLabel)
      ) {
        setDiagnosisSummary(apt.serviceType)
      }
    },
    [diagnosisSummary, defaultDiagnosisLabel]
  )

  const handleAppointmentSelectChange = (nextAppointmentId: string) => {
    setSelectedAppointmentId(nextAppointmentId)
    if (!nextAppointmentId) return
    const matched = patientAppointments.find((a) => a.id === nextAppointmentId)
    if (matched) applyAppointmentAutofill(matched)
  }

  useEffect(() => {
    if (!selectedAppointmentId || patientAppointments.length === 0) return
    const matched = patientAppointments.find(
      (a) => a.id === selectedAppointmentId
    )
    if (
      matched &&
      appointmentBasePrice === 0 &&
      sessionItems.length === 0 &&
      !sessionPaid
    ) {
      applyAppointmentAutofill(matched)
    }
  }, [
    selectedAppointmentId,
    patientAppointments,
    appointmentBasePrice,
    sessionItems.length,
    sessionPaid,
    applyAppointmentAutofill,
  ])

  const loadPatientAppointments = useCallback(
    async (targetPatientId: string) => {
      try {
        const rows =
          await listPatientAppointmentsForOdontologyAction(targetPatientId)
        setPatientAppointments(rows)
      } catch {
        // Optional appointment list fallback
      }
    },
    []
  )

  const applySuitePayload = useCallback(
    (
      payload: {
        recRes: Awaited<ReturnType<typeof getDentalRecordByPatientAction>>
        sessRes: Awaited<ReturnType<typeof listOdontogramSessionsAction>>
        quotesRes: Awaited<ReturnType<typeof listDentalQuotesByPatientAction>>
        catRes: Awaited<ReturnType<typeof getDentalCatalogsAction>>
        idRes?: Awaited<ReturnType<typeof getPatientIdentificationAction>>
        partnersRes?: Awaited<ReturnType<typeof getDentalBillingPartnersAction>>
        practiceRes?: Awaited<
          ReturnType<typeof getDentalPracticeBillingContextAction>
        >
      },
      options?: { replaceEntries?: boolean }
    ) => {
      const {
        recRes,
        sessRes,
        quotesRes,
        catRes,
        idRes,
        partnersRes,
        practiceRes,
      } = payload

      if (practiceRes?.success && practiceRes.data) {
        setPracticeContext(practiceRes.data)
        if (practiceRes.data.defaultPracticeId) {
          setSelectedPracticeId(
            (prev) => prev || practiceRes.data!.defaultPracticeId!
          )
        }
        if (practiceRes.data.inventoryItems[0]) {
          const firstInvId = practiceRes.data.inventoryItems[0].id
          setSelectedInventoryItemId((prev) => prev || firstInvId)
        }
      }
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
      if (partnersRes?.success && partnersRes.data) {
        setPartners(partnersRes.data.partners)
        setPatientDefaultPartnerId(partnersRes.data.patientPartnerId)
        if (partnersRes.data.patientPartnerId) {
          setSessionPartnerId(
            (prev) => prev || partnersRes.data!.patientPartnerId!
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
        if (catRes.data.tariffs[0]) {
          const fallbackTariffId = catRes.data.tariffs[0].id
          setSelectedSessionTariffId((prev) => prev || fallbackTariffId)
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
        const [
          recRes,
          sessRes,
          quotesRes,
          catRes,
          idRes,
          partnersRes,
          practiceRes,
        ] = await Promise.all([
          getDentalRecordByPatientAction(patientId),
          listOdontogramSessionsAction(patientId),
          listDentalQuotesByPatientAction(patientId),
          getDentalCatalogsAction("AR"),
          getPatientIdentificationAction(patientId),
          getDentalBillingPartnersAction(patientId),
          getDentalPracticeBillingContextAction(selectedPracticeId || null),
          loadPatientAppointments(patientId),
        ])
        applySuitePayload(
          {
            recRes,
            sessRes,
            quotesRes,
            catRes,
            idRes,
            partnersRes,
            practiceRes,
          },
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
    [
      patientId,
      practitionerLicenseCode,
      selectedPracticeId,
      applySuitePayload,
      loadPatientAppointments,
    ]
  )

  useEffect(() => {
    let active = true
    if (!patientId) return

    setRecord(null)
    setSessions([])
    setQuotes([])
    setEntries([])
    if (!appointmentId) setSelectedAppointmentId("")

    const run = async () => {
      setLoadingSuite(true)
      try {
        const [
          recRes,
          sessRes,
          quotesRes,
          catRes,
          idRes,
          partnersRes,
          practiceRes,
        ] = await Promise.all([
          getDentalRecordByPatientAction(patientId),
          listOdontogramSessionsAction(patientId),
          listDentalQuotesByPatientAction(patientId),
          getDentalCatalogsAction("AR"),
          getPatientIdentificationAction(patientId),
          getDentalBillingPartnersAction(patientId),
          getDentalPracticeBillingContextAction(),
          loadPatientAppointments(patientId),
        ])

        if (!active) return
        applySuitePayload(
          {
            recRes,
            sessRes,
            quotesRes,
            catRes,
            idRes,
            partnersRes,
            practiceRes,
          },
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
        if (active) setLoadingSuite(false)
      }
    }

    void run()
    return () => {
      active = false
    }
  }, [
    patientId,
    appointmentId,
    practitionerLicenseCode,
    applySuitePayload,
    loadPatientAppointments,
  ])

  const conditionMap = useMemo(
    () => new Map(conditions.map((c) => [c.id, c])),
    [conditions]
  )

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

  const handleApplyQuoteAsBase = useCallback(
    (quote: DentalTreatmentQuote, switchToOdontogram = false) => {
      setSelectedQuoteId(quote.id)
      setSessionCurrency(toOdontologyCurrency(quote.currency))
      if (quote.partner_id) setSessionPartnerId(quote.partner_id)
      if (quote.gross_amount > 0 && quote.partner_coverage_amount > 0) {
        const inferredPct = Math.round(
          (quote.partner_coverage_amount / quote.gross_amount) * 100
        )
        setSessionCoveragePct(Math.min(100, Math.max(0, inferredPct)))
      }
      const mappedItems: EditableSessionLine[] = (quote.items ?? []).map(
        (item, idx) => ({
          localId: item.id ?? `quote-${quote.id}-${idx}`,
          source: "QUOTE_ITEM",
          quoteItemId: item.id ?? null,
          tariffId: item.tariff_id ?? null,
          code: item.procedure_code,
          description: item.description,
          toothFdi: item.tooth_fdi ?? null,
          surface: item.surface ?? null,
          quantity: Math.max(1, Number(item.quantity ?? 1)),
          unitPrice: Math.max(0, Number(item.unit_price ?? 0)),
          unitCost: Math.max(0, Number(item.unit_cost ?? 0)),
        })
      )
      setSessionItems(mappedItems)
      setFeedback({
        type: "ok",
        msg: tDental("budgetAppliedToSessionMessage", {
          quoteNumber: quote.quote_number,
        }),
      })
      if (switchToOdontogram) setActiveTab("odontogram")
    },
    [tDental]
  )

  const handleSelectBaseQuote = (nextQuoteId: string) => {
    setSelectedQuoteId(nextQuoteId)
    if (!nextQuoteId) return
    const matched = quotes.find((q) => q.id === nextQuoteId)
    if (matched) handleApplyQuoteAsBase(matched, false)
  }

  const handlePracticeChange = (nextId: string) => {
    setSelectedPracticeId(nextId)
    void getDentalPracticeBillingContextAction(nextId || null).then((res) => {
      if (res.success && res.data) {
        setPracticeContext(res.data)
        if (res.data.inventoryItems[0]) {
          setSelectedInventoryItemId(res.data.inventoryItems[0].id)
        }
      }
    })
  }

  const handleSessionPartnerChange = (nextPartnerId: string) => {
    setSessionPartnerId(nextPartnerId)
    if (!nextPartnerId) {
      setSessionCoveragePct(0)
    } else if (sessionCoveragePct === 0) {
      setSessionCoveragePct(50)
    }
  }

  const handleAddSessionInventoryItem = () => {
    const matched =
      practiceContext.inventoryItems.find(
        (item) => item.id === selectedInventoryItemId
      ) ?? practiceContext.inventoryItems[0]
    if (!matched) return
    const isSoftware =
      matched.item_type === "SOFTWARE_FEE" ||
      matched.item_type === "EQUIPMENT_USAGE" ||
      matched.item_type === "SESSION_OVERHEAD"
    setSessionItems((prev) => [
      ...prev,
      {
        localId: `inv-${matched.id}-${Date.now()}`,
        source: isSoftware ? "SOFTWARE_FEE" : "INVENTORY",
        inventoryItemId: matched.practice_id ? matched.id : null,
        itemType: matched.item_type,
        tariffId: null,
        code: matched.sku,
        description: locale === "es" ? matched.name_es : matched.name_en,
        toothFdi: null,
        surface: null,
        quantity: 1,
        unitPrice: Number(matched.suggested_unit_price ?? 0),
        unitCost: Number(matched.unit_cost ?? 0),
      },
    ])
  }

  const handleAddSessionTariffItem = () => {
    const tariff = tariffs.find((t) => t.id === selectedSessionTariffId)
    if (!tariff) return
    setSessionItems((prev) => [
      ...prev,
      {
        localId: `tariff-${tariff.id}-${Date.now()}`,
        source: "TARIFF",
        tariffId: tariff.id,
        code: tariff.internal_code,
        description: locale === "es" ? tariff.name_es : tariff.name_en,
        toothFdi: selectedTooth ?? null,
        surface: selectedSurface ?? null,
        quantity: 1,
        unitPrice: Number(tariff.unit_price ?? 0),
        unitCost: Number(tariff.unit_cost ?? 0),
      },
    ])
  }

  const handleSuggestItemsFromOdontogram = () => {
    if (entries.length === 0) {
      setFeedback({
        type: "err",
        msg: tDental("noOdontogramSuggestionsMessage"),
      })
      return
    }
    const tariffByCode = new Map(
      tariffs.map((t) => [t.internal_code.toUpperCase(), t])
    )
    const additions: EditableSessionLine[] = []
    entries.forEach((entry, idx) => {
      const cond = conditionMap.get(entry.condition_id)
      const defaultCode = cond?.default_procedure_code?.toUpperCase()
      const matchedTariff = defaultCode ? tariffByCode.get(defaultCode) : null
      if (matchedTariff) {
        additions.push({
          localId: `suggest-${entry.tooth_fdi}-${idx}-${Date.now()}`,
          source: "TARIFF",
          tariffId: matchedTariff.id,
          code: matchedTariff.internal_code,
          description: `${locale === "es" ? matchedTariff.name_es : matchedTariff.name_en} (#${entry.tooth_fdi})`,
          toothFdi: entry.tooth_fdi,
          surface: entry.surface,
          quantity: 1,
          unitPrice: Number(matchedTariff.unit_price ?? 0),
          unitCost: Number(matchedTariff.unit_cost ?? 0),
        })
      } else if (cond) {
        additions.push({
          localId: `suggest-cond-${entry.tooth_fdi}-${idx}-${Date.now()}`,
          source: "CUSTOM",
          tariffId: null,
          code: cond.code,
          description: `${locale === "es" ? cond.name_es : cond.name_en} (#${entry.tooth_fdi})`,
          toothFdi: entry.tooth_fdi,
          surface: entry.surface,
          quantity: 1,
          unitPrice: 0,
        })
      }
    })
    if (additions.length === 0) {
      setFeedback({
        type: "err",
        msg: tDental("noOdontogramSuggestionsMessage"),
      })
      return
    }
    setSessionItems((prev) => [...prev, ...additions])
    setFeedback({
      type: "ok",
      msg: tDental("suggestedItemsAddedMessage", { count: additions.length }),
    })
  }

  const handleAddCustomSessionItem = () => {
    if (!customItemDesc.trim()) return
    setSessionItems((prev) => [
      ...prev,
      {
        localId: `mat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        source: "MATERIAL",
        tariffId: null,
        code: customItemCode.trim() || "MAT-01",
        description: customItemDesc.trim(),
        toothFdi: null,
        surface: null,
        quantity: Math.max(1, Number(customItemQty) || 1),
        unitPrice: Math.max(0, Number(customItemUnitPrice) || 0),
      },
    ])
    setCustomItemDesc("")
    setCustomItemQty(1)
    setCustomItemUnitPrice(0)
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

  const handleOpenNewReport = async (
    session?: OdontogramSessionRecord | null
  ) => {
    if (!patientId) return
    if (!canMutate) {
      setFeedback({
        type: "err",
        msg:
          locale === "es"
            ? "No tienes permisos para crear informes."
            : "You do not have permission to create reports.",
      })
      return
    }

    const dentalRecordId = await handleEnsureRecord()
    if (!dentalRecordId) {
      setFeedback(
        (prev) =>
          prev ?? {
            type: "err",
            msg:
              locale === "es"
                ? "No se pudo inicializar el expediente odontológico."
                : "Could not initialize dental record.",
          }
      )
      return
    }

    const nextSessionNumber =
      session?.session_number ?? (sessions[0]?.session_number ?? 0) + 1
    const defaultSpecialty =
      record?.specialty === "ORTHODONTICS" ? "ORTHODONTICS" : "DENTISTRY"

    setReportDialog({
      open: true,
      seed: {
        session: session ?? null,
        sessionNumber: nextSessionNumber,
        defaultSpecialty,
        practiceId: selectedPracticeId || session?.practice_id || null,
        appointmentId:
          session?.appointment_id ?? (selectedAppointmentId || null),
      },
    })
  }

  const handleCreateAndLinkAppointment = async () => {
    if (!patientId || !canMutate || creatingAppointment) return
    setCreatingAppointment(true)
    setFeedback(null)
    try {
      const created = await createAppointmentAction({
        patientId,
        serviceType: "APPOINTMENT",
        status: "SCHEDULED",
        scheduledAt: new Date().toISOString(),
        price: billingTotals.netBillableTotal,
        currency: sessionCurrency,
        isPaid: sessionPaid || billingTotals.isNonMonetary,
        partnerId: sessionPartnerId || null,
        practiceId: selectedPracticeId || null,
      })

      if (!created.success || !created.data) {
        setFeedback({
          type: "err",
          msg: created.error ?? tDental("createAppointmentError"),
        })
        return
      }

      const newApt = created.data
      setPatientAppointments((prev) => [
        {
          id: newApt.id,
          scheduledAt: newApt.scheduledAt,
          status: newApt.status,
          serviceType: newApt.serviceType,
          price: newApt.price,
          currency: toOdontologyCurrency(newApt.currency),
          isPaid: newApt.isPaid,
        },
        ...prev,
      ])
      setSelectedAppointmentId(newApt.id)
      setFeedback({
        type: "ok",
        msg: tDental("appointmentCreatedAndLinked"),
      })
    } finally {
      setCreatingAppointment(false)
    }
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

      const hasBillingPayload =
        billingTotals.grossTotal > 0 ||
        Boolean(selectedAppointmentId) ||
        Boolean(selectedQuoteId) ||
        sessionItems.length > 0 ||
        sessionAdjustments.length > 0 ||
        sessionPaid

      const res = await saveDentalSessionAction({
        dentalRecordId,
        patientId,
        practiceId: selectedPracticeId || null,
        appointmentId: selectedAppointmentId || null,
        quoteId: selectedQuoteId || null,
        specialty: record?.specialty ?? "DENTISTRY",
        dentitionType,
        diagnosisSummary:
          diagnosisSummary.trim() || tDental("defaultDiagnosis"),
        sessionNotes,
        entries,
        billing: hasBillingPayload
          ? {
              appointmentBasePrice: billingTotals.appointmentBase,
              price: billingTotals.grossTotal,
              currency: sessionCurrency,
              isPaid: sessionPaid || billingTotals.isNonMonetary,
              paymentMethod: sessionPaymentMethod
                ? (sessionPaymentMethod as PaymentMethodType)
                : null,
              partnerId: sessionPartnerId || null,
              isCorporateBilling: Boolean(sessionPartnerId),
              partnerCoveragePct: billingTotals.effectiveCoverage,
              items: sessionItems.map((item) => ({
                id: item.localId,
                source: item.source,
                quoteItemId: item.quoteItemId ?? null,
                tariffId: item.tariffId ?? null,
                inventoryItemId: item.inventoryItemId ?? null,
                itemType: item.itemType ?? null,
                code: item.code,
                description: item.description,
                toothFdi: item.toothFdi ?? null,
                surface: item.surface ?? null,
                quantity: Math.max(1, item.quantity),
                unitPrice: Math.max(0, item.unitPrice),
                unitCost: Math.max(0, item.unitCost ?? 0),
              })),
              adjustments: sessionAdjustments.map((adj) => ({
                id: adj.localId,
                discountCodeId: adj.discountCodeId ?? null,
                code: adj.code ?? null,
                voucherReference: adj.voucherReference ?? null,
                label: adj.label,
                adjustmentType: adj.adjustmentType,
                discountMode: adj.discountMode,
                discountValue: adj.discountValue,
                reason: adj.reason ?? null,
              })),
            }
          : undefined,
      })

      if (!res.success) {
        setFeedback({ type: "err", msg: res.error ?? tForm("toastError") })
        setSavePulse("error")
      } else {
        const warnings = res.data?.inventoryWarnings ?? []
        if (warnings.length > 0) {
          const summaryList = warnings
            .map((w) => `${w.sku} (${w.requested}/${w.available})`)
            .join(", ")
          setFeedback({
            type: "err",
            msg: tDental("sessionSavedWithStockWarning", {
              items: summaryList,
            }),
          })
        } else {
          setFeedback({ type: "ok", msg: tDental("sessionSaved") })
        }
        await hydrateSuite({ replaceEntries: true })
        setSavePulse("saved")
      }
    })
  }

  const isInitialLoading =
    loadingSuite && sessions.length === 0 && conditions.length === 0

  const unpaidSessionsCount = useMemo(
    () =>
      sessions.filter(
        (s) =>
          !s.billing_summary?.is_paid && !s.billing_summary?.is_non_monetary
      ).length,
    [sessions]
  )

  const handleCreateAppointmentForSavedSession = async (
    sess: OdontogramSessionRecord
  ): Promise<string | null> => {
    if (!patientId || !canMutate) return null
    const summary = sess.billing_summary
    const netAmount = Number(
      summary?.net_billable_total ?? summary?.gross_total ?? 0
    )
    const created = await createAppointmentAction({
      patientId,
      serviceType: "APPOINTMENT",
      status: "COMPLETED",
      scheduledAt: sess.recorded_at || new Date().toISOString(),
      price: netAmount,
      currency: toOdontologyCurrency(summary?.currency ?? "USD"),
      isPaid: Boolean(summary?.is_paid || summary?.is_non_monetary),
      partnerId: sess.partner_id ?? summary?.partner_id ?? null,
      practiceId:
        sess.practice_id ?? summary?.practice_id ?? (selectedPracticeId || null),
    })

    if (!created.success || !created.data) {
      setFeedback({
        type: "err",
        msg: created.error ?? tDental("createAppointmentError"),
      })
      return null
    }

    const newApt = created.data
    setPatientAppointments((prev) => [
      {
        id: newApt.id,
        scheduledAt: newApt.scheduledAt,
        status: newApt.status,
        serviceType: newApt.serviceType,
        price: newApt.price,
        currency: toOdontologyCurrency(newApt.currency),
        isPaid: newApt.isPaid,
      },
      ...prev,
    ])
    setFeedback({
      type: "ok",
      msg: tDental("appointmentCreatedAndLinked"),
    })
    return newApt.id
  }

  return (
    <div className="min-w-0 space-y-5 text-sm text-foreground">
      {/* Quick Clinical Context Strip */}
      <DentalContextStrip
        targetTooth={selectedTooth ?? data.tooth_number}
        procedureType={data.procedure_type}
        notesAndPlan={data.treatment_plan || notes}
      />

      {/* Full Dental & Orthodontics Suite */}
      {patientId && (
        <Tabs
          value={activeTab}
          onValueChange={(val) =>
            startTransition(() => setActiveTab(val as SuiteTab))
          }
          className="w-full min-w-0 space-y-4 border-t border-border pt-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <DentalSuiteTabsBar
              canMutate={canMutate}
              loadingSuite={loadingSuite}
              counts={{
                sessions: sessions.length,
                quotes: quotes.length,
                consents: record?.consents?.length ?? 0,
              }}
            />

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1.5">
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className="min-h-9 gap-1.5 rounded-xl px-3 text-xs font-medium"
                >
                  <a
                    href={`/api/patients/${patientId}/fhir-bundle`}
                    download
                  >
                    <FileTypeIcon format="fhir" size="sm" />
                    <span>FHIR R4</span>
                  </a>
                </Button>
                <ClinicalAcronymTooltip
                  acronym="FHIR_R4"
                  label=""
                  className="border-none text-muted-foreground"
                />
              </div>

              {canMutate && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isPending || loadingSuite}
                  onClick={() => void handleOpenNewReport(null)}
                  className="min-h-9 gap-1.5 rounded-xl border-sky-500/35 bg-sky-500/10 px-3 text-xs font-semibold text-sky-700 hover:bg-sky-500/20 dark:text-sky-300"
                >
                  <FilePlus2 className="size-3.5" aria-hidden />
                  <span>{locale === "es" ? "Nuevo informe" : "New report"}</span>
                </Button>
              )}
            </div>
          </div>

          {isInitialLoading ? (
            <OdontogramSuiteSkeleton />
          ) : (
            <div
              aria-busy={loadingSuite || isPending}
              className={`w-full min-w-0 space-y-4 transition-opacity ${
                loadingSuite ? "opacity-75" : "opacity-100"
              }`}
            >
              {/* TAB 1: FDI ODONTOGRAM & SESSION BILLING */}
              <TabsContent value="odontogram" className="mt-0 min-w-0">
                <DentalOdontogramTab
                  canMutate={canMutate}
                  locale={locale}
                  savePulse={savePulse}
                  isPending={isPending}
                  dentitionType={dentitionType}
                  onDentitionTypeChange={setDentitionType}
                  selectedTooth={selectedTooth}
                  onSelectedToothChange={setSelectedTooth}
                  selectedSurface={selectedSurface}
                  conditions={conditions}
                  selectedConditionId={selectedConditionId}
                  onSelectedConditionIdChange={setSelectedConditionId}
                  findingStatus={findingStatus}
                  onFindingStatusChange={setFindingStatus}
                  findingNotes={findingNotes}
                  onFindingNotesChange={setFindingNotes}
                  entries={entries}
                  onSelectSurface={handleSelectSurface}
                  onApplyFinding={handleApplyFinding}
                  onRemoveEntry={handleRemoveEntry}
                  billingCardProps={{
                    locale,
                    dateFormatter,
                    practiceContext,
                    selectedPracticeId,
                    onPracticeChange: handlePracticeChange,
                    patientAppointments,
                    selectedAppointmentId,
                    onAppointmentChange: handleAppointmentSelectChange,
                    creatingAppointment,
                    onCreateAndLinkAppointment: () =>
                      void handleCreateAndLinkAppointment(),
                    diagnosisSummary,
                    onDiagnosisSummaryChange: setDiagnosisSummary,
                    sessionNotes,
                    onSessionNotesChange: setSessionNotes,
                    quotes,
                    selectedQuoteId,
                    onSelectBaseQuote: handleSelectBaseQuote,
                    appointmentBasePrice,
                    onAppointmentBasePriceChange: setAppointmentBasePrice,
                    sessionCurrency,
                    onSessionCurrencyChange: setSessionCurrency,
                    partners,
                    sessionPartnerId,
                    onSessionPartnerChange: handleSessionPartnerChange,
                    sessionCoveragePct,
                    onSessionCoveragePctChange: setSessionCoveragePct,
                    sessionPaymentMethod,
                    onSessionPaymentMethodChange: setSessionPaymentMethod,
                    sessionPaid,
                    onSessionPaidChange: setSessionPaid,
                    tariffs,
                    selectedSessionTariffId,
                    onSelectedSessionTariffIdChange: setSelectedSessionTariffId,
                    onAddSessionTariffItem: handleAddSessionTariffItem,
                    onSuggestItemsFromOdontogram:
                      handleSuggestItemsFromOdontogram,
                    selectedInventoryItemId,
                    onSelectedInventoryItemIdChange: setSelectedInventoryItemId,
                    onAddSessionInventoryItem: handleAddSessionInventoryItem,
                    customItemCode,
                    onCustomItemCodeChange: setCustomItemCode,
                    customItemDesc,
                    onCustomItemDescChange: setCustomItemDesc,
                    customItemQty,
                    onCustomItemQtyChange: setCustomItemQty,
                    customItemUnitPrice,
                    onCustomItemUnitPriceChange: setCustomItemUnitPrice,
                    onAddCustomSessionItem: handleAddCustomSessionItem,
                    sessionItems,
                    onUpdateSessionItemQty: (localId, qty) =>
                      setSessionItems((prev) =>
                        prev.map((row) =>
                          row.localId === localId
                            ? { ...row, quantity: qty }
                            : row
                        )
                      ),
                    onUpdateSessionItemPrice: (localId, unitPrice) =>
                      setSessionItems((prev) =>
                        prev.map((row) =>
                          row.localId === localId ? { ...row, unitPrice } : row
                        )
                      ),
                    onRemoveSessionItem: (localId) =>
                      setSessionItems((prev) =>
                        prev.filter((row) => row.localId !== localId)
                      ),
                    sessionAdjustments,
                    onSessionAdjustmentsChange: setSessionAdjustments,
                    billingTotals,
                    feedback,
                    isPending,
                    onSaveSession: handleSaveSession,
                  }}
                  sessionsCount={sessions.length}
                  unpaidSessionsCount={unpaidSessionsCount}
                  onOpenSessionsTab={() => setActiveTab("sessions")}
                />
              </TabsContent>

              {/* TAB 2: SEPARATED SESSIONS, APPOINTMENTS & PAYMENT LEDGER */}
              <TabsContent value="sessions" className="mt-0 min-w-0">
                <Suspense fallback={<SubTabSkeleton />}>
                  <DentalSessionsManagerPanel
                    patientId={patientId}
                    selectedPracticeId={selectedPracticeId}
                    sessions={sessions}
                    appointments={patientAppointments}
                    quotes={quotes}
                    partners={partners}
                    conditions={conditions}
                    canMutate={canMutate}
                    locale={locale}
                    dateFormatter={dateFormatter}
                    onFeedback={setFeedback}
                    onUpdated={() => hydrateSuite()}
                    onLoadSessionIntoChart={(sess) => {
                      setEntries(sess.entries ?? [])
                      setDentitionType(sess.dentition_type)
                      setActiveTab("odontogram")
                    }}
                    onCreateReportForSession={(sess) =>
                      void handleOpenNewReport(sess)
                    }
                    onCreateAppointmentForSession={
                      handleCreateAppointmentForSavedSession
                    }
                  />
                </Suspense>
              </TabsContent>

              {/* TAB 2: SESSION COMPARATOR */}
              <TabsContent value="comparator" className="mt-0 min-w-0">
                <Suspense fallback={<SubTabSkeleton />}>
                  <SessionComparator
                    sessions={sessions}
                    conditions={conditions}
                    locale={locale}
                  />
                </Suspense>
              </TabsContent>

              {/* TAB 3: ORTHODONTIC WORKUP */}
              <TabsContent value="orthodontics" className="mt-0 min-w-0">
                {record ? (
                  <Suspense fallback={<SubTabSkeleton />}>
                    <fieldset
                      disabled={!canMutate}
                      className="w-full min-w-0 space-y-4"
                    >
                      <OrthodonticWorkupForm
                        record={record}
                        patientId={patientId}
                        locale={locale}
                        onSaved={() => void hydrateSuite()}
                      />
                    </fieldset>
                  </Suspense>
                ) : (
                  <EmptyRecordNoticeCard
                    iconName="orthodontics"
                    borderClass="border-t-indigo-500/70"
                    message={tDental("requiresRecordForOrtho")}
                  />
                )}
              </TabsContent>

              {/* TAB 4: TREATMENT QUOTES & COVERAGE */}
              {/* TAB 4: 6-POINT PERIODONTOGRAM (2017 AAP/EFP) */}
              <TabsContent value="periodontogram" className="mt-0 min-w-0">
                <Suspense fallback={<SubTabSkeleton />}>
                  <PeriodontogramPanel
                    patientId={patientId}
                    dentalRecordId={record?.id ?? null}
                    canMutate={canMutate}
                    locale={locale}
                  />
                </Suspense>
              </TabsContent>

              {/* TAB 5: TREATMENT QUOTES */}
              <TabsContent value="quotes" className="mt-0 min-w-0">
                {record ? (
                  <Suspense fallback={<SubTabSkeleton />}>
                    <fieldset
                      disabled={!canMutate}
                      className="w-full min-w-0 space-y-4"
                    >
                      <DentalQuotesPanel
                        dentalRecordId={record.id}
                        patientId={patientId}
                        practiceId={selectedPracticeId || null}
                        quotes={quotes}
                        tariffs={tariffs}
                        inventoryItems={practiceContext.inventoryItems}
                        discountCodes={practiceContext.discountCodes}
                        partners={partners}
                        defaultPartnerId={patientDefaultPartnerId}
                        activeSessionQuoteId={selectedQuoteId || null}
                        onApplyQuoteToSession={(q) =>
                          handleApplyQuoteAsBase(q, true)
                        }
                        onUpdated={() => void hydrateSuite()}
                      />
                    </fieldset>
                  </Suspense>
                ) : (
                  <EmptyRecordNoticeCard
                    iconName="benefits"
                    borderClass="border-t-emerald-500/70"
                    message={tDental("requiresRecordForQuotes")}
                  />
                )}
              </TabsContent>

              {/* TAB 5: TWO-PARTY DIGITAL INFORMED CONSENTS */}
              <TabsContent value="consents" className="mt-0 min-w-0">
                {record ? (
                  <Suspense fallback={<SubTabSkeleton />}>
                    <fieldset
                      disabled={!canMutate}
                      className="w-full min-w-0 space-y-4"
                    >
                      <DentalConsentsPanel
                        dentalRecordId={record.id}
                        patientId={patientId}
                        defaultPatientName={resolvedPatientName}
                        defaultIdentificationNumber={resolvedPatientIdNumber}
                        defaultPractitionerName={fallbackPractitionerName}
                        defaultPractitionerLicenseCode={resolvedLicenseCode}
                        consents={record.consents ?? []}
                        onUpdated={() => void hydrateSuite()}
                      />
                    </fieldset>
                  </Suspense>
                ) : (
                  <EmptyRecordNoticeCard
                    iconName="consents"
                    borderClass="border-t-violet-500/70"
                    message={tDental("requiresRecordForConsents")}
                  />
                )}
              </TabsContent>
            </div>
          )}
        </Tabs>
      )}

      {/* DENTAL / ORTHODONTIC REPORT COMPOSER MODAL */}
      {patientId && (record?.id || reportDialog.open) && (
        <DentalReportFormDialog
          open={reportDialog.open}
          onOpenChange={(open) =>
            setReportDialog((prev) => ({
              open,
              seed: open ? prev.seed : null,
            }))
          }
          dentalRecordId={record?.id ?? ""}
          patientId={patientId}
          patientName={resolvedPatientName}
          locale={locale}
          seed={reportDialog.seed}
          onCreated={(reportId, signatureHash) => {
            setFeedback({
              type: "ok",
              msg:
                locale === "es"
                  ? signatureHash
                    ? `Informe firmado y guardado (${reportId.slice(0, 8)}).`
                    : `Borrador de informe guardado (${reportId.slice(0, 8)}).`
                  : signatureHash
                    ? `Report signed and saved (${reportId.slice(0, 8)}).`
                    : `Report draft saved (${reportId.slice(0, 8)}).`,
            })
            void hydrateSuite()
          }}
        />
      )}
    </div>
  )
}
