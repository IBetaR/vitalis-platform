/**
 * @file partner-dialog.tsx
 * @description Dialog for creating and editing partner organizations.
 */

"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { useForm } from "react-hook-form"
import { X, Building2, Loader2 } from "lucide-react"
import { upsertPartnerAction } from "@/app/actions/partners"
import type { PartnerOrganizationItem } from "@/lib/types/partner"

interface PartnerDialogProps {
  isOpen: boolean
  onClose: () => void
  partnerToEdit?: PartnerOrganizationItem | null
}

interface FormValues {
  name: string
  entity_type:
    | "INDIVIDUAL"
    | "CLINIC"
    | "HOSPITAL"
    | "SCHOOL"
    | "COMPANY"
    | "GOVERNMENT"
    | "CONSULTANCY"
  tax_id: string
  contact_email: string
  contact_phone: string
  billing_address: string
  is_active: boolean
}

export function PartnerDialog({
  isOpen,
  onClose,
  partnerToEdit,
}: PartnerDialogProps) {
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const router = useRouter()

  const isEditing = Boolean(partnerToEdit)

  const { register, handleSubmit, reset } = useForm<FormValues>({
    defaultValues: {
      name: partnerToEdit?.name || "",
      entity_type: partnerToEdit?.entity_type || "COMPANY",
      tax_id: partnerToEdit?.tax_id || "",
      contact_email: partnerToEdit?.contact_email || "",
      contact_phone: partnerToEdit?.contact_phone || "",
      billing_address: partnerToEdit?.billing_address || "",
      is_active: partnerToEdit?.is_active ?? true,
    },
  })

  useEffect(() => {
    if (partnerToEdit) {
      reset({
        name: partnerToEdit.name,
        entity_type: partnerToEdit.entity_type,
        tax_id: partnerToEdit.tax_id || "",
        contact_email: partnerToEdit.contact_email || "",
        contact_phone: partnerToEdit.contact_phone || "",
        billing_address: partnerToEdit.billing_address || "",
        is_active: partnerToEdit.is_active,
      })
    } else {
      reset({
        name: "",
        entity_type: "COMPANY",
        tax_id: "",
        contact_email: "",
        contact_phone: "",
        billing_address: "",
        is_active: true,
      })
    }
  }, [partnerToEdit, reset])

  if (!isOpen) return null

  const onSubmit = async (values: FormValues) => {
    setLoading(true)
    setErrorMsg(null)

    try {
      await upsertPartnerAction({
        id: partnerToEdit?.id,
        ...values,
      })
      reset()
      onClose()
      router.refresh()
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to save partner."
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border bg-card shadow-2xl">
        <div className="flex items-center justify-between border-b px-6 py-4">
          <div className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-primary" />
            <h3 className="text-base font-bold text-foreground">
              {isEditing
                ? "Edit Partner Organization"
                : "Register Partner Organization"}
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
          className="space-y-4 overflow-y-auto p-6 text-sm"
        >
          {errorMsg && (
            <div className="rounded-xl bg-destructive/10 p-3 text-xs font-semibold text-destructive">
              {errorMsg}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="font-medium text-foreground">
              Organization Name *
            </label>
            <input
              required
              {...register("name")}
              placeholder="e.g. Acme Health Clinics SRL"
              className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="font-medium text-foreground">
                Entity Type *
              </label>
              <select
                {...register("entity_type")}
                className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
              >
                <option value="COMPANY">Company</option>
                <option value="CLINIC">Clinic</option>
                <option value="HOSPITAL">Hospital</option>
                <option value="SCHOOL">School</option>
                <option value="GOVERNMENT">Government Body</option>
                <option value="CONSULTANCY">Consultancy</option>
                <option value="INDIVIDUAL">Individual</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="font-medium text-foreground">
                Tax ID / CUIT
              </label>
              <input
                {...register("tax_id")}
                placeholder="e.g. 30-71234567-9"
                className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="font-medium text-foreground">
                Contact Email
              </label>
              <input
                type="email"
                {...register("contact_email")}
                placeholder="billing@acmehealth.com"
                className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="font-medium text-foreground">
                Contact Phone
              </label>
              <input
                {...register("contact_phone")}
                placeholder="+54 11 4567-8900"
                className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="font-medium text-foreground">
              Billing Address
            </label>
            <input
              {...register("billing_address")}
              placeholder="Av. Corrientes 1500, CABA, Argentina"
              className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              id="is_active"
              {...register("is_active")}
              className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
            />
            <label
              htmlFor="is_active"
              className="cursor-pointer font-medium text-foreground"
            >
              Active Partner Organization
            </label>
          </div>

          <div className="mt-6 flex items-center justify-end gap-3 border-t pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border px-4 py-2.5 text-xs font-semibold transition-colors hover:bg-muted"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-xs font-semibold text-primary-foreground shadow transition-colors hover:bg-primary/90 disabled:opacity-50"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {isEditing ? "Save Changes" : "Register Partner"}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
