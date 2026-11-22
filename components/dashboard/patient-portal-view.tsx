"use client"

/**
 * @file patient-portal-view.tsx
 * @description Scoped dashboard view for PATIENT / CLIENT_VIEWER showing only:
 * 1) Assigned specialists/practitioners (patient_assignments)
 * 2) Related appointments
 * 3) Own profile data update
 * 4) Own invoices
 * 5) Partner organization (if affiliated)
 */

import React, { useState, useTransition } from "react"
import { useTranslations } from "next-intl"
import {
  Building2,
  Calendar,
  FileText,
  Save,
  UserCheck,
  UserCog,
} from "lucide-react"
import { updateOwnPatientProfileAction } from "@/app/actions/patient-profile"
import type { PatientPortalData } from "@/lib/api/patient-portal-server"
import type { User } from "@/lib/types/user"

interface PatientPortalViewProps {
  user: User
  portal: PatientPortalData
}

export function PatientPortalView({ user, portal }: PatientPortalViewProps) {
  const t = useTranslations("PatientPortal")

  const [fullName, setFullName] = useState(
    user.full_name || portal.patientFullName || ""
  )
  const [phone, setPhone] = useState(user.phone ?? portal.patientPhone ?? "")
  const [isPending, startTransition] = useTransition()
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err"
    msg: string
  } | null>(null)

  const handleProfileSave = (e: React.FormEvent) => {
    e.preventDefault()
    setFeedback(null)
    startTransition(async () => {
      const res = await updateOwnPatientProfileAction({ fullName, phone })
      if (!res.success) {
        setFeedback({
          type: "err",
          msg: res.error ?? t("profile.updateError"),
        })
      } else {
        setFeedback({ type: "ok", msg: t("profile.updatedSuccess") })
      }
    })
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-500/20 bg-sky-500/5 px-4 py-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            {fullName || t("defaultTitle")}
          </h1>
          <p className="text-xs text-muted-foreground sm:text-sm">
            {user.email}
          </p>
        </div>
        <span className="rounded-md bg-background/80 px-2.5 py-1 font-mono text-xs font-medium text-muted-foreground ring-1 ring-border">
          {user.role}
        </span>
      </div>

      {/* Partner Organization (shown if linked) */}
      {portal.partner && (
        <section className="rounded-xl border border-border bg-card p-5 shadow-2xs">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Building2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <h2>{t("partner.title")}</h2>
          </div>
          <div className="mt-3 grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <span className="text-muted-foreground">
                {t("partner.organization")}
              </span>
              <p className="mt-0.5 font-semibold text-foreground">
                {portal.partner.name}
              </p>
            </div>
            <div>
              <span className="text-muted-foreground">
                {t("partner.entityType")}
              </span>
              <p className="mt-0.5 font-medium text-foreground">
                {portal.partner.entityType}
              </p>
            </div>
            <div>
              <span className="text-muted-foreground">
                {t("partner.affiliationCode")}
              </span>
              <p className="mt-0.5 font-mono font-medium text-foreground">
                {portal.partner.affiliationCode || "—"}
              </p>
            </div>
            <div>
              <span className="text-muted-foreground">
                {t("partner.contact")}
              </span>
              <p className="mt-0.5 font-medium text-foreground">
                {portal.partner.contactEmail ||
                  portal.partner.contactPhone ||
                  portal.partner.taxId ||
                  "—"}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Grid: Assigned Specialists + Own Profile Update */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Assigned Specialists / Practitioners */}
        <section className="space-y-3 rounded-xl border border-border bg-card p-5 shadow-2xs">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <UserCheck className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            <h2>
              {t("specialists.title", { count: portal.assignments.length })}
            </h2>
          </div>

          {portal.assignments.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              {t("specialists.empty")}
            </p>
          ) : (
            <div className="divide-y divide-border/70">
              {portal.assignments.map((item) => (
                <div
                  key={item.assignmentId}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs first:pt-1 last:pb-1"
                >
                  <div>
                    <p className="font-semibold text-foreground">
                      {item.fullName}
                    </p>
                    <p className="text-muted-foreground">
                      {item.specialty}
                      {item.licenseNumbers.length > 0
                        ? ` · ${t("specialists.licensePrefix", {
                            licenses: item.licenseNumbers.join(", "),
                          })}`
                        : ""}
                    </p>
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    {item.phone || item.email}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Update Own Main Profile Data */}
        <section className="space-y-3 rounded-xl border border-border bg-card p-5 shadow-2xs">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <UserCog className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <h2>{t("profile.title")}</h2>
          </div>

          <form onSubmit={handleProfileSave} className="space-y-3 text-sm">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted-foreground">
                {t("profile.fullNameLabel")}
              </span>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted-foreground">
                {t("profile.phoneLabel")}
              </span>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={t("profile.phonePlaceholder")}
                className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted-foreground">
                {t("profile.emailLabel")}
              </span>
              <input
                type="email"
                disabled
                value={user.email}
                className="w-full rounded-md border border-input bg-muted/50 px-3 py-1.5 text-sm text-muted-foreground opacity-75"
              />
            </label>

            {feedback && (
              <p
                className={`text-xs font-medium ${
                  feedback.type === "ok"
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-destructive dark:text-rose-400"
                }`}
              >
                {feedback.msg}
              </p>
            )}

            <button
              type="submit"
              disabled={isPending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              <span>
                {isPending
                  ? t("profile.savingButton")
                  : t("profile.saveButton")}
              </span>
            </button>
          </form>
        </section>
      </div>

      {/* Grid: Appointments + Invoices */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Related Appointments */}
        <section className="space-y-3 rounded-xl border border-border bg-card p-5 shadow-2xs">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Calendar className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            <h2>
              {t("appointments.title", { count: portal.appointments.length })}
            </h2>
          </div>

          {portal.appointments.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              {t("appointments.empty")}
            </p>
          ) : (
            <div className="divide-y divide-border/70">
              {portal.appointments.map((apt) => (
                <div
                  key={apt.id}
                  className="flex items-center justify-between gap-3 py-3 text-xs first:pt-1 last:pb-1"
                >
                  <div>
                    <p className="font-semibold text-foreground">
                      {new Date(apt.scheduledAt).toLocaleString()} ·{" "}
                      {apt.practitionerName}
                    </p>
                    <p className="text-muted-foreground">
                      {t("appointments.meta", {
                        serviceType: apt.serviceType,
                        status: apt.status,
                      })}
                      {apt.partnerName
                        ? t("appointments.partnerSuffix", {
                            partnerName: apt.partnerName,
                          })
                        : ""}
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <p className="font-semibold text-foreground">
                      {apt.price.toFixed(2)} {apt.currency}
                    </p>
                    <p
                      className={
                        apt.isPaid
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-amber-600 dark:text-amber-400"
                      }
                    >
                      {apt.isPaid
                        ? t("appointments.paid")
                        : t("appointments.unpaid")}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Own Invoices */}
        <section className="space-y-3 rounded-xl border border-border bg-card p-5 shadow-2xs">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <FileText className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <h2>{t("invoices.title", { count: portal.invoices.length })}</h2>
          </div>

          {portal.invoices.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              {t("invoices.empty")}
            </p>
          ) : (
            <div className="divide-y divide-border/70">
              {portal.invoices.map((inv) => (
                <div
                  key={inv.id}
                  className="flex items-center justify-between gap-3 py-3 text-xs first:pt-1 last:pb-1"
                >
                  <div>
                    <p className="font-semibold text-foreground">
                      {inv.invoiceNumber}{" "}
                      <span className="ml-1 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                        {inv.status}
                      </span>
                    </p>
                    <p className="text-muted-foreground">
                      {t("invoices.subtitle", {
                        concept: inv.concept || t("invoices.defaultConcept"),
                        practitionerName: inv.practitionerName,
                      })}
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <p className="font-semibold text-foreground">
                      {inv.totalAmount.toFixed(2)} {inv.currency}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {new Date(inv.issuedAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
