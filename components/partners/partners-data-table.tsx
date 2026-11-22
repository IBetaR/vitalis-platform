/**
 * @file partners-data-table.tsx
 * @description shadcn/ui Table directory for partner organizations with localized strings, search, and atomic invoicing trigger.
 */

"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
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
  const [searchQuery, setSearchQuery] = useState("")
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [editingPartner, setEditingPartner] =
    useState<PartnerOrganizationItem | null>(null)
  const [invoicingPartnerId, setInvoicingPartnerId] = useState<string | null>(
    null
  )
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const router = useRouter()

  const filteredPartners = partners.filter(
    (p) =>
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.entity_type.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.tax_id?.toLowerCase().includes(searchQuery.toLowerCase())
  )

  const handleGenerateInvoice = async (partnerId: string) => {
    setInvoicingPartnerId(partnerId)
    setSuccessMsg(null)
    setErrorMsg(null)

    try {
      // Default due date: 30 days from now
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
    <div className="space-y-4">
      {successMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm font-medium text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm font-medium text-destructive">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Toolbar */}
      <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
        <div className="relative w-full sm:w-96">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
          <Input
            type="text"
            placeholder={t("searchPlaceholder")}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-9 rounded-lg bg-background pl-9 text-sm"
          />
        </div>

        <Button
          type="button"
          onClick={() => setIsCreateOpen(true)}
          className="w-full gap-2 rounded-xl px-4 py-2 text-xs font-semibold shadow sm:w-auto"
        >
          <Plus className="h-4 w-4" />
          {t("registerPartner")}
        </Button>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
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
                  className="p-8 text-center text-muted-foreground"
                >
                  {t("emptyState")}
                </TableCell>
              </TableRow>
            ) : (
              filteredPartners.map((partner) => {
                const pendingAmount = partner.pending_invoice_amount || 0
                const patientCount = partner.active_patients_count || 0
                const isInvoicing = invoicingPartnerId === partner.id

                return (
                  <TableRow
                    key={partner.id}
                    className="transition-colors hover:bg-muted/30"
                  >
                    <TableCell className="p-4">
                      <div className="flex items-center gap-2 font-medium text-foreground">
                        <Building2 className="h-4 w-4 shrink-0 text-blue-600" />
                        <span>{partner.name}</span>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {partner.contact_email || t("noContactEmail")}
                      </div>
                    </TableCell>
                    <TableCell className="p-4">
                      <span className="rounded-md bg-blue-500/10 px-2.5 py-1 text-xs font-semibold text-blue-600 uppercase dark:text-blue-400">
                        {partner.entity_type}
                      </span>
                    </TableCell>
                    <TableCell className="p-4 text-muted-foreground tabular-nums">
                      {partner.tax_id || t("notAvailable")}
                    </TableCell>
                    <TableCell className="p-4 font-medium text-foreground tabular-nums">
                      {t("patientsCount", { count: patientCount })}
                    </TableCell>
                    <TableCell className="p-4 font-bold text-foreground tabular-nums">
                      $
                      {pendingAmount.toLocaleString("en-US", {
                        minimumFractionDigits: 2,
                      })}{" "}
                      USD
                    </TableCell>
                    <TableCell className="p-4 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => handleGenerateInvoice(partner.id)}
                          disabled={isInvoicing || pendingAmount <= 0}
                          className="gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-teal-800 disabled:opacity-40"
                        >
                          {isInvoicing ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <FileText className="h-3.5 w-3.5" />
                          )}
                          {t("batchInvoice")}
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
