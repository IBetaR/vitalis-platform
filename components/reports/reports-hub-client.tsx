"use client"

/**
 * @file reports-hub-client.tsx
 * @description Filterable, responsive directory of dental/orthodontic &
 * psychology reports with a structured table on md+ and compact cards on mobile.
 */

import { useMemo, useState } from "react"
import Link from "next/link"
import { useLocale, useTranslations } from "next-intl"
import {
  ArrowUpRight,
  Brain,
  CheckCircle2,
  Clock,
  FileText,
  Search,
  Smile,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"

export type ReportDomain = "DENTAL" | "PSYCHOLOGY"

export interface ReportsHubItem {
  id: string
  domain: ReportDomain
  href: string
  reportCode: string
  patientId: string
  patientName: string
  patientDocument: string | null
  specialty: string
  recordCode: string | null
  sessionNumber: number
  reportType: string
  evaluationDate: string
  status: string
  isPaid: boolean
  price: number | null
  currency: string | null
}

interface ReportsHubClientProps {
  items: ReportsHubItem[]
}

export function ReportsHubClient({ items }: ReportsHubClientProps) {
  const locale = useLocale()
  const isEs = locale === "es"
  const tPsych = useTranslations("PsychologyWorkspace")

  const [query, setQuery] = useState("")
  const [specialtyFilter, setSpecialtyFilter] = useState<string>("ALL")
  const [statusFilter, setStatusFilter] = useState<string>("ALL")
  const [paymentFilter, setPaymentFilter] = useState<string>("ALL")

  const specialtyOptions = useMemo(() => {
    const set = new Set<string>()
    for (const item of items) {
      set.add(item.specialty.toUpperCase())
    }
    return Array.from(set)
  }, [items])

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase()
    return items.filter((item) => {
      if (
        specialtyFilter !== "ALL" &&
        item.specialty.toUpperCase() !== specialtyFilter
      ) {
        return false
      }
      if (
        statusFilter !== "ALL" &&
        item.status.toUpperCase() !== statusFilter
      ) {
        return false
      }
      if (paymentFilter === "PAID" && !item.isPaid) return false
      if (paymentFilter === "PENDING" && item.isPaid) return false

      if (!q) return true
      return (
        item.patientName.toLowerCase().includes(q) ||
        item.reportCode.toLowerCase().includes(q) ||
        (item.patientDocument?.toLowerCase().includes(q) ?? false) ||
        item.specialty.toLowerCase().includes(q)
      )
    })
  }, [items, query, specialtyFilter, statusFilter, paymentFilter])

  const formatStatus = (raw: string) => {
    const key = `reportStatuses.${raw.trim().toUpperCase()}` as never
    return tPsych.has(key) ? tPsych(key) : raw
  }

  const formatType = (raw: string) => {
    const key = `reportTypes.${raw.trim().toUpperCase()}` as never
    if (tPsych.has(key)) return tPsych(key)
    const mapEs: Record<string, string> = {
      INITIAL_EXAM: "Evaluación inicial",
      SOAP_SESSION: "Sesión SOAP",
      ORTHODONTIC_REPORT: "Informe ortodóncico",
      CLINICAL_JUSTIFICATION: "Justificación clínica",
      REFERRAL_NOTE: "Derivación",
      DISCHARGE_SUMMARY: "Alta / Cierre",
    }
    const mapEn: Record<string, string> = {
      INITIAL_EXAM: "Initial exam",
      SOAP_SESSION: "SOAP session",
      ORTHODONTIC_REPORT: "Orthodontic report",
      CLINICAL_JUSTIFICATION: "Clinical justification",
      REFERRAL_NOTE: "Referral note",
      DISCHARGE_SUMMARY: "Discharge summary",
    }
    const upper = raw.trim().toUpperCase()
    return (isEs ? mapEs[upper] : mapEn[upper]) ?? raw.replace(/_/g, " ")
  }

  const formatSpecialty = (raw: string) => {
    const upper = raw.trim().toUpperCase()
    const mapEs: Record<string, string> = {
      DENTISTRY: "Odontología",
      ODONTOLOGY: "Odontología",
      ORTHODONTICS: "Ortodoncia",
      PSYCHOLOGY: "Psicología",
      NEURODEVELOPMENT: "Neurodesarrollo",
      PSYCHIATRY: "Psiquiatría",
    }
    const mapEn: Record<string, string> = {
      DENTISTRY: "Dentistry",
      ODONTOLOGY: "Odontology",
      ORTHODONTICS: "Orthodontics",
      PSYCHOLOGY: "Psychology",
      NEURODEVELOPMENT: "Neurodevelopment",
      PSYCHIATRY: "Psychiatry",
    }
    return (isEs ? mapEs[upper] : mapEn[upper]) ?? raw
  }

  const renderSpecialtyBadge = (item: ReportsHubItem) => {
    const isDental = item.domain === "DENTAL"
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground">
        {isDental ? (
          <Smile
            className="h-3 w-3 text-sky-700 dark:text-sky-300"
            aria-hidden
          />
        ) : (
          <Brain
            className="h-3 w-3 text-teal-700 dark:text-teal-300"
            aria-hidden
          />
        )}
        <span>{formatSpecialty(item.specialty)}</span>
      </span>
    )
  }

  const renderPaymentPill = (item: ReportsHubItem) => (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap",
        item.isPaid
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
      )}
    >
      {item.isPaid ? (
        <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden />
      ) : (
        <Clock className="h-3 w-3 shrink-0" aria-hidden />
      )}
      <span>
        {item.isPaid
          ? isEs
            ? "Pagado"
            : "Paid"
          : isEs
            ? "Pendiente"
            : "Pending"}
        {typeof item.price === "number" && item.currency
          ? ` · ${item.currency} ${item.price.toFixed(2)}`
          : ""}
      </span>
    </span>
  )

  return (
    <div className="w-full min-w-0 space-y-4">
      {/* Filter Toolbar */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border bg-card p-3.5 shadow-2xs sm:grid-cols-12 sm:items-center sm:px-4">
        <div className="relative sm:col-span-5">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              isEs
                ? "Buscar por paciente, documento o código..."
                : "Search by patient, ID, or report code..."
            }
            className="h-9 rounded-xl bg-background pl-9 text-xs sm:text-sm"
          />
        </div>

        <div className="sm:col-span-3">
          <Select value={specialtyFilter} onValueChange={setSpecialtyFilter}>
            <SelectTrigger className="h-9 w-full rounded-xl bg-background text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">
                {isEs ? "Todas las especialidades" : "All specialties"}
              </SelectItem>
              {specialtyOptions.map((sp) => (
                <SelectItem key={sp} value={sp}>
                  {formatSpecialty(sp)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="sm:col-span-2">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-9 w-full rounded-xl bg-background text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">
                {isEs ? "Todos los estados" : "All statuses"}
              </SelectItem>
              <SelectItem value="DRAFT">{formatStatus("DRAFT")}</SelectItem>
              <SelectItem value="FINALIZED">
                {formatStatus("FINALIZED")}
              </SelectItem>
              <SelectItem value="AMENDED">{formatStatus("AMENDED")}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="sm:col-span-2">
          <Select value={paymentFilter} onValueChange={setPaymentFilter}>
            <SelectTrigger className="h-9 w-full rounded-xl bg-background text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">
                {isEs ? "Todo pago" : "All payments"}
              </SelectItem>
              <SelectItem value="PAID">{isEs ? "Pagado" : "Paid"}</SelectItem>
              <SelectItem value="PENDING">
                {isEs ? "Pendiente" : "Pending"}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Empty State or Table + Mobile Cards */}
      {filteredItems.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border bg-card px-4 py-10 text-center">
          <FileText className="h-7 w-7 text-muted-foreground" aria-hidden />
          <p className="text-sm font-semibold text-foreground">
            {isEs
              ? "No hay informes que coincidan con el filtro"
              : "No reports match the current filter"}
          </p>
          <p className="text-xs text-muted-foreground">
            {isEs
              ? "Ajusta la búsqueda o abre el expediente del paciente para registrar un nuevo informe."
              : "Adjust your search or open a patient record to create a new report."}
          </p>
        </div>
      ) : (
        <>
          {/* Desktop / Tablet Table */}
          <div className="hidden overflow-x-auto rounded-2xl border bg-card shadow-2xs md:block">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/35 hover:bg-muted/35">
                  <TableHead className="text-xs font-semibold">
                    {isEs ? "Código / Sesión" : "Code / Session"}
                  </TableHead>
                  <TableHead className="text-xs font-semibold">
                    {isEs ? "Paciente" : "Patient"}
                  </TableHead>
                  <TableHead className="text-xs font-semibold">
                    {isEs ? "Especialidad / Tipo" : "Specialty / Type"}
                  </TableHead>
                  <TableHead className="text-xs font-semibold">
                    {isEs ? "Fecha" : "Date"}
                  </TableHead>
                  <TableHead className="text-xs font-semibold">
                    {isEs ? "Estado" : "Status"}
                  </TableHead>
                  <TableHead className="text-xs font-semibold">
                    {isEs ? "Pago" : "Payment"}
                  </TableHead>
                  <TableHead className="text-right text-xs font-semibold">
                    {isEs ? "Acción" : "Action"}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredItems.map((item) => (
                  <TableRow
                    key={`${item.domain}-${item.id}`}
                    className="hover:bg-muted/25"
                  >
                    <TableCell className="align-middle">
                      <div className="font-mono text-xs font-semibold text-foreground">
                        {item.reportCode}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {tPsych("reportForm.sessionPrefix", {
                          session: item.sessionNumber,
                        })}
                      </div>
                    </TableCell>
                    <TableCell className="align-middle">
                      <div className="text-xs font-semibold text-foreground">
                        {item.patientName}
                      </div>
                      {item.patientDocument && (
                        <div className="font-mono text-[10px] text-muted-foreground">
                          {item.patientDocument}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="align-middle">
                      {renderSpecialtyBadge(item)}
                      <div className="mt-0.5 text-[11px] text-muted-foreground">
                        {formatType(item.reportType)}
                      </div>
                    </TableCell>
                    <TableCell className="align-middle font-mono text-xs text-muted-foreground tabular-nums">
                      {item.evaluationDate || "—"}
                    </TableCell>
                    <TableCell className="align-middle">
                      <Badge
                        variant="outline"
                        className="border-teal-600/25 text-[10px] text-teal-700 dark:text-teal-300"
                      >
                        {formatStatus(item.status)}
                      </Badge>
                    </TableCell>
                    <TableCell className="align-middle">
                      {renderPaymentPill(item)}
                    </TableCell>
                    <TableCell className="text-right align-middle">
                      <Button
                        asChild
                        size="sm"
                        variant="outline"
                        className="h-7 rounded-xl px-2.5 text-xs font-semibold"
                      >
                        <Link href={item.href}>
                          <span>{isEs ? "Abrir" : "Open"}</span>
                          <ArrowUpRight
                            className="ml-1 h-3.5 w-3.5"
                            aria-hidden
                          />
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Mobile Cards */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {filteredItems.map((item) => (
              <div
                key={`${item.domain}-${item.id}`}
                className="flex min-w-0 flex-col justify-between gap-3 rounded-2xl border bg-card p-4 shadow-2xs"
              >
                <div className="min-w-0 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-foreground">
                        {item.patientName}
                      </p>
                      <p className="truncate font-mono text-[11px] text-muted-foreground">
                        {item.reportCode} ·{" "}
                        {tPsych("reportForm.sessionPrefix", {
                          session: item.sessionNumber,
                        })}
                      </p>
                    </div>
                    <Badge
                      variant="outline"
                      className="shrink-0 border-teal-600/25 text-[10px] text-teal-700 dark:text-teal-300"
                    >
                      {formatStatus(item.status)}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                    {renderSpecialtyBadge(item)}
                    <span className="rounded-md bg-muted/70 px-2 py-0.5">
                      {formatType(item.reportType)}
                    </span>
                    {item.evaluationDate && (
                      <span className="font-mono text-[10px]">
                        {item.evaluationDate}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5">
                  {renderPaymentPill(item)}
                  <Button
                    asChild
                    size="sm"
                    variant="outline"
                    className="h-7 rounded-xl px-2.5 text-xs font-semibold"
                  >
                    <Link href={item.href}>
                      <span>{isEs ? "Abrir" : "Open"}</span>
                      <ArrowUpRight className="ml-1 h-3.5 w-3.5" aria-hidden />
                    </Link>
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
