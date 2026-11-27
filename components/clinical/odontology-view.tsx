"use client"

/**
 * @file odontology-view.tsx
 * @description Clinical odontology and orthodontics workspace view built with
 * shadcn/ui primitives and soft section color coding:
 * - Teal: FDI Odontogram & Clinical Charting
 * - Sky: Session Summary, Practice/Appointment Link, Comparator & Billing
 * - Indigo: Orthodontic Workup & Saved Session Billing History
 * - Emerald: Treatment Quotes, Inventory/Materials & Financial Readout
 * - Violet: Two-Party Informed Consents & Discounts/Vouchers/Donations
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
  AlertTriangle,
  Building2,
  CalendarPlus,
  CheckCircle2,
  ClipboardList,
  Package,
  Pencil,
  Plus,
  Save,
  Sparkles,
  Trash2,
  X,
} from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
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

const CURRENCIES: CurrencyCode[] = ["USD", "USDT", "USDC", "ARS", "VES", "COP"]
const CURRENCY_SET = new Set<CurrencyCode>(CURRENCIES)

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
    ? "rounded-xl border-2 border-teal-500/80 ring-2 ring-teal-500/25 animate-pulse transition-all duration-300"
    : savePulse === "saved"
      ? "rounded-xl border-2 border-emerald-500 ring-2 ring-emerald-500/20 transition-all duration-300"
      : savePulse === "error"
        ? "rounded-xl border-2 border-destructive ring-2 ring-destructive/20 transition-all duration-300"
        : "rounded-xl border border-teal-500/20 transition-all duration-300"

  return (
    <div className="space-y-5 text-sm text-foreground">
      {/* Quick Clinical Context Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
        <Card className="border-l-2 border-l-teal-500/75 bg-teal-500/3 shadow-2xs lg:col-span-3">
          <CardContent className="flex items-start gap-3 p-3.5">
            <img
              src="/icons/module-odontology.svg"
              alt=""
              width={36}
              height={36}
              aria-hidden="true"
              className="h-9 w-9 shrink-0"
            />
            <div className="min-w-0">
              <span className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                {tDental("targetToothLabel")}
              </span>
              <p className="mt-0.5 truncate font-semibold text-foreground tabular-nums">
                {selectedTooth ??
                  data.tooth_number ??
                  tDental("generalInspection")}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-l-2 border-l-sky-500/75 bg-sky-500/3 shadow-2xs lg:col-span-3">
          <CardContent className="flex items-start gap-3 p-3.5">
            <img
              src="/icons/module-appointments.svg"
              alt=""
              width={36}
              height={36}
              aria-hidden="true"
              className="h-9 w-9 shrink-0"
            />
            <div className="min-w-0">
              <span className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                {tDental("procedureTypeLabel")}
              </span>
              <p className="mt-0.5 truncate font-semibold text-foreground">
                {data.procedure_type || tDental("routineCheckup")}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-l-2 border-l-slate-400/70 bg-muted/25 shadow-2xs sm:col-span-2 lg:col-span-6">
          <CardContent className="flex items-start gap-3 p-3.5">
            <img
              src="/icons/module-records.svg"
              alt=""
              width={36}
              height={36}
              aria-hidden="true"
              className="h-9 w-9 shrink-0"
            />
            <div className="min-w-0">
              <span className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                {tDental("notesAndPlanLabel")}
              </span>
              <p
                className="mt-0.5 line-clamp-2 text-foreground/90"
                title={
                  data.treatment_plan || notes || tDental("noObservations")
                }
              >
                {data.treatment_plan || notes || tDental("noObservations")}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Full Dental & Orthodontics Suite */}
      {patientId && (
        <Tabs
          value={activeTab}
          onValueChange={(val) =>
            startTransition(() => setActiveTab(val as SuiteTab))
          }
          className="min-w-0 w-full space-y-4 border-t border-border pt-4"
        >
          {/* Soft Color-Coded Suite Tabs Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-border bg-card p-2.5 shadow-2xs">
            <TabsList
              aria-label={tDental("suiteAriaLabel")}
              className="h-auto flex-wrap gap-1.5 bg-muted/50 p-1"
            >
              <TabsTrigger
                value="odontogram"
                className="gap-1.5 rounded-lg border border-transparent px-3 py-1.5 text-xs font-medium transition-all data-[state=active]:border-teal-500/35 data-[state=active]:bg-teal-500/12 data-[state=active]:text-teal-700 data-[state=active]:shadow-2xs dark:data-[state=active]:text-teal-300"
              >
                <img
                  src="/icons/module-odontology.svg"
                  alt=""
                  width={18}
                  height={18}
                  aria-hidden="true"
                  className="h-4.5 w-4.5 shrink-0"
                />
                <span>{tDental("odontogramTab")}</span>
              </TabsTrigger>
              <TabsTrigger
                value="comparator"
                className="gap-1.5 rounded-lg border border-transparent px-3 py-1.5 text-xs font-medium transition-all data-[state=active]:border-sky-500/35 data-[state=active]:bg-sky-500/12 data-[state=active]:text-sky-700 data-[state=active]:shadow-2xs dark:data-[state=active]:text-sky-300"
              >
                <img
                  src="/icons/module-comparator.svg"
                  alt=""
                  width={18}
                  height={18}
                  aria-hidden="true"
                  className="h-4.5 w-4.5 shrink-0"
                />
                <span>{tDental("comparatorTab")}</span>
              </TabsTrigger>
              <TabsTrigger
                value="orthodontics"
                className="gap-1.5 rounded-lg border border-transparent px-3 py-1.5 text-xs font-medium transition-all data-[state=active]:border-indigo-500/35 data-[state=active]:bg-indigo-500/12 data-[state=active]:text-indigo-700 data-[state=active]:shadow-2xs dark:data-[state=active]:text-indigo-300"
              >
                <img
                  src="/icons/module-orthodontics.svg"
                  alt=""
                  width={18}
                  height={18}
                  aria-hidden="true"
                  className="h-4.5 w-4.5 shrink-0"
                />
                <span>{tDental("orthodonticsTab")}</span>
              </TabsTrigger>
              <TabsTrigger
                value="quotes"
                className="gap-1.5 rounded-lg border border-transparent px-3 py-1.5 text-xs font-medium transition-all data-[state=active]:border-emerald-500/35 data-[state=active]:bg-emerald-500/12 data-[state=active]:text-emerald-700 data-[state=active]:shadow-2xs dark:data-[state=active]:text-emerald-300"
              >
                <img
                  src="/icons/module-benefits.svg"
                  alt=""
                  width={18}
                  height={18}
                  aria-hidden="true"
                  className="h-4.5 w-4.5 shrink-0"
                />
                <span>{tDental("quotesTab")}</span>
              </TabsTrigger>
              <TabsTrigger
                value="consents"
                className="gap-1.5 rounded-lg border border-transparent px-3 py-1.5 text-xs font-medium transition-all data-[state=active]:border-violet-500/35 data-[state=active]:bg-violet-500/12 data-[state=active]:text-violet-700 data-[state=active]:shadow-2xs dark:data-[state=active]:text-violet-300"
              >
                <img
                  src="/icons/module-consents.svg"
                  alt=""
                  width={18}
                  height={18}
                  aria-hidden="true"
                  className="h-4.5 w-4.5 shrink-0"
                />
                <span>{tDental("consentsTab")}</span>
              </TabsTrigger>
            </TabsList>

            <div className="flex items-center gap-2">
              {!canMutate && (
                <Badge
                  variant="secondary"
                  className="text-[11px] font-medium text-muted-foreground"
                >
                  {tDental("readOnlyBadge")}
                </Badge>
              )}
              {loadingSuite && (
                <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-teal-500" />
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
              className={`min-w-0 w-full space-y-4 transition-opacity ${
                loadingSuite ? "opacity-75" : "opacity-100"
              }`}
            >
              {/* TAB 1: FDI ODONTOGRAM & SESSION BILLING */}
              <TabsContent value="odontogram" className="mt-0 space-y-4">
                {/* Charting Controls Card (Soft Teal Accent) */}
                {canMutate && (
                  <Card className="border-t-2 border-t-teal-500/70 shadow-2xs">
                    <CardContent className="grid gap-3 p-4 md:grid-cols-5">
                      <div className="space-y-1">
                        <Label className="text-[11px] text-muted-foreground">
                          {tDental("dentition")}
                        </Label>
                        <Select
                          value={dentitionType}
                          onValueChange={(v) =>
                            setDentitionType(v as DentitionType)
                          }
                        >
                          <SelectTrigger className="h-9 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent position="popper">
                            <SelectGroup>
                              <SelectItem value="PERMANENT">
                                {tDental("dentitionPermanent")}
                              </SelectItem>
                              <SelectItem value="DECIDUOUS">
                                {tDental("dentitionDeciduous")}
                              </SelectItem>
                              <SelectItem value="MIXED">
                                {tDental("dentitionMixed")}
                              </SelectItem>
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1">
                        <Label className="text-[11px] text-muted-foreground">
                          {tDental("tooth")} / {tDental("surface")} (
                          {selectedTooth ?? "-"} / {selectedSurface ?? "WHOLE"})
                        </Label>
                        <Input
                          type="number"
                          value={selectedTooth ?? ""}
                          onChange={(e) =>
                            setSelectedTooth(Number(e.target.value) || null)
                          }
                          placeholder={tDental("fdiPlaceholder")}
                          className="h-9 text-xs tabular-nums"
                        />
                      </div>

                      <div className="space-y-1">
                        <Label className="text-[11px] text-muted-foreground">
                          {tDental("condition")}
                        </Label>
                        <Select
                          value={selectedConditionId}
                          onValueChange={setSelectedConditionId}
                        >
                          <SelectTrigger className="h-9 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent position="popper">
                            <SelectGroup>
                              {conditions.map((c) => (
                                <SelectItem key={c.id} value={c.id}>
                                  <span className="inline-flex items-center gap-1.5">
                                    <span
                                      className="inline-block h-2 w-2 rounded-full"
                                      style={{ backgroundColor: c.color_hex }}
                                    />
                                    {c.code} -{" "}
                                    {locale === "es" ? c.name_es : c.name_en}
                                  </span>
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1">
                        <Label className="text-[11px] text-muted-foreground">
                          {tDental("status")}
                        </Label>
                        <Select
                          value={findingStatus}
                          onValueChange={(v) =>
                            setFindingStatus(v as DentalFindingStatus)
                          }
                        >
                          <SelectTrigger className="h-9 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent position="popper">
                            <SelectGroup>
                              <SelectItem value="DIAGNOSED">
                                {tDental("statusDiagnosed")}
                              </SelectItem>
                              <SelectItem value="IN_PROGRESS">
                                {tDental("statusInProgress")}
                              </SelectItem>
                              <SelectItem value="COMPLETED">
                                {tDental("statusCompleted")}
                              </SelectItem>
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="flex items-end">
                        <Button
                          type="button"
                          onClick={handleApplyFinding}
                          className="h-9 w-full bg-teal-600 text-xs font-semibold text-white hover:bg-teal-700 dark:bg-teal-600 dark:hover:bg-teal-500"
                        >
                          {tDental("applyFinding")}
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* Interactive FDI SVG Odontogram */}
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

                {/* Active Session Findings Card (Soft Amber Accent) */}
                <Card className="border-l-2 border-l-amber-500/70 shadow-2xs">
                  <CardContent className="space-y-3 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <ClipboardList className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                        <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                          {tDental("sessionFindings")}
                        </span>
                        <Badge
                          variant="secondary"
                          className="text-[11px] tabular-nums"
                        >
                          {entries.length}
                        </Badge>
                      </div>
                      {canMutate && (
                        <Input
                          type="text"
                          value={findingNotes}
                          onChange={(e) => setFindingNotes(e.target.value)}
                          placeholder={tDental("findingNotePlaceholder")}
                          className="h-8 w-full text-xs sm:w-72"
                        />
                      )}
                    </div>

                    {entries.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {entries.map((entry, idx) => {
                          const cond = conditionMap.get(entry.condition_id)
                          return (
                            <Badge
                              key={`${entry.tooth_fdi}-${entry.surface}-${entry.condition_id}-${idx}`}
                              variant="outline"
                              className="gap-1.5 rounded-full bg-muted/50 py-1 pr-2 pl-2.5 text-xs font-normal"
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
                                  className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-destructive/15 hover:text-destructive"
                                  aria-label={tDental("removeFinding")}
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              )}
                            </Badge>
                          )
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        {tDental("noFindingsYet")}
                      </p>
                    )}
                  </CardContent>
                </Card>

                {/* Session Summary, Practice/Appointment Link, Base Budget & Itemized Billing (Soft Sky Accent) */}
                {canMutate && (
                  <Card className="border-t-2 border-t-sky-500/70 shadow-2xs">
                    <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2.5 pb-3">
                      <CardTitle className="flex items-center gap-2.5 text-xs font-semibold tracking-wide text-sky-700 uppercase dark:text-sky-300">
                        <img
                          src="/icons/module-inventory.svg"
                          alt=""
                          width={26}
                          height={26}
                          aria-hidden="true"
                          className="h-6.5 w-6.5 shrink-0"
                        />
                        <span>{tDental("sessionSummaryTitle")}</span>
                      </CardTitle>

                      <div className="flex flex-wrap items-center gap-2">
                        {practiceContext.practices.length > 0 && (
                          <Select
                            value={selectedPracticeId || "__NONE__"}
                            onValueChange={(val) => {
                              const nextId = val === "__NONE__" ? "" : val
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
                          >
                            <SelectTrigger
                              aria-label={tDental("practiceSelectorLabel")}
                              className="h-8 w-47.5 bg-background text-xs"
                            >
                              <Building2 className="mr-1.5 h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent position="popper">
                              <SelectGroup>
                                <SelectItem value="__NONE__">
                                  {tDental("noPracticeOption")}
                                </SelectItem>
                                {practiceContext.practices.map((pr) => (
                                  <SelectItem key={pr.id} value={pr.id}>
                                    {pr.code} · {pr.name}
                                  </SelectItem>
                                ))}
                              </SelectGroup>
                            </SelectContent>
                          </Select>
                        )}

                        <Select
                          value={selectedAppointmentId || "__WALKIN__"}
                          onValueChange={(val) =>
                            handleAppointmentSelectChange(
                              val === "__WALKIN__" ? "" : val
                            )
                          }
                        >
                          <SelectTrigger
                            aria-label={tDental("linkedAppointmentLabel")}
                            className="h-8 w-60 bg-background text-xs"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent position="popper">
                            <SelectGroup>
                              <SelectItem value="__WALKIN__">
                                {tDental("noAppointmentEmergency")}
                              </SelectItem>
                              {patientAppointments.map((apt) => {
                                const parsed = Date.parse(apt.scheduledAt)
                                const formatted = Number.isNaN(parsed)
                                  ? apt.scheduledAt
                                  : dateFormatter.format(new Date(parsed))
                                return (
                                  <SelectItem key={apt.id} value={apt.id}>
                                    {formatted} · {apt.serviceType} (
                                    {apt.status})
                                    {apt.price > 0
                                      ? ` · ${apt.price} ${apt.currency}`
                                      : ""}
                                  </SelectItem>
                                )
                              })}
                            </SelectGroup>
                          </SelectContent>
                        </Select>

                        {!selectedAppointmentId && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={creatingAppointment || isPending}
                            onClick={() =>
                              void handleCreateAndLinkAppointment()
                            }
                            className="h-8 gap-1.5 border-teal-500/35 text-xs text-teal-700 hover:bg-teal-500/10 dark:text-teal-300"
                          >
                            <CalendarPlus className="h-3.5 w-3.5" />
                            <span>
                              {creatingAppointment
                                ? tCommon("loading")
                                : tDental("createAppointmentForSession")}
                            </span>
                          </Button>
                        )}
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-4">
                      {/* Clinical Notes + Base Budget */}
                      <div className="grid gap-3 md:grid-cols-3">
                        <div className="space-y-1">
                          <Label className="text-[11px] text-muted-foreground">
                            {tDental("diagnosisLabel")}
                          </Label>
                          <Input
                            value={diagnosisSummary}
                            onChange={(e) =>
                              setDiagnosisSummary(e.target.value)
                            }
                            placeholder={tForm("diagnosisPlaceholder")}
                            className="h-9 text-xs"
                          />
                        </div>

                        <div className="space-y-1">
                          <Label className="text-[11px] text-muted-foreground">
                            {tDental("clinicalNotesLabel")}
                          </Label>
                          <Input
                            value={sessionNotes}
                            onChange={(e) => setSessionNotes(e.target.value)}
                            placeholder={tForm("clinicalNotesPlaceholder")}
                            className="h-9 text-xs"
                          />
                        </div>

                        <div className="space-y-1">
                          <Label className="text-[11px] text-muted-foreground">
                            {tDental("baseBudgetLabel")}
                          </Label>
                          <Select
                            value={selectedQuoteId || "__NONE__"}
                            onValueChange={(v) =>
                              handleSelectBaseQuote(v === "__NONE__" ? "" : v)
                            }
                          >
                            <SelectTrigger className="h-9 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent position="popper">
                              <SelectGroup>
                                <SelectItem value="__NONE__">
                                  {tDental("noBaseBudgetOption")}
                                </SelectItem>
                                {quotes.map((q) => (
                                  <SelectItem key={q.id} value={q.id}>
                                    {q.quote_number} · {q.status} ·{" "}
                                    {Number(q.gross_amount).toFixed(2)}{" "}
                                    {q.currency}
                                  </SelectItem>
                                ))}
                              </SelectGroup>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      {/* Pricing, Partner / Particular & Payment Row (Soft Sky Surface) */}
                      <div className="grid gap-3 rounded-xl border border-sky-500/20 bg-sky-500/4 p-3.5 md:grid-cols-12">
                        <div className="space-y-1 md:col-span-2">
                          <Label className="text-[11px] text-muted-foreground">
                            {tDental("appointmentBaseFeeLabel")}
                          </Label>
                          <Input
                            type="number"
                            min={0}
                            step="0.01"
                            value={appointmentBasePrice}
                            onChange={(e) =>
                              setAppointmentBasePrice(Number(e.target.value))
                            }
                            className="h-9 bg-background text-xs tabular-nums"
                          />
                        </div>

                        <div className="space-y-1 md:col-span-2">
                          <Label className="text-[11px] text-muted-foreground">
                            {tDental("currencyLabel")}
                          </Label>
                          <Select
                            value={sessionCurrency}
                            onValueChange={(v) =>
                              setSessionCurrency(v as CurrencyCode)
                            }
                          >
                            <SelectTrigger className="h-9 bg-background text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent position="popper">
                              <SelectGroup>
                                {CURRENCIES.map((c) => (
                                  <SelectItem key={c} value={c}>
                                    {c}
                                  </SelectItem>
                                ))}
                              </SelectGroup>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1 md:col-span-3">
                          <Label className="text-[11px] text-muted-foreground">
                            {tDental("billingPayerLabel")}
                          </Label>
                          <Select
                            value={sessionPartnerId || "__PARTICULAR__"}
                            onValueChange={(val) => {
                              const next = val === "__PARTICULAR__" ? "" : val
                              setSessionPartnerId(next)
                              if (!next) {
                                setSessionCoveragePct(0)
                              } else if (sessionCoveragePct === 0) {
                                setSessionCoveragePct(50)
                              }
                            }}
                          >
                            <SelectTrigger className="h-9 bg-background text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent position="popper">
                              <SelectGroup>
                                <SelectItem value="__PARTICULAR__">
                                  {tDental("particularSelfPayOption")}
                                </SelectItem>
                                {partners.map((p) => (
                                  <SelectItem key={p.id} value={p.id}>
                                    {p.name} ({p.entity_type})
                                  </SelectItem>
                                ))}
                              </SelectGroup>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1 md:col-span-1">
                          <Label className="text-[11px] text-muted-foreground">
                            {tDental("coveragePercentPlaceholder")}
                          </Label>
                          <Input
                            type="number"
                            min={0}
                            max={100}
                            disabled={!sessionPartnerId}
                            value={sessionPartnerId ? sessionCoveragePct : 0}
                            onChange={(e) =>
                              setSessionCoveragePct(Number(e.target.value))
                            }
                            className="h-9 bg-background text-xs tabular-nums"
                          />
                        </div>

                        <div className="space-y-1 md:col-span-2">
                          <Label className="text-[11px] text-muted-foreground">
                            {tDental("paymentMethodLabel")}
                          </Label>
                          <Select
                            value={sessionPaymentMethod || "__UNSPECIFIED__"}
                            onValueChange={(v) =>
                              setSessionPaymentMethod(
                                v === "__UNSPECIFIED__" ? "" : v
                              )
                            }
                          >
                            <SelectTrigger className="h-9 bg-background text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent position="popper">
                              <SelectGroup>
                                <SelectItem value="__UNSPECIFIED__">
                                  {tDental("paymentMethodUnspecified")}
                                </SelectItem>
                                {PAYMENT_METHODS.map((pm) => (
                                  <SelectItem key={pm} value={pm}>
                                    {tDental(`paymentMethods.${pm}`)}
                                  </SelectItem>
                                ))}
                              </SelectGroup>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="flex items-end md:col-span-2">
                          <label
                            htmlFor="session-paid-checkbox"
                            className="flex h-9 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-input bg-background px-2.5 text-xs font-medium text-foreground shadow-2xs transition-colors hover:bg-muted/40"
                          >
                            <Checkbox
                              id="session-paid-checkbox"
                              checked={sessionPaid}
                              onCheckedChange={(checked) =>
                                setSessionPaid(Boolean(checked))
                              }
                            />
                            <span>{tDental("paidShort")}</span>
                          </label>
                        </div>
                      </div>

                      {/* Procedures, Materials & Software Itemized Section (Soft Emerald Border) */}
                      <div className="space-y-3 rounded-xl border border-emerald-500/25 bg-emerald-500/3 p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-emerald-700 uppercase dark:text-emerald-300">
                            <Package className="h-3.5 w-3.5" />
                            {tDental("sessionItemsTitle", {
                              count: sessionItems.length,
                            })}
                          </span>

                          <div className="flex flex-wrap items-center gap-2">
                            {tariffs.length > 0 && (
                              <div className="flex items-center gap-1.5">
                                <Select
                                  value={selectedSessionTariffId}
                                  onValueChange={setSelectedSessionTariffId}
                                >
                                  <SelectTrigger className="h-8 w-55 bg-background text-xs">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent position="popper">
                                    <SelectGroup>
                                      {tariffs.map((tr) => (
                                        <SelectItem key={tr.id} value={tr.id}>
                                          {tr.internal_code} ·{" "}
                                          {locale === "es"
                                            ? tr.name_es
                                            : tr.name_en}{" "}
                                          ({tr.unit_price} {tr.currency})
                                        </SelectItem>
                                      ))}
                                    </SelectGroup>
                                  </SelectContent>
                                </Select>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={handleAddSessionTariffItem}
                                  className="h-8 gap-1 bg-background text-xs"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                  {tDental("addFromTariffButton")}
                                </Button>
                              </div>
                            )}

                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={handleSuggestItemsFromOdontogram}
                              className="h-8 gap-1.5 border-amber-500/35 bg-amber-500/10 text-xs font-medium text-amber-800 hover:bg-amber-500/20 dark:text-amber-300"
                            >
                              <Sparkles className="h-3.5 w-3.5" />
                              {tDental("suggestFromOdontogramButton")}
                            </Button>
                          </div>
                        </div>

                        {/* Practice Inventory / Materials / Software Picker */}
                        {practiceContext.inventoryItems.length > 0 && (
                          <div className="flex flex-wrap items-center gap-2">
                            <Select
                              value={
                                selectedInventoryItemId ||
                                practiceContext.inventoryItems[0]?.id ||
                                ""
                              }
                              onValueChange={setSelectedInventoryItemId}
                            >
                              <SelectTrigger className="h-8 min-w-60 flex-1 bg-background text-xs">
                                <SelectValue
                                  placeholder={tDental(
                                    "inventoryPickerPlaceholder"
                                  )}
                                />
                              </SelectTrigger>
                              <SelectContent position="popper">
                                <SelectGroup>
                                  {practiceContext.inventoryItems.map((inv) => (
                                    <SelectItem key={inv.id} value={inv.id}>
                                      {inv.sku} ·{" "}
                                      {locale === "es"
                                        ? inv.name_es
                                        : inv.name_en}{" "}
                                      ({inv.suggested_unit_price.toFixed(2)}{" "}
                                      {inv.currency}
                                      {inv.track_inventory
                                        ? ` · stock ${inv.stock_quantity}`
                                        : ""}
                                      )
                                    </SelectItem>
                                  ))}
                                </SelectGroup>
                              </SelectContent>
                            </Select>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={handleAddSessionInventoryItem}
                              className="h-8 gap-1 border-emerald-500/35 bg-background text-xs font-medium text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-300"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              {tDental("addInventoryItemButton")}
                            </Button>
                          </div>
                        )}

                        {/* Custom material / procedure line */}
                        <div className="grid gap-2 sm:grid-cols-12">
                          <Input
                            value={customItemCode}
                            onChange={(e) => setCustomItemCode(e.target.value)}
                            placeholder={tDental("itemCodePlaceholder")}
                            className="h-8 bg-background font-mono text-xs uppercase sm:col-span-2"
                          />
                          <Input
                            value={customItemDesc}
                            onChange={(e) => setCustomItemDesc(e.target.value)}
                            placeholder={tDental("customMaterialPlaceholder")}
                            className="h-8 bg-background text-xs sm:col-span-5"
                          />
                          <Input
                            type="number"
                            min={1}
                            value={customItemQty}
                            onChange={(e) =>
                              setCustomItemQty(Number(e.target.value))
                            }
                            className="h-8 bg-background text-xs tabular-nums sm:col-span-1"
                          />
                          <Input
                            type="number"
                            min={0}
                            step="0.01"
                            value={customItemUnitPrice}
                            onChange={(e) =>
                              setCustomItemUnitPrice(Number(e.target.value))
                            }
                            placeholder={tDental("unitPricePlaceholder")}
                            className="h-8 bg-background text-xs tabular-nums sm:col-span-2"
                          />
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={!customItemDesc.trim()}
                            onClick={handleAddCustomSessionItem}
                            className="h-8 gap-1 bg-background text-xs sm:col-span-2"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            {tDental("addMaterialButton")}
                          </Button>
                        </div>

                        {sessionItems.length > 0 && (
                          <div className="overflow-hidden rounded-lg border border-border/70 bg-background">
                            <Table className="text-xs">
                              <TableHeader>
                                <TableRow className="bg-emerald-500/6 hover:bg-emerald-500/6">
                                  <TableHead className="text-[11px] font-semibold uppercase">
                                    {tDental("colDescription")}
                                  </TableHead>
                                  <TableHead className="w-20 text-center text-[11px] font-semibold uppercase">
                                    {tDental("colQty")}
                                  </TableHead>
                                  <TableHead className="w-28 text-right text-[11px] font-semibold uppercase">
                                    {tDental("unitPricePlaceholder")}
                                  </TableHead>
                                  <TableHead className="w-28 text-right text-[11px] font-semibold uppercase">
                                    {tDental("colLineTotal")}
                                  </TableHead>
                                  <TableHead className="w-10" />
                                </TableRow>
                              </TableHeader>
                              <TableBody>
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
                                    <TableRow key={item.localId}>
                                      <TableCell>
                                        <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                                          {item.code}
                                        </span>{" "}
                                        <span className="text-foreground">
                                          {item.description}
                                        </span>
                                        {exceedsStock && matchedInv && (
                                          <Badge
                                            variant="outline"
                                            className="ml-2 gap-1 border-amber-500/40 bg-amber-500/15 text-[10px] font-semibold text-amber-700 dark:text-amber-300"
                                          >
                                            <AlertTriangle className="h-3 w-3" />
                                            {tDental("insufficientStockBadge", {
                                              available:
                                                matchedInv.stock_quantity,
                                            })}
                                          </Badge>
                                        )}
                                      </TableCell>
                                      <TableCell className="text-center">
                                        <Input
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
                                          className="mx-auto h-7 w-14 text-center text-xs tabular-nums"
                                        />
                                      </TableCell>
                                      <TableCell className="text-right">
                                        <Input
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
                                          className="ml-auto h-7 w-24 text-right text-xs tabular-nums"
                                        />
                                      </TableCell>
                                      <TableCell className="text-right font-semibold tabular-nums">
                                        {roundCurrency(
                                          item.quantity * item.unitPrice
                                        ).toFixed(2)}{" "}
                                        {sessionCurrency}
                                      </TableCell>
                                      <TableCell className="text-right">
                                        <Button
                                          type="button"
                                          variant="ghost"
                                          size="icon"
                                          aria-label={tDental(
                                            "removeItemAriaLabel"
                                          )}
                                          onClick={() =>
                                            setSessionItems((prev) =>
                                              prev.filter(
                                                (row) =>
                                                  row.localId !== item.localId
                                              )
                                            )
                                          }
                                          className="h-7 w-7 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </Button>
                                      </TableCell>
                                    </TableRow>
                                  )
                                })}
                              </TableBody>
                            </Table>
                          </div>
                        )}
                      </div>

                      {/* Discounts, Referrals, Family/Friends, Vouchers & Pro-Bono Donations (Soft Violet Accent) */}
                      <BillingAdjustmentsEditor
                        currency={sessionCurrency}
                        discountCodes={practiceContext.discountCodes}
                        adjustments={sessionAdjustments}
                        appliedPreview={billingTotals.appliedAdjustments}
                        onChange={setSessionAdjustments}
                      />

                      {/* Live Detailed Session Billing Totals Readout */}
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/6 px-4 py-3 text-xs tabular-nums">
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                          <span className="font-semibold text-emerald-800 dark:text-emerald-300">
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
                            <span className="text-violet-700 dark:text-violet-300">
                              {tDental("adjustmentsTotalLabel")}:{" "}
                              <strong>
                                -{billingTotals.totalAdjustments.toFixed(2)}{" "}
                                {sessionCurrency}
                              </strong>
                            </span>
                          )}
                          <span className="text-foreground">
                            {tDental("netCollectibleLabel")}:{" "}
                            <strong className="text-sm text-emerald-700 dark:text-emerald-300">
                              {billingTotals.netBillableTotal.toFixed(2)}{" "}
                              {sessionCurrency}
                            </strong>
                            {billingTotals.isNonMonetary && (
                              <Badge
                                variant="outline"
                                className="ml-1.5 border-emerald-500/40 bg-emerald-500/15 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300"
                              >
                                {tDental("nonMonetaryDonationBadge")}
                              </Badge>
                            )}
                          </span>
                          {sessionPartnerId && (
                            <>
                              <span className="text-sky-700 dark:text-sky-300">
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

                      <Separator />

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 flex-1" role="status" aria-live="polite">
                          {feedback && (
                            <Alert
                              className={`py-2 ${
                                feedback.type === "ok"
                                  ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                                  : "border-destructive/40 bg-destructive/10 text-destructive"
                              }`}
                            >
                              <AlertDescription className="text-xs font-medium">
                                {feedback.msg}
                              </AlertDescription>
                            </Alert>
                          )}
                        </div>
                        <Button
                          type="button"
                          disabled={isPending}
                          onClick={handleSaveSession}
                          className="gap-1.5 text-xs font-semibold shadow-2xs"
                        >
                          <Save className="h-3.5 w-3.5" />
                          {isPending
                            ? tCommon("loading")
                            : tDental("saveSession")}
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* Saved Sessions & Billing Sync History (Soft Indigo Accent) */}
                <Card className="border-t-2 border-t-indigo-500/70 shadow-2xs">
                  <CardHeader className="pb-3">
                    <CardTitle className="flex items-center gap-2.5 text-xs font-semibold tracking-wide text-indigo-700 uppercase dark:text-indigo-300">
                      <img
                        src="/icons/module-ledger.svg"
                        alt=""
                        width={26}
                        height={26}
                        aria-hidden="true"
                        className="h-6.5 w-6.5 shrink-0"
                      />
                      <span>
                        {tDental("savedSessionsTitle", {
                          count: sessions.length,
                        })}
                      </span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-0">
                    {sessions.length === 0 ? (
                      <p className="px-5 pb-5 text-xs text-muted-foreground">
                        {tDental("noSavedSessionsYet")}
                      </p>
                    ) : (
                      <Table className="text-xs">
                        <TableHeader>
                          <TableRow className="bg-indigo-500/5 hover:bg-indigo-500/5">
                            <TableHead className="text-[11px] font-semibold uppercase">
                              {tDental("colSession")}
                            </TableHead>
                            <TableHead className="text-[11px] font-semibold uppercase">
                              {tDental("colDate")}
                            </TableHead>
                            <TableHead className="text-[11px] font-semibold uppercase">
                              {tDental("colBillingStatus")}
                            </TableHead>
                            <TableHead className="text-right text-[11px] font-semibold uppercase">
                              {tDental("colLineTotal")}
                            </TableHead>
                            <TableHead className="text-right text-[11px] font-semibold uppercase">
                              {tDental("colActions")}
                            </TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {sessions.slice(0, 8).map((sess) => {
                            const summary = sess.billing_summary
                            const isEditing = editingSessionId === sess.id
                            const parsedDate = Date.parse(sess.recorded_at)
                            const formattedDate = Number.isNaN(parsedDate)
                              ? sess.recorded_at
                              : dateFormatter.format(new Date(parsedDate))
                            const displayAmount =
                              summary?.net_billable_total ??
                              summary?.gross_total ??
                              0

                            return (
                              <React.Fragment key={sess.id}>
                                <TableRow>
                                  <TableCell className="font-semibold text-foreground">
                                    {tDental("sessionNumberLabel", {
                                      number: sess.session_number,
                                    })}
                                    {sess.appointment_id && (
                                      <Badge
                                        variant="outline"
                                        className="ml-2 border-sky-500/35 bg-sky-500/10 text-[10px] font-medium text-sky-700 dark:text-sky-300"
                                      >
                                        {tDental("linkedAppointmentBadge")}
                                      </Badge>
                                    )}
                                  </TableCell>
                                  <TableCell className="text-muted-foreground">
                                    {formattedDate}
                                  </TableCell>
                                  <TableCell>
                                    {summary ? (
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <Badge
                                          variant="outline"
                                          className={
                                            summary.is_paid
                                              ? "border-emerald-500/35 bg-emerald-500/12 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300"
                                              : "border-amber-500/35 bg-amber-500/12 text-[10px] font-semibold text-amber-700 dark:text-amber-300"
                                          }
                                        >
                                          {summary.is_paid
                                            ? tDental("paidShort")
                                            : tDental("unpaidShort")}
                                        </Badge>
                                        {summary.is_non_monetary && (
                                          <Badge
                                            variant="outline"
                                            className="border-violet-500/35 bg-violet-500/10 text-[10px] text-violet-700 dark:text-violet-300"
                                          >
                                            {tDental(
                                              "nonMonetaryDonationBadge"
                                            )}
                                          </Badge>
                                        )}
                                      </div>
                                    ) : (
                                      <span className="text-muted-foreground">
                                        —
                                      </span>
                                    )}
                                  </TableCell>
                                  <TableCell className="text-right font-semibold tabular-nums">
                                    {summary
                                      ? `${Number(displayAmount).toFixed(2)} ${summary.currency}`
                                      : "—"}
                                  </TableCell>
                                  <TableCell className="text-right">
                                    {canMutate && !isEditing && (
                                      <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() =>
                                          handleStartEditSavedSession(sess)
                                        }
                                        className="h-7 gap-1 px-2 text-[11px]"
                                      >
                                        <Pencil className="h-3 w-3" />
                                        {tDental("editBillingButton")}
                                      </Button>
                                    )}
                                  </TableCell>
                                </TableRow>

                                {isEditing && (
                                  <TableRow className="bg-indigo-500/4 hover:bg-indigo-500/4">
                                    <TableCell colSpan={5} className="p-3.5">
                                      <div className="space-y-3 rounded-lg border border-indigo-500/25 bg-card p-3">
                                        <div className="grid gap-2.5 sm:grid-cols-6">
                                          <div className="space-y-1">
                                            <Label className="text-[10px] text-muted-foreground">
                                              {tDental(
                                                "appointmentBaseFeeLabel"
                                              )}
                                            </Label>
                                            <Input
                                              type="number"
                                              min={0}
                                              step="0.01"
                                              value={editBasePrice}
                                              onChange={(e) =>
                                                setEditBasePrice(
                                                  Number(e.target.value)
                                                )
                                              }
                                              className="h-8 text-xs tabular-nums"
                                            />
                                          </div>
                                          <div className="space-y-1">
                                            <Label className="text-[10px] text-muted-foreground">
                                              {tDental("currencyLabel")}
                                            </Label>
                                            <Select
                                              value={editCurrency}
                                              onValueChange={(v) =>
                                                setEditCurrency(
                                                  v as CurrencyCode
                                                )
                                              }
                                            >
                                              <SelectTrigger className="h-8 text-xs">
                                                <SelectValue />
                                              </SelectTrigger>
                                              <SelectContent position="popper">
                                                <SelectGroup>
                                                  {CURRENCIES.map((c) => (
                                                    <SelectItem
                                                      key={c}
                                                      value={c}
                                                    >
                                                      {c}
                                                    </SelectItem>
                                                  ))}
                                                </SelectGroup>
                                              </SelectContent>
                                            </Select>
                                          </div>
                                          <div className="space-y-1 sm:col-span-2">
                                            <Label className="text-[10px] text-muted-foreground">
                                              {tDental("billingPayerLabel")}
                                            </Label>
                                            <Select
                                              value={
                                                editPartnerId ||
                                                "__PARTICULAR__"
                                              }
                                              onValueChange={(val) => {
                                                const next =
                                                  val === "__PARTICULAR__"
                                                    ? ""
                                                    : val
                                                setEditPartnerId(next)
                                                if (!next) setEditCoveragePct(0)
                                              }}
                                            >
                                              <SelectTrigger className="h-8 text-xs">
                                                <SelectValue />
                                              </SelectTrigger>
                                              <SelectContent position="popper">
                                                <SelectGroup>
                                                  <SelectItem value="__PARTICULAR__">
                                                    {tDental(
                                                      "particularSelfPayOption"
                                                    )}
                                                  </SelectItem>
                                                  {partners.map((p) => (
                                                    <SelectItem
                                                      key={p.id}
                                                      value={p.id}
                                                    >
                                                      {p.name}
                                                    </SelectItem>
                                                  ))}
                                                </SelectGroup>
                                              </SelectContent>
                                            </Select>
                                          </div>
                                          <div className="space-y-1">
                                            <Label className="text-[10px] text-muted-foreground">
                                              {tDental(
                                                "coveragePercentPlaceholder"
                                              )}
                                            </Label>
                                            <Input
                                              type="number"
                                              min={0}
                                              max={100}
                                              disabled={!editPartnerId}
                                              value={
                                                editPartnerId
                                                  ? editCoveragePct
                                                  : 0
                                              }
                                              onChange={(e) =>
                                                setEditCoveragePct(
                                                  Number(e.target.value)
                                                )
                                              }
                                              className="h-8 text-xs tabular-nums"
                                            />
                                          </div>
                                          <div className="flex items-end">
                                            <label
                                              htmlFor={`edit-paid-${sess.id}`}
                                              className="flex h-8 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-input bg-background px-2 text-xs font-medium"
                                            >
                                              <Checkbox
                                                id={`edit-paid-${sess.id}`}
                                                checked={editPaid}
                                                onCheckedChange={(checked) =>
                                                  setEditPaid(Boolean(checked))
                                                }
                                              />
                                              <span>
                                                {tDental("paidShort")}
                                              </span>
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
                                            <Button
                                              type="button"
                                              variant="outline"
                                              size="sm"
                                              onClick={() =>
                                                setEditingSessionId(null)
                                              }
                                              className="h-7 text-xs"
                                            >
                                              {tDental("cancelAction")}
                                            </Button>
                                            <Button
                                              type="button"
                                              size="sm"
                                              disabled={isPending}
                                              onClick={() =>
                                                handleSaveEditedSessionBilling(
                                                  sess
                                                )
                                              }
                                              className="h-7 gap-1 text-xs"
                                            >
                                              <CheckCircle2 className="h-3.5 w-3.5" />
                                              {tDental("updateBillingButton")}
                                            </Button>
                                          </div>
                                        </div>
                                      </div>
                                    </TableCell>
                                  </TableRow>
                                )}
                              </React.Fragment>
                            )
                          })}
                        </TableBody>
                      </Table>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              {/* TAB 2: SESSION COMPARATOR */}
              <TabsContent value="comparator" className="mt-0">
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
                      className="min-w-0 w-full space-y-4"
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
                  <Card className="border-t-2 border-t-indigo-500/70">
                    <CardContent className="p-6 text-xs text-muted-foreground">
                      {tDental("requiresRecordForOrtho")}
                    </CardContent>
                  </Card>
                )}
              </TabsContent>

              {/* TAB 4: TREATMENT QUOTES & COVERAGE */}
              <TabsContent value="quotes" className="mt-0 min-w-0">
                {record ? (
                  <Suspense fallback={<SubTabSkeleton />}>
                    <fieldset
                      disabled={!canMutate}
                      className="min-w-0 w-full space-y-4"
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
                  <Card className="border-t-2 border-t-emerald-500/70">
                    <CardContent className="p-6 text-xs text-muted-foreground">
                      {tDental("requiresRecordForQuotes")}
                    </CardContent>
                  </Card>
                )}
              </TabsContent>

              {/* TAB 5: TWO-PARTY DIGITAL INFORMED CONSENTS */}
              <TabsContent value="consents" className="mt-0 min-w-0">
                {record ? (
                  <Suspense fallback={<SubTabSkeleton />}>
                    <fieldset
                      disabled={!canMutate}
                      className="min-w-0 w-full space-y-4"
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
                  <Card className="border-t-2 border-t-violet-500/70">
                    <CardContent className="p-6 text-xs text-muted-foreground">
                      {tDental("requiresRecordForConsents")}
                    </CardContent>
                  </Card>
                )}
              </TabsContent>
            </div>
          )}
        </Tabs>
      )}
    </div>
  )
}
