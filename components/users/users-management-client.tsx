/**
 * @file users-management-client.tsx
 * @description Client component for filtering, searching, and managing user profiles,
 * specialties, and institutional roles with internationalization support.
 */

"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import {
  Search,
  Shield,
  UserCheck,
  UserX,
  Mail,
  Phone,
  Calendar,
  UserPlus,
  Pencil,
  Award,
  Stethoscope,
} from "lucide-react"
import type { User, UserProfile } from "@/lib/types/user"
import { UserFormDialog } from "@/components/users/user-form-dialog"

interface UsersManagementClientProps {
  initialUsers: UserProfile[]
}

export function UsersManagementClient({
  initialUsers,
}: UsersManagementClientProps) {
  const tUsers = useTranslations("Users")
  const tCommon = useTranslations("Common")
  const tPatients = useTranslations("Patients")

  const [users, setUsers] = useState<UserProfile[]>(initialUsers)
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedRole, setSelectedRole] = useState<string>("ALL")

  // Modal dialog states
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [selectedUser, setSelectedUser] = useState<User | null>(null)

  const router = useRouter()

  useEffect(() => {
    setUsers(initialUsers)
  }, [initialUsers])

  // Role filter tabs mapping utilizing JSON translations
  const roleTabs: { label: string; value: string }[] = [
    { label: tUsers("filterAll") || "All Users", value: "ALL" },
    { label: tUsers("roles.SYSTEM_ADMIN"), value: "SYSTEM_ADMIN" },
    { label: tUsers("roles.CLINICAL_DIRECTOR"), value: "CLINICAL_DIRECTOR" },
    { label: tUsers("roles.PSYCHOLOGIST"), value: "PSYCHOLOGIST" },
    { label: tUsers("roles.PHYSICIAN"), value: "PHYSICIAN" },
    { label: tUsers("roles.CLINICAL_ASSISTANT"), value: "CLINICAL_ASSISTANT" },
    { label: tUsers("roles.AUDITOR"), value: "AUDITOR" },
    { label: tUsers("roles.CLIENT_VIEWER"), value: "CLIENT_VIEWER" },
  ]

  // Filter users with safe string evaluation to prevent undefined runtime errors
  const filteredUsers = users.filter((user) => {
    const matchesRole = selectedRole === "ALL" || user.role === selectedRole
    const userName = (user.full_name || user.name || "").toLowerCase()
    const userEmail = (user.email || "").toLowerCase()
    const query = searchQuery.toLowerCase()

    const matchesSearch = userName.includes(query) || userEmail.includes(query)
    return matchesRole && matchesSearch
  })

  const handleOpenCreate = () => {
    setSelectedUser(null)
    setIsDialogOpen(true)
  }

  const handleOpenEdit = (profile: UserProfile) => {
    const resolvedName = profile.full_name || profile.name || ""
    const resolvedCreatedAt =
      profile.createdAt || profile.created_at || new Date().toISOString()
    const resolvedActive = profile.is_active ?? profile.isActive ?? true

    const userToEdit: User = {
      id: profile.id,
      name: resolvedName,
      full_name: resolvedName,
      email: profile.email || "",
      role: profile.role,
      phone: profile.phone ?? "",
      specialty: profile.specialty ?? "PSYCHOLOGY",
      is_department_head: Boolean(profile.is_department_head),
      is_active: resolvedActive,
      isActive: resolvedActive,
      createdAt: resolvedCreatedAt,
      created_at: resolvedCreatedAt,
    }

    setSelectedUser(userToEdit)
    setIsDialogOpen(true)
  }

  const handleSavedUser = (savedUser: User) => {
    const resolvedName = savedUser.full_name || savedUser.name || "Unnamed User"
    const resolvedCreatedAt =
      savedUser.createdAt || savedUser.created_at || new Date().toISOString()
    const resolvedActive = savedUser.is_active ?? savedUser.isActive ?? true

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
                specialty: savedUser.specialty ?? u.specialty,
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
        specialty: savedUser.specialty ?? null,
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
        <div className="relative w-full sm:w-80">
          <Search
            className="absolute top-3 left-3 h-4 w-4 text-muted-foreground"
            aria-hidden
          />
          <input
            type="text"
            placeholder={tPatients("searchPlaceholder")}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-xl border bg-card py-2 pr-4 pl-9 text-xs shadow-xs focus:ring-2 focus:ring-primary focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleOpenCreate}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-teal-800"
          >
            <UserPlus className="h-4 w-4" aria-hidden />{" "}
            {tUsers("addSpecialistUser") || "Add Specialist / User"}
          </button>
        </div>
      </div>

      {/* Role Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 overflow-x-auto pb-1">
        {roleTabs.map((tab) => {
          const count =
            tab.value === "ALL"
              ? users.length
              : users.filter((u) => u.role === tab.value).length
          return (
            <button
              key={tab.value}
              type="button"
              onClick={() => setSelectedRole(tab.value)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                selectedRole === tab.value
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "border bg-card text-muted-foreground hover:bg-muted/50 hover:text-foreground"
              }`}
            >
              {tab.label} ({count})
            </button>
          )
        })}
      </div>

      {/* Users Table */}
      <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b bg-muted/40 font-semibold text-muted-foreground uppercase">
              <tr>
                <th className="px-4 py-3">
                  {tUsers("table.specialistUser") || "Specialist / User"}
                </th>
                <th className="px-4 py-3">
                  {tUsers("table.rolePrivileges") || "Role & Privileges"}
                </th>
                <th className="px-4 py-3">
                  {tUsers("table.specialties") || "Specialty Areas"}
                </th>
                <th className="px-4 py-3">
                  {tUsers("table.contactInfo") || "Contact Info"}
                </th>
                <th className="px-4 py-3">
                  {tUsers("table.status") || "Status"}
                </th>
                <th className="px-4 py-3">
                  {tUsers("table.joinedDate") || "Joined Date"}
                </th>
                <th className="px-4 py-3 text-right">
                  {tUsers("table.actions") || "Actions"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-12 text-center text-muted-foreground"
                  >
                    {tCommon("noRecords")}
                  </td>
                </tr>
              ) : (
                filteredUsers.map((user) => {
                  const displayName =
                    user.full_name || user.name || "Unnamed User"
                  const joinedDate = user.createdAt || user.created_at
                  const isUserActive =
                    user.is_active !== false && user.isActive !== false

                  return (
                    <tr
                      key={user.id}
                      className="transition-colors hover:bg-muted/30"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 font-bold text-primary">
                            {displayName.slice(0, 2).toUpperCase()}
                          </div>
                          <div className="flex flex-col">
                            <span className="font-bold text-foreground">
                              {displayName}
                            </span>
                            <span className="font-mono text-[11px] text-muted-foreground">
                              ID: {user.id.slice(0, 8)}...
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-[11px] font-bold text-secondary-foreground">
                          <Shield
                            className="h-3 w-3 text-primary"
                            aria-hidden
                          />
                          {user.role}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {user.specialty ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-teal-500/10 px-2 py-1 text-[11px] font-semibold text-teal-700 dark:text-teal-400">
                            <Stethoscope className="h-3 w-3" aria-hidden />
                            {user.specialty}
                          </span>
                        ) : (
                          <span className="text-[11px] text-muted-foreground italic">
                            {tUsers("noSpecialty") || "General Practice"}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-0.5 text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <Mail
                              className="h-3 w-3 text-primary"
                              aria-hidden
                            />{" "}
                            {user.email}
                          </span>
                          {user.phone && (
                            <span className="flex items-center gap-1">
                              <Phone
                                className="h-3 w-3 text-primary"
                                aria-hidden
                              />{" "}
                              {user.phone}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {isUserActive ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-600">
                            <UserCheck className="h-3 w-3" aria-hidden />{" "}
                            {tUsers("statusActive") || "Active"}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2.5 py-0.5 text-[11px] font-bold text-destructive">
                            <UserX className="h-3 w-3" aria-hidden />{" "}
                            {tUsers("statusInactive") || "Inactive"}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3 w-3" aria-hidden />
                          {joinedDate
                            ? new Date(joinedDate).toLocaleDateString()
                            : "N/A"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Link
                            href={`/dashboard/users/${user.id}`}
                            className="inline-flex items-center gap-1 rounded-lg border bg-background px-3 py-1.5 text-xs font-semibold shadow-xs transition-colors hover:bg-muted"
                            title="View Licenses & Credentials"
                          >
                            <Award
                              className="h-3.5 w-3.5 text-teal-700"
                              aria-hidden
                            />{" "}
                            {tUsers("actionLicenses") || "Licenses"}
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(user)}
                            className="inline-flex items-center gap-1 rounded-lg border bg-background px-3 py-1.5 text-xs font-semibold shadow-xs transition-colors hover:bg-muted"
                            title="Edit User Profile"
                          >
                            <Pencil
                              className="h-3 w-3 text-teal-700"
                              aria-hidden
                            />{" "}
                            {tUsers("actionEdit") || "Edit"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <UserFormDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        user={selectedUser}
        onSaved={handleSavedUser}
      />
    </div>
  )
}
