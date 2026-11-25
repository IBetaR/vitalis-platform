"use client"

/**
 * @file patient-portal-view.tsx
 * @description Scoped dashboard view for PATIENT / CLIENT_VIEWER showing:
 * 1) Partner organization (if affiliated)
 * 2) Two-party Digital Informed Consents
 * 3) Dental Treatment Quotes / Budgets (with patient approval/decline)
 * 4) Assigned specialists/practitioners (patient_assignments)
 * 5) Own profile data update
 * 6) Related appointments (with itemized session breakdowns & confirm/cancel)
 * 7) Own invoices (with itemized line items)
 */

import React, { useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { useLocale, useTranslations } from "next-intl"
import {
  Building2,
  Calendar,
  CheckCircle2,
  FileText,
  Save,
  UserCheck,
  UserCog,
  XCircle,
} from "lucide-react"
import { updateAppointmentAction } from "@/app/actions/appointments"
import { updateOwnPatientProfileAction } from "@/app/actions/patient-profile"
import { PatientConsentsPanel } from "@/components/dashboard/patient-consents-panel"
import { PatientQuotesPanel } from "@/components/dental/patient-quotes-panel"
import type { PatientPortalData } from "@/lib/api/patient-portal-server"
import type { User } from "@/lib/types/user"

interface PatientPortalViewProps {
  user: User
  portal: PatientPortalData
}

export function PatientPortalView({ user, portal }: PatientPortalViewProps) {
  const t = useTranslations("PatientPortal")
  const locale = useLocale()
  const router = useRouter()

  const [fullName, setFullName] = useState(
    user.full_name || portal.patientFullName || ""
  )
  const [phone, setPhone] = useState(user.phone ?? portal.patientPhone ?? "")
  const [appointments, setAppointments] = useState(portal.appointments)
  const [isPending, startTransition] = useTransition()
  const [isAptPending, startAptTransition] = useTransition()
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err"
    msg: string
  } | null>(null)
  const [aptFeedback, setAptFeedback] = useState<{
    type: "ok" | "err"
    msg: string
  } | null>(null)

  const dateTimeFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale === "es" ? "es-AR" : "en-US", {
        dateStyle: "medium",
        timeStyle: "short",
      }),
    [locale]
  )

  const dateFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale === "es" ? "es-AR" : "en-US", {
        dateStyle: "medium",
      }),
    [locale]
  )

  const handleProfileSave = (e: React.SubmitEvent<HTMLFormElement>) => {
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

  const handleAppointmentDecision = (
    appointmentId: string,
    status: "CONFIRMED" | "CANCELLED"
  ) => {
    setAptFeedback(null)
    startAptTransition(async () => {
      const res = await updateAppointmentAction({
        id: appointmentId,
        status,
      })
      if (!res.success) {
        setAptFeedback({
          type: "err",
          msg: res.error ?? t("appointments.actionError"),
        })
        return
      }
      setAppointments((prev) =>
        prev.map((item) =>
          item.id === appointmentId ? { ...item, status } : item
        )
      )
      setAptFeedback({
        type: "ok",
        msg:
          status === "CONFIRMED"
            ? t("appointments.confirmedSuccess")
            : t("appointments.cancelledSuccess"),
      })
      router.refresh()
    })
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Top Header */}
      <div className="flex flex-col gap-3 rounded-xl border border-sky-500/20 bg-sky-500/5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            {fullName || t("defaultTitle")}
          </h1>
          <p className="text-xs text-muted-foreground sm:text-sm">
            {user.email}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <nav
            aria-label="Portal sections"
            className="flex flex-wrap items-center gap-1.5 text-xs"
          >
            <a
              href="#portal-consents"
              className="rounded-md bg-background/80 px-2.5 py-1 font-medium text-foreground ring-1 ring-border transition-colors hover:bg-muted"
            >
              {t("consents.title", { count: portal.consents.length })}
            </a>
            <a
              href="#portal-quotes"
              className="rounded-md bg-background/80 px-2.5 py-1 font-medium text-foreground ring-1 ring-border transition-colors hover:bg-muted"
            >
              {t("quotes.title", { count: portal.quotes.length })}
            </a>
            <a
              href="#portal-specialists"
              className="rounded-md bg-background/80 px-2.5 py-1 font-medium text-foreground ring-1 ring-border transition-colors hover:bg-muted"
            >
              {t("specialists.title", { count: portal.assignments.length })}
            </a>
            <a
              href="#portal-appointments"
              className="rounded-md bg-background/80 px-2.5 py-1 font-medium text-foreground ring-1 ring-border transition-colors hover:bg-muted"
            >
              {t("appointments.title", { count: appointments.length })}
            </a>
            <a
              href="#portal-invoices"
              className="rounded-md bg-background/80 px-2.5 py-1 font-medium text-foreground ring-1 ring-border transition-colors hover:bg-muted"
            >
              {t("invoices.title", { count: portal.invoices.length })}
            </a>
            <a
              href="#portal-profile"
              className="rounded-md bg-background/80 px-2.5 py-1 font-medium text-foreground ring-1 ring-border transition-colors hover:bg-muted"
            >
              {t("profile.title")}
            </a>
          </nav>
          <span className="rounded-md bg-background/80 px-2.5 py-1 font-mono text-xs font-medium text-muted-foreground ring-1 ring-border">
            {user.role}
          </span>
        </div>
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

      {/* Two-Party Digital Informed Consents */}
      <PatientConsentsPanel
        consents={portal.consents}
        defaultFullName={fullName || portal.patientFullName || ""}
        defaultDocumentNumber={portal.patientDocumentNumber ?? ""}
      />

      {/* Dental Treatment Quotes & Budgets */}
      <PatientQuotesPanel quotes={portal.quotes} />

      {/* Grid: Assigned Specialists + Own Profile Update */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Assigned Specialists / Practitioners */}
        <section
          id="portal-specialists"
          className="scroll-mt-20 space-y-3 rounded-xl border border-border bg-card p-5 shadow-2xs"
        >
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
        <section
          id="portal-profile"
          className="scroll-mt-20 space-y-3 rounded-xl border border-border bg-card p-5 shadow-2xs"
        >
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
        <section
          id="portal-appointments"
          className="scroll-mt-20 space-y-3 rounded-xl border border-border bg-card p-5 shadow-2xs"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Calendar className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            <h2>{t("appointments.title", { count: appointments.length })}</h2>
          </div>

          {aptFeedback && (
            <p
              className={`rounded-md border px-3 py-2 text-xs font-medium ${
                aptFeedback.type === "ok"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-destructive/30 bg-destructive/10 text-destructive"
              }`}
            >
              {aptFeedback.msg}
            </p>
          )}

          {appointments.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              {t("appointments.empty")}
            </p>
          ) : (
            <div className="divide-y divide-border/70">
              {appointments.map((apt) => {
                const parsedDate = Date.parse(apt.scheduledAt)
                const formattedSchedule = Number.isNaN(parsedDate)
                  ? apt.scheduledAt
                  : dateTimeFormatter.format(new Date(parsedDate))
                const summary = apt.billingSummary
                const canRespond = apt.status === "SCHEDULED"

                return (
                  <div
                    key={apt.id}
                    className="space-y-2 py-3 text-xs first:pt-1 last:pb-1"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-foreground">
                          {formattedSchedule} · {apt.practitionerName}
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

                    {summary &&
                      (summary.line_items.length > 0 ||
                        summary.appointment_base_price > 0) && (
                        <div className="space-y-1 rounded-lg border border-border/60 bg-muted/25 p-2.5 text-[11px]">
                          <p className="font-semibold text-foreground">
                            {t("appointments.breakdownTitle")}
                          </p>
                          {summary.appointment_base_price > 0 && (
                            <div className="flex justify-between text-muted-foreground tabular-nums">
                              <span>
                                {t("appointments.appointmentBaseLabel")}
                              </span>
                              <span>
                                {summary.appointment_base_price.toFixed(2)}{" "}
                                {summary.currency}
                              </span>
                            </div>
                          )}
                          {summary.line_items
                            .filter((item) => item.source !== "APPOINTMENT_BASE")
                            .map((item, idx) => (
                              <div
                                key={item.id ?? `${apt.id}-item-${idx}`}
                                className="flex justify-between text-muted-foreground tabular-nums"
                              >
                                <span>
                                  {item.code} · {item.description} ×{" "}
                                  {item.quantity}
                                </span>
                                <span>
                                  {Number(item.line_total ?? 0).toFixed(2)}{" "}
                                  {summary.currency}
                                </span>
                              </div>
                            ))}
                          {summary.partner_coverage_amount > 0 && (
                            <div className="flex flex-wrap justify-between gap-2 border-t border-border/50 pt-1 text-[11px] tabular-nums">
                              <span className="text-emerald-700 dark:text-emerald-400">
                                {t("appointments.partnerCoverageShort")}:{" "}
                                {summary.partner_coverage_amount.toFixed(2)}{" "}
                                {summary.currency}
                              </span>
                              <span className="font-semibold text-foreground">
                                {t("appointments.patientCopayShort")}:{" "}
                                {summary.patient_copay_amount.toFixed(2)}{" "}
                                {summary.currency}
                              </span>
                            </div>
                          )}
                        </div>
                      )}

                    {canRespond && (
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <button
                          type="button"
                          disabled={isAptPending}
                          onClick={() =>
                            handleAppointmentDecision(apt.id, "CONFIRMED")
                          }
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          {t("appointments.confirmButton")}
                        </button>
                        <button
                          type="button"
                          disabled={isAptPending}
                          onClick={() =>
                            handleAppointmentDecision(apt.id, "CANCELLED")
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-destructive/40 bg-background px-2.5 py-1 text-[11px] font-medium text-destructive transition-colors hover:bg-destructive/10 disabled:opacity-50"
                        >
                          <XCircle className="h-3 w-3" />
                          {t("appointments.cancelButton")}
                        </button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </section>

        {/* Own Invoices */}
        <section
          id="portal-invoices"
          className="scroll-mt-20 space-y-3 rounded-xl border border-border bg-card p-5 shadow-2xs"
        >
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
              {portal.invoices.map((inv) => {
                const parsedIssued = Date.parse(inv.issuedAt)
                const formattedIssued = Number.isNaN(parsedIssued)
                  ? inv.issuedAt
                  : dateFormatter.format(new Date(parsedIssued))

                return (
                  <div
                    key={inv.id}
                    className="space-y-1.5 py-3 text-xs first:pt-1 last:pb-1"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-foreground">
                          {inv.invoiceNumber}{" "}
                          <span className="ml-1 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                            {inv.status}
                          </span>
                        </p>
                        <p className="text-muted-foreground">
                          {t("invoices.subtitle", {
                            concept:
                              inv.concept || t("invoices.defaultConcept"),
                            practitionerName: inv.practitionerName,
                          })}
                        </p>
                      </div>
                      <div className="text-right tabular-nums">
                        <p className="font-semibold text-foreground">
                          {inv.totalAmount.toFixed(2)} {inv.currency}
                        </p>
                        {inv.isNonMonetary && (
                          <span className="inline-block rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                            {t("invoices.nonMonetaryBadge")}
                          </span>
                        )}
                        <p className="text-[11px] text-muted-foreground">
                          {formattedIssued}
                        </p>
                      </div>
                    </div>

                    {inv.adjustments.length > 0 && (
                      <div className="space-y-0.5 rounded-md border border-emerald-500/25 bg-emerald-500/5 px-2.5 py-1.5 text-[11px]">
                        <p className="font-medium text-emerald-700 dark:text-emerald-400">
                          {t("invoices.adjustmentsLabel")}
                        </p>
                        {inv.adjustments.map((adj, idx) => (
                          <div
                            key={`${inv.id}-adj-${idx}`}
                            className="flex justify-between gap-2 text-emerald-700 tabular-nums dark:text-emerald-300"
                          >
                            <span className="truncate">
                              {adj.label}
                              {adj.code ? ` (${adj.code})` : ""}
                            </span>
                            <span className="font-semibold">
                              -{Number(adj.amount_deducted ?? 0).toFixed(2)}{" "}
                              {inv.currency}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {inv.lineItems.length > 0 && (
                      <div className="space-y-0.5 rounded-md border border-border/60 bg-muted/20 px-2.5 py-1.5 text-[11px]">
                        <p className="font-medium text-muted-foreground">
                          {t("invoices.itemsLabel")}
                        </p>
                        {inv.lineItems.map((line, idx) => (
                          <div
                            key={`${inv.id}-line-${idx}`}
                            className="flex justify-between gap-2 text-muted-foreground tabular-nums"
                          >
                            <span className="truncate">
                              {line.description} × {line.quantity}
                            </span>
                            <span className="font-medium text-foreground">
                              {Number(line.line_total ?? 0).toFixed(2)}{" "}
                              {inv.currency}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
