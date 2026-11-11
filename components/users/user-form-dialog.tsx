// components/users/user-form-dialog.tsx
"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Loader2, Save } from "lucide-react"
import { useTranslations } from "next-intl"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { USER_ROLES } from "@/lib/constants/user-roles"
import {
  createUserSchema,
  type CreateUserFormInput,
  type CreateUserFormOutput,
} from "@/lib/schemas/user"
import type { User } from "@/lib/types/user"
import { createUser, updateUser } from "@/lib/api/users"

interface UserFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  user?: User | null
  onSaved: (user: User) => void
}

export function UserFormDialog({
  open,
  onOpenChange,
  user,
  onSaved,
}: UserFormDialogProps) {
  const t = useTranslations("Users.form")
  const tRoles = useTranslations("Users.roles")
  const tc = useTranslations("Common")
  const router = useRouter()

  const isEdit = Boolean(user)
  const [error, setError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<CreateUserFormInput, unknown, CreateUserFormOutput>({
    resolver: zodResolver(createUserSchema),
    defaultValues: {
      full_name: "",
      email: "",
      phone: "",
      role: "PSYCHOLOGIST",
      password: "",
    },
  })

  const role = watch("role")

  useEffect(() => {
    if (open && user) {
      reset({
        full_name: user.name,
        email: user.email,
        phone: "",
        role: user.role,
        password: "DummyPassword123!",
      })
    } else if (open && !user) {
      reset({
        full_name: "",
        email: "",
        phone: "",
        role: "PSYCHOLOGIST",
        password: "",
      })
    }
  }, [open, user, reset])

  async function onSubmit(data: CreateUserFormOutput) {
    setError(null)
    try {
      let saved: User

      if (isEdit && user) {
        const { password: _, ...updatePayload } = data
        saved = await updateUser({ ...updatePayload, id: user.id })
      } else {
        saved = await createUser(data)
      }

      onSaved(saved)
      onOpenChange(false)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : t("errors.saveFailed"))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEdit ? t("titleEdit") : t("titleNew")}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? t("descriptionEdit", { name: user?.name ?? "" })
              : t("descriptionNew")}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <div className="space-y-2">
            <Label htmlFor="full_name">{t("fullName")}</Label>
            <Input
              id="full_name"
              placeholder={t("fullNamePlaceholder")}
              disabled={isSubmitting}
              {...register("full_name")}
            />
            {errors.full_name && (
              <p className="text-xs text-destructive">
                {errors.full_name.message}
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="email">{t("email")}</Label>
              <Input
                id="email"
                type="email"
                placeholder={t("emailPlaceholder")}
                disabled={isSubmitting}
                {...register("email")}
              />
              {errors.email && (
                <p className="text-xs text-destructive">
                  {errors.email.message}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="phone">{t("phone")}</Label>
              <Input
                id="phone"
                placeholder={t("phonePlaceholder")}
                disabled={isSubmitting}
                {...register("phone")}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="role">{t("role")}</Label>
            <Select
              value={role}
              onValueChange={(next) => {
                if (next !== null)
                  setValue("role", next as CreateUserFormOutput["role"], {
                    shouldValidate: true,
                  })
              }}
              disabled={isSubmitting}
            >
              <SelectTrigger className="h-auto min-h-9 py-2 text-left [&>span]:line-clamp-none [&>span]:whitespace-normal">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="w-(--radix-select-trigger-width) min-w-70">
                {USER_ROLES.map((r) => (
                  <SelectItem
                    key={r.value}
                    value={r.value}
                    className="py-2.5 [&>span]:leading-snug [&>span]:whitespace-normal"
                  >
                    {tRoles(r.value)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {!isEdit && (
            <div className="space-y-2">
              <Label htmlFor="password">{t("password")}</Label>
              <Input
                id="password"
                type="password"
                placeholder={t("passwordPlaceholder")}
                disabled={isSubmitting}
                {...register("password")}
              />
              {errors.password && (
                <p className="text-xs text-destructive">
                  {errors.password.message}
                </p>
              )}
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              {tc("cancel")}
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="bg-teal-700 text-white hover:bg-teal-800"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  {t("saving")}
                </>
              ) : (
                <>
                  <Save className="mr-2 h-4 w-4" />
                  {isEdit ? t("saveChanges") : t("create")}
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
