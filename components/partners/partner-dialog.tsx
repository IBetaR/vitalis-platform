"use client"

/**
 * @file partner-dialog.tsx
 * @description shadcn/ui Dialog for creating and editing partner organizations with localized strings.
 */

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { Controller, useForm } from "react-hook-form"
import { Building2, Loader2 } from "lucide-react"
import { upsertPartnerAction } from "@/app/actions/partners"
import type { PartnerOrganizationItem } from "@/lib/types/partner"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

interface PartnerDialogProps {
  isOpen: boolean
  onClose: () => void
  partnerToEdit?: PartnerOrganizationItem | null
}

type PartnerEntityType =
  | "INDIVIDUAL"
  | "CLINIC"
  | "HOSPITAL"
  | "SCHOOL"
  | "COMPANY"
  | "GOVERNMENT"
  | "CONSULTANCY"

interface FormValues {
  name: string
  entity_type: PartnerEntityType
  tax_id: string
  contact_email: string
  contact_phone: string
  billing_address: string
  is_active: boolean
}

const ENTITY_TYPES: PartnerEntityType[] = [
  "COMPANY",
  "CLINIC",
  "HOSPITAL",
  "SCHOOL",
  "GOVERNMENT",
  "CONSULTANCY",
  "INDIVIDUAL",
]

export function PartnerDialog({
  isOpen,
  onClose,
  partnerToEdit,
}: PartnerDialogProps) {
  const t = useTranslations("Partners")
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const router = useRouter()

  const isEditing = Boolean(partnerToEdit)

  const { register, control, handleSubmit, reset } = useForm<FormValues>({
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
    if (!isOpen) return
    setErrorMsg(null)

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
  }, [isOpen, partnerToEdit, reset])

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
      setErrorMsg(err instanceof Error ? err.message : t("saveError"))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !loading) onClose()
      }}
    >
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
        <DialogHeader className="border-b px-4 py-3.5 text-left sm:px-6 sm:py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-500/10 text-sky-700 dark:text-sky-300">
              <Building2 className="h-5 w-5" aria-hidden />
            </div>
            <div className="min-w-0">
              <DialogTitle className="text-base font-bold text-foreground sm:text-lg">
                {isEditing ? t("editPartnerTitle") : t("registerPartnerTitle")}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                {t("dialogDescription")}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs sm:p-6 sm:text-sm">
            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs font-medium text-destructive"
              >
                {errorMsg}
              </div>
            )}

            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="partner-name">{t("form.name")} *</Label>
              <Input
                id="partner-name"
                required
                {...register("name")}
                placeholder={t("form.namePlaceholder")}
                className="h-9 rounded-xl bg-background text-sm"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="partner-entity-type">
                  {t("form.entityType")} *
                </Label>
                <Controller
                  control={control}
                  name="entity_type"
                  render={({ field }) => (
                    <Select
                      value={field.value || "COMPANY"}
                      onValueChange={(val) =>
                        field.onChange(val as PartnerEntityType)
                      }
                    >
                      <SelectTrigger
                        id="partner-entity-type"
                        className="h-9 w-full rounded-xl bg-background text-sm"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent position="popper">
                        <SelectGroup>
                          {ENTITY_TYPES.map((entity) => (
                            <SelectItem key={entity} value={entity}>
                              {t(`entityTypes.${entity}`)}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>

              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="partner-tax-id">{t("form.taxId")}</Label>
                <Input
                  id="partner-tax-id"
                  {...register("tax_id")}
                  placeholder={t("form.taxIdPlaceholder")}
                  className="h-9 rounded-xl bg-background font-mono text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="partner-contact-email">
                  {t("form.contactEmail")}
                </Label>
                <Input
                  id="partner-contact-email"
                  type="email"
                  {...register("contact_email")}
                  placeholder={t("form.contactEmailPlaceholder")}
                  className="h-9 rounded-xl bg-background text-sm"
                />
              </div>
              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="partner-contact-phone">
                  {t("form.contactPhone")}
                </Label>
                <Input
                  id="partner-contact-phone"
                  type="tel"
                  {...register("contact_phone")}
                  placeholder={t("form.contactPhonePlaceholder")}
                  className="h-9 rounded-xl bg-background text-sm"
                />
              </div>
            </div>

            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="partner-billing-address">
                {t("form.billingAddress")}
              </Label>
              <Input
                id="partner-billing-address"
                {...register("billing_address")}
                placeholder={t("form.billingAddressPlaceholder")}
                className="h-9 rounded-xl bg-background text-sm"
              />
            </div>

            <div className="flex items-center gap-2.5 rounded-xl border bg-muted/30 p-3.5">
              <Controller
                control={control}
                name="is_active"
                render={({ field }) => (
                  <input
                    type="checkbox"
                    id="partner-is-active"
                    checked={Boolean(field.value)}
                    onChange={(e) => field.onChange(e.target.checked)}
                    className="h-4 w-4 rounded border-input accent-primary focus:ring-2 focus:ring-ring"
                  />
                )}
              />
              <Label
                htmlFor="partner-is-active"
                className="cursor-pointer font-medium text-foreground"
              >
                {t("form.isActive")}
              </Label>
            </div>
          </div>

          <DialogFooter className="gap-2 border-t bg-muted/20 px-4 py-3.5 sm:justify-end sm:px-6 sm:py-4">
            <Button
              type="button"
              variant="outline"
              disabled={loading}
              onClick={onClose}
              className="rounded-xl px-4 text-xs font-semibold"
            >
              {t("cancel")}
            </Button>
            <Button
              type="submit"
              disabled={loading}
              className="rounded-xl px-5 text-xs font-semibold shadow-2xs"
            >
              {loading && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
              )}
              <span>{isEditing ? t("saveChanges") : t("registerPartner")}</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
