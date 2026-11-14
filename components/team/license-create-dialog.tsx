/**
 * @file vitalis-platform/components/team/license-create-dialog.tsx
 * @description Modal dialog component enabling specialists to register credentials, with strict RBAC control on the status field.
 */

"use client"

import { useState } from "react"
import { useForm, type Resolver } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useTranslations } from "next-intl"
import { useRouter } from "next/navigation"
import { Shield, Loader2, X, ExternalLink, FileText, Lock } from "lucide-react"

import {
  createPractitionerLicenseSchema,
  PractitionerLicenseFormValues,
} from "@/lib/schemas/license"
import { createPractitionerLicense } from "@/lib/api/licenses-client"

interface LicenseCreateDialogProps {
  isOpen: boolean
  onClose: () => void
  practitionerId: string
  isAdminOrCompliance?: boolean // Passed from server context based on user profile role
}

export function LicenseCreateDialog({
  isOpen,
  onClose,
  practitionerId,
  isAdminOrCompliance = false,
}: LicenseCreateDialogProps) {
  const t = useTranslations()
  const [loading, setLoading] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const router = useRouter()

  const schema = createPractitionerLicenseSchema((key) => t(key))

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<PractitionerLicenseFormValues>({
    resolver: zodResolver(schema) as Resolver<PractitionerLicenseFormValues>,
    defaultValues: {
      credential_type: "MPPS_SACS_REGISTRATION",
      jurisdiction: "República Bolivariana de Venezuela",
      status: "PENDING_VERIFICATION",
    },
  })

  if (!isOpen) return null

  const onSubmit = async (values: PractitionerLicenseFormValues) => {
    setLoading(true)
    setServerError(null)

    // If regular practitioner, force status to PENDING_VERIFICATION regardless of form state
    const payload = {
      ...values,
      status: isAdminOrCompliance
        ? values.status
        : ("PENDING_VERIFICATION" as const),
    }

    const res = await createPractitionerLicense(practitionerId, payload)
    setLoading(false)

    if (!res.success) {
      setServerError(
        res.error || "Failed to register professional license record."
      )
      return
    }

    reset()
    onClose()
    router.refresh()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border bg-card shadow-xl">
        <div className="flex items-center justify-between border-b px-6 py-4">
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-primary" />
            <h3 className="text-lg font-bold text-foreground">
              {t("Licenses.title")}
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
            <div className="space-y-1.5">
              <label className="font-medium text-foreground">
                Credential Type *
              </label>
              <select
                {...register("credential_type")}
                className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
              >
                <option value="MPPS_SACS_REGISTRATION">
                  SACS / MPPS Registration (e.g., No. 737)
                </option>
                <option value="FPV_LICENSE">
                  Federation of Psychologists of Venezuela (FPV)
                </option>
                <option value="COLLEGE_LICENSE">
                  Regional College License
                </option>
              </select>
              {errors.credential_type && (
                <span className="text-xs text-destructive">
                  {errors.credential_type.message}
                </span>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="font-medium text-foreground">
                {t("Licenses.code")} *
              </label>
              <input
                {...register("credential_code")}
                placeholder="e.g. 737 (Tomo: 4, Folio: 138)"
                className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
              />
              {errors.credential_code && (
                <span className="text-xs text-destructive">
                  {errors.credential_code.message}
                </span>
              )}
            </div>

            {/* Status Field with RBAC Protection */}
            <div className="space-y-1.5 rounded-xl border bg-muted/30 p-3.5 sm:col-span-2">
              <div className="mb-1 flex items-center justify-between">
                <label className="flex items-center gap-1.5 font-medium text-foreground">
                  Verification Status{" "}
                  {!isAdminOrCompliance && (
                    <Lock className="h-3.5 w-3.5 text-amber-500" />
                  )}
                </label>
                {!isAdminOrCompliance && (
                  <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-600">
                    Restricted to Admin / Compliance
                  </span>
                )}
              </div>
              <select
                {...register("status")}
                disabled={!isAdminOrCompliance}
                className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
              >
                <option value="PENDING_VERIFICATION">
                  Pending Verification
                </option>
                <option value="VERIFIED">Verified</option>
                <option value="REJECTED">Rejected</option>
                <option value="EXPIRED">Expired</option>
              </select>
              {!isAdminOrCompliance && (
                <p className="mt-1 text-[11px] text-muted-foreground">
                  New submissions automatically start as pending and require
                  compliance review.
                </p>
              )}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label className="font-medium text-foreground">
                {t("Licenses.issuingBody")} *
              </label>
              <input
                {...register("issuing_body")}
                placeholder="e.g. Ministerio del Poder Popular para la Salud - SACS"
                className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
              />
              {errors.issuing_body && (
                <span className="text-xs text-destructive">
                  {errors.issuing_body.message}
                </span>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="font-medium text-foreground">
                {t("Licenses.jurisdiction")} *
              </label>
              <input
                {...register("jurisdiction")}
                placeholder="e.g. República Bolivariana de Venezuela"
                className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
              />
              {errors.jurisdiction && (
                <span className="text-xs text-destructive">
                  {errors.jurisdiction.message}
                </span>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="font-medium text-foreground">Issued Date</label>
              <input
                {...register("issued_date")}
                type="date"
                className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label className="font-medium text-foreground">
                {t("Licenses.scope")} *
              </label>
              <textarea
                {...register("scope")}
                rows={2}
                placeholder="e.g. Authorized to practice clinical psychology nationwide..."
                className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
              />
              {errors.scope && (
                <span className="text-xs text-destructive">
                  {errors.scope.message}
                </span>
              )}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label className="flex items-center gap-1.5 font-medium text-foreground">
                <ExternalLink className="h-4 w-4 text-primary" />{" "}
                {t("Licenses.verificationUrl")}
              </label>
              <input
                {...register("verification_url")}
                placeholder="e.g. http://www.sacs.gob.ve"
                className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
              />
              {errors.verification_url && (
                <span className="text-xs text-destructive">
                  {errors.verification_url.message}
                </span>
              )}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label className="flex items-center gap-1.5 font-medium text-foreground">
                <FileText className="h-4 w-4 text-primary" />{" "}
                {t("Licenses.documentUrl")}
              </label>
              <input
                {...register("document_url")}
                placeholder="e.g. https://...supabase.co/storage/v1/object/public/licenses/certificate.pdf"
                className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
              />
              {errors.document_url && (
                <span className="text-xs text-destructive">
                  {errors.document_url.message}
                </span>
              )}
            </div>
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
              {t("Licenses.save")}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
