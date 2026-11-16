/**
 * @file page.tsx
 * @description Server Component for viewing and managing an individual specialist profile and their
 *  professional credentials with dynamic routing and internationalization support.
 */

import "server-only"
import { notFound, redirect } from "next/navigation"
import Link from "next/link"
import { getTranslations } from "next-intl/server"
import { getCurrentUserServer } from "@/lib/api/auth-server"
import { getUserById } from "@/lib/api/users"
import { createClient } from "@/lib/supabase/server"
import { PractitionerLicensesManager } from "@/components/practitioners/practitioner-licenses-manager"
import { getLicensesByPractitionerServer } from "@/app/actions/practitioner-licenses"
import {
  ArrowLeft,
  ShieldAlert,
  UserCheck,
  UserX,
  Mail,
  Phone,
  Shield,
  Stethoscope,
} from "lucide-react"

interface SpecialistDetailPageProps {
  params: Promise<{ id: string }>
}

export default async function SpecialistDetailPage({
  params,
}: SpecialistDetailPageProps) {
  const { id } = await params
  const sessionUser = await getCurrentUserServer()
  if (!sessionUser) redirect("/login")

  const fullUser = await getUserById(sessionUser.id)
  if (!fullUser) redirect("/login")

  const t = await getTranslations("SpecialistProfile")

  // Strict role verification: Only SYSTEM_ADMIN and CLINICAL_DIRECTOR or the user themselves can access
  const isAdminOrDirector =
    fullUser.role === "SYSTEM_ADMIN" || fullUser.role === "CLINICAL_DIRECTOR"

  if (!isAdminOrDirector && sessionUser.id !== id) {
    return (
      <div className="mx-auto flex h-[70vh] max-w-md flex-col items-center justify-center p-6 text-center">
        <div className="mb-3 rounded-full bg-destructive/10 p-4 text-destructive">
          <ShieldAlert className="h-8 w-8" />
        </div>
        <h2 className="text-xl font-bold tracking-tight text-foreground">
          {t("accessRestricted")}
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          {t("restrictedMessage")}
        </p>
      </div>
    )
  }

  const supabase = await createClient()

  // Fetch specialist profile
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", id)
    .single()

  if (error || !profile) notFound()

  // Fetch practitioner licenses associated with this user
  const licenses = await getLicensesByPractitionerServer(id)

  // Dynamic back navigation depending on viewer role
  const backHref = isAdminOrDirector ? "/dashboard/users" : "/dashboard"
  const backLabel = isAdminOrDirector ? t("backToDirectory") : t("backToDashboard")

  return (
    <div className="max-w-auto mx-auto flex w-full flex-col gap-6 p-4 sm:p-6 lg:p-8">
      <div>
        <Link
          href={backHref}
          className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> {backLabel}
        </Link>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-700/10 text-lg font-bold text-teal-700">
              {profile.full_name?.slice(0, 2).toUpperCase() || "SP"}
            </div>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
                {profile.full_name}
              </h1>
              <p className="text-xs text-muted-foreground">{t("subtitle")}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {profile.is_active !== false ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-600">
                <UserCheck className="h-3.5 w-3.5" /> {t("activeAccount")}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-3 py-1 text-xs font-bold text-destructive">
                <UserX className="h-3.5 w-3.5" /> {t("inactiveAccount")}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Profile Summary Card with Specialty Area */}
      <div className="grid grid-cols-1 gap-4 rounded-2xl border bg-card p-6 shadow-sm sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1">
          <span className="text-[11px] font-bold text-muted-foreground uppercase">
            {t("institutionalRole")}
          </span>
          <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <Shield className="h-4 w-4 text-teal-700" /> {profile.role}
          </p>
        </div>
        <div className="space-y-1">
          <span className="text-[11px] font-bold text-muted-foreground uppercase">
            Specialty Area
          </span>
          <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <Stethoscope className="h-4 w-4 text-teal-700" />{" "}
            {profile.specialty || "General Practice"}
          </p>
        </div>
        <div className="space-y-1">
          <span className="text-[11px] font-bold text-muted-foreground uppercase">
            {t("contactEmail")}
          </span>
          <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <Mail className="h-4 w-4 text-teal-700" /> {profile.email}
          </p>
        </div>
        <div className="space-y-1">
          <span className="text-[11px] font-bold text-muted-foreground uppercase">
            {t("phoneRegistry")}
          </span>
          <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <Phone className="h-4 w-4 text-teal-700" />{" "}
            {profile.phone || t("notProvided")}
          </p>
        </div>
      </div>

      {/* Practitioner Licenses & Credentials Manager Component */}
      <PractitionerLicensesManager
        practitionerId={profile.id}
        initialLicenses={licenses}
      />
    </div>
  )
}
