/**
 * @file users-table.tsx
 * @description Presentational table component for displaying clinical users,
 * institutional roles, formatted multi-specialty badges, contact info, and actions.
 */

"use client"

import { useState } from "react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import {
  Shield,
  UserCheck,
  UserX,
  Mail,
  Phone,
  Calendar,
  Pencil,
  Award,
  Stethoscope,
  Brain,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"
import type { UserProfile } from "@/lib/types/user"

const SPECIALTY_LABELS: Record<string, string> = {
  PSYCHOLOGY: "Psychology",
  PSYCHIATRY: "Psychiatry",
  DENTISTRY: "Dentistry",
  GENERAL_MEDICINE: "General Medicine",
  NEURODEVELOPMENT: "Neurodevelopment",
  PEDIATRICS: "Pediatrics",
  ORTHODONTICS: "Orthodontics",
}

const MIND_SPECIALTIES = new Set<string>([
  "PSYCHOLOGY",
  "PSYCHIATRY",
  "NEURODEVELOPMENT",
])

export function formatSpecialtyLabel(raw: string): string {
  const key = raw.trim().toUpperCase()
  if (SPECIALTY_LABELS[key]) return SPECIALTY_LABELS[key]
  return key
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ")
}

export function extractUserSpecialties(profile: {
  specialty?: string | null
  specialties?: Array<string> | null
}): string[] {
  const primary = profile.specialty
    ? String(profile.specialty).trim().toUpperCase()
    : ""
  const list = Array.isArray(profile.specialties) ? profile.specialties : []
  const merged = [...(primary ? [primary] : []), ...list]
    .map((s) =>
      String(s ?? "")
        .trim()
        .toUpperCase()
    )
    .filter(Boolean)

  return Array.from(new Set(merged))
}

function SpecialtyCell({
  specialties,
  emptyLabel,
}: {
  specialties: string[]
  emptyLabel: string
}) {
  const [expanded, setExpanded] = useState(false)

  if (specialties.length === 0) {
    return (
      <span className="text-[11px] text-muted-foreground italic">
        {emptyLabel}
      </span>
    )
  }

  const MAX_COLLAPSED = 2
  const hasOverflow = specialties.length > MAX_COLLAPSED
  const visible = expanded ? specialties : specialties.slice(0, MAX_COLLAPSED)
  const hiddenSpecialties = specialties.slice(MAX_COLLAPSED)

  return (
    <div className="flex max-w-65 flex-wrap items-center gap-1.5">
      {visible.map((spec, index) => {
        const isPrimary = index === 0
        const isMindSpecialty = MIND_SPECIALTIES.has(spec)
        const label = formatSpecialtyLabel(spec)
        const Icon = isMindSpecialty ? Brain : Stethoscope

        return (
          <span
            key={spec}
            title={
              isPrimary
                ? `Primary Specialty: ${label}`
                : `Additional Specialty: ${label}`
            }
            className={cn(
              "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] leading-tight font-medium transition-colors",
              isPrimary
                ? "bg-teal-600/15 font-semibold text-teal-800 ring-1 ring-teal-600/30 dark:text-teal-300"
                : "border border-border/70 bg-muted/60 text-foreground/85"
            )}
          >
            <Icon
              className={cn(
                "h-3 w-3 shrink-0",
                isPrimary
                  ? "text-teal-700 dark:text-teal-300"
                  : "text-muted-foreground"
              )}
              aria-hidden
            />
            <span className="truncate">{label}</span>
          </span>
        )
      })}

      {hasOverflow && (
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          title={hiddenSpecialties.map(formatSpecialtyLabel).join(", ")}
          className="inline-flex items-center rounded-md border border-dashed border-teal-600/40 bg-teal-500/5 px-1.5 py-0.5 text-[10px] font-semibold text-teal-700 transition-colors hover:bg-teal-500/15 dark:text-teal-300"
        >
          {expanded ? "Show less" : `+${hiddenSpecialties.length} more`}
        </button>
      )}
    </div>
  )
}

interface UsersTableProps {
  users: UserProfile[]
  onEditUser: (user: UserProfile) => void
}

export function UsersTable({ users, onEditUser }: UsersTableProps) {
  const tUsers = useTranslations("Users")
  const tRoles = useTranslations("Users.roles")
  const tCommon = useTranslations("Common")

  return (
    <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
      <Table className="text-xs">
        <TableHeader className="bg-muted/40">
          <TableRow>
            <TableHead className="px-4 py-3 font-semibold text-muted-foreground uppercase">
              {tUsers("table.specialistUser") || "Specialist / User"}
            </TableHead>
            <TableHead className="px-4 py-3 font-semibold text-muted-foreground uppercase">
              {tUsers("table.rolePrivileges") || "Role & Privileges"}
            </TableHead>
            <TableHead className="px-4 py-3 font-semibold text-muted-foreground uppercase">
              {tUsers("table.specialties") || "Specialty Areas"}
            </TableHead>
            <TableHead className="px-4 py-3 font-semibold text-muted-foreground uppercase">
              {tUsers("table.contactInfo") || "Contact Info"}
            </TableHead>
            <TableHead className="px-4 py-3 font-semibold text-muted-foreground uppercase">
              {tUsers("table.status") || "Status"}
            </TableHead>
            <TableHead className="px-4 py-3 font-semibold text-muted-foreground uppercase">
              {tUsers("table.joinedDate") || "Joined Date"}
            </TableHead>
            <TableHead className="px-4 py-3 text-right font-semibold text-muted-foreground uppercase">
              {tUsers("table.actions") || "Actions"}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {users.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={7}
                className="py-12 text-center text-muted-foreground"
              >
                {tCommon("noRecords")}
              </TableCell>
            </TableRow>
          ) : (
            users.map((user) => {
              const displayName = user.full_name || user.name || "Unnamed User"
              const joinedDate = user.createdAt || user.created_at
              const isUserActive =
                user.is_active !== false && user.isActive !== false
              const specialties = extractUserSpecialties(user)
              const roleLabel = tRoles.has(user.role)
                ? tRoles(user.role)
                : user.role

              return (
                <TableRow
                  key={user.id}
                  className="transition-colors hover:bg-muted/30"
                >
                  <TableCell className="px-4 py-3.5 align-middle">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 font-bold text-primary">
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
                  </TableCell>

                  <TableCell className="px-4 py-3.5 align-middle">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-2.5 py-1 text-[11px] font-semibold text-secondary-foreground">
                      <Shield
                        className="h-3 w-3 shrink-0 text-primary"
                        aria-hidden
                      />
                      {roleLabel}
                    </span>
                  </TableCell>

                  <TableCell className="px-4 py-3.5 align-middle">
                    <SpecialtyCell
                      specialties={specialties}
                      emptyLabel={tUsers("noSpecialty") || "General Practice"}
                    />
                  </TableCell>

                  <TableCell className="px-4 py-3.5 align-middle">
                    <div className="flex flex-col gap-0.5 text-muted-foreground">
                      <span className="flex items-center gap-1.5">
                        <Mail
                          className="h-3 w-3 shrink-0 text-primary"
                          aria-hidden
                        />
                        {user.email}
                      </span>
                      {user.phone && (
                        <span className="flex items-center gap-1.5">
                          <Phone
                            className="h-3 w-3 shrink-0 text-primary"
                            aria-hidden
                          />
                          {user.phone}
                        </span>
                      )}
                    </div>
                  </TableCell>

                  <TableCell className="px-4 py-3.5 align-middle">
                    {isUserActive ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-600">
                        <UserCheck className="h-3 w-3" aria-hidden />
                        {tUsers("statusActive") || "Active"}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2.5 py-0.5 text-[11px] font-bold text-destructive">
                        <UserX className="h-3 w-3" aria-hidden />
                        {tUsers("statusInactive") || "Inactive"}
                      </span>
                    )}
                  </TableCell>

                  <TableCell className="px-4 py-3.5 align-middle text-muted-foreground">
                    <span className="flex items-center gap-1.5 tabular-nums">
                      <Calendar className="h-3 w-3 shrink-0" aria-hidden />
                      {joinedDate
                        ? new Date(joinedDate).toLocaleDateString()
                        : "N/A"}
                    </span>
                  </TableCell>

                  <TableCell className="px-4 py-3.5 text-right align-middle">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      <Button
                        asChild
                        variant="outline"
                        size="sm"
                        className="h-8 rounded-lg px-3 text-xs font-semibold"
                      >
                        <Link
                          href={`/dashboard/users/${user.id}`}
                          title="View Licenses & Credentials"
                        >
                          <Award
                            className="mr-1 h-3.5 w-3.5 text-teal-700"
                            aria-hidden
                          />
                          {tUsers("actionLicenses") || "Licenses"}
                        </Link>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => onEditUser(user)}
                        className="h-8 rounded-lg px-3 text-xs font-semibold"
                        title="Edit User Profile"
                      >
                        <Pencil
                          className="mr-1 h-3 w-3 text-teal-700"
                          aria-hidden
                        />
                        {tUsers("actionEdit") || "Edit"}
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
  )
}
