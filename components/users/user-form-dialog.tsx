/**
 * @file user-form-dialog.tsx
 * @description Dialog component for creating and editing system users, managing
 * institutional roles, multiple specialties aligned with `public.specialty_enum`,
 * and operational statuses via server actions.
 */

"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import {
  Check,
  Loader2,
  Save,
  UserCheck,
  UserX,
  AlertTriangle,
} from "lucide-react"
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
import { cn } from "@/lib/utils"
import { USER_ROLES } from "@/lib/constants/user-roles"
import {
  createUserSchema,
  type CreateUserFormInput,
  type CreateUserFormOutput,
} from "@/lib/schemas/user"
import type { User } from "@/lib/types/user"
import { createUserAction, updateUserAction } from "@/app/actions/users"

interface UserFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  user?:
    | (User & {
        isActive?: boolean
        phone?: string | null
        specialty?: string | null
        specialties?: string[] | null
      })
    | null
  onSaved: (user: User & { specialties?: string[] }) => void
}

const VALID_ROLES = createUserSchema.shape.role.options

const SPECIALTY_OPTIONS = [
  { value: "PSYCHOLOGY", label: "Psychology" },
  { value: "PSYCHIATRY", label: "Psychiatry" },
  { value: "DENTISTRY", label: "Dentistry" },
  { value: "GENERAL_MEDICINE", label: "General Medicine" },
  { value: "NEURODEVELOPMENT", label: "Neurodevelopment" },
  { value: "PEDIATRICS", label: "Pediatrics" },
  { value: "ORTHODONTICS", label: "Orthodontics" },
] as const

const normalizeFormRole = (
  rawRole?: string | null
): CreateUserFormOutput["role"] => {
  const normalized = (rawRole ?? "").trim().toUpperCase()
  if (normalized && (VALID_ROLES as readonly string[]).includes(normalized)) {
    return normalized as CreateUserFormOutput["role"]
  }
  return "PSYCHOLOGIST"
}

function resolveInitialSpecialties(
  rawSpecialties?: string[] | null,
  rawSpecialty?: string | null,
  rawRole?: string | null
): string[] {
  const list = Array.isArray(rawSpecialties) ? rawSpecialties : []
  const merged = [...list, ...(rawSpecialty ? [rawSpecialty] : [])]
    .map((s) =>
      String(s ?? "")
        .trim()
        .toUpperCase()
    )
    .filter(Boolean)

  if (merged.length > 0) {
    return Array.from(new Set(merged))
  }

  const role = (rawRole ?? "").trim().toUpperCase()
  if (role === "ORTHODONTIST") return ["ORTHODONTICS"]
  if (role === "DENTIST" || role === "ODONTOLOGIST") return ["DENTISTRY"]
  return ["PSYCHOLOGY"]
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
  const [selectedSpecialties, setSelectedSpecialties] = useState<string[]>([
    "PSYCHOLOGY",
  ])

  const [showStatusAlert, setShowStatusAlert] = useState(false)
  const [pendingActiveState, setPendingActiveState] = useState<boolean>(true)

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<
    CreateUserFormInput & { specialty?: string | null },
    unknown,
    CreateUserFormOutput & { specialty?: string | null }
  >({
    resolver: zodResolver(createUserSchema),
    defaultValues: {
      full_name: "",
      email: "",
      phone: "",
      role: "PSYCHOLOGIST",
      specialty: "PSYCHOLOGY",
      password: "",
    },
  })

  const role = watch("role")
  const primarySpecialty =
    watch("specialty") || selectedSpecialties[0] || "PSYCHOLOGY"

  useEffect(() => {
    if (open && user) {
      const initialSpecs = resolveInitialSpecialties(
        user.specialties,
        user.specialty,
        user.role
      )
      setSelectedSpecialties(initialSpecs)
      reset({
        full_name: user.name || "",
        email: user.email || "",
        phone: user.phone || "",
        role: normalizeFormRole(user.role),
        specialty: initialSpecs[0] || "PSYCHOLOGY",
        password: "DummyPassword123!",
      })
      setIsActive(user.isActive ?? true)
      setError(null)
    } else if (open && !user) {
      setSelectedSpecialties(["PSYCHOLOGY"])
      reset({
        full_name: "",
        email: "",
        phone: "",
        role: "PSYCHOLOGIST",
        specialty: "PSYCHOLOGY",
        password: "",
      })
      setIsActive(true)
      setError(null)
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

  const handleRoleChange = (nextRole: string) => {
    const typedRole = nextRole as CreateUserFormOutput["role"]
    setValue("role", typedRole, { shouldValidate: true })

    const upper = nextRole.toUpperCase()
    const suggested =
      upper === "ORTHODONTIST"
        ? "ORTHODONTICS"
        : upper === "DENTIST" || upper === "ODONTOLOGIST"
          ? "DENTISTRY"
          : null

    if (suggested) {
      setSelectedSpecialties((prev) => {
        const next = prev.includes(suggested) ? prev : [suggested, ...prev]
        setValue("specialty", next[0] || suggested, { shouldValidate: true })
        return next
      })
    }
  }

  const toggleSpecialty = (specValue: string) => {
    const normalized = specValue.trim().toUpperCase()
    setSelectedSpecialties((prev) => {
      const exists = prev.includes(normalized)
      if (exists) {
        if (prev.length === 1) return prev
        const next = prev.filter((item) => item !== normalized)
        setValue("specialty", next[0] ?? "", { shouldValidate: true })
        return next
      }
      const next = [...prev, normalized]
      setValue("specialty", next[0] ?? normalized, { shouldValidate: true })
      return next
    })
  }

  const setPrimarySpecialty = (specValue: string) => {
    const normalized = specValue.trim().toUpperCase()
    setSelectedSpecialties((prev) => {
      const without = prev.filter((item) => item !== normalized)
      const next = [normalized, ...without]
      setValue("specialty", normalized, { shouldValidate: true })
      return next
    })
  }

  const specialtyOptionsList = useMemo(() => {
    const base: Array<{ value: string; label: string }> = SPECIALTY_OPTIONS.map(
      (opt) => ({
        value: opt.value,
        label: opt.label,
      })
    )
    for (const s of selectedSpecialties) {
      if (!base.some((o) => o.value === s)) {
        base.push({ value: s, label: s })
      }
    }
    return base
  }, [selectedSpecialties])

  async function onSubmit(
    data: CreateUserFormOutput & { specialty?: string | null }
  ) {
    setError(null)
    try {
      const specialtiesList =
        selectedSpecialties.length > 0
          ? selectedSpecialties
          : data.specialty
            ? [String(data.specialty).trim().toUpperCase()]
            : []

      const leadSpecialty = specialtiesList[0] || data.specialty || null

      const result =
        isEdit && user
          ? await updateUserAction({
              id: user.id,
              full_name: data.full_name,
              email: data.email,
              phone: data.phone || null,
              role: data.role,
              specialty: leadSpecialty,
              specialties: specialtiesList,
              is_active: isActive,
            })
          : await createUserAction({
              full_name: data.full_name,
              email: data.email,
              phone: data.phone || null,
              role: data.role,
              specialty: leadSpecialty,
              specialties: specialtiesList,
              password: data.password,
            })

      if (!result.success || !result.user) {
        setError(result.error ?? t("errors.saveFailed"))
        return
      }

      onSaved({
        ...result.user,
        specialty: result.user.specialty ?? leadSpecialty,
        specialties: result.user.specialties ?? specialtiesList,
      })
      onOpenChange(false)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : t("errors.saveFailed"))
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-xl">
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

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="role">{t("role")}</Label>
                <Select
                  value={role}
                  onValueChange={(next) => {
                    if (next !== null) handleRoleChange(next)
                  }}
                  disabled={isSubmitting}
                >
                  <SelectTrigger
                    id="role"
                    className="h-auto min-h-9 py-2 text-left"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {USER_ROLES.map((r) => (
                      <SelectItem key={r.value} value={r.value}>
                        {tRoles.has(r.value) ? tRoles(r.value) : r.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="primary_specialty">
                  Primary {t("specialty")}
                </Label>
                <Select
                  value={primarySpecialty}
                  onValueChange={(next) => {
                    if (next !== null) setPrimarySpecialty(next)
                  }}
                  disabled={isSubmitting}
                >
                  <SelectTrigger
                    id="primary_specialty"
                    className="h-auto min-h-9 py-2 text-left"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {specialtyOptionsList.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Multi-specialty selector */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold">
                  Assigned {t("specialty")} Areas ({selectedSpecialties.length})
                </Label>
                <span className="text-[11px] text-muted-foreground">
                  Select one or more specialties
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 rounded-xl border bg-muted/25 p-2.5">
                {specialtyOptionsList.map((opt) => {
                  const active = selectedSpecialties.includes(opt.value)
                  return (
                    <Button
                      key={opt.value}
                      type="button"
                      size="sm"
                      variant={active ? "default" : "outline"}
                      disabled={isSubmitting}
                      onClick={() => toggleSpecialty(opt.value)}
                      className={cn(
                        "h-7 rounded-lg px-2.5 text-[11px] font-semibold",
                        active
                          ? "bg-teal-700 text-white hover:bg-teal-800"
                          : "bg-background text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {active && <Check className="mr-1 h-3 w-3" aria-hidden />}
                      {opt.label}
                    </Button>
                  )
                })}
              </div>
            </div>

            {isEdit && (
              <div className="flex flex-col gap-2 rounded-xl border bg-muted/35 p-3.5">
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label className="text-xs font-bold tracking-wider uppercase">
                      {t("statusSectionTitle")}
                    </Label>
                    <p className="text-[11px] text-muted-foreground">
                      {isActive
                        ? t("statusActiveDesc")
                        : t("statusInactiveDesc")}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleStatusToggleClick(!isActive)}
                    className={cn(
                      "h-8 rounded-xl px-3 text-xs font-bold",
                      isActive
                        ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20"
                        : "border-destructive/20 bg-destructive/10 text-destructive hover:bg-destructive/20"
                    )}
                  >
                    {isActive ? (
                      <>
                        <UserCheck className="mr-1.5 h-3.5 w-3.5" />
                        {t("active")}
                      </>
                    ) : (
                      <>
                        <UserX className="mr-1.5 h-3.5 w-3.5" />
                        {t("inactive")}
                      </>
                    )}
                  </Button>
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

      <AlertDialog open={showStatusAlert} onOpenChange={setShowStatusAlert}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <div className="mb-1 flex items-center gap-2.5 text-amber-600">
              <AlertTriangle className="h-5 w-5" />
              <AlertDialogTitle className="text-base font-bold">
                {t("confirmStatusTitle")}
              </AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-xs text-muted-foreground">
              {pendingActiveState
                ? t("confirmActivateDesc")
                : t("confirmDeactivateDesc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setShowStatusAlert(false)}>
              {tc("cancel")}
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
              {t("confirm")}{" "}
              {pendingActiveState ? t("activation") : t("deactivation")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
