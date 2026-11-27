/**
 * @file route.ts
 * @description Protected scheduler endpoint (`GET` / `POST`) for automatic
 * 24-hour-before appointment reminders. Designed to be called hourly by Vercel
 * Cron, Supabase `pg_cron` + `pg_net`, or GitHub Actions with `CRON_SECRET`.
 * Internal-first today; automatically queues enabled external channels via
 * `dispatchDomainEvent()` as Phases 2–4 adapters come online.
 */

import { timingSafeEqual } from "crypto"
import { NextResponse, type NextRequest } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { runDueAppointmentReminders } from "@/lib/notifications/appointment-reminders"

export const dynamic = "force-dynamic"

function isAuthorizedCronRequest(request: NextRequest): {
  ok: boolean
  reason?: string
} {
  const expectedSecret = process.env.CRON_SECRET?.trim()
  if (!expectedSecret) {
    return {
      ok: false,
      reason: "CRON_SECRET is not configured on the server.",
    }
  }

  const authHeader = request.headers.get("authorization") ?? ""
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : (request.headers.get("x-cron-secret") ?? "").trim()

  if (!token) {
    return { ok: false, reason: "Missing cron authorization token." }
  }

  const expectedBuf = Buffer.from(expectedSecret)
  const providedBuf = Buffer.from(token)
  if (
    expectedBuf.length !== providedBuf.length ||
    !timingSafeEqual(expectedBuf, providedBuf)
  ) {
    return { ok: false, reason: "Invalid cron authorization token." }
  }

  return { ok: true }
}

async function handleReminderSweep(request: NextRequest) {
  const auth = isAuthorizedCronRequest(request)
  if (!auth.ok) {
    const status = auth.reason?.includes("not configured") ? 503 : 401
    return NextResponse.json({ ok: false, error: auth.reason }, { status })
  }

  const dryRun = request.nextUrl.searchParams.get("dryRun") === "1"

  try {
    const adminSupabase = createAdminClient()
    const summary = await runDueAppointmentReminders({
      supabase: adminSupabase,
      dryRun,
    })

    return NextResponse.json({ ok: true, summary }, { status: 200 })
  } catch (err) {
    console.error("[cron/appointment-reminders] Sweep failed:", err)
    return NextResponse.json(
      { ok: false, error: "Appointment reminder sweep failed." },
      { status: 500 }
    )
  }
}

export async function GET(request: NextRequest) {
  return handleReminderSweep(request)
}

export async function POST(request: NextRequest) {
  return handleReminderSweep(request)
}
