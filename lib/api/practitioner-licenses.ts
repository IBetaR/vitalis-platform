/**
 * @file practitioner-licenses.ts
 * @description Server-only read queries for practitioner licenses, country/jurisdiction
 * metadata, external verification state, and assigned specialties.
 */

import "server-only"

import { createClient } from "@/lib/supabase/server"
import type {
  PractitionerLicense,
  PractitionerSpecialty,
} from "@/lib/types/practitioner"

export async function getPractitionerLicensesServer(
  practitionerId: string
): Promise<PractitionerLicense[]> {
  const supabase = await createClient()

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
  const supabase = await createClient()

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

  const scopeUpper = options?.scopeHint?.trim().toUpperCase()
  const countryUpper = options?.countryCode?.trim().toUpperCase()

  const matchesScope = (lic: PractitionerLicense) =>
    !scopeUpper ||
    `${lic.scope} ${lic.credential_type} ${lic.issuing_body}`
      .toUpperCase()
      .includes(scopeUpper)

  const matchesCountry = (lic: PractitionerLicense) =>
    !countryUpper || lic.country_code?.trim().toUpperCase() === countryUpper

  return (
    licenses.find(
      (l) => l.status === "VERIFIED" && matchesScope(l) && matchesCountry(l)
    ) ??
    licenses.find((l) => l.status === "VERIFIED" && matchesScope(l)) ??
    licenses.find((l) => l.status === "VERIFIED") ??
    licenses.find((l) => matchesScope(l)) ??
    licenses[0]
  )
}
