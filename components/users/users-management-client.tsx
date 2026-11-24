/**
 * @file users-management-client.tsx
 * @description Client container for searching, filtering, and managing user profiles,
 * multi-specialty assignments, and institutional roles.
 */

"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { Search, UserPlus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { cn } from "@/lib/utils"
import type { User, UserProfile } from "@/lib/types/user"
import { UserFormDialog } from "@/components/users/user-form-dialog"
import {
  UsersTable,
  extractUserSpecialties,
  formatSpecialtyLabel,
} from "@/components/users/users-table"

interface UsersManagementClientProps {
  initialUsers: UserProfile[]
}

type UserWithSpecialties = User & {
  specialties?: string[]
  isActive?: boolean
  phone?: string | null
  specialty?: string | null
}

export function UsersManagementClient({
  initialUsers,
}: UsersManagementClientProps) {
  const tUsers = useTranslations("Users")
  const tRoles = useTranslations("Users.roles")
  const tPatients = useTranslations("Patients")

  const [users, setUsers] = useState<UserProfile[]>(initialUsers)
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedRole, setSelectedRole] = useState<string>("ALL")
  const [selectedSpecialty, setSelectedSpecialty] = useState<string>("ALL")

  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [selectedUser, setSelectedUser] = useState<UserWithSpecialties | null>(
    null
  )

  const router = useRouter()

  useEffect(() => {
    setUsers(initialUsers)
  }, [initialUsers])

  const roleTabs: { label: string; value: string }[] = [
    { label: tUsers("filterAll") || "All Users", value: "ALL" },
    { label: tRoles("SYSTEM_ADMIN"), value: "SYSTEM_ADMIN" },
    { label: tRoles("CLINICAL_DIRECTOR"), value: "CLINICAL_DIRECTOR" },
    { label: tRoles("PSYCHOLOGIST"), value: "PSYCHOLOGIST" },
    { label: tRoles("PHYSICIAN"), value: "PHYSICIAN" },
    {
      label: tRoles.has("DENTIST") ? tRoles("DENTIST") : "Dentist",
      value: "DENTIST",
    },
    {
      label: tRoles.has("ORTHODONTIST")
        ? tRoles("ORTHODONTIST")
        : "Orthodontist",
      value: "ORTHODONTIST",
    },
    { label: tRoles("CLINICAL_ASSISTANT"), value: "CLINICAL_ASSISTANT" },
    { label: tRoles("AUDITOR"), value: "AUDITOR" },
    { label: tRoles("CLIENT_VIEWER"), value: "CLIENT_VIEWER" },
    {
      label: tRoles.has("PATIENT") ? tRoles("PATIENT") : "Patient",
      value: "PATIENT",
    },
  ]

  const availableSpecialties = useMemo(() => {
    const set = new Set<string>()
    for (const user of users) {
      for (const spec of extractUserSpecialties(user)) {
        set.add(spec)
      }
    }
    return Array.from(set).sort()
  }, [users])

  const filteredUsers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()

    return users.filter((user) => {
      const matchesRole = selectedRole === "ALL" || user.role === selectedRole
      const userSpecialties = extractUserSpecialties(user)
      const matchesSpecialty =
        selectedSpecialty === "ALL" ||
        userSpecialties.includes(selectedSpecialty)

      const userName = (user.full_name || user.name || "").toLowerCase()
      const userEmail = (user.email || "").toLowerCase()
      const specialtiesText = userSpecialties
        .map((s) => `${s} ${formatSpecialtyLabel(s)}`)
        .join(" ")
        .toLowerCase()

      const matchesSearch =
        !query ||
        userName.includes(query) ||
        userEmail.includes(query) ||
        specialtiesText.includes(query)

      return matchesRole && matchesSpecialty && matchesSearch
    })
  }, [users, selectedRole, selectedSpecialty, searchQuery])

  const handleOpenCreate = () => {
    setSelectedUser(null)
    setIsDialogOpen(true)
  }

  const handleOpenEdit = (profile: UserProfile) => {
    const resolvedName = profile.full_name || profile.name || ""
    const resolvedCreatedAt =
      profile.createdAt || profile.created_at || new Date().toISOString()
    const resolvedActive = profile.is_active ?? profile.isActive ?? true
    const specialties = extractUserSpecialties(profile)

    const userToEdit: UserWithSpecialties = {
      id: profile.id,
      name: resolvedName,
      full_name: resolvedName,
      email: profile.email || "",
      role: profile.role,
      phone: profile.phone ?? "",
      specialty: specialties[0] ?? profile.specialty ?? "PSYCHOLOGY",
      specialties,
      is_department_head: Boolean(profile.is_department_head),
      is_active: resolvedActive,
      isActive: resolvedActive,
      createdAt: resolvedCreatedAt,
      created_at: resolvedCreatedAt,
    }

    setSelectedUser(userToEdit)
    setIsDialogOpen(true)
  }

  const handleSavedUser = (savedUser: UserWithSpecialties) => {
    const resolvedName = savedUser.full_name || savedUser.name || "Unnamed User"
    const resolvedCreatedAt =
      savedUser.createdAt || savedUser.created_at || new Date().toISOString()
    const resolvedActive = savedUser.is_active ?? savedUser.isActive ?? true
    const specialties = extractUserSpecialties(savedUser)
    const primarySpecialty = specialties[0] ?? savedUser.specialty ?? null

    setUsers((prev) => {
      const exists = prev.some((u) => u.id === savedUser.id)
      if (exists) {
        return prev.map((u) =>
          u.id === savedUser.id
            ? {
                ...u,
                name: resolvedName,
                full_name: resolvedName,
                email: savedUser.email,
                role: savedUser.role,
                phone: savedUser.phone ?? u.phone,
                specialty: primarySpecialty ?? u.specialty,
                specialties:
                  specialties.length > 0
                    ? specialties
                    : extractUserSpecialties(u),
                is_department_head:
                  savedUser.is_department_head ?? u.is_department_head,
                is_active: resolvedActive,
                isActive: resolvedActive,
              }
            : u
        )
      }

      const newProfile: UserProfile = {
        id: savedUser.id,
        name: resolvedName,
        full_name: resolvedName,
        email: savedUser.email,
        role: savedUser.role,
        phone: savedUser.phone ?? null,
        specialty: primarySpecialty,
        specialties,
        is_department_head: Boolean(savedUser.is_department_head),
        is_active: resolvedActive,
        isActive: resolvedActive,
        createdAt: resolvedCreatedAt,
        created_at: resolvedCreatedAt,
      }

      return [newProfile, ...prev]
    })

    router.refresh()
  }

  return (
    <div className="space-y-4">
      {/* Search and Filter Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-80">
            <Search
              className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground"
              aria-hidden
            />
            <Input
              type="text"
              placeholder={tPatients("searchPlaceholder")}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="rounded-xl bg-card pl-9 text-xs shadow-xs"
            />
          </div>

          {availableSpecialties.length > 0 && (
            <Select
              value={selectedSpecialty}
              onValueChange={(next) => {
                if (next !== null) setSelectedSpecialty(next)
              }}
            >
              <SelectTrigger className="h-9 w-full rounded-xl bg-card text-xs shadow-xs sm:w-52">
                <SelectValue placeholder="All Specialties" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">
                  {tUsers("table.specialties") || "All Specialties"}
                </SelectItem>
                {availableSpecialties.map((spec) => (
                  <SelectItem key={spec} value={spec}>
                    {formatSpecialtyLabel(spec)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            onClick={handleOpenCreate}
            className="rounded-xl bg-teal-700 text-xs font-semibold text-white shadow-xs hover:bg-teal-800"
          >
            <UserPlus className="mr-1.5 h-4 w-4" aria-hidden />
            {tUsers("addSpecialistUser") || "Add Specialist / User"}
          </Button>
        </div>
      </div>

      {/* Role Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 overflow-x-auto pb-1">
        {roleTabs.map((tab) => {
          const count =
            tab.value === "ALL"
              ? users.length
              : users.filter((u) => u.role === tab.value).length
          const isSelected = selectedRole === tab.value

          return (
            <Button
              key={tab.value}
              type="button"
              size="sm"
              variant={isSelected ? "default" : "outline"}
              onClick={() => setSelectedRole(tab.value)}
              className={cn(
                "h-8 rounded-xl px-3 text-xs font-semibold whitespace-nowrap",
                !isSelected &&
                  "bg-card text-muted-foreground hover:text-foreground"
              )}
            >
              {tab.label} ({count})
            </Button>
          )
        })}
      </div>

      {/* Separated Users Table */}
      <UsersTable users={filteredUsers} onEditUser={handleOpenEdit} />

      <UserFormDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        user={selectedUser}
        onSaved={handleSavedUser}
      />
    </div>
  )
}
