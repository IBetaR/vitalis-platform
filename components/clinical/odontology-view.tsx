"use client"

/**
 * @file odontology-view.tsx
 * @description Clinical odontology and orthodontics workspace view combining
 * live FDI odontogram charting, appointment/budget/itemized session billing sync,
 * saved session billing edits, session history comparison, orthodontic diagnostics,
 * dedicated treatment quotes, and two-party digital informed consents.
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
import {
  CalendarPlus,
  CheckCircle2,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react"
import type { GeneralOrOdontologyMetadata } from "@/lib/types/dashboard"
import type {
  CurrencyCode,
  DentalBillingPartnerOption,
  DentalCondition,
  DentalFindingStatus,
  DentalProcedureTariff,
  DentalRecord,
  DentalSessionBillingItem,
  DentalTreatmentQuote,
  DentitionType,
  OdontogramEntryInput,
  OdontogramSessionRecord,
  ToothSurface,
} from "@/lib/types/dental"
import type { PaymentMethodType } from "@/lib/types/financial"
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
  updateDentalSessionBillingAction,
} from "@/app/actions/dental-odontogram"
import {
  getDentalPracticeBillingContextAction,
  type DentalPracticeBillingContext,
} from "@/app/actions/practices"
import { calculateBillingWithAdjustments } from "@/lib/financial/billing-adjustments"
import {
  BillingAdjustmentsEditor,
  type DraftBillingAdjustment,
} from "@/components/dental/billing-adjustments-editor"
import { listDentalQuotesByPatientAction } from "@/app/actions/dental-quotes"
import { getLicensesByPractitionerServer } from "@/app/actions/practitioner-licenses"
import { FdiSvgOdontogram } from "@/components/dental/fdi-svg-odontogram"
import {
  createAppointmentAction,
  listPatientAppointmentsForOdontologyAction,
  type PatientOdontologyAppointmentOption,
} from "@/app/actions/appointments"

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

type SuiteTab =
  | "odontogram"
  | "comparator"
  | "orthodontics"
  | "quotes"
  | "consents"
type SavePulseState = "saving" | "saved" | "error" | null

interface EditableSessionLine {
  localId: string
  source: DentalSessionBillingItem["source"]
  quoteItemId?: string | null
  tariffId?: string | null
  inventoryItemId?: string | null
  itemType?: DentalSessionBillingItem["item_type"]
  code: string
  description: string
  toothFdi?: number | null
  surface?: ToothSurface | null
  quantity: number
  unitPrice: number
  unitCost?: number
}

const CURRENCY_SET = new Set<CurrencyCode>([
  "USD",
  "USDT",
  "USDC",
  "ARS",
  "VES",
  "COP",
])

const PAYMENT_METHODS: PaymentMethodType[] = [
  "CASH",
  "BANK_TRANSFER",
  "BINANCE",
  "INSURANCE",
  "CORPORATE_AGREEMENT",
]

function toOdontologyCurrency(raw: unknown): CurrencyCode {
  const upper = String(raw ?? "USD")
    .trim()
    .toUpperCase() as CurrencyCode
  return CURRENCY_SET.has(upper) ? upper : "USD"
}

function roundCurrency(value: number): number {
  return Number((Number.isFinite(value) ? value : 0).toFixed(2))
}

const CONTROL_CLASS =
  "rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"

function OdontogramSuiteSkeleton() {
  return (
    <div aria-busy="true" aria-live="polite" className="space-y-4">
      <div className="grid gap-3 rounded-xl border border-border bg-card p-4 shadow-2xs md:grid-cols-5">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div
            key={idx}
            className="h-14 animate-pulse rounded-lg bg-muted/80"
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
  const tCommon = useTranslations("Common")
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

  useEffect(() => {
    if (appointmentId) {
      setSelectedAppointmentId(appointmentId)
    }
  }, [appointmentId])

  useEffect(() => {
    if (patientName) {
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

  // Odontogram state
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

  // Quick-add procedure / material controls for session billing
  const [selectedSessionTariffId, setSelectedSessionTariffId] =
    useState<string>("")
  const [customItemCode, setCustomItemCode] = useState("MAT-01")
  const [customItemDesc, setCustomItemDesc] = useState("")
  const [customItemQty, setCustomItemQty] = useState(1)
  const [customItemUnitPrice, setCustomItemUnitPrice] = useState(0)

  // Inline editor state for already-saved sessions
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null)
  const [editBasePrice, setEditBasePrice] = useState<number>(0)
  const [editCurrency, setEditCurrency] = useState<CurrencyCode>("USD")
  const [editPaid, setEditPaid] = useState<boolean>(false)
  const [editPartnerId, setEditPartnerId] = useState<string>("")
  const [editCoveragePct, setEditCoveragePct] = useState<number>(0)
  const [editPaymentMethod, setEditPaymentMethod] = useState<string>("")
  const [editItems, setEditItems] = useState<EditableSessionLine[]>([])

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

  const editTotals = useMemo(() => {
    const safeBase = Math.max(0, Number(editBasePrice) || 0)
    const itemsSubtotal = roundCurrency(
      editItems.reduce(
        (acc, item) =>
          acc + Math.max(1, item.quantity) * Math.max(0, item.unitPrice),
        0
      )
    )
    const grossTotal = roundCurrency(safeBase + itemsSubtotal)
    const effectiveCoverage = editPartnerId
      ? Math.min(100, Math.max(0, Number(editCoveragePct) || 0))
      : 0
    const partnerAmount = roundCurrency((grossTotal * effectiveCoverage) / 100)
    const patientCopay = roundCurrency(Math.max(0, grossTotal - partnerAmount))
    return { grossTotal, partnerAmount, patientCopay, effectiveCoverage }
  }, [editBasePrice, editItems, editPartnerId, editCoveragePct])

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
    if (matched) {
      applyAppointmentAutofill(matched)
    }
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
        // Optional appointment list fallback; emergency walk-ins still work without it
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
    if (!appointmentId) {
      setSelectedAppointmentId("")
    }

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
        if (active) {
          setLoadingSuite(false)
        }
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
      if (quote.partner_id) {
        setSessionPartnerId(quote.partner_id)
      }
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
        })
      )
      setSessionItems(mappedItems)
      setFeedback({
        type: "ok",
        msg: tDental("budgetAppliedToSessionMessage", {
          quoteNumber: quote.quote_number,
        }),
      })
      if (switchToOdontogram) {
        setActiveTab("odontogram")
      }
    },
    [tDental]
  )

  const handleSelectBaseQuote = (nextQuoteId: string) => {
    setSelectedQuoteId(nextQuoteId)
    if (!nextQuoteId) return
    const matched = quotes.find((q) => q.id === nextQuoteId)
    if (matched) {
      handleApplyQuoteAsBase(matched, false)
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

  const handleStartEditSavedSession = (sess: OdontogramSessionRecord) => {
    const summary = sess.billing_summary
    setEditingSessionId(sess.id)
    setEditBasePrice(Number(summary?.appointment_base_price ?? 0))
    setEditCurrency(toOdontologyCurrency(summary?.currency ?? "USD"))
    setEditPaid(Boolean(summary?.is_paid))
    setEditPartnerId(sess.partner_id ?? summary?.partner_id ?? "")
    setEditCoveragePct(Number(summary?.partner_coverage_pct ?? 0))
    setEditPaymentMethod(summary?.payment_method ?? "")
    setEditItems(
      (summary?.line_items ?? [])
        .filter((item) => item.source !== "APPOINTMENT_BASE")
        .map((item, idx) => ({
          localId: item.id ?? `edit-${sess.id}-${idx}`,
          source: item.source,
          quoteItemId: item.quote_item_id ?? null,
          tariffId: item.tariff_id ?? null,
          inventoryItemId: item.inventory_item_id ?? null,
          itemType: item.item_type ?? null,
          code: item.code,
          description: item.description,
          toothFdi: item.tooth_fdi ?? null,
          surface: item.surface ?? null,
          quantity: Math.max(1, Number(item.quantity ?? 1)),
          unitPrice: Math.max(0, Number(item.unit_price ?? 0)),
          unitCost: Math.max(0, Number(item.unit_cost ?? 0)),
        }))
    )
  }

  const handleSaveEditedSessionBilling = (sess: OdontogramSessionRecord) => {
    if (!patientId || !canMutate) return
    setFeedback(null)
    startTransition(async () => {
      const res = await updateDentalSessionBillingAction({
        sessionId: sess.id,
        patientId,
        practiceId:
          sess.practice_id ??
          sess.billing_summary?.practice_id ??
          (selectedPracticeId || null),
        appointmentId: sess.appointment_id ?? null,
        quoteId: sess.quote_id ?? null,
        appointmentBasePrice: Math.max(0, Number(editBasePrice) || 0),
        currency: editCurrency,
        isPaid: editPaid,
        paymentMethod: editPaymentMethod
          ? (editPaymentMethod as PaymentMethodType)
          : null,
        partnerId: editPartnerId || null,
        isCorporateBilling: Boolean(editPartnerId),
        partnerCoveragePct: editTotals.effectiveCoverage,
        items: editItems.map((item) => ({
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
      })

      if (!res.success) {
        setFeedback({ type: "err", msg: res.error ?? tForm("toastError") })
        return
      }
      setEditingSessionId(null)
      const warnings = res.data?.inventoryWarnings ?? []
      if (warnings.length > 0) {
        const summaryList = warnings
          .map((w) => `${w.sku} (${w.requested}/${w.available})`)
          .join(", ")
        setFeedback({
          type: "err",
          msg: tDental("sessionSavedWithStockWarning", { items: summaryList }),
        })
      } else {
        setFeedback({ type: "ok", msg: tDental("billingUpdatedMessage") })
      }
      await hydrateSuite()
    })
  }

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

  const suiteTabs = useMemo(
    () =>
      [
        ["odontogram", tDental("odontogramTab")],
        ["comparator", tDental("comparatorTab")],
        ["orthodontics", tDental("orthodonticsTab")],
        ["quotes", tDental("quotesTab")],
        ["consents", tDental("consentsTab")],
      ] as const,
    [tDental]
  )

  return (
    <div className="space-y-5 text-sm text-foreground">
      {/* Quick Summary Header */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
        <div className="min-w-0 rounded-xl border border-border/70 bg-card/70 px-3.5 py-2.5 lg:col-span-3">
          <span className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
            {tDental("targetToothLabel")}
          </span>
          <p className="mt-0.5 truncate font-semibold text-foreground tabular-nums">
            {selectedTooth ?? data.tooth_number ?? tDental("generalInspection")}
          </p>
        </div>

        <div className="min-w-0 rounded-xl border border-border/70 bg-card/70 px-3.5 py-2.5 lg:col-span-3">
          <span className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
            {tDental("procedureTypeLabel")}
          </span>
          <p className="mt-0.5 truncate font-semibold text-foreground">
            {data.procedure_type || tDental("routineCheckup")}
          </p>
        </div>

        <div className="min-w-0 rounded-xl border border-border/70 bg-muted/30 px-3.5 py-2.5 sm:col-span-2 lg:col-span-6">
          <span className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
            {tDental("notesAndPlanLabel")}
          </span>
          <p
            className="mt-0.5 line-clamp-2 text-foreground/90"
            title={data.treatment_plan || notes || tDental("noObservations")}
          >
            {data.treatment_plan || notes || tDental("noObservations")}
          </p>
        </div>
      </div>

      {/* Full Dental & Orthodontics Suite */}
      {patientId && (
        <div className="space-y-4 border-t border-border pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div
              role="tablist"
              aria-label={tDental("suiteAriaLabel")}
              className="inline-flex flex-wrap gap-1 rounded-xl border border-border/70 bg-muted/60 p-1"
            >
              {suiteTabs.map(([tabKey, label]) => {
                const isActive = activeTab === tabKey
                return (
                  <button
                    key={tabKey}
                    id={`suite-tab-${tabKey}`}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-controls={`suite-panel-${tabKey}`}
                    onClick={() =>
                      startTransition(() => {
                        setActiveTab(tabKey)
                      })
                    }
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-all focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
                      isActive
                        ? "bg-background text-foreground shadow-2xs ring-1 ring-border"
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
                <span className="rounded-full border border-border bg-muted/70 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                  {tDental("readOnlyBadge")}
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
                <div
                  id="suite-panel-odontogram"
                  role="tabpanel"
                  aria-labelledby="suite-tab-odontogram"
                  className="space-y-4"
                >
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
                          className={`${CONTROL_CLASS} w-full`}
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
                          placeholder={tDental("fdiPlaceholder")}
                          className={`${CONTROL_CLASS} w-full tabular-nums`}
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
                          className={`${CONTROL_CLASS} w-full`}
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
                          className={`${CONTROL_CLASS} w-full`}
                        >
                          <option value="DIAGNOSED">
                            {tDental("statusDiagnosed")}
                          </option>
                          <option value="IN_PROGRESS">
                            {tDental("statusInProgress")}
                          </option>
                          <option value="COMPLETED">
                            {tDental("statusCompleted")}
                          </option>
                        </select>
                      </label>

                      <div className="flex items-end">
                        <button
                          type="button"
                          onClick={handleApplyFinding}
                          className="w-full rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground shadow-2xs transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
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
                    <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                        {tDental("sessionFindings")} ({entries.length})
                      </span>
                      {canMutate && (
                        <input
                          type="text"
                          value={findingNotes}
                          onChange={(e) => setFindingNotes(e.target.value)}
                          placeholder={tDental("findingNotePlaceholder")}
                          className={`${CONTROL_CLASS} w-full py-1 sm:w-64`}
                        />
                      )}
                    </div>

                    {entries.length > 0 ? (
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
                                  className="inline-flex h-4 w-4 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-destructive/15 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                                  aria-label={tDental("removeFinding")}
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              )}
                            </span>
                          )
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        {tDental("noFindingsYet")}
                      </p>
                    )}
                  </div>

                  {/* Session Summary, Appointment Link, Base Budget & Itemized Billing */}
                  {canMutate && (
                    <div className="space-y-4 rounded-xl border border-border bg-card p-4 shadow-2xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                          {tDental("sessionSummaryTitle")}
                        </p>

                        <div className="flex flex-wrap items-center gap-2">
                          {practiceContext.practices.length > 0 && (
                            <select
                              value={selectedPracticeId}
                              onChange={(e) => {
                                const nextId = e.target.value
                                setSelectedPracticeId(nextId)
                                void getDentalPracticeBillingContextAction(
                                  nextId || null
                                ).then((res) => {
                                  if (res.success && res.data) {
                                    setPracticeContext(res.data)
                                    if (res.data.inventoryItems[0]) {
                                      setSelectedInventoryItemId(
                                        res.data.inventoryItems[0].id
                                      )
                                    }
                                  }
                                })
                              }}
                              aria-label={tDental("practiceSelectorLabel")}
                              className={`${CONTROL_CLASS} max-w-50`}
                            >
                              <option value="">
                                {tDental("noPracticeOption")}
                              </option>
                              {practiceContext.practices.map((pr) => (
                                <option key={pr.id} value={pr.id}>
                                  {pr.code} · {pr.name}
                                </option>
                              ))}
                            </select>
                          )}

                          <select
                            value={selectedAppointmentId}
                            onChange={(e) =>
                              handleAppointmentSelectChange(e.target.value)
                            }
                            aria-label={tDental("linkedAppointmentLabel")}
                            className={`${CONTROL_CLASS} max-w-xs`}
                          >
                            <option value="">
                              {tDental("noAppointmentEmergency")}
                            </option>
                            {patientAppointments.map((apt) => {
                              const parsed = Date.parse(apt.scheduledAt)
                              const formatted = Number.isNaN(parsed)
                                ? apt.scheduledAt
                                : dateFormatter.format(new Date(parsed))
                              return (
                                <option key={apt.id} value={apt.id}>
                                  {formatted} · {apt.serviceType} ({apt.status})
                                  {apt.price > 0
                                    ? ` · ${apt.price} ${apt.currency}`
                                    : ""}
                                </option>
                              )
                            })}
                          </select>

                          {!selectedAppointmentId && (
                            <button
                              type="button"
                              disabled={creatingAppointment || isPending}
                              onClick={() =>
                                void handleCreateAndLinkAppointment()
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
                            >
                              <CalendarPlus className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                              <span>
                                {creatingAppointment
                                  ? tCommon("loading")
                                  : tDental("createAppointmentForSession")}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Clinical Notes + Base Budget */}
                      <div className="grid gap-3 md:grid-cols-3">
                        <label className="space-y-1">
                          <span className="text-[11px] font-medium text-muted-foreground">
                            {tDental("diagnosisLabel")}
                          </span>
                          <input
                            type="text"
                            value={diagnosisSummary}
                            onChange={(e) =>
                              setDiagnosisSummary(e.target.value)
                            }
                            placeholder={tForm("diagnosisPlaceholder")}
                            className={`${CONTROL_CLASS} w-full`}
                          />
                        </label>

                        <label className="space-y-1">
                          <span className="text-[11px] font-medium text-muted-foreground">
                            {tDental("clinicalNotesLabel")}
                          </span>
                          <input
                            type="text"
                            value={sessionNotes}
                            onChange={(e) => setSessionNotes(e.target.value)}
                            placeholder={tForm("clinicalNotesPlaceholder")}
                            className={`${CONTROL_CLASS} w-full`}
                          />
                        </label>

                        <label className="space-y-1">
                          <span className="text-[11px] font-medium text-muted-foreground">
                            {tDental("baseBudgetLabel")}
                          </span>
                          <select
                            value={selectedQuoteId}
                            onChange={(e) =>
                              handleSelectBaseQuote(e.target.value)
                            }
                            className={`${CONTROL_CLASS} w-full`}
                          >
                            <option value="">
                              {tDental("noBaseBudgetOption")}
                            </option>
                            {quotes.map((q) => (
                              <option key={q.id} value={q.id}>
                                {q.quote_number} · {q.status} ·{" "}
                                {Number(q.gross_amount).toFixed(2)} {q.currency}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>

                      {/* Pricing, Partner / Particular & Payment Row */}
                      <div className="grid gap-3 rounded-lg border border-border/70 bg-muted/20 p-3 md:grid-cols-12">
                        <label className="space-y-1 md:col-span-2">
                          <span className="text-[11px] font-medium text-muted-foreground">
                            {tDental("appointmentBaseFeeLabel")}
                          </span>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={appointmentBasePrice}
                            onChange={(e) =>
                              setAppointmentBasePrice(Number(e.target.value))
                            }
                            className={`${CONTROL_CLASS} w-full tabular-nums`}
                          />
                        </label>

                        <label className="space-y-1 md:col-span-2">
                          <span className="text-[11px] font-medium text-muted-foreground">
                            {tDental("currencyLabel")}
                          </span>
                          <select
                            value={sessionCurrency}
                            onChange={(e) =>
                              setSessionCurrency(e.target.value as CurrencyCode)
                            }
                            className={`${CONTROL_CLASS} w-full`}
                          >
                            <option value="USD">USD</option>
                            <option value="USDT">USDT</option>
                            <option value="USDC">USDC</option>
                            <option value="ARS">ARS</option>
                            <option value="VES">VES</option>
                            <option value="COP">COP</option>
                          </select>
                        </label>

                        <label className="space-y-1 md:col-span-3">
                          <span className="text-[11px] font-medium text-muted-foreground">
                            {tDental("billingPayerLabel")}
                          </span>
                          <select
                            value={sessionPartnerId}
                            onChange={(e) => {
                              const next = e.target.value
                              setSessionPartnerId(next)
                              if (!next) {
                                setSessionCoveragePct(0)
                              } else if (sessionCoveragePct === 0) {
                                setSessionCoveragePct(50)
                              }
                            }}
                            className={`${CONTROL_CLASS} w-full`}
                          >
                            <option value="">
                              {tDental("particularSelfPayOption")}
                            </option>
                            {partners.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} ({p.entity_type})
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="space-y-1 md:col-span-1">
                          <span className="text-[11px] font-medium text-muted-foreground">
                            {tDental("coveragePercentPlaceholder")}
                          </span>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            disabled={!sessionPartnerId}
                            value={sessionPartnerId ? sessionCoveragePct : 0}
                            onChange={(e) =>
                              setSessionCoveragePct(Number(e.target.value))
                            }
                            className={`${CONTROL_CLASS} w-full tabular-nums`}
                          />
                        </label>

                        <label className="space-y-1 md:col-span-2">
                          <span className="text-[11px] font-medium text-muted-foreground">
                            {tDental("paymentMethodLabel")}
                          </span>
                          <select
                            value={sessionPaymentMethod}
                            onChange={(e) =>
                              setSessionPaymentMethod(e.target.value)
                            }
                            className={`${CONTROL_CLASS} w-full`}
                          >
                            <option value="">
                              {tDental("paymentMethodUnspecified")}
                            </option>
                            {PAYMENT_METHODS.map((pm) => (
                              <option key={pm} value={pm}>
                                {tDental(`paymentMethods.${pm}`)}
                              </option>
                            ))}
                          </select>
                        </label>

                        <div className="flex items-end md:col-span-2">
                          <label className="flex h-8 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-input bg-background px-2.5 text-xs font-medium text-foreground">
                            <input
                              type="checkbox"
                              checked={sessionPaid}
                              onChange={(e) => setSessionPaid(e.target.checked)}
                              className="h-3.5 w-3.5 rounded border-input accent-primary"
                            />
                            <span>{tDental("paidShort")}</span>
                          </label>
                        </div>
                      </div>

                      {/* Procedures / Materials Itemized Adder */}
                      <div className="space-y-2.5 rounded-lg border border-border/70 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                            {tDental("sessionItemsTitle", {
                              count: sessionItems.length,
                            })}
                          </span>
                          <div className="flex flex-wrap items-center gap-2">
                            {tariffs.length > 0 && (
                              <div className="flex items-center gap-1.5">
                                <select
                                  value={selectedSessionTariffId}
                                  onChange={(e) =>
                                    setSelectedSessionTariffId(e.target.value)
                                  }
                                  className={`${CONTROL_CLASS} max-w-55`}
                                >
                                  {tariffs.map((tr) => (
                                    <option key={tr.id} value={tr.id}>
                                      {tr.internal_code} ·{" "}
                                      {locale === "es"
                                        ? tr.name_es
                                        : tr.name_en}{" "}
                                      ({tr.unit_price} {tr.currency})
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  onClick={handleAddSessionTariffItem}
                                  className="inline-flex items-center gap-1 rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                  {tDental("addFromTariffButton")}
                                </button>
                              </div>
                            )}
                            <button
                              type="button"
                              onClick={handleSuggestItemsFromOdontogram}
                              className="inline-flex items-center gap-1 rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
                            >
                              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                              {tDental("suggestFromOdontogramButton")}
                            </button>
                          </div>
                        </div>

                        {/* Practice Inventory / Materials / Software Picker */}
                        {practiceContext.inventoryItems.length > 0 && (
                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              value={
                                selectedInventoryItemId ||
                                practiceContext.inventoryItems[0]?.id ||
                                ""
                              }
                              onChange={(e) =>
                                setSelectedInventoryItemId(e.target.value)
                              }
                              className={`${CONTROL_CLASS} min-w-60 flex-1`}
                            >
                              {practiceContext.inventoryItems.map((inv) => (
                                <option key={inv.id} value={inv.id}>
                                  {inv.sku} ·{" "}
                                  {locale === "es" ? inv.name_es : inv.name_en}{" "}
                                  ({inv.suggested_unit_price.toFixed(2)}{" "}
                                  {inv.currency}
                                  {inv.track_inventory
                                    ? ` · stock ${inv.stock_quantity}`
                                    : ""}
                                  )
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={handleAddSessionInventoryItem}
                              className="inline-flex items-center gap-1 rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              {tDental("addInventoryItemButton")}
                            </button>
                          </div>
                        )}

                        {/* Custom material / procedure line */}
                        <div className="grid gap-2 sm:grid-cols-12">
                          <input
                            type="text"
                            value={customItemCode}
                            onChange={(e) => setCustomItemCode(e.target.value)}
                            placeholder={tDental("itemCodePlaceholder")}
                            className={`${CONTROL_CLASS} sm:col-span-2`}
                          />
                          <input
                            type="text"
                            value={customItemDesc}
                            onChange={(e) => setCustomItemDesc(e.target.value)}
                            placeholder={tDental("customMaterialPlaceholder")}
                            className={`${CONTROL_CLASS} sm:col-span-5`}
                          />
                          <input
                            type="number"
                            min={1}
                            value={customItemQty}
                            onChange={(e) =>
                              setCustomItemQty(Number(e.target.value))
                            }
                            className={`${CONTROL_CLASS} tabular-nums sm:col-span-1`}
                          />
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={customItemUnitPrice}
                            onChange={(e) =>
                              setCustomItemUnitPrice(Number(e.target.value))
                            }
                            placeholder={tDental("unitPricePlaceholder")}
                            className={`${CONTROL_CLASS} tabular-nums sm:col-span-2`}
                          />
                          <button
                            type="button"
                            disabled={!customItemDesc.trim()}
                            onClick={handleAddCustomSessionItem}
                            className="inline-flex items-center justify-center gap-1 rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-muted disabled:opacity-50 sm:col-span-2"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            {tDental("addMaterialButton")}
                          </button>
                        </div>

                        {sessionItems.length > 0 && (
                          <div className="divide-y divide-border/70 rounded-lg border border-border/60 bg-background">
                            {sessionItems.map((item) => {
                              const matchedInv = item.inventoryItemId
                                ? practiceContext.inventoryItems.find(
                                    (inv) => inv.id === item.inventoryItemId
                                  )
                                : null
                              const exceedsStock = Boolean(
                                matchedInv &&
                                  matchedInv.track_inventory &&
                                  item.quantity > matchedInv.stock_quantity
                              )
                              return (
                                <div
                                  key={item.localId}
                                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                                >
                                  <div className="min-w-0 flex-1">
                                    <span className="font-mono font-semibold text-foreground">
                                      {item.code}
                                    </span>{" "}
                                    <span className="text-foreground">
                                      {item.description}
                                    </span>
                                    {exceedsStock && matchedInv && (
                                      <span className="ml-2 inline-flex items-center rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                                        {tDental("insufficientStockBadge", {
                                          available: matchedInv.stock_quantity,
                                        })}
                                      </span>
                                    )}
                                  </div>
                                <div className="flex items-center gap-2 tabular-nums">
                                  <input
                                    type="number"
                                    min={1}
                                    value={item.quantity}
                                    onChange={(e) => {
                                      const qty = Math.max(
                                        1,
                                        Number(e.target.value) || 1
                                      )
                                      setSessionItems((prev) =>
                                        prev.map((row) =>
                                          row.localId === item.localId
                                            ? { ...row, quantity: qty }
                                            : row
                                        )
                                      )
                                    }}
                                    className={`${CONTROL_CLASS} w-14 py-1 text-center`}
                                  />
                                  <span className="text-muted-foreground">
                                    ×
                                  </span>
                                  <input
                                    type="number"
                                    min={0}
                                    step="0.01"
                                    value={item.unitPrice}
                                    onChange={(e) => {
                                      const price = Math.max(
                                        0,
                                        Number(e.target.value) || 0
                                      )
                                      setSessionItems((prev) =>
                                        prev.map((row) =>
                                          row.localId === item.localId
                                            ? { ...row, unitPrice: price }
                                            : row
                                        )
                                      )
                                    }}
                                    className={`${CONTROL_CLASS} w-24 py-1 text-right`}
                                  />
                                  <span className="w-24 text-right font-semibold text-foreground">
                                    {roundCurrency(
                                      item.quantity * item.unitPrice
                                    ).toFixed(2)}{" "}
                                    {sessionCurrency}
                                  </span>
                                  <button
                                    type="button"
                                    aria-label={tDental("removeItemAriaLabel")}
                                    onClick={() =>
                                      setSessionItems((prev) =>
                                        prev.filter(
                                          (row) => row.localId !== item.localId
                                        )
                                      )
                                    }
                                    className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                              )
                            })}
                          </div>
                        )}
                      </div>

                      {/* Discounts, Referrals, Family/Friends, Vouchers & Pro-Bono Donations */}
                      <BillingAdjustmentsEditor
                        currency={sessionCurrency}
                        discountCodes={practiceContext.discountCodes}
                        adjustments={sessionAdjustments}
                        appliedPreview={billingTotals.appliedAdjustments}
                        onChange={setSessionAdjustments}
                      />

                      {/* Live Detailed Session Billing Summary */}
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-3.5 py-2.5 text-xs tabular-nums">
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                          <span className="font-semibold text-foreground">
                            {tDental("sessionBreakdownTitle")}:
                          </span>
                          <span className="text-muted-foreground">
                            {tDental("appointmentBaseFeeLabel")}:{" "}
                            <strong className="text-foreground">
                              {billingTotals.appointmentBase.toFixed(2)}{" "}
                              {sessionCurrency}
                            </strong>
                          </span>
                          <span className="text-muted-foreground">
                            {tDental("itemsSubtotalLabel")}:{" "}
                            <strong className="text-foreground">
                              {billingTotals.itemsSubtotal.toFixed(2)}{" "}
                              {sessionCurrency}
                            </strong>
                          </span>
                          <span className="text-muted-foreground">
                            {tDental("grossTotalLabel")}:{" "}
                            <strong className="text-foreground">
                              {billingTotals.grossTotal.toFixed(2)}{" "}
                              {sessionCurrency}
                            </strong>
                          </span>
                          {billingTotals.totalAdjustments > 0 && (
                            <span className="text-emerald-700 dark:text-emerald-400">
                              {tDental("adjustmentsTotalLabel")}:{" "}
                              <strong>
                                -{billingTotals.totalAdjustments.toFixed(2)}{" "}
                                {sessionCurrency}
                              </strong>
                            </span>
                          )}
                          <span className="text-foreground">
                            {tDental("netCollectibleLabel")}:{" "}
                            <strong>
                              {billingTotals.netBillableTotal.toFixed(2)}{" "}
                              {sessionCurrency}
                            </strong>
                            {billingTotals.isNonMonetary && (
                              <span className="ml-1.5 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                {tDental("nonMonetaryDonationBadge")}
                              </span>
                            )}
                          </span>
                          {sessionPartnerId && (
                            <>
                              <span className="text-emerald-700 dark:text-emerald-400">
                                {tDental("partnerCoverageLabel")} (
                                {billingTotals.effectiveCoverage}%):{" "}
                                <strong>
                                  {billingTotals.partnerAmount.toFixed(2)}{" "}
                                  {sessionCurrency}
                                </strong>
                              </span>
                              <span className="text-foreground">
                                {tDental("patientCopayLabel")}:{" "}
                                <strong>
                                  {billingTotals.patientCopay.toFixed(2)}{" "}
                                  {sessionCurrency}
                                </strong>
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <div role="status" aria-live="polite">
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
                    </div>
                  )}

                  {/* Saved Sessions History & Post-Save Billing Sync */}
                  <div className="space-y-3 rounded-xl border border-border bg-card p-4 shadow-2xs">
                    <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                      {tDental("savedSessionsTitle", {
                        count: sessions.length,
                      })}
                    </span>

                    {sessions.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        {tDental("noSavedSessionsYet")}
                      </p>
                    ) : (
                      <div className="divide-y divide-border/70">
                        {sessions.slice(0, 8).map((sess) => {
                          const summary = sess.billing_summary
                          const isEditing = editingSessionId === sess.id
                          const parsedDate = Date.parse(sess.recorded_at)
                          const formattedDate = Number.isNaN(parsedDate)
                            ? sess.recorded_at
                            : dateFormatter.format(new Date(parsedDate))

                          return (
                            <div
                              key={sess.id}
                              className="space-y-2 py-2.5 text-xs first:pt-1 last:pb-1"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-semibold text-foreground">
                                    {tDental("sessionNumberLabel", {
                                      number: sess.session_number,
                                    })}
                                  </span>
                                  <span className="text-muted-foreground">
                                    {formattedDate}
                                  </span>
                                  {sess.appointment_id && (
                                    <span className="rounded bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 dark:text-sky-300">
                                      {tDental("linkedAppointmentBadge")}
                                    </span>
                                  )}
                                  {summary && (
                                    <span
                                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                        summary.is_paid
                                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                          : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                      }`}
                                    >
                                      {summary.is_paid
                                        ? tDental("paidShort")
                                        : tDental("unpaidShort")}
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-2 tabular-nums">
                                  {summary && (
                                    <span className="font-semibold text-foreground">
                                      {Number(summary.gross_total ?? 0).toFixed(
                                        2
                                      )}{" "}
                                      {summary.currency}
                                    </span>
                                  )}
                                  {canMutate && !isEditing && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleStartEditSavedSession(sess)
                                      }
                                      className="inline-flex items-center gap-1 rounded-md border border-input bg-background px-2 py-1 text-[11px] font-medium text-foreground hover:bg-muted"
                                    >
                                      <Pencil className="h-3 w-3" />
                                      {tDental("editBillingButton")}
                                    </button>
                                  )}
                                </div>
                              </div>

                              {isEditing && (
                                <div className="space-y-2.5 rounded-lg border border-border bg-muted/25 p-3">
                                  <div className="grid gap-2 sm:grid-cols-6">
                                    <label className="space-y-1">
                                      <span className="text-[10px] font-medium text-muted-foreground">
                                        {tDental("appointmentBaseFeeLabel")}
                                      </span>
                                      <input
                                        type="number"
                                        min={0}
                                        step="0.01"
                                        value={editBasePrice}
                                        onChange={(e) =>
                                          setEditBasePrice(
                                            Number(e.target.value)
                                          )
                                        }
                                        className={`${CONTROL_CLASS} w-full tabular-nums`}
                                      />
                                    </label>
                                    <label className="space-y-1">
                                      <span className="text-[10px] font-medium text-muted-foreground">
                                        {tDental("currencyLabel")}
                                      </span>
                                      <select
                                        value={editCurrency}
                                        onChange={(e) =>
                                          setEditCurrency(
                                            e.target.value as CurrencyCode
                                          )
                                        }
                                        className={`${CONTROL_CLASS} w-full`}
                                      >
                                        <option value="USD">USD</option>
                                        <option value="USDT">USDT</option>
                                        <option value="USDC">USDC</option>
                                        <option value="ARS">ARS</option>
                                        <option value="VES">VES</option>
                                        <option value="COP">COP</option>
                                      </select>
                                    </label>
                                    <label className="space-y-1 sm:col-span-2">
                                      <span className="text-[10px] font-medium text-muted-foreground">
                                        {tDental("billingPayerLabel")}
                                      </span>
                                      <select
                                        value={editPartnerId}
                                        onChange={(e) => {
                                          const next = e.target.value
                                          setEditPartnerId(next)
                                          if (!next) setEditCoveragePct(0)
                                        }}
                                        className={`${CONTROL_CLASS} w-full`}
                                      >
                                        <option value="">
                                          {tDental("particularSelfPayOption")}
                                        </option>
                                        {partners.map((p) => (
                                          <option key={p.id} value={p.id}>
                                            {p.name}
                                          </option>
                                        ))}
                                      </select>
                                    </label>
                                    <label className="space-y-1">
                                      <span className="text-[10px] font-medium text-muted-foreground">
                                        {tDental("coveragePercentPlaceholder")}
                                      </span>
                                      <input
                                        type="number"
                                        min={0}
                                        max={100}
                                        disabled={!editPartnerId}
                                        value={
                                          editPartnerId ? editCoveragePct : 0
                                        }
                                        onChange={(e) =>
                                          setEditCoveragePct(
                                            Number(e.target.value)
                                          )
                                        }
                                        className={`${CONTROL_CLASS} w-full tabular-nums`}
                                      />
                                    </label>
                                    <div className="flex items-end">
                                      <label className="flex h-8 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-input bg-background px-2 text-xs font-medium">
                                        <input
                                          type="checkbox"
                                          checked={editPaid}
                                          onChange={(e) =>
                                            setEditPaid(e.target.checked)
                                          }
                                          className="h-3.5 w-3.5 rounded accent-primary"
                                        />
                                        <span>{tDental("paidShort")}</span>
                                      </label>
                                    </div>
                                  </div>

                                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                                    <span className="text-muted-foreground">
                                      {tDental("grossTotalLabel")}:{" "}
                                      <strong className="text-foreground">
                                        {editTotals.grossTotal.toFixed(2)}{" "}
                                        {editCurrency}
                                      </strong>
                                      {editPartnerId
                                        ? ` · ${tDental("partnerCoverageLabel")}: ${editTotals.partnerAmount.toFixed(2)} · ${tDental("patientCopayLabel")}: ${editTotals.patientCopay.toFixed(2)}`
                                        : ""}
                                    </span>
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setEditingSessionId(null)
                                        }
                                        className="rounded-md border border-input bg-background px-2.5 py-1 text-xs font-medium hover:bg-muted"
                                      >
                                        {tDental("cancelAction")}
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isPending}
                                        onClick={() =>
                                          handleSaveEditedSessionBilling(sess)
                                        }
                                        className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                                      >
                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                        {tDental("updateBillingButton")}
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeTab === "comparator" && (
                <div
                  id="suite-panel-comparator"
                  role="tabpanel"
                  aria-labelledby="suite-tab-comparator"
                >
                  <Suspense fallback={<SubTabSkeleton />}>
                    <SessionComparator
                      sessions={sessions}
                      conditions={conditions}
                      locale={locale}
                    />
                  </Suspense>
                </div>
              )}

              {activeTab === "orthodontics" && (
                <div
                  id="suite-panel-orthodontics"
                  role="tabpanel"
                  aria-labelledby="suite-tab-orthodontics"
                >
                  {record ? (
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
                  ) : (
                    <div className="rounded-xl border border-border bg-card p-6 text-xs text-muted-foreground">
                      {tDental("requiresRecordForOrtho")}
                    </div>
                  )}
                </div>
              )}

              {activeTab === "quotes" && (
                <div
                  id="suite-panel-quotes"
                  role="tabpanel"
                  aria-labelledby="suite-tab-quotes"
                >
                  {record ? (
                    <Suspense fallback={<SubTabSkeleton />}>
                      <fieldset disabled={!canMutate} className="space-y-4">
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
                    <div className="rounded-xl border border-border bg-card p-6 text-xs text-muted-foreground">
                      {tDental("requiresRecordForQuotes")}
                    </div>
                  )}
                </div>
              )}

              {activeTab === "consents" && (
                <div
                  id="suite-panel-consents"
                  role="tabpanel"
                  aria-labelledby="suite-tab-consents"
                >
                  {record ? (
                    <Suspense fallback={<SubTabSkeleton />}>
                      <fieldset disabled={!canMutate} className="space-y-4">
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
                    <div className="rounded-xl border border-border bg-card p-6 text-xs text-muted-foreground">
                      {tDental("requiresRecordForConsents")}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
