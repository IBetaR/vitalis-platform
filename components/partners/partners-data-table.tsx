"use client"

/**
 * @file partners-data-table.tsx
 * @description shadcn/ui Table directory for partner organizations with localized strings, search, and atomic invoicing trigger.
 */

import { useDeferredValue, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { useLocale, useTranslations } from "next-intl"
import {
  Search,
  Building2,
  Plus,
  FileText,
  CheckCircle2,
  Loader2,
  AlertCircle,
} from "lucide-react"
import { PartnerOrganizationItem } from "@/lib/types/partner"
import { PartnerDialog } from "./partner-dialog"
import { generateBatchInvoiceAction } from "@/app/actions/partners"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

interface PartnersDataTableProps {
  partners: PartnerOrganizationItem[]
}

export function PartnersDataTable({ partners }: PartnersDataTableProps) {
  const t = useTranslations("Partners")
  const locale = useLocale()
  const router = useRouter()

  const [searchQuery, setSearchQuery] = useState("")
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [editingPartner, setEditingPartner] =
    useState<PartnerOrganizationItem | null>(null)
  const [invoicingPartnerId, setInvoicingPartnerId] = useState<string | null>(
    null
  )
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const deferredQuery = useDeferredValue(searchQuery.trim().toLowerCase())

  const numberFormatter = useMemo(
    () =>
      new Intl.NumberFormat(locale, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
    [locale]
  )

  const formatEntityType = (rawType: string) => {
    const upper = rawType.trim().toUpperCase()
    const key = `entityTypes.${upper}` as Parameters<typeof t.has>[0]
    return t.has(key) ? t(key) : rawType
  }

  const filteredPartners = useMemo(() => {
    if (!deferredQuery) return partners
    return partners.filter(
      (p) =>
        p.name.toLowerCase().includes(deferredQuery) ||
        p.entity_type.toLowerCase().includes(deferredQuery) ||
        formatEntityType(p.entity_type).toLowerCase().includes(deferredQuery) ||
        p.tax_id?.toLowerCase().includes(deferredQuery)
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partners, deferredQuery, locale])

  const handleGenerateInvoice = async (partnerId: string) => {
    setInvoicingPartnerId(partnerId)
    setSuccessMsg(null)
    setErrorMsg(null)

    try {
      const dueDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
        .toISOString()
        .split("T")[0]
      const res = await generateBatchInvoiceAction(partnerId, dueDate)
      if (res.success) {
        setSuccessMsg(
          t("invoiceSuccess", { invoiceNumber: res.invoiceNumber ?? "" })
        )
        router.refresh()
      } else {
        setErrorMsg(t("invoiceError"))
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t("invoiceError"))
    } finally {
      setInvoicingPartnerId(null)
    }
  }

  return (
    <div className="min-w-0 space-y-4">
      {successMsg && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs font-medium text-emerald-700 sm:p-4 sm:text-sm dark:text-emerald-300"
        >
          <CheckCircle2
            className="h-4 w-4 shrink-0 sm:h-5 sm:w-5"
            aria-hidden
          />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3.5 text-xs font-medium text-destructive sm:p-4 sm:text-sm"
        >
          <AlertCircle className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" aria-hidden />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Toolbar */}
      <div className="flex flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center sm:gap-4">
        <div className="relative w-full sm:w-96">
          <Search
            className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            placeholder={t("searchPlaceholder")}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-9 rounded-lg bg-background pl-9 text-sm"
          />
        </div>

        <Button
          type="button"
          onClick={() => setIsCreateOpen(true)}
          className="h-9 w-full gap-2 rounded-xl px-4 text-xs font-semibold shadow-2xs sm:w-auto"
        >
          <Plus className="h-4 w-4" aria-hidden />
          <span>{t("registerPartner")}</span>
        </Button>
      </div>

      {/* Table */}
      <div className="min-w-0 overflow-x-auto rounded-xl border bg-card shadow-2xs">
        <Table className="text-sm">
          <TableHeader className="bg-muted/50">
            <TableRow className="hover:bg-transparent">
              <TableHead className="p-4 text-xs font-semibold text-muted-foreground uppercase">
                {t("table.organization")}
              </TableHead>
              <TableHead className="p-4 text-xs font-semibold text-muted-foreground uppercase">
                {t("table.entityType")}
              </TableHead>
              <TableHead className="p-4 text-xs font-semibold text-muted-foreground uppercase">
                {t("table.taxId")}
              </TableHead>
              <TableHead className="p-4 text-xs font-semibold text-muted-foreground uppercase">
                {t("table.activePatients")}
              </TableHead>
              <TableHead className="p-4 text-xs font-semibold text-muted-foreground uppercase">
                {t("table.pendingUnbilled")}
              </TableHead>
              <TableHead className="p-4 text-right text-xs font-semibold text-muted-foreground uppercase">
                {t("table.actions")}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-border">
            {filteredPartners.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={6}
                  className="p-8 text-center text-xs text-muted-foreground sm:text-sm"
                >
                  {t("emptyState")}
                </TableCell>
              </TableRow>
            ) : (
              filteredPartners.map((partner) => {
                const pendingAmount = partner.pending_invoice_amount || 0
                const patientCount = partner.active_patients_count || 0
                const isInvoicing = invoicingPartnerId === partner.id
                const isInactive = partner.is_active === false

                return (
                  <TableRow
                    key={partner.id}
                    className="transition-colors hover:bg-muted/30"
                  >
                    <TableCell className="p-4">
                      <div className="flex flex-wrap items-center gap-2 font-medium text-foreground">
                        <Building2
                          className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400"
                          aria-hidden
                        />
                        <span>{partner.name}</span>
                        {isInactive && (
                          <Badge
                            variant="outline"
                            className="border-amber-500/35 bg-amber-500/10 text-[10px] text-amber-700 dark:text-amber-300"
                          >
                            {t("form.isActive")}: OFF
                          </Badge>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {partner.contact_email || t("noContactEmail")}
                      </div>
                    </TableCell>
                    <TableCell className="p-4">
                      <span className="inline-block rounded-md border border-sky-500/25 bg-sky-500/10 px-2.5 py-1 text-xs font-semibold text-sky-700 uppercase dark:text-sky-300">
                        {formatEntityType(partner.entity_type)}
                      </span>
                    </TableCell>
                    <TableCell className="p-4 font-mono text-xs text-muted-foreground tabular-nums">
                      {partner.tax_id || t("notAvailable")}
                    </TableCell>
                    <TableCell className="p-4 font-medium text-foreground tabular-nums">
                      {t("patientsCount", { count: patientCount })}
                    </TableCell>
                    <TableCell className="p-4 font-bold text-foreground tabular-nums">
                      ${numberFormatter.format(pendingAmount)} USD
                    </TableCell>
                    <TableCell className="p-4 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => handleGenerateInvoice(partner.id)}
                          disabled={isInvoicing || pendingAmount <= 0}
                          className="gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-medium text-white shadow-2xs hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          {isInvoicing ? (
                            <Loader2
                              className="h-3.5 w-3.5 animate-spin"
                              aria-hidden
                            />
                          ) : (
                            <FileText className="h-3.5 w-3.5" aria-hidden />
                          )}
                          <span>{t("batchInvoice")}</span>
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setEditingPartner(partner)}
                          className="rounded-lg px-3 py-1.5 text-xs font-medium"
                        >
                          {t("edit")}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Create Dialog */}
      <PartnerDialog
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
      />

      {/* Edit Dialog */}
      <PartnerDialog
        isOpen={Boolean(editingPartner)}
        onClose={() => setEditingPartner(null)}
        partnerToEdit={editingPartner}
      />
    </div>
  )
}
