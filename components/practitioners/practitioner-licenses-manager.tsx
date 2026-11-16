/**
 * @file practitioner-licenses-manager.tsx
 * @description Client component for viewing, creating, and editing professional practitioner licenses with compliance review notices and internationalization support.
 */

"use client"

import { useState } from "react"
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
  X,
} from "lucide-react"
import {
  createPractitionerLicenseAction,
  updatePractitionerLicenseAction,
  deletePractitionerLicenseAction,
} from "@/app/actions/practitioner-licenses"

interface LicenseItem {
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
}

export function PractitionerLicensesManager({
  practitionerId,
  initialLicenses,
}: PractitionerLicensesManagerProps) {
  const t = useTranslations("LicensesManager")
  const [licenses, setLicenses] = useState<LicenseItem[]>(initialLicenses)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const router = useRouter()

  const [formData, setFormData] = useState({
    credential_type: "Professional License",
    credential_code: "",
    issuing_body: "",
    jurisdiction: "",
    scope: "Clinical Psychology & Health",
    verification_url: "",
  })

  const handleOpenCreate = () => {
    setEditingId(null)
    setFormData({
      credential_type: "Professional License",
      credential_code: "",
      issuing_body: "",
      jurisdiction: "",
      scope: "Clinical Psychology & Health",
      verification_url: "",
    })
    setIsFormOpen(true)
  }

  const handleOpenEdit = (license: LicenseItem) => {
    setEditingId(license.id)
    setFormData({
      credential_type: license.credential_type,
      credential_code: license.credential_code,
      issuing_body: license.issuing_body,
      jurisdiction: license.jurisdiction,
      scope: license.scope,
      verification_url: license.verification_url || "",
    })
    setIsFormOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setErrorMsg(null)

    try {
      if (editingId) {
        await updatePractitionerLicenseAction(
          editingId,
          practitionerId,
          formData
        )
      } else {
        await createPractitionerLicenseAction({
          practitioner_id: practitionerId,
          ...formData,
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
    try {
      await deletePractitionerLicenseAction(licenseId, practitionerId)
      setLicenses(licenses.filter((l) => l.id !== licenseId))
      router.refresh()
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to delete license.")
    }
  }

  return (
    <div className="space-y-4 rounded-2xl border bg-card p-6 shadow-sm">
      <div className="flex items-center justify-between border-b pb-4">
        <div className="flex items-center gap-2">
          <Award className="h-5 w-5 text-primary" />
          <h3 className="text-base font-bold text-foreground">{t("title")}</h3>
        </div>
        <button
          onClick={handleOpenCreate}
          className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-teal-800"
        >
          <Plus className="h-4 w-4" /> {t("addCredential")}
        </button>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-destructive/10 p-3 text-xs font-semibold text-destructive">
          {errorMsg}
        </div>
      )}

      {/* Compliance Review Notice */}
      <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-700 dark:text-amber-400">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
        <p>{t("complianceNotice")}</p>
      </div>

      {isFormOpen && (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-xl border bg-muted/30 p-4"
        >
          <div className="flex items-center justify-between border-b pb-2">
            <h4 className="text-xs font-bold tracking-wider text-primary uppercase">
              {editingId ? t("editCredentialForm") : t("newCredentialForm")}
            </h4>
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                {t("credentialType")}
              </label>
              <input
                type="text"
                required
                value={formData.credential_type}
                onChange={(e) =>
                  setFormData({ ...formData, credential_type: e.target.value })
                }
                className="w-full rounded-lg border bg-background px-3 py-2 text-xs focus:ring-2 focus:ring-primary focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                {t("licenseCode")}
              </label>
              <input
                type="text"
                required
                placeholder="e.g. FPV N° 7.040"
                value={formData.credential_code}
                onChange={(e) =>
                  setFormData({ ...formData, credential_code: e.target.value })
                }
                className="w-full rounded-lg border bg-background px-3 py-2 text-xs focus:ring-2 focus:ring-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                {t("issuingBody")}
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Federación de Psicólogos de Venezuela"
                value={formData.issuing_body}
                onChange={(e) =>
                  setFormData({ ...formData, issuing_body: e.target.value })
                }
                className="w-full rounded-lg border bg-background px-3 py-2 text-xs focus:ring-2 focus:ring-primary focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                {t("jurisdiction")}
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Distrito Capital / Barinas"
                value={formData.jurisdiction}
                onChange={(e) =>
                  setFormData({ ...formData, jurisdiction: e.target.value })
                }
                className="w-full rounded-lg border bg-background px-3 py-2 text-xs focus:ring-2 focus:ring-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-foreground">
              {t("verificationUrl")}
            </label>
            <input
              type="url"
              placeholder="https://..."
              value={formData.verification_url}
              onChange={(e) =>
                setFormData({ ...formData, verification_url: e.target.value })
              }
              className="w-full rounded-lg border bg-background px-3 py-2 text-xs focus:ring-2 focus:ring-primary focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              className="rounded-lg border px-3 py-1.5 text-xs font-semibold hover:bg-muted"
            >
              {t("cancel")}
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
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
          licenses.map((license) => (
            <div
              key={license.id}
              className="flex items-center justify-between rounded-xl border bg-muted/20 p-4 transition-colors hover:bg-muted/40"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-foreground">
                    {license.credential_code}
                  </span>
                  <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[10px] font-bold text-primary uppercase">
                    {license.status}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {license.issuing_body} ({license.jurisdiction}) —{" "}
                  <span className="font-medium">{license.credential_type}</span>
                </p>
                {license.verification_url && (
                  <a
                    href={license.verification_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
                  >
                    {t("verifyLink")} <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => handleOpenEdit(license)}
                  className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  title="Edit credential"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  onClick={() => handleDelete(license.id)}
                  className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                  title="Delete credential"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
