/**
 * @file partners.ts
 * @description Server actions for managing partner organizations and atomic batch corporate invoicing.
 */

"use server"

import { createClient } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"

interface UpsertPartnerInput {
  id?: string
  name: string
  entity_type:
    | "INDIVIDUAL"
    | "CLINIC"
    | "HOSPITAL"
    | "SCHOOL"
    | "COMPANY"
    | "GOVERNMENT"
    | "CONSULTANCY"
  tax_id?: string
  contact_email?: string
  contact_phone?: string
  billing_address?: string
  is_active?: boolean
}

export async function upsertPartnerAction(input: UpsertPartnerInput) {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    throw new Error("Unauthorized session.")
  }

  if (input.id) {
    const { error } = await supabase
      .from("partner_organizations")
      .update({
        name: input.name,
        entity_type: input.entity_type,
        tax_id: input.tax_id || null,
        contact_email: input.contact_email || null,
        contact_phone: input.contact_phone || null,
        billing_address: input.billing_address || null,
        is_active: input.is_active ?? true,
      })
      .eq("id", input.id)

    if (error) throw new Error(`Failed to update partner: ${error.message}`)
  } else {
    const { error } = await supabase.from("partner_organizations").insert({
      name: input.name,
      entity_type: input.entity_type,
      tax_id: input.tax_id || null,
      contact_email: input.contact_email || null,
      contact_phone: input.contact_phone || null,
      billing_address: input.billing_address || null,
      is_active: input.is_active ?? true,
    })

    if (error) throw new Error(`Failed to create partner: ${error.message}`)
  }

  revalidatePath("/dashboard/clients")
  return { success: true }
}

export async function generateBatchInvoiceAction(
  partnerId: string,
  dueDate: string
) {
  const supabase = await createClient()

  // Execute atomic PostgreSQL RPC function with row locking (FOR UPDATE)
  const { data: invoiceNumber, error } = await supabase.rpc(
    "generate_partner_invoice_atomic",
    {
      p_partner_id: partnerId,
      p_due_date: dueDate,
    }
  )

  if (error) {
    throw new Error(`Batch invoice generation failed: ${error.message}`)
  }

  revalidatePath("/dashboard/clients")
  return { success: true, invoiceNumber }
}
