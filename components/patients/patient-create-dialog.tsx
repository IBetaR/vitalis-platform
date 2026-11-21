/**
 * @file patient-create-dialog.tsx
 * @description Dialog component for creating or updating patient records with existing-patient
 * document lookup & auto-fill, multi-specialty practitioner assignment, corporate partner
 * assignment, operational status toggle, confirmation alert, and full i18n integration.
 */

"use client"

import { useState, useEffect } from "react"
import { useForm, type Resolver } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useTranslations } from "next-intl"
import { useRouter } from "next/navigation"
import {
  UserPlus,
  UserCog,
  Loader2,
  X,
  Stethoscope,
  ShieldAlert,
  UserCheck,
  UserX,
  Building2,
  AlertTriangle,
  CheckCircle2,
  Search,
} from "lucide-react"

import {
  createPatientFormSchema,
  PatientFormValues,
} from "@/lib/schemas/patient"
import {
  createPatientAction,
  updatePatientAction,
  lookupPatientByDocumentAction,
  assignExistingPatientAction,
  type ExistingPatientMatch,
} from "@/app/actions/patients"
import { hasExecutiveClinicalAccess } from "@/lib/auth/permissions"
import { createServerClient } from "@/lib/supabase/client"
import { PatientItem, Specialty } from "@/lib/types/patient"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"

interface PractitionerOption {
  id: string
  full_name: string
  role: string
  specialty?: string
}

interface PartnerOption {
  id: string
  name: string
  entity_type: string
}

interface PatientCreateDialogProps {
  isOpen: boolean
  onClose: () => void
  patientToEdit?: PatientItem | null
}

function mapProfileSpecialtyToFormSpecialty(
  rawSpecialty?: string | null
): Specialty {
  const normalized = (rawSpecialty ?? "").trim().toUpperCase()
  if (
    normalized === "ODONTOLOGY" ||
    normalized === "DENTISTRY" ||
    normalized === "ODONTOLOGIST" ||
    normalized === "DENTIST" ||
    normalized === "ORTHODONTICS" ||
    normalized === "ORTHODONTIST"
  ) {
    return Specialty.ODONTOLOGY
  }
  if (normalized === "PSYCHOLOGY" || normalized === "PSYCHOLOGIST") {
    return Specialty.PSYCHOLOGY
  }
  if (normalized === "GENERAL_PRACTICE" || normalized === "PHYSICIAN") {
    return Specialty.GENERAL_PRACTICE
  }
  if (normalized === "PEDIATRICS") return Specialty.PEDIATRICS
  if (normalized === "PSYCHIATRY") return Specialty.PSYCHIATRY
  if (normalized === "CONSULTANCY") return Specialty.CONSULTANCY
  return Specialty.PSYCHOLOGY
}

export function PatientCreateDialog({
  isOpen,
  onClose,
  patientToEdit,
}: PatientCreateDialogProps) {
  const t = useTranslations()
  const [loading, setLoading] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const [isAdminOrHead, setIsAdminOrHead] = useState(false)
  const [practitioners, setPractitioners] = useState<PractitionerOption[]>([])
  const [partners, setPartners] = useState<PartnerOption[]>([])

  // Practitioner / specialty default state
  const [userDefaultSpecialty, setUserDefaultSpecialty] = useState<Specialty>(
    Specialty.PSYCHOLOGY
  )
  const [specialtyTouched, setSpecialtyTouched] = useState(false)

  // Existing patient lookup & selection state (create mode)
  const [matchedPatient, setMatchedPatient] =
    useState<ExistingPatientMatch | null>(null)
  const [selectedExistingPatientId, setSelectedExistingPatientId] = useState<
    string | null
  >(null)
  const [lookingUpDoc, setLookingUpDoc] = useState(false)

  // State for status change confirmation alert
  const [showStatusAlert, setShowStatusAlert] = useState(false)
  const [pendingStatus, setPendingStatus] = useState<"ACTIVE" | "INACTIVE">(
    "ACTIVE"
  )

  const router = useRouter()

  const isEditMode = Boolean(patientToEdit)
  const schema = createPatientFormSchema((key) => t(key))

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<
    PatientFormValues & {
      partner_id?: string | null
      affiliation_code?: string | null
    }
  >({
    resolver: zodResolver(schema) as Resolver<PatientFormValues>,
    defaultValues: {
      full_name: patientToEdit?.full_name || "",
      document_type: patientToEdit?.document_type || "DNI",
      document_number: patientToEdit?.document_number || "",
      tax_id: patientToEdit?.tax_id || "",
      email: patientToEdit?.email || "",
      phone: patientToEdit?.phone || "",
      address: patientToEdit?.address || "",
      date_of_birth: patientToEdit?.date_of_birth || "",
      emergency_contact_name: patientToEdit?.emergency_contact_name || "",
      emergency_contact_phone: patientToEdit?.emergency_contact_phone || "",
      emergency_contact_relation:
        patientToEdit?.emergency_contact_relation || "",
      specialty:
        (patientToEdit?.specialty as Specialty) || Specialty.PSYCHOLOGY,
      status: (patientToEdit?.status as "ACTIVE" | "INACTIVE") || "ACTIVE",
      partner_id: patientToEdit?.partner_id || null,
      affiliation_code: patientToEdit?.affiliation_code || "",
      practitioner_ids: [],
    },
  })

  // Watch status & document fields
  const patientStatus = watch("status") || "ACTIVE"
  const watchedDocType = watch("document_type")
  const watchedDocNumber = watch("document_number")

  // Synchronize form and fetch supporting options (practitioners and partner organizations)
  useEffect(() => {
    if (!isOpen) return

    const currentStatus =
      (patientToEdit?.status as "ACTIVE" | "INACTIVE") || "ACTIVE"

    setMatchedPatient(null)
    setSelectedExistingPatientId(null)
    setServerError(null)
    setSpecialtyTouched(false)

    reset({
      full_name: patientToEdit?.full_name || "",
      document_type: patientToEdit?.document_type || "DNI",
      document_number: patientToEdit?.document_number || "",
      tax_id: patientToEdit?.tax_id || "",
      email: patientToEdit?.email || "",
      phone: patientToEdit?.phone || "",
      address: patientToEdit?.address || "",
      date_of_birth: patientToEdit?.date_of_birth || "",
      emergency_contact_name: patientToEdit?.emergency_contact_name || "",
      emergency_contact_phone: patientToEdit?.emergency_contact_phone || "",
      emergency_contact_relation:
        patientToEdit?.emergency_contact_relation || "",
      specialty:
        (patientToEdit?.specialty as Specialty) || Specialty.PSYCHOLOGY,
      status: currentStatus,
      partner_id: patientToEdit?.partner_id || null,
      affiliation_code: patientToEdit?.affiliation_code || "",
      practitioner_ids: [],
    })

    const fetchData = async () => {
      const supabase = createServerClient()
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) return

      const { data: profile } = await supabase
        .from("profiles")
        .select("role, specialty, is_active, is_department_head")
        .eq("id", user.id)
        .single()

      const adminOrHead = hasExecutiveClinicalAccess({
        id: user.id,
        role: profile?.role,
        specialty: profile?.specialty,
        is_active: profile?.is_active ?? true,
        is_department_head: profile?.is_department_head,
      })

      setIsAdminOrHead(adminOrHead)

      const mappedDefaultSpec = mapProfileSpecialtyToFormSpecialty(
        profile?.specialty
      )
      setUserDefaultSpecialty(mappedDefaultSpec)

      if (!patientToEdit) {
        setValue("specialty", mappedDefaultSpec, { shouldValidate: true })
      }

      const { data: partnersData } = await supabase
        .from("partner_organizations")
        .select("id, name, entity_type")
        .eq("is_active", true)

      if (partnersData) setPartners(partnersData)

      if (adminOrHead && !patientToEdit) {
        const { data: staffData } = await supabase
          .from("profiles")
          .select("id, full_name, role, specialty")
          .eq("is_active", true)
          .in("role", [
            "SYSTEM_ADMIN",
            "CLINICAL_DIRECTOR",
            "PSYCHOLOGIST",
            "PHYSICIAN",
            "DENTIST",
            "ORTHODONTIST",
            "ODONTOLOGIST",
            "CLINICAL_ASSISTANT",
          ])

        if (staffData) setPractitioners(staffData)
      }
    }

    fetchData()
  }, [isOpen, patientToEdit, reset, setValue])

  // Debounced lookup when Document Type / Document Number changes in create mode
  useEffect(() => {
    if (!isOpen || isEditMode) return

    const cleanDoc = (watchedDocNumber ?? "").trim()
    if (cleanDoc.length < 4) {
      setMatchedPatient(null)
      if (selectedExistingPatientId) {
        setSelectedExistingPatientId(null)
      }
      return
    }

    const timer = setTimeout(async () => {
      setLookingUpDoc(true)
      const res = await lookupPatientByDocumentAction({
        documentType: watchedDocType || "DNI",
        documentNumber: cleanDoc,
      })
      setLookingUpDoc(false)
      if (res.success) {
        const found = res.match ?? null
        setMatchedPatient(found)
        if (
          selectedExistingPatientId &&
          (!found || found.id !== selectedExistingPatientId)
        ) {
          setSelectedExistingPatientId(null)
        }
      }
    }, 350)

    return () => clearTimeout(timer)
  }, [
    isOpen,
    isEditMode,
    watchedDocType,
    watchedDocNumber,
    selectedExistingPatientId,
  ])

  if (!isOpen) return null

  const handleSelectMatchedPatient = (match: ExistingPatientMatch) => {
    setSelectedExistingPatientId(match.id)
    setValue("full_name", match.full_name, { shouldValidate: true })
    setValue("document_type", match.document_type, { shouldValidate: true })
    setValue("document_number", match.document_number, { shouldValidate: true })
    setValue("tax_id", match.tax_id || "")
    setValue("email", match.email || "")
    setValue("phone", match.phone || "")
    setValue("address", match.address || "")
    setValue("date_of_birth", match.date_of_birth || "")
    setValue("emergency_contact_name", match.emergency_contact_name || "")
    setValue("emergency_contact_phone", match.emergency_contact_phone || "")
    setValue(
      "emergency_contact_relation",
      match.emergency_contact_relation || ""
    )
    setValue("partner_id", match.partner_id || null)
    setValue("affiliation_code", match.affiliation_code || "")

    // Keep the active/selected specialty (e.g., Odontology) so multi-specialty
    // care assigns the existing patient to the current specialty without overwriting
    // their primary specialty on `patients`.
    const activeSpecialty = specialtyTouched
      ? watch("specialty")
      : userDefaultSpecialty
    setValue("specialty", activeSpecialty as Specialty, {
      shouldValidate: true,
    })
  }

  const handleClearExistingSelection = () => {
    setSelectedExistingPatientId(null)
    setMatchedPatient(null)
  }

  const handleStatusToggleRequest = (newStatus: "ACTIVE" | "INACTIVE") => {
    if (isEditMode && newStatus !== patientStatus) {
      setPendingStatus(newStatus)
      setShowStatusAlert(true)
    } else {
      setValue("status", newStatus, { shouldValidate: true })
    }
  }

  const onSubmit = async (
    values: PatientFormValues & {
      partner_id?: string | null
      affiliation_code?: string | null
    }
  ) => {
    setLoading(true)
    setServerError(null)

    const sanitizedValues = {
      ...values,
      partner_id:
        values.partner_id && values.partner_id !== ""
          ? values.partner_id
          : null,
      affiliation_code:
        values.affiliation_code && values.affiliation_code.trim() !== ""
          ? values.affiliation_code
          : null,
    }

    const res =
      isEditMode && patientToEdit
        ? await updatePatientAction(patientToEdit.id, sanitizedValues)
        : selectedExistingPatientId
          ? await assignExistingPatientAction({
              patientId: selectedExistingPatientId,
              specialty: sanitizedValues.specialty,
              practitionerIds: sanitizedValues.practitioner_ids,
              partnerId: sanitizedValues.partner_id,
              affiliationCode: sanitizedValues.affiliation_code,
            })
          : await createPatientAction(sanitizedValues)

    setLoading(false)

    if (!res.success) {
      setServerError(res.error || "Failed to process patient record.")
      return
    }

    reset()
    onClose()
    router.refresh()
  }

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
        <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border bg-card shadow-xl">
          <div className="flex items-center justify-between border-b px-6 py-4">
            <div className="flex items-center gap-2">
              {isEditMode ? (
                <UserCog className="h-5 w-5 text-primary" />
              ) : (
                <UserPlus className="h-5 w-5 text-primary" />
              )}
              <h3 className="text-lg font-bold text-foreground">
                {isEditMode ? "Edit Patient Record" : t("Patients.title")}
              </h3>
            </div>
            <button
              onClick={onClose}
              className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form
            onSubmit={handleSubmit(onSubmit)}
            className="space-y-4 overflow-y-auto p-6 text-xs sm:text-sm"
          >
            {serverError && (
              <div className="rounded-xl bg-destructive/10 p-3 text-xs font-semibold text-destructive">
                {serverError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {/* Document Type */}
              <div className="space-y-1.5">
                <label className="font-medium text-foreground">
                  Document Type *
                </label>
                <select
                  {...register("document_type")}
                  className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                >
                  <option value="DNI">DNI</option>
                  <option value="CI">Identity Card (CI)</option>
                  <option value="PASAPORTE">Passport</option>
                </select>
              </div>

              {/* Document Number */}
              <div className="space-y-1.5">
                <label className="flex items-center justify-between font-medium text-foreground">
                  <span>Document Number *</span>
                  {!isEditMode && lookingUpDoc && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                      <Search className="h-3 w-3 animate-pulse" />
                      Checking...
                    </span>
                  )}
                </label>
                <input
                  {...register("document_number")}
                  placeholder="e.g. 19278573"
                  className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                />
                {errors.document_number && (
                  <span className="text-xs text-destructive">
                    {errors.document_number.message}
                  </span>
                )}
              </div>

              {/* Existing Patient Match Banner (Create Mode) */}
              {!isEditMode && matchedPatient && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 sm:col-span-2">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div className="space-y-0.5 text-xs">
                      <div className="flex items-center gap-1.5 font-bold text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        Existing Patient Found: {matchedPatient.full_name} (
                        {matchedPatient.document_type}{" "}
                        {matchedPatient.document_number})
                      </div>
                      <p className="text-muted-foreground">
                        Status:{" "}
                        <span className="font-semibold text-foreground">
                          {matchedPatient.status}
                        </span>
                        {matchedPatient.specialty
                          ? ` · Primary Specialty: ${matchedPatient.specialty}`
                          : ""}
                        . Select to auto-fill and assign to practitioner for the
                        selected specialty.
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {selectedExistingPatientId === matchedPatient.id ? (
                        <>
                          <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Selected &
                            Filled
                          </span>
                          <button
                            type="button"
                            onClick={handleClearExistingSelection}
                            className="rounded-lg border bg-background px-2.5 py-1.5 text-xs font-medium hover:bg-muted"
                          >
                            Unlink
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            handleSelectMatchedPatient(matchedPatient)
                          }
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
                        >
                          Select & Auto-Fill
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Full Name */}
              <div className="space-y-1.5 sm:col-span-2">
                <label className="font-medium text-foreground">
                  {t("Patients.table.name")} *
                </label>
                <input
                  {...register("full_name")}
                  placeholder="e.g. Javier Benítez Rangel"
                  className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                />
                {errors.full_name && (
                  <span className="text-xs text-destructive">
                    {errors.full_name.message}
                  </span>
                )}
              </div>

              {/* Tax ID */}
              <div className="space-y-1.5">
                <label className="font-medium text-foreground">
                  {t("Patients.legalData")} / CUIT
                </label>
                <input
                  {...register("tax_id")}
                  placeholder="e.g. 20-35123456-3"
                  className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                />
              </div>

              {/* Date of Birth */}
              <div className="space-y-1.5">
                <label className="font-medium text-foreground">
                  Date of Birth
                </label>
                <input
                  type="date"
                  {...register("date_of_birth")}
                  className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                />
              </div>

              {/* Email */}
              <div className="space-y-1.5">
                <label className="font-medium text-foreground">
                  Email Address
                </label>
                <input
                  {...register("email")}
                  type="email"
                  placeholder="email@example.com"
                  className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                />
              </div>

              {/* Phone */}
              <div className="space-y-1.5">
                <label className="font-medium text-foreground">
                  Phone Number
                </label>
                <input
                  {...register("phone")}
                  placeholder="+54 9 362..."
                  className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                />
              </div>

              {/* Address */}
              <div className="space-y-1.5 sm:col-span-2">
                <label className="font-medium text-foreground">
                  Home Address
                </label>
                <input
                  {...register("address")}
                  placeholder="Av. 9 de Julio 1234"
                  className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                />
              </div>

              {/* Corporate Partner Organization & Affiliation Code */}
              <div className="space-y-3 rounded-xl border border-blue-500/20 bg-blue-500/5 p-4 sm:col-span-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-blue-600 dark:text-blue-400">
                  <Building2 className="h-4 w-4" />
                  Corporate Partner & Institutional Affiliation
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-muted-foreground">
                      Partner Organization (B2B Billing)
                    </label>
                    <select
                      {...register("partner_id")}
                      className="w-full rounded-lg border bg-background px-3 py-2 text-xs focus:ring-2 focus:ring-primary focus:outline-none"
                    >
                      <option value="">-- Private (B2C Patient) --</option>
                      {partners.map((partner) => (
                        <option key={partner.id} value={partner.id}>
                          {partner.name} ({partner.entity_type})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-muted-foreground">
                      Affiliation / Policy Code
                    </label>
                    <input
                      {...register("affiliation_code")}
                      placeholder="e.g. CORP-POLICY-8841"
                      className="w-full rounded-lg border bg-background px-3 py-2 text-xs focus:ring-2 focus:ring-primary focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Specialty & Operational Status Toggle */}
              <div className="space-y-1.5">
                <label className="font-medium text-foreground">
                  {t("Patients.table.specialty")} *
                </label>
                <select
                  {...register("specialty", {
                    onChange: () => setSpecialtyTouched(true),
                  })}
                  className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                >
                  <option value={Specialty.PSYCHOLOGY}>Psychology</option>
                  <option value={Specialty.GENERAL_PRACTICE}>
                    General Practice
                  </option>
                  <option value={Specialty.ODONTOLOGY}>Odontology</option>
                  <option value={Specialty.PEDIATRICS}>Pediatrics</option>
                  <option value={Specialty.PSYCHIATRY}>Psychiatry</option>
                  <option value={Specialty.CONSULTANCY}>Consultancy</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="font-medium text-foreground">
                  {t("Patients.table.status")}
                </label>
                {isEditMode ? (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        handleStatusToggleRequest(
                          patientStatus === "ACTIVE" ? "INACTIVE" : "ACTIVE"
                        )
                      }
                      className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold transition-all ${
                        patientStatus === "ACTIVE"
                          ? "border border-emerald-500/20 bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20"
                          : "border border-destructive/20 bg-destructive/10 text-destructive hover:bg-destructive/20"
                      }`}
                    >
                      {patientStatus === "ACTIVE" ? (
                        <>
                          <UserCheck className="h-4 w-4" /> Active Patient
                        </>
                      ) : (
                        <>
                          <UserX className="h-4 w-4" /> Inactive / Suspended
                        </>
                      )}
                    </button>
                  </div>
                ) : (
                  <select
                    {...register("status")}
                    disabled={Boolean(selectedExistingPatientId)}
                    className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none disabled:opacity-60"
                  >
                    <option value="ACTIVE">Active</option>
                    <option value="INACTIVE">Inactive</option>
                  </select>
                )}
              </div>

              {/* Emergency Contact Section */}
              <div className="space-y-3 rounded-xl border border-destructive/20 bg-destructive/5 p-4 sm:col-span-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-destructive">
                  <ShieldAlert className="h-4 w-4" />
                  {t("Patients.emergencyContact")} Details
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-muted-foreground">
                      Contact Name
                    </label>
                    <input
                      {...register("emergency_contact_name")}
                      placeholder="e.g. María Rangel"
                      className="w-full rounded-lg border bg-background px-3 py-2 text-xs focus:ring-2 focus:ring-primary focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-muted-foreground">
                      Relation
                    </label>
                    <input
                      {...register("emergency_contact_relation")}
                      placeholder="e.g. Mother / Spouse"
                      className="w-full rounded-lg border bg-background px-3 py-2 text-xs focus:ring-2 focus:ring-primary focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-muted-foreground">
                      Contact Phone
                    </label>
                    <input
                      {...register("emergency_contact_phone")}
                      placeholder="+54 9 362..."
                      className="w-full rounded-lg border bg-background px-3 py-2 text-xs focus:ring-2 focus:ring-primary focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Practitioner Assignment (Admin/Head on Create) */}
              {isAdminOrHead && !isEditMode && (
                <div className="space-y-2 rounded-xl border bg-muted/30 p-4 sm:col-span-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                    <Stethoscope className="h-4 w-4" />
                    Assign Practitioners (Optional)
                  </div>
                  <div className="grid max-h-40 grid-cols-1 gap-2 overflow-y-auto p-1 sm:grid-cols-2">
                    {practitioners.map((prac) => (
                      <label
                        key={prac.id}
                        className="flex cursor-pointer items-center gap-2.5 rounded-lg border bg-card p-2.5 text-xs font-medium transition-colors hover:bg-muted/50"
                      >
                        <input
                          type="checkbox"
                          value={prac.id}
                          {...register("practitioner_ids")}
                          className="rounded border-input text-primary focus:ring-primary"
                        />
                        <div className="flex flex-col">
                          <span className="font-semibold text-foreground">
                            {prac.full_name}
                          </span>
                          <span className="text-[10px] text-muted-foreground uppercase">
                            {prac.role}
                          </span>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-6 flex items-center justify-end gap-3 border-t pt-4">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border px-4 py-2.5 text-xs font-semibold transition-colors hover:bg-muted"
              >
                {t("Common.cancel")}
              </button>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-xs font-semibold text-primary-foreground shadow transition-colors hover:bg-primary/90 disabled:opacity-50"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                {isEditMode
                  ? "Save Changes"
                  : selectedExistingPatientId
                    ? "Assign Existing Patient"
                    : t("Common.save")}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Confirmation Alert Dialog for Patient Status Change */}
      <AlertDialog open={showStatusAlert} onOpenChange={setShowStatusAlert}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <div className="mb-1 flex items-center gap-2.5 text-amber-600">
              <AlertTriangle className="h-5 w-5" />
              <AlertDialogTitle className="text-base font-bold">
                Confirm Patient Status Modification
              </AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-xs text-muted-foreground">
              {pendingStatus === "ACTIVE"
                ? `Are you sure you want to reactivate this patient? They will be restored to active clinical tracking.`
                : `Are you sure you want to set this patient as inactive? Clinical records will be archived from active daily monitoring.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setShowStatusAlert(false)}>
              {t("Common.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setValue("status", pendingStatus, { shouldValidate: true })
                setShowStatusAlert(false)
              }}
              className={
                pendingStatus === "ACTIVE"
                  ? "bg-emerald-600 hover:bg-emerald-700"
                  : "bg-destructive hover:bg-destructive/90"
              }
            >
              Confirm{" "}
              {pendingStatus === "ACTIVE" ? "Activation" : "Deactivation"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
