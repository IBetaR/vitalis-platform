/**
 * @file partner-dialog.tsx
 * @description shadcn/ui Dialog for creating and editing partner organizations with localized strings.
 */

"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { useForm } from "react-hook-form"
import { Building2, Loader2 } from "lucide-react"
import { upsertPartnerAction } from "@/app/actions/partners"
import type { PartnerOrganizationItem } from "@/lib/types/partner"
import { Input } from "@/components/ui/input"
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

  const { register, handleSubmit, reset, setValue, watch } =
    useForm<FormValues>({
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

  const watchedEntityType = watch("entity_type") || "COMPANY"
  const watchedIsActive = watch("is_active")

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
        <DialogHeader className="border-b px-6 py-4 text-left">
          <div className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-primary" />
            <DialogTitle className="text-base font-bold text-foreground">
              {isEditing ? t("editPartnerTitle") : t("registerPartnerTitle")}
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs text-muted-foreground">
            {t("dialogDescription")}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="flex flex-1 flex-col overflow-hidden"
        >
          <div className="space-y-4 overflow-y-auto p-6 text-sm">
            {errorMsg && (
              <div className="rounded-xl bg-destructive/10 p-3 text-xs font-semibold text-destructive">
                {errorMsg}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="font-medium text-foreground">
                {t("form.name")} *
              </label>
              <Input
                required
                {...register("name")}
                placeholder={t("form.namePlaceholder")}
                className="h-10 rounded-xl bg-background text-sm"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="font-medium text-foreground">
                  {t("form.entityType")} *
                </label>
                <Select
                  value={watchedEntityType}
                  onValueChange={(val) =>
                    setValue("entity_type", val as PartnerEntityType, {
                      shouldValidate: true,
                    })
                  }
                >
                  <SelectTrigger className="h-10 w-full rounded-xl bg-background text-sm">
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
              </div>

              <div className="space-y-1.5">
                <label className="font-medium text-foreground">
                  {t("form.taxId")}
                </label>
                <Input
                  {...register("tax_id")}
                  placeholder={t("form.taxIdPlaceholder")}
                  className="h-10 rounded-xl bg-background text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="font-medium text-foreground">
                  {t("form.contactEmail")}
                </label>
                <Input
                  type="email"
                  {...register("contact_email")}
                  placeholder={t("form.contactEmailPlaceholder")}
                  className="h-10 rounded-xl bg-background text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="font-medium text-foreground">
                  {t("form.contactPhone")}
                </label>
                <Input
                  {...register("contact_phone")}
                  placeholder={t("form.contactPhonePlaceholder")}
                  className="h-10 rounded-xl bg-background text-sm"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="font-medium text-foreground">
                {t("form.billingAddress")}
              </label>
              <Input
                {...register("billing_address")}
                placeholder={t("form.billingAddressPlaceholder")}
                className="h-10 rounded-xl bg-background text-sm"
              />
            </div>

            <div className="flex items-center gap-2 pt-2">
              <input
                type="checkbox"
                id="is_active"
                checked={Boolean(watchedIsActive)}
                {...register("is_active")}
                className="h-4 w-4 rounded border-input text-primary focus:ring-primary"
              />
              <label
                htmlFor="is_active"
                className="cursor-pointer font-medium text-foreground"
              >
                {t("form.isActive")}
              </label>
            </div>
          </div>

          <DialogFooter className="border-t px-6 py-4 sm:justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={loading}
              onClick={onClose}
              className="rounded-xl px-4 py-2.5 text-xs font-semibold"
            >
              {t("cancel")}
            </Button>
            <Button
              type="submit"
              disabled={loading}
              className="rounded-xl px-5 py-2.5 text-xs font-semibold shadow"
            >
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEditing ? t("saveChanges") : t("registerPartner")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
