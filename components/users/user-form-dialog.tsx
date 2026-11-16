/**
 * @file user-form-dialog.tsx
 * @description Dialog component for creating and editing system users, managing roles, and toggling active/inactive status with confirmation alerts.
 */

"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Loader2, Save, UserCheck, UserX, AlertTriangle } from "lucide-react"
import { useTranslations } from "next-intl"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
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
  user?: (User & { isActive?: boolean; phone?: string | null }) | null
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
  const [isActive, setIsActive] = useState<boolean>(true)

  // State for confirmation alert dialog when changing status
  const [showStatusAlert, setShowStatusAlert] = useState(false)
  const [pendingActiveState, setPendingActiveState] = useState<boolean>(true)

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
        phone: user.phone || "",
        role: user.role,
        password: "DummyPassword123!",
      })
      setIsActive(user.isActive ?? true)
    } else if (open && !user) {
      reset({
        full_name: "",
        email: "",
        phone: "",
        role: "PSYCHOLOGIST",
        password: "",
      })
      setIsActive(true)
    }
  }, [open, user, reset])

  const handleStatusToggleClick = (nextState: boolean) => {
    if (isEdit && nextState !== isActive) {
      setPendingActiveState(nextState)
      setShowStatusAlert(true)
    } else {
      setIsActive(nextState)
    }
  }

  async function onSubmit(data: CreateUserFormOutput) {
    setError(null)
    try {
      let saved: User

      if (isEdit && user) {
        const { password: _, ...updatePayload } = data
        saved = await updateUser({
          ...updatePayload,
          id: user.id,
          is_active: isActive,
        })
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
    <>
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
                  disabled={isSubmitting || isEdit}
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

            {/* Active / Inactive Status Switcher (Only visible in Edit mode) */}
            {isEdit && (
              <div className="flex flex-col gap-2 rounded-xl border bg-muted/30 p-3.5">
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label className="text-xs font-bold tracking-wider uppercase">
                      Account Operational Status
                    </Label>
                    <p className="text-[11px] text-muted-foreground">
                      {isActive
                        ? "User has active system access and privileges."
                        : "User access is revoked and account is suspended."}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleStatusToggleClick(!isActive)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-all ${
                      isActive
                        ? "border border-emerald-500/20 bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20"
                        : "border border-destructive/20 bg-destructive/10 text-destructive hover:bg-destructive/20"
                    }`}
                  >
                    {isActive ? (
                      <>
                        <UserCheck className="h-3.5 w-3.5" /> Active
                      </>
                    ) : (
                      <>
                        <UserX className="h-3.5 w-3.5" /> Inactive
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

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

      {/* Confirmation Alert Dialog for Status Change */}
      <AlertDialog open={showStatusAlert} onOpenChange={setShowStatusAlert}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <div className="mb-1 flex items-center gap-2.5 text-amber-600">
              <AlertTriangle className="h-5 w-5" />
              <AlertDialogTitle className="text-base font-bold">
                Confirm Status Modification
              </AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-xs text-muted-foreground">
              {pendingActiveState
                ? `Are you sure you want to reactivate this account? The user will regain system access.`
                : `Are you sure you want to deactivate this account? The user will immediately lose system access and session privileges.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setShowStatusAlert(false)}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setIsActive(pendingActiveState)
                setShowStatusAlert(false)
              }}
              className={
                pendingActiveState
                  ? "bg-emerald-600 hover:bg-emerald-700"
                  : "bg-destructive hover:bg-destructive/90"
              }
            >
              Confirm {pendingActiveState ? "Activation" : "Deactivation"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
