/**
 * @file partners-data-table.tsx
 * @description Table directory for partner organizations with search and atomic invoicing trigger.
 */

"use client"

import { useState } from "react"
import {
  Search,
  Building2,
  Plus,
  FileText,
  CheckCircle2,
  Loader2,
} from "lucide-react"
import { PartnerOrganizationItem } from "@/lib/types/partner"
import { PartnerDialog } from "./partner-dialog"
import { generateBatchInvoiceAction } from "@/app/actions/partners"
import { useRouter } from "next/navigation"

interface PartnersDataTableProps {
  partners: PartnerOrganizationItem[]
}

export function PartnersDataTable({ partners }: PartnersDataTableProps) {
  const [searchQuery, setSearchQuery] = useState("")
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [editingPartner, setEditingPartner] =
    useState<PartnerOrganizationItem | null>(null)
  const [invoicingPartnerId, setInvoicingPartnerId] = useState<string | null>(
    null
  )
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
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

    try {
      // Default due date: 30 days from now
      const dueDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
        .toISOString()
        .split("T")[0]
      const res = await generateBatchInvoiceAction(partnerId, dueDate)
      if (res.success) {
        setSuccessMsg(
          `Successfully generated corporate batch invoice: ${res.invoiceNumber}`
        )
        router.refresh()
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to generate invoice.")
    } finally {
      setInvoicingPartnerId(null)
    }
  }

  return (
    <div className="space-y-4">
      {successMsg && (
        <div className="flex items-center gap-2 rounded-xl bg-emerald-500/10 p-4 text-sm font-medium text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="h-5 w-5" />
          {successMsg}
        </div>
      )}

      {/* Toolbar */}
      <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
        <div className="relative w-full sm:w-96">
          <Search className="absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search partners by name, type, or tax ID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-lg border bg-background py-2 pr-4 pl-9 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
          />
        </div>

        <button
          onClick={() => setIsCreateOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow transition-colors hover:bg-primary/90"
        >
          <Plus className="h-4 w-4" />
          Register Partner
        </button>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-muted/50 text-xs text-muted-foreground uppercase">
              <tr>
                <th className="p-4 font-semibold">Organization</th>
                <th className="p-4 font-semibold">Entity Type</th>
                <th className="p-4 font-semibold">Tax ID / CUIT</th>
                <th className="p-4 font-semibold">Active Patients</th>
                <th className="p-4 font-semibold">Pending Unbilled</th>
                <th className="p-4 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredPartners.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="p-8 text-center text-muted-foreground"
                  >
                    No partner organizations registered.
                  </td>
                </tr>
              ) : (
                filteredPartners.map((partner) => (
                  <tr
                    key={partner.id}
                    className="transition-colors hover:bg-muted/30"
                  >
                    <td className="p-4">
                      <div className="flex items-center gap-2 font-medium text-foreground">
                        <Building2 className="h-4 w-4 text-blue-600" />
                        {partner.name}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {partner.contact_email || "No contact email"}
                      </div>
                    </td>
                    <td className="p-4">
                      <span className="rounded-md bg-blue-500/10 px-2.5 py-1 text-xs font-semibold text-blue-600 uppercase">
                        {partner.entity_type}
                      </span>
                    </td>
                    <td className="p-4 text-muted-foreground">
                      {partner.tax_id || "N/A"}
                    </td>
                    <td className="p-4 font-medium text-foreground">
                      {partner.active_patients_count || 0} patients
                    </td>
                    <td className="p-4 font-bold text-foreground">
                      $
                      {(partner.pending_invoice_amount || 0).toLocaleString(
                        "en-US",
                        { minimumFractionDigits: 2 }
                      )}{" "}
                      USD
                    </td>
                    <td className="space-x-2 p-4 text-right">
                      <button
                        onClick={() => handleGenerateInvoice(partner.id)}
                        disabled={
                          invoicingPartnerId === partner.id ||
                          (partner.pending_invoice_amount || 0) <= 0
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-medium text-white shadow-xs transition-colors hover:bg-teal-800 disabled:opacity-40"
                      >
                        {invoicingPartnerId === partner.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <FileText className="h-3.5 w-3.5" />
                        )}
                        Batch Invoice
                      </button>
                      <button
                        onClick={() => setEditingPartner(partner)}
                        className="inline-flex items-center gap-1 rounded-lg border bg-background px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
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
