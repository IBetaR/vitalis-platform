/**
 * @file practitioner-licenses-manager.tsx
 * @description Client component for viewing and deleting practitioner licenses,
 * delegating both credential creation and editing to `LicenseCreateDialog` with
 * specialty-aware session context.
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
  Calendar,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  LicenseCreateDialog,
  type EditableLicenseItem,
} from "@/components/team/license-create-dialog"
import { deletePractitionerLicenseAction } from "@/app/actions/practitioner-licenses"
import { cn } from "@/lib/utils"

export type LicenseItem = EditableLicenseItem

interface PractitionerLicensesManagerProps {
  practitionerId: string
  initialLicenses: LicenseItem[]
  canManage?: boolean
  isAdminOrCompliance?: boolean
  defaultCountryCode?: string
  sessionSpecialty?: string | null
  sessionRole?: string | null
}

function isSafeHttpUrl(url?: string | null): boolean {
  if (!url) return false
  try {
    const parsed = new URL(url)
    return parsed.protocol === "https:" || parsed.protocol === "http:"
  } catch {
    return false
  }
}

function getStatusBadgeConfig(status: string) {
  const normalized = (status || "PENDING_VERIFICATION").trim().toUpperCase()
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
    normalized === "SUSPENDED" ||
    normalized === "REVOKED"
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
  canManage = true,
  isAdminOrCompliance = false,
  defaultCountryCode = "VE",
  sessionSpecialty = null,
  sessionRole = null,
}: PractitionerLicensesManagerProps) {
  const t = useTranslations("LicensesManager")
  const router = useRouter()

  const [licenses, setLicenses] = useState<LicenseItem[]>(initialLicenses)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [editingLicense, setEditingLicense] = useState<LicenseItem | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    setLicenses(initialLicenses)
  }, [initialLicenses])

  const handleOpenCreate = () => {
    if (!canManage) return
    setErrorMsg(null)
    setEditingLicense(null)
    setIsDialogOpen(true)
  }

  const handleOpenEdit = (license: LicenseItem) => {
    if (!canManage) return
    setErrorMsg(null)
    setEditingLicense(license)
    setIsDialogOpen(true)
  }

  const handleCloseDialog = () => {
    setIsDialogOpen(false)
    setEditingLicense(null)
  }

  const handleDelete = async (licenseId: string) => {
    if (!canManage) return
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
        {canManage && (
          <Button
            type="button"
            onClick={handleOpenCreate}
            className="bg-emerald-600 text-white hover:bg-emerald-700"
          >
            <Plus className="mr-1.5 h-4 w-4" aria-hidden />
            {t("addCredential")}
          </Button>
        )}
      </div>

      {canManage && (
        <LicenseCreateDialog
          isOpen={isDialogOpen}
          onClose={handleCloseDialog}
          practitionerId={practitionerId}
          isAdminOrCompliance={isAdminOrCompliance}
          defaultCountryCode={defaultCountryCode}
          sessionSpecialty={sessionSpecialty}
          sessionRole={sessionRole}
          initialLicense={editingLicense}
        />
      )}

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
            const safeUrl = isSafeHttpUrl(license.verification_url)
              ? license.verification_url!
              : null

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
                    {license.country_code && (
                      <Badge
                        variant="secondary"
                        className="font-mono text-[10px] uppercase"
                      >
                        {license.country_code}
                      </Badge>
                    )}
                    <Badge
                      variant="outline"
                      className={cn(
                        "gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase",
                        badgeStyle
                      )}
                    >
                      <StatusIcon className="h-3 w-3" aria-hidden />
                      {license.status}
                    </Badge>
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

                  {(license.issued_date || license.expiration_date) && (
                    <p className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
                      <Calendar className="h-3 w-3" aria-hidden />
                      {license.issued_date && (
                        <span>Issued: {license.issued_date}</span>
                      )}
                      {license.issued_date && license.expiration_date && (
                        <span>·</span>
                      )}
                      {license.expiration_date && (
                        <span>Expires: {license.expiration_date}</span>
                      )}
                    </p>
                  )}

                  {safeUrl && (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 pt-0.5 text-[11px] font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                    >
                      {t("verifyLink")}{" "}
                      <ExternalLink className="h-3 w-3" aria-hidden />
                    </a>
                  )}
                </div>

                {canManage && (
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => handleOpenEdit(license)}
                      disabled={isDeleting}
                      aria-label={t("editCredentialForm")}
                      className="h-8 w-8 text-muted-foreground hover:text-foreground"
                    >
                      <Pencil className="h-4 w-4" aria-hidden />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDelete(license.id)}
                      disabled={isDeleting}
                      aria-label={t("deleteConfirm")}
                      className="h-8 w-8 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    >
                      {isDeleting ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                      ) : (
                        <Trash2 className="h-4 w-4" aria-hidden />
                      )}
                    </Button>
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
