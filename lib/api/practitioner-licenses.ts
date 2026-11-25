/**
 * @file practitioner-licenses.ts
 * @description Server-only read queries for practitioner licenses, country/jurisdiction
 * metadata, external verification state, and assigned specialties.
 */

import "server-only"

import { requireActiveActor } from "@/lib/auth/server-guard"
import {
  DENTAL_SPECIALTIES,
  PSYCH_SPECIALTIES,
  hasExecutiveClinicalAccess,
  resolveCrudScope,
} from "@/lib/auth/permissions"
import type {
  PractitionerLicense,
  PractitionerSpecialty,
} from "@/lib/types/practitioner"

async function canReadPractitionerCredentials(practitionerId: string): Promise<{
  allowed: boolean
  supabase: Awaited<ReturnType<typeof requireActiveActor>>["supabase"] | null
}> {
  if (!practitionerId) return { allowed: false, supabase: null }

  try {
    const { supabase, actor } = await requireActiveActor()
    const isExecutive = hasExecutiveClinicalAccess(actor)
    const scope = resolveCrudScope(actor, "LICENSES", {
      ownerPractitionerId: practitionerId,
    })
    return {
      allowed: isExecutive || scope.canView,
      supabase,
    }
  } catch {
    return { allowed: false, supabase: null }
  }
}

function isLicenseExpired(license: PractitionerLicense): boolean {
  if (!license.expiration_date) return false
  const parsed = Date.parse(license.expiration_date)
  if (Number.isNaN(parsed)) return false
  return parsed < Date.now()
}

function matchesSpecialtyScope(
  license: PractitionerLicense,
  scopeHint?: string
): boolean {
  const hint = scopeHint?.trim().toUpperCase()
  if (!hint) return true

  const haystack =
    `${license.scope} ${license.credential_type} ${license.issuing_body}`.toUpperCase()
  if (haystack.includes(hint)) return true

  if (hint === "DENTAL" || DENTAL_SPECIALTIES.has(hint)) {
    return Array.from(DENTAL_SPECIALTIES).some((term) =>
      haystack.includes(term)
    )
  }

  if (hint === "PSYCHOLOGY" || PSYCH_SPECIALTIES.has(hint)) {
    return Array.from(PSYCH_SPECIALTIES).some((term) => haystack.includes(term))
  }

  return false
}

export async function getPractitionerLicensesServer(
  practitionerId: string
): Promise<PractitionerLicense[]> {
  const { allowed, supabase } =
    await canReadPractitionerCredentials(practitionerId)
  if (!allowed || !supabase) return []

  const { data, error } = await supabase
    .from("practitioner_licenses")
    .select("*")
    .eq("practitioner_id", practitionerId)
    .is("deleted_at", null)
    .order("verified_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })

  if (error) {
    console.error("Error fetching practitioner licenses:", error.message)
    return []
  }

  return (data ?? []) as PractitionerLicense[]
}

export async function getPractitionerSpecialtiesServer(
  practitionerId: string
): Promise<PractitionerSpecialty[]> {
  const { allowed, supabase } =
    await canReadPractitionerCredentials(practitionerId)
  if (!allowed || !supabase) return []

  const { data, error } = await supabase
    .from("practitioner_specialties")
    .select("*")
    .eq("practitioner_id", practitionerId)
    .order("created_at", { ascending: true })

  if (error) {
    console.error("Error fetching practitioner specialties:", error.message)
    return []
  }

  return (data ?? []) as PractitionerSpecialty[]
}

/**
 * Resolves the best active license for a practitioner, optionally filtered by
 * specialty scope (e.g. "PSYCHOLOGY", "DENTISTRY") and ISO-2 country code.
 */
export async function getBestPractitionerLicenseServer(
  practitionerId: string,
  options?: {
    scopeHint?: string
    countryCode?: string
  }
): Promise<PractitionerLicense | null> {
  const licenses = await getPractitionerLicensesServer(practitionerId)
  if (licenses.length === 0) return null

  const countryUpper = options?.countryCode?.trim().toUpperCase()
  const nonExpired = licenses.filter((l) => !isLicenseExpired(l))
  const pool = nonExpired.length > 0 ? nonExpired : licenses

  const matchesScope = (lic: PractitionerLicense) =>
    matchesSpecialtyScope(lic, options?.scopeHint)

  const matchesCountry = (lic: PractitionerLicense) =>
    !countryUpper || lic.country_code?.trim().toUpperCase() === countryUpper

  return (
    pool.find(
      (l) => l.status === "VERIFIED" && matchesScope(l) && matchesCountry(l)
    ) ??
    pool.find((l) => l.status === "VERIFIED" && matchesScope(l)) ??
    pool.find((l) => l.status === "VERIFIED") ??
    pool.find((l) => matchesScope(l) && matchesCountry(l)) ??
    pool.find((l) => matchesScope(l)) ??
    pool[0]
  )
}
