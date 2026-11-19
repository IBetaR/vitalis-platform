/**
 * @file practitioner-licenses-manager.tsx
 * @description Client component for viewing, creating, and editing professional practitioner
 * licenses with multi-specialty scope support, status badges, and compliance review notices.
 */

"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import {
  Plus,
  Trash2,
  Award,
  ExternalLink,
  Loader2,
  Pencil,
  ShieldAlert,
  ShieldCheck,
  Clock,
  X,
} from "lucide-react"
import {
  createPractitionerLicenseAction,
  updatePractitionerLicenseAction,
  deletePractitionerLicenseAction,
} from "@/app/actions/practitioner-licenses"
import { cn } from "@/lib/utils"

export interface LicenseItem {
  id: string
  credential_type: string
  credential_code: string
  issuing_body: string
  jurisdiction: string
  scope: string
  status: string
  verification_url?: string | null
}

interface PractitionerLicensesManagerProps {
  practitionerId: string
  initialLicenses: LicenseItem[]
  defaultScope?: string
}

const EMPTY_FORM = {
  credential_type: "Professional License",
  credential_code: "",
  issuing_body: "",
  jurisdiction: "",
  scope: "",
  verification_url: "",
}

function getStatusBadgeConfig(status: string) {
  const normalized = status.toUpperCase()
  if (normalized === "VERIFIED" || normalized === "ACTIVE") {
    return {
      className:
        "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
      Icon: ShieldCheck,
    }
  }
  if (
    normalized === "REJECTED" ||
    normalized === "EXPIRED" ||
    normalized === "SUSPENDED"
  ) {
    return {
      className: "border-destructive/30 bg-destructive/10 text-destructive",
      Icon: ShieldAlert,
    }
  }
  return {
    className:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
    Icon: Clock,
  }
}

export function PractitionerLicensesManager({
  practitionerId,
  initialLicenses,
  defaultScope = "Clinical Psychology & Health",
}: PractitionerLicensesManagerProps) {
  const t = useTranslations("LicensesManager")
  const router = useRouter()

  const [licenses, setLicenses] = useState<LicenseItem[]>(initialLicenses)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const [formData, setFormData] = useState({
    ...EMPTY_FORM,
    scope: defaultScope,
  })

  // Keep local list synchronized when server revalidates initialLicenses
  useEffect(() => {
    setLicenses(initialLicenses)
  }, [initialLicenses])

  const handleOpenCreate = () => {
    setErrorMsg(null)
    setEditingId(null)
    setFormData({
      ...EMPTY_FORM,
      scope: defaultScope,
    })
    setIsFormOpen(true)
  }

  const handleOpenEdit = (license: LicenseItem) => {
    setErrorMsg(null)
    setEditingId(license.id)
    setFormData({
      credential_type: license.credential_type,
      credential_code: license.credential_code,
      issuing_body: license.issuing_body,
      jurisdiction: license.jurisdiction,
      scope: license.scope || defaultScope,
      verification_url: license.verification_url || "",
    })
    setIsFormOpen(true)
  }

  const handleCloseForm = () => {
    setIsFormOpen(false)
    setEditingId(null)
    setErrorMsg(null)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setErrorMsg(null)

    const payload = {
      credential_type: formData.credential_type.trim(),
      credential_code: formData.credential_code.trim(),
      issuing_body: formData.issuing_body.trim(),
      jurisdiction: formData.jurisdiction.trim(),
      scope: formData.scope.trim() || defaultScope,
      verification_url: formData.verification_url.trim(),
    }

    try {
      if (editingId) {
        await updatePractitionerLicenseAction(
          editingId,
          practitionerId,
          payload
        )
        setLicenses((prev) =>
          prev.map((item) =>
            item.id === editingId
              ? {
                  ...item,
                  ...payload,
                  verification_url: payload.verification_url || null,
                  status: "PENDING_REVIEW",
                }
              : item
          )
        )
      } else {
        await createPractitionerLicenseAction({
          practitioner_id: practitionerId,
          ...payload,
        })
      }

      setIsFormOpen(false)
      setEditingId(null)
      router.refresh()
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to save license."
      )
    } finally {
      setLoading(false)
    }
  }

  const handleDelete = async (licenseId: string) => {
    if (!confirm(t("deleteConfirm"))) return
    setDeletingId(licenseId)
    setErrorMsg(null)

    try {
      await deletePractitionerLicenseAction(licenseId, practitionerId)
      setLicenses((prev) => prev.filter((l) => l.id !== licenseId))
      router.refresh()
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to delete license."
      )
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="space-y-4 rounded-2xl border bg-card p-6 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
        <div className="flex items-center gap-2">
          <Award
            className="h-5 w-5 text-emerald-600 dark:text-emerald-400"
            aria-hidden
          />
          <h3 className="text-base font-bold text-foreground">{t("title")}</h3>
        </div>
        <button
          type="button"
          onClick={handleOpenCreate}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" aria-hidden /> {t("addCredential")}
        </button>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs font-medium text-destructive"
        >
          {errorMsg}
        </div>
      )}

      {/* Compliance Review Notice */}
      <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs leading-relaxed text-amber-800 dark:text-amber-300">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <p>{t("complianceNotice")}</p>
      </div>

      {isFormOpen && (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-xl border bg-muted/30 p-4"
        >
          <div className="flex items-center justify-between border-b pb-2">
            <h4 className="text-xs font-bold tracking-wider text-emerald-700 uppercase dark:text-emerald-400">
              {editingId ? t("editCredentialForm") : t("newCredentialForm")}
            </h4>
            <button
              type="button"
              onClick={handleCloseForm}
              aria-label={t("cancel")}
              className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label
                htmlFor="license-credential-type"
                className="text-xs font-medium text-foreground"
              >
                {t("credentialType")}
              </label>
              <input
                id="license-credential-type"
                type="text"
                required
                value={formData.credential_type}
                onChange={(e) =>
                  setFormData({ ...formData, credential_type: e.target.value })
                }
                className="w-full rounded-lg border bg-background px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-600 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="license-credential-code"
                className="text-xs font-medium text-foreground"
              >
                {t("licenseCode")}
              </label>
              <input
                id="license-credential-code"
                type="text"
                required
                placeholder="e.g. MN 45.820 / FPV N° 7.040"
                value={formData.credential_code}
                onChange={(e) =>
                  setFormData({ ...formData, credential_code: e.target.value })
                }
                className="w-full rounded-lg border bg-background px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label
                htmlFor="license-issuing-body"
                className="text-xs font-medium text-foreground"
              >
                {t("issuingBody")}
              </label>
              <input
                id="license-issuing-body"
                type="text"
                required
                placeholder="e.g. Ministerio de Salud / Colegio Profesional"
                value={formData.issuing_body}
                onChange={(e) =>
                  setFormData({ ...formData, issuing_body: e.target.value })
                }
                className="w-full rounded-lg border bg-background px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-600 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="license-jurisdiction"
                className="text-xs font-medium text-foreground"
              >
                {t("jurisdiction")}
              </label>
              <input
                id="license-jurisdiction"
                type="text"
                required
                placeholder="e.g. Nacional / CABA / Distrito Capital"
                value={formData.jurisdiction}
                onChange={(e) =>
                  setFormData({ ...formData, jurisdiction: e.target.value })
                }
                className="w-full rounded-lg border bg-background px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label
                htmlFor="license-scope"
                className="text-xs font-medium text-foreground"
              >
                {t("practiceScope")}
              </label>
              <input
                id="license-scope"
                type="text"
                required
                placeholder="e.g. Clinical Psychology & Health"
                value={formData.scope}
                onChange={(e) =>
                  setFormData({ ...formData, scope: e.target.value })
                }
                className="w-full rounded-lg border bg-background px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-600 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="license-verification-url"
                className="text-xs font-medium text-foreground"
              >
                {t("verificationUrl")}
              </label>
              <input
                id="license-verification-url"
                type="url"
                placeholder="https://..."
                value={formData.verification_url}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    verification_url: e.target.value,
                  })
                }
                className="w-full rounded-lg border bg-background px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={handleCloseForm}
              className="rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors hover:bg-muted"
            >
              {t("cancel")}
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
            >
              {loading && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
              )}
              {editingId ? t("updateCredential") : t("saveCredential")}
            </button>
          </div>
        </form>
      )}

      {/* Licenses List */}
      <div className="space-y-3">
        {licenses.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted-foreground">
            {t("noLicenses")}
          </p>
        ) : (
          licenses.map((license) => {
            const { className: badgeStyle, Icon: StatusIcon } =
              getStatusBadgeConfig(license.status)
            const isDeleting = deletingId === license.id

            return (
              <div
                key={license.id}
                className="flex items-start justify-between gap-3 rounded-xl border bg-muted/20 p-4 transition-colors hover:bg-muted/40"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-foreground">
                      {license.credential_code}
                    </span>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase",
                        badgeStyle
                      )}
                    >
                      <StatusIcon className="h-3 w-3" aria-hidden />
                      {license.status}
                    </span>
                  </div>

                  <p className="text-xs text-muted-foreground">
                    {license.issuing_body} ({license.jurisdiction}) —{" "}
                    <span className="font-medium text-foreground/85">
                      {license.credential_type}
                    </span>
                  </p>

                  {license.scope && (
                    <p className="text-[11px] text-muted-foreground">
                      {license.scope}
                    </p>
                  )}

                  {license.verification_url && (
                    <a
                      href={license.verification_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 pt-0.5 text-[11px] font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                    >
                      {t("verifyLink")}{" "}
                      <ExternalLink className="h-3 w-3" aria-hidden />
                    </a>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(license)}
                    disabled={isDeleting}
                    aria-label={t("editCredentialForm")}
                    className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
                  >
                    <Pencil className="h-4 w-4" aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(license.id)}
                    disabled={isDeleting}
                    aria-label={t("deleteConfirm")}
                    className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                  >
                    {isDeleting ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                    ) : (
                      <Trash2 className="h-4 w-4" aria-hidden />
                    )}
                  </button>
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
