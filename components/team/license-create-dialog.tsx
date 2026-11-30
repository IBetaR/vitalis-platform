"use client"

/**
 * @file components/team/license-create-dialog.tsx
 * @description Unified modal dialog component enabling specialists and compliance admins
 * to register or update practitioner credentials with specialty-aware options
 * (Psychology, Dental/Orthodontics, Medical/Surgery/Internal Medicine), ISO-2 country
 * selection, and national sanitary registry metadata.
 */

import { useCallback, useEffect, useMemo, useState } from "react"
import { Controller, useForm, type Resolver } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useLocale, useTranslations } from "next-intl"
import { useRouter } from "next/navigation"
import {
  Shield,
  Loader2,
  ExternalLink,
  FileText,
  Lock,
  Globe,
  Database,
  Building2,
} from "lucide-react"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"

import {
  COUNTRY_REGISTRIES,
  getCountryRegistryConfig,
  getFilteredCredentialTypes,
  resolveSpecialtyCategory,
  SCOPE_PRESET_KEYS,
} from "@/lib/constants/regulatory-registries"
import {
  createPractitionerLicenseSchema,
  LICENSE_STATUSES,
  type PractitionerLicenseFormValues,
} from "@/lib/schemas/license"
import {
  createPractitionerLicenseAction,
  updatePractitionerLicenseAction,
  verifyPractitionerLicenseStatusAction,
} from "@/app/actions/practitioner-licenses"
import type { LicenseStatus } from "@/lib/types/practitioner"

export interface EditableLicenseItem {
  id: string
  country_code?: string
  credential_type: string
  credential_code: string
  issuing_body: string
  jurisdiction: string
  scope: string
  issued_date?: string | null
  expiration_date?: string | null
  status: string
  verification_url?: string | null
  document_url?: string | null
  external_verification_source?: string | null
  external_verification_ref?: string | null
}

interface LicenseCreateDialogProps {
  isOpen: boolean
  onClose: () => void
  practitionerId: string
  isAdminOrCompliance?: boolean
  defaultCountryCode?: string
  sessionSpecialty?: string | null
  sessionRole?: string | null
  initialLicense?: EditableLicenseItem | null
}

function normalizeLicenseStatus(raw?: string): LicenseStatus {
  const upper = (raw ?? "PENDING_VERIFICATION").trim().toUpperCase()
  return (LICENSE_STATUSES as readonly string[]).includes(upper)
    ? (upper as LicenseStatus)
    : "PENDING_VERIFICATION"
}

export function LicenseCreateDialog({
  isOpen,
  onClose,
  practitionerId,
  isAdminOrCompliance = false,
  defaultCountryCode = "VE",
  sessionSpecialty = null,
  sessionRole = null,
  initialLicense = null,
}: LicenseCreateDialogProps) {
  const t = useTranslations()
  const locale = useLocale()
  const isSpanish = locale.toLowerCase().startsWith("es")

  const [loading, setLoading] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const router = useRouter()

  const isEditing = Boolean(initialLicense?.id)
  const specialtyCategory = useMemo(
    () =>
      resolveSpecialtyCategory(
        sessionRole,
        sessionSpecialty,
        isAdminOrCompliance
      ),
    [sessionRole, sessionSpecialty, isAdminOrCompliance]
  )

  const availableCredentialTypes = useMemo(
    () => getFilteredCredentialTypes(specialtyCategory),
    [specialtyCategory]
  )

  const initialCountry = getCountryRegistryConfig(
    initialLicense?.country_code ?? defaultCountryCode
  )

  const getDefaultCredentialTypeForContext = useCallback((): string => {
    if (specialtyCategory === "DENTAL") return "DENTAL_COLLEGE_LICENSE"
    if (specialtyCategory === "MEDICAL") return "GENERAL_MEDICINE_LICENSE"
    if (specialtyCategory === "PSYCHOLOGY") return "FPV_LICENSE"
    return initialCountry.code === "VE" ? "SACS_MPPS" : "NATIONAL_MATRICULA"
  }, [specialtyCategory, initialCountry.code])

  const getDefaultScopeForContext = useCallback(
    (credTypeValue: string): string => {
      const matched = availableCredentialTypes.find(
        (c) => c.value === credTypeValue
      )
      if (matched) {
        return t(`Licenses.scopePresets.${matched.defaultScopeKey}`)
      }
      if (specialtyCategory === "DENTAL") {
        return t("Licenses.scopePresets.dentistryGeneral")
      }
      if (specialtyCategory === "MEDICAL") {
        return t("Licenses.scopePresets.generalMedicine")
      }
      return t("Licenses.scopePresets.psychologyClinical")
    },
    [availableCredentialTypes, specialtyCategory, t]
  )

  const schema = useMemo(
    () => createPractitionerLicenseSchema((key) => t(key)),
    [t]
  )

  const buildFormDefaults = useCallback((): PractitionerLicenseFormValues => {
    if (initialLicense) {
      return {
        country_code: initialCountry.code,
        credential_type:
          initialLicense.credential_type ||
          getDefaultCredentialTypeForContext(),
        credential_code: initialLicense.credential_code || "",
        jurisdiction:
          initialLicense.jurisdiction ||
          (isSpanish
            ? initialCountry.defaultJurisdictionEs
            : initialCountry.defaultJurisdictionEn),
        issuing_body:
          initialLicense.issuing_body || initialCountry.defaultIssuingBody,
        issued_date: initialLicense.issued_date ?? "",
        expiration_date: initialLicense.expiration_date ?? "",
        scope: initialLicense.scope || "",
        status: normalizeLicenseStatus(initialLicense.status),
        verification_url: initialLicense.verification_url ?? "",
        document_url: initialLicense.document_url ?? "",
        external_verification_source:
          initialLicense.external_verification_source || "MANUAL",
        external_verification_ref:
          initialLicense.external_verification_ref ?? "",
        external_verification_status: "MANUAL",
      }
    }

    const defaultCredType = getDefaultCredentialTypeForContext()
    const matchingRegistries =
      specialtyCategory === "ALL"
        ? initialCountry.registries
        : initialCountry.registries.filter((r) =>
            (r.categories as readonly string[]).includes(specialtyCategory)
          )

    return {
      country_code: initialCountry.code,
      credential_type: defaultCredType,
      credential_code: "",
      jurisdiction: isSpanish
        ? initialCountry.defaultJurisdictionEs
        : initialCountry.defaultJurisdictionEn,
      issuing_body: initialCountry.defaultIssuingBody,
      issued_date: "",
      expiration_date: "",
      scope: getDefaultScopeForContext(defaultCredType),
      status: "PENDING_VERIFICATION",
      verification_url: initialCountry.defaultVerificationUrl,
      document_url: "",
      external_verification_source:
        matchingRegistries[0]?.value ??
        initialCountry.registries[0]?.value ??
        "MANUAL",
      external_verification_ref: "",
      external_verification_status: "MANUAL",
    }
  }, [
    initialLicense,
    initialCountry,
    getDefaultCredentialTypeForContext,
    isSpanish,
    specialtyCategory,
    getDefaultScopeForContext,
  ])

  const {
    register,
    control,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<PractitionerLicenseFormValues>({
    resolver: zodResolver(schema) as Resolver<PractitionerLicenseFormValues>,
    defaultValues: buildFormDefaults(),
  })

  useEffect(() => {
    if (isOpen) {
      setServerError(null)
      reset(buildFormDefaults())
    }
  }, [isOpen, buildFormDefaults, reset])

  const selectedCountryCode = watch("country_code")
  const selectedSource = watch("external_verification_source")

  const activeCountryConfig = useMemo(
    () => getCountryRegistryConfig(selectedCountryCode),
    [selectedCountryCode]
  )

  const filteredCountryRegistries = useMemo(() => {
    if (specialtyCategory === "ALL") return activeCountryConfig.registries
    return activeCountryConfig.registries.filter((r) =>
      (r.categories as readonly string[]).includes(specialtyCategory)
    )
  }, [activeCountryConfig, specialtyCategory])

  const handleCountryChange = (
    countryCode: string,
    onChange: (value: string) => void
  ) => {
    onChange(countryCode)
    const config = getCountryRegistryConfig(countryCode)
    const allowedRegs =
      specialtyCategory === "ALL"
        ? config.registries
        : config.registries.filter((r) =>
            (r.categories as readonly string[]).includes(specialtyCategory)
          )
    const primaryRegistry = allowedRegs[0] ?? config.registries[0]

    setValue(
      "jurisdiction",
      isSpanish ? config.defaultJurisdictionEs : config.defaultJurisdictionEn,
      { shouldValidate: true }
    )
    setValue(
      "issuing_body",
      primaryRegistry?.defaultIssuingBody ?? config.defaultIssuingBody,
      { shouldValidate: true }
    )
    setValue(
      "verification_url",
      primaryRegistry?.verificationUrl ?? config.defaultVerificationUrl,
      { shouldValidate: true }
    )
    setValue(
      "external_verification_source",
      primaryRegistry ? primaryRegistry.value : "MANUAL"
    )
  }

  const handleCredentialTypeChange = (
    credType: string,
    onChange: (value: string) => void
  ) => {
    onChange(credType)
    if (!isEditing) {
      setValue("scope", getDefaultScopeForContext(credType), {
        shouldValidate: true,
      })
    }
  }

  const handleRegistrySourceChange = (
    sourceValue: string,
    onChange: (value: string) => void
  ) => {
    onChange(sourceValue)
    if (sourceValue === "MANUAL") {
      setValue("external_verification_ref", "")
      return
    }
    const registry = activeCountryConfig.registries.find(
      (r) => r.value === sourceValue
    )
    if (registry) {
      setValue("issuing_body", registry.defaultIssuingBody, {
        shouldValidate: true,
      })
      setValue("verification_url", registry.verificationUrl, {
        shouldValidate: true,
      })
    }
  }

  const handleOpenChange = (open: boolean) => {
    if (!open && !loading) {
      setServerError(null)
      onClose()
    }
  }

  const onSubmit = async (values: PractitionerLicenseFormValues) => {
    setLoading(true)
    setServerError(null)

    try {
      const normalizedSource =
        values.external_verification_source &&
        values.external_verification_source !== "MANUAL"
          ? values.external_verification_source
          : null

      if (isEditing && initialLicense) {
        await updatePractitionerLicenseAction(
          initialLicense.id,
          practitionerId,
          {
            ...values,
            external_verification_source: normalizedSource,
            external_verification_ref: normalizedSource
              ? values.external_verification_ref
              : null,
          }
        )

        if (
          isAdminOrCompliance &&
          values.status &&
          values.status !== "PENDING_VERIFICATION"
        ) {
          await verifyPractitionerLicenseStatusAction(
            initialLicense.id,
            practitionerId,
            values.status
          )
        }
      } else {
        await createPractitionerLicenseAction({
          ...values,
          practitioner_id: practitionerId,
          external_verification_source: normalizedSource,
          external_verification_ref: normalizedSource
            ? values.external_verification_ref
            : null,
          external_verification_status: "MANUAL",
          status: isAdminOrCompliance
            ? values.status
            : ("PENDING_VERIFICATION" as const),
        })
      }

      onClose()
      router.refresh()
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : t("Licenses.submitError")
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader className="border-b px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Shield className="h-5 w-5" aria-hidden />
              </div>
              <div className="min-w-0">
                <DialogTitle className="text-base font-bold sm:text-lg">
                  {isEditing
                    ? t("LicensesManager.editCredentialForm")
                    : t("Licenses.title")}
                </DialogTitle>
                <DialogDescription className="text-xs">
                  {t("Licenses.subtitle")}
                </DialogDescription>
              </div>
            </div>
            {specialtyCategory !== "ALL" && (
              <Badge
                variant="secondary"
                className="shrink-0 font-mono text-[10px]"
              >
                {specialtyCategory}
              </Badge>
            )}
          </div>
        </DialogHeader>

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <div className="flex-1 space-y-5 overflow-y-auto p-4 text-xs sm:p-6 sm:text-sm">
            {serverError && (
              <div
                role="alert"
                className="rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs font-medium text-destructive"
              >
                {serverError}
              </div>
            )}

            {/* Sanitary & National Registry Banner */}
            <div className="flex items-start gap-3 rounded-xl border border-teal-500/25 bg-teal-500/5 p-3.5">
              <Building2
                className="mt-0.5 h-4 w-4 shrink-0 text-teal-700 dark:text-teal-300"
                aria-hidden
              />
              <div className="min-w-0 space-y-0.5 text-xs">
                <p className="font-semibold text-foreground">
                  {t("Licenses.sanitaryBannerTitle")}
                </p>
                <p className="leading-relaxed text-muted-foreground">
                  {t("Licenses.sanitaryBannerDescription")}
                </p>
              </div>
            </div>

            {/* Country & Credential Core */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="min-w-0 space-y-1.5">
                <Label
                  htmlFor="country_code"
                  className="flex items-center gap-1.5"
                >
                  <Globe className="h-3.5 w-3.5 text-primary" aria-hidden />
                  <span>{t("Licenses.issuingCountry")} *</span>
                </Label>
                <Controller
                  control={control}
                  name="country_code"
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={(val) =>
                        handleCountryChange(val, field.onChange)
                      }
                    >
                      <SelectTrigger id="country_code" className="w-full">
                        <SelectValue
                          placeholder={t("Licenses.selectCountryPlaceholder")}
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {COUNTRY_REGISTRIES.map((country) => (
                          <SelectItem key={country.code} value={country.code}>
                            {isSpanish ? country.nameEs : country.nameEn}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                {errors.country_code && (
                  <p className="text-xs text-destructive">
                    {errors.country_code.message}
                  </p>
                )}
              </div>

              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="credential_type">
                  {t("Licenses.credentialType")} *
                </Label>
                <Controller
                  control={control}
                  name="credential_type"
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={(val) =>
                        handleCredentialTypeChange(val, field.onChange)
                      }
                    >
                      <SelectTrigger id="credential_type" className="w-full">
                        <SelectValue
                          placeholder={t(
                            "Licenses.selectCredentialTypePlaceholder"
                          )}
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {availableCredentialTypes.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {t(`Licenses.credentialTypes.${opt.labelKey}`)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                {errors.credential_type && (
                  <p className="text-xs text-destructive">
                    {errors.credential_type.message}
                  </p>
                )}
              </div>

              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="credential_code">{t("Licenses.code")} *</Label>
                <Input
                  id="credential_code"
                  {...register("credential_code")}
                  placeholder={t("Licenses.codePlaceholder")}
                />
                {errors.credential_code && (
                  <p className="text-xs text-destructive">
                    {errors.credential_code.message}
                  </p>
                )}
              </div>

              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="jurisdiction">
                  {t("Licenses.jurisdiction")} *
                </Label>
                <Input
                  id="jurisdiction"
                  {...register("jurisdiction")}
                  placeholder={t("Licenses.jurisdictionPlaceholder")}
                />
                {errors.jurisdiction && (
                  <p className="text-xs text-destructive">
                    {errors.jurisdiction.message}
                  </p>
                )}
              </div>

              <div className="min-w-0 space-y-1.5 sm:col-span-2">
                <Label htmlFor="issuing_body">
                  {t("Licenses.issuingBody")} *
                </Label>
                <Input
                  id="issuing_body"
                  {...register("issuing_body")}
                  placeholder={t("Licenses.issuingBodyPlaceholder")}
                />
                {errors.issuing_body && (
                  <p className="text-xs text-destructive">
                    {errors.issuing_body.message}
                  </p>
                )}
              </div>

              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="issued_date">{t("Licenses.issuedDate")}</Label>
                <Input
                  id="issued_date"
                  type="date"
                  {...register("issued_date")}
                />
                {errors.issued_date && (
                  <p className="text-xs text-destructive">
                    {errors.issued_date.message}
                  </p>
                )}
              </div>

              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="expiration_date">
                  {t("Licenses.expirationDate")}
                </Label>
                <Input
                  id="expiration_date"
                  type="date"
                  {...register("expiration_date")}
                />
                {errors.expiration_date && (
                  <p className="text-xs text-destructive">
                    {errors.expiration_date.message}
                  </p>
                )}
              </div>

              <div className="min-w-0 space-y-1.5 sm:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label htmlFor="scope">{t("Licenses.scope")} *</Label>
                  <div className="flex flex-wrap gap-1">
                    {SCOPE_PRESET_KEYS.filter((key) => {
                      if (specialtyCategory === "ALL") return true
                      if (specialtyCategory === "PSYCHOLOGY") {
                        return (
                          key === "psychologyClinical" ||
                          key === "neurodevelopment"
                        )
                      }
                      if (specialtyCategory === "DENTAL") {
                        return (
                          key === "dentistryGeneral" || key === "orthodontics"
                        )
                      }
                      return (
                        key === "generalMedicine" ||
                        key === "internalMedicine" ||
                        key === "surgery" ||
                        key === "pediatrics" ||
                        key === "neurodevelopment"
                      )
                    }).map((presetKey) => (
                      <button
                        key={presetKey}
                        type="button"
                        onClick={() =>
                          setValue(
                            "scope",
                            t(`Licenses.scopePresets.${presetKey}`),
                            { shouldValidate: true }
                          )
                        }
                        className="rounded-md bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground"
                      >
                        {t(`Licenses.scopeLabels.${presetKey}`)}
                      </button>
                    ))}
                  </div>
                </div>
                <Textarea
                  id="scope"
                  rows={2}
                  {...register("scope")}
                  placeholder={t("Licenses.scopePlaceholder")}
                />
                {errors.scope && (
                  <p className="text-xs text-destructive">
                    {errors.scope.message}
                  </p>
                )}
              </div>
            </div>

            <Separator />

            {/* Verification Status (RBAC Gated) */}
            <div className="space-y-2 rounded-xl border bg-muted/30 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label
                  htmlFor="license_status"
                  className="flex items-center gap-1.5 font-medium"
                >
                  <span>{t("Licenses.verificationStatus")}</span>
                  {!isAdminOrCompliance && (
                    <Lock className="h-3.5 w-3.5 text-amber-500" aria-hidden />
                  )}
                </Label>
                {!isAdminOrCompliance && (
                  <Badge
                    variant="outline"
                    className="border-amber-500/30 bg-amber-500/10 text-[10px] font-semibold text-amber-700 dark:text-amber-300"
                  >
                    {t("Licenses.restrictedAdminBadge")}
                  </Badge>
                )}
              </div>

              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                    disabled={!isAdminOrCompliance}
                  >
                    <SelectTrigger id="license_status" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="PENDING_VERIFICATION">
                        {t("Licenses.statuses.PENDING_VERIFICATION")}
                      </SelectItem>
                      <SelectItem value="VERIFIED">
                        {t("Licenses.statuses.VERIFIED")}
                      </SelectItem>
                      <SelectItem value="REJECTED">
                        {t("Licenses.statuses.REJECTED")}
                      </SelectItem>
                      <SelectItem value="EXPIRED">
                        {t("Licenses.statuses.EXPIRED")}
                      </SelectItem>
                      <SelectItem value="SUSPENDED">
                        {t("Licenses.statuses.SUSPENDED")}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />

              {!isAdminOrCompliance && (
                <p className="text-[11px] text-muted-foreground">
                  {t("Licenses.pendingReviewHint")}
                </p>
              )}
            </div>

            {/* External Registry & Document Links */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="min-w-0 space-y-1.5">
                <Label
                  htmlFor="external_verification_source"
                  className="flex items-center gap-1.5"
                >
                  <Database className="h-3.5 w-3.5 text-primary" aria-hidden />
                  <span>{t("Licenses.externalConnector")}</span>
                </Label>
                <Controller
                  control={control}
                  name="external_verification_source"
                  render={({ field }) => (
                    <Select
                      value={field.value ?? "MANUAL"}
                      onValueChange={(val) =>
                        handleRegistrySourceChange(val, field.onChange)
                      }
                    >
                      <SelectTrigger
                        id="external_verification_source"
                        className="w-full"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="MANUAL">
                          {t("Licenses.registries.MANUAL")}
                        </SelectItem>
                        {filteredCountryRegistries.map((reg) => (
                          <SelectItem key={reg.value} value={reg.value}>
                            {t(`Licenses.registries.${reg.labelKey}`)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>

              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="external_verification_ref">
                  {t("Licenses.externalRef")}
                </Label>
                <Input
                  id="external_verification_ref"
                  {...register("external_verification_ref")}
                  disabled={!selectedSource || selectedSource === "MANUAL"}
                  placeholder={t("Licenses.externalRefPlaceholder")}
                />
              </div>

              <div className="min-w-0 space-y-1.5 sm:col-span-2">
                <Label
                  htmlFor="verification_url"
                  className="flex items-center gap-1.5"
                >
                  <ExternalLink
                    className="h-3.5 w-3.5 text-primary"
                    aria-hidden
                  />
                  <span>{t("Licenses.verificationUrl")}</span>
                </Label>
                <Input
                  id="verification_url"
                  {...register("verification_url")}
                  placeholder={t("Licenses.verificationUrlPlaceholder")}
                />
                {errors.verification_url && (
                  <p className="text-xs text-destructive">
                    {errors.verification_url.message}
                  </p>
                )}
              </div>

              <div className="min-w-0 space-y-1.5 sm:col-span-2">
                <Label
                  htmlFor="document_url"
                  className="flex items-center gap-1.5"
                >
                  <FileText className="h-3.5 w-3.5 text-primary" aria-hidden />
                  <span>{t("Licenses.documentUrl")}</span>
                </Label>
                <Input
                  id="document_url"
                  {...register("document_url")}
                  placeholder={t("Licenses.documentUrlPlaceholder")}
                />
                {errors.document_url && (
                  <p className="text-xs text-destructive">
                    {errors.document_url.message}
                  </p>
                )}
              </div>
            </div>
          </div>

          <DialogFooter className="gap-2 border-t bg-muted/20 px-4 py-3.5 sm:px-6 sm:py-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={loading}
            >
              {t("Common.cancel")}
            </Button>
            <Button type="submit" disabled={loading}>
              {loading && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
              )}
              {isEditing
                ? t("LicensesManager.updateCredential")
                : t("Licenses.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
