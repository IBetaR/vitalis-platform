/**
 * @file partners.ts
 * @description Server actions for managing partner organizations and atomic batch corporate invoicing.
 */

"use server"

import { revalidatePath } from "next/cache"
import { dispatchDomainEvent } from "@/lib/notifications/dispatch"
import { requireActiveActor } from "@/lib/auth/server-guard"
import {
  resolveCrudScope,
  hasExecutiveClinicalAccess,
  type ActorContext,
} from "@/lib/auth/permissions"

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

function hasPartnerOrBatchBillingPrivileges(actor: ActorContext): boolean {
  const role = String(actor.role ?? "")
    .trim()
    .toUpperCase()
  return hasExecutiveClinicalAccess(actor) || role === "FINANCE_ADMIN"
}

export async function upsertPartnerAction(input: UpsertPartnerInput) {
  const { supabase, actor } = await requireActiveActor()

  const scope = resolveCrudScope(actor, "BILLING", {
    isAssignedToPatient: true,
  })

  if (
    !hasPartnerOrBatchBillingPrivileges(actor) &&
    !(input.id ? scope.canUpdate : scope.canCreate)
  ) {
    throw new Error(
      "Forbidden: Executive, department head, or finance privileges required to manage partner organizations."
    )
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
  const { supabase, actor } = await requireActiveActor()

  if (!hasPartnerOrBatchBillingPrivileges(actor)) {
    throw new Error(
      "Forbidden: Executive, department head, or finance privileges required to generate batch invoices."
    )
  }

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

  const { data: partnerTxs } = await supabase
    .from("financial_transactions")
    .select("practitioner_id")
    .eq("billed_to_partner_id", partnerId)
    .limit(100)
  const partnerPractitionerIds = (partnerTxs ?? []).map(
    (row: { practitioner_id?: string | null }) => row.practitioner_id
  )
  await dispatchDomainEvent({
    supabase,
    eventType: "INVOICE_GENERATED",
    recipientUserIds: partnerPractitionerIds,
    actorUserId: actor.id,
    params: {
      invoiceNumber: String(invoiceNumber ?? partnerId.slice(0, 8)),
      amountLabel: `Due ${dueDate}`,
    },
    actionUrl: "/dashboard/clients",
    referenceTable: "partner_invoices",
    referenceId: partnerId,
    dedupeKey: `partner:invoice:${partnerId}:${String(invoiceNumber ?? dueDate)}`,
  })

  revalidatePath("/dashboard/clients")
  return { success: true, invoiceNumber }
}
