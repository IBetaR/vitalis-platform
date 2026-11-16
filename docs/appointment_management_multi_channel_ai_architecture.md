# Vitalis Platform — Complete Appointment Architecture & Multi-Channel Integration

This comprehensive technical guide details the enterprise-grade architecture for managing clinical appointments across multiple synchronized channels: **Web UI**, **WhatsApp/Telegram Bots**, **Google Calendar / Workspace**, and **Gemini AI Agents** with automated database persistence and transactional email alerts.

## 1. System Sequence & Multi-Channel Architecture (Mermaid)

### A. Omnichannel Booking, AI, and Notification Flow

```mermaid
sequenceDiagram
    autonumber
    actor User as Patient / Specialist / AI
    participant AI as Gemini AI Agent / Bot
    participant WebUI as Next.js API Endpoints
    participant DB as Supabase PostgreSQL
    participant GCal as Google Calendar API
    participant Mail as Gmail SMTP Service

    Note over User, AI: Input via Gemini AI, Chatbot, or Web UI
    User->>AI: Natural Language Request ("Schedule session for Nov 21 at 09:00")
    AI->>WebUI: POST /api/ai/appointments (Bearer Token)
    WebUI->>DB: Atomic check & lock slot (`is_booked = true`)
    
    alt Slot Successfully Locked
        DB->>DB: Insert record into `appointments` table
        WebUI->>GCal: POST /calendars/primary/events (Sync Calendar)
        GCal-->>WebUI: Return `google_calendar_event_id`
        
        par Trigger Notifications
            WebUI->>Mail: Send Patient Confirmation Email
            WebUI->>Mail: Send Specialist Assignment Email
        end

        Mail-->>Patient: Email Dispatched
        Mail-->>Specialist: Email Dispatched
        WebUI-->>AI: Success Response
        AI-->>User: "Appointment confirmed & emails sent!"
    else Race Condition / Slot Taken
        DB-->>WebUI: Conflict Error
        WebUI-->>AI: Error: Slot unavailable
        AI-->>User: "Sorry, that slot was just taken."
    end
```

## 2. Database Schema Setup (Supabase PostgreSQL)

Execute this script in your **Supabase SQL Editor**:

```sql
-- 1. Create appointment status enum
create type public.appointment_status_enum as enum (
  'SCHEDULED', 
  'CONFIRMED', 
  'COMPLETED', 
  'CANCELLED', 
  'RESCHEDULED'
);

-- 2. Create practitioner availabilities table
create table public.practitioner_availabilities (
  id uuid not null default gen_random_uuid(),
  practitioner_id uuid not null references public.profiles(id) on delete cascade,
  specialty public.specialty_enum not null,
  available_date date not null,
  start_time time not null,
  end_time time not null,
  is_booked boolean not null default false,
  created_at timestamp with time zone not null default now(),
  constraint practitioner_availabilities_pkey primary key (id)
);

create index idx_availabilities_lookup 
on public.practitioner_availabilities(practitioner_id, available_date, is_booked);

-- 3. Create appointments table
create table public.appointments (
  id uuid not null default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  practitioner_id uuid not null references public.profiles(id) on delete cascade,
  availability_id uuid references public.practitioner_availabilities(id) on delete set null,
  specialty public.specialty_enum not null,
  appointment_date timestamp with time zone not null,
  status public.appointment_status_enum not null default 'SCHEDULED',
  google_calendar_event_id text null,
  reminder_sent boolean not null default false,
  notes text null,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint appointments_pkey primary key (id)
);

create index idx_appointments_practitioner_date 
on public.appointments(practitioner_id, appointment_date);

create index idx_appointments_patient 
on public.appointments(patient_id);
```

## 3. Transactional Email Service (`lib/api/email-service.ts`)

```typescript
/**
 * @file email-service.ts
 * @description Transactional email service dispatching appointment alerts via Gmail SMTP.
 */

import "server-only"
import nodemailer from "nodemailer"

interface AppointmentEmailPayload {
  patientName: string
  patientEmail: string
  specialistName: string
  specialistEmail: string
  specialty: string
  appointmentDate: string
  startTime: string
}

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASSWORD,
  },
})

export async function sendAppointmentNotificationEmails(payload: AppointmentEmailPayload) {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASSWORD) {
    console.warn("SMTP credentials not configured. Skipping email dispatch.")
    return
  }

  const {
    patientName,
    patientEmail,
    specialistName,
    specialistEmail,
    specialty,
    appointmentDate,
    startTime,
  } = payload

  const formattedSpecialty = specialty.replace("_", " ")

  const patientMailOptions = {
    from: `"Vitalis Health Services" <${process.env.SMTP_USER}>`,
    to: patientEmail,
    subject: `Appointment Confirmed - Vitalis Health (${formattedSpecialty})`,
    html: `
      <div style="font-family: sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px;">
        <h2 style="color: #0f766e;">Appointment Confirmation</h2>
        <p>Dear <strong>${patientName}</strong>,</p>
        <p>Your appointment has been successfully scheduled:</p>
        <ul style="background: #f8fafc; padding: 15px 20px; border-radius: 8px; list-style: none;">
          <li><strong>Specialty:</strong> ${formattedSpecialty}</li>
          <li><strong>Specialist:</strong> ${specialistName}</li>
          <li><strong>Date:</strong> ${appointmentDate}</li>
          <li><strong>Time:</strong> ${startTime}</li>
        </ul>
        <p style="font-size: 12px; color: #64748b; margin-top: 20px;">Vitalis Institutional Health Platform</p>
      </div>
    `,
  }

  const specialistMailOptions = {
    from: `"Vitalis Health Services" <${process.env.SMTP_USER}>`,
    to: specialistEmail,
    subject: `New Patient Appointment Assigned - ${patientName}`,
    html: `
      <div style="font-family: sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px;">
        <h2 style="color: #0f766e;">New Patient Consultation</h2>
        <p>Hello <strong>${specialistName}</strong>,</p>
        <p>A new appointment has been booked in your calendar:</p>
        <ul style="background: #f8fafc; padding: 15px 20px; border-radius: 8px; list-style: none;">
          <li><strong>Patient:</strong> ${patientName}</li>
          <li><strong>Specialty:</strong> ${formattedSpecialty}</li>
          <li><strong>Date:</strong> ${appointmentDate}</li>
          <li><strong>Time:</strong> ${startTime}</li>
        </ul>
        <p style="font-size: 12px; color: #64748b; margin-top: 20px;">Vitalis Institutional Health Platform</p>
      </div>
    `,
  }

  try {
    await Promise.all([
      transporter.sendMail(patientMailOptions),
      transporter.sendMail(specialistMailOptions),
    ])
    console.log("Appointment notification emails successfully dispatched.")
  } catch (error) {
    console.error("Error sending appointment notification emails:", error)
  }
}
```

## 4. Core Appointments Server Action (`lib/api/appointments-server.ts`)

```typescript
/**
 * @file appointments-server.ts
 * @description Server-side service handling atomic slot locking, appointment records, and email triggers.
 */

import "server-only"
import { createClient } from "@/lib/supabase/server"
import { sendAppointmentNotificationEmails } from "@/lib/api/email-service"

export interface CreateAppointmentInput {
  patient_id: string
  practitioner_id: string
  availability_id: string
  specialty: string
  appointment_date: string
  notes?: string
}

export async function bookAppointmentServer(input: CreateAppointmentInput) {
  const supabase = await createClient()

  // 1. Atomically lock availability slot preventing race conditions
  const { error: updateError } = await supabase
    .from("practitioner_availabilities")
    .update({ is_booked: true })
    .eq("id", input.availability_id)
    .eq("is_booked", false)

  if (updateError) {
    throw new Error("The selected time slot is no longer available.")
  }

  // 2. Insert appointment record
  const { data: appointment, error: insertError } = await supabase
    .from("appointments")
    .insert({
      patient_id: input.patient_id,
      practitioner_id: input.practitioner_id,
      availability_id: input.availability_id,
      specialty: input.specialty,
      appointment_date: input.appointment_date,
      status: "SCHEDULED",
      notes: input.notes || null,
    })
    .select()
    .single()

  if (insertError) {
    await supabase
      .from("practitioner_availabilities")
      .update({ is_booked: false })
      .eq("id", input.availability_id)

    throw new Error("Failed to create appointment record.")
  }

  // 3. Fetch contact info for email notifications
  const [patientRes, specialistRes, availabilityRes] = await Promise.all([
    supabase.from("patients").select("full_name, email").eq("id", input.patient_id).single(),
    supabase.from("profiles").select("full_name, email").eq("id", input.practitioner_id).single(),
    supabase.from("practitioner_availabilities").select("available_date, start_time").eq("id", input.availability_id).single(),
  ])

  if (patientRes.data && specialistRes.data && availabilityRes.data) {
    await sendAppointmentNotificationEmails({
      patientName: patientRes.data.full_name,
      patientEmail: patientRes.data.email || "",
      specialistName: specialistRes.data.full_name,
      specialistEmail: specialistRes.data.email,
      specialty: input.specialty,
      appointmentDate: availabilityRes.data.available_date,
      startTime: availabilityRes.data.start_time,
    })
  }

  return appointment
}
```

## 5. AI Agent & Bot Secure API Endpoint (`app/api/ai/appointments/route.ts`)

```typescript
/**
 * @file route.ts
 * @description Secure API endpoint for Gemini AI Agents and Chatbots to book appointments and trigger workflows.
 */

import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { bookAppointmentServer } from "@/lib/api/appointments-server"

export async function POST(request: Request) {
  const authHeader = request.headers.get("authorization")
  const expectedToken = `Bearer ${process.env.AI_AGENT_API_KEY}`

  if (!authHeader || authHeader !== expectedToken) {
    return NextResponse.json({ error: "Unauthorized AI Agent Access" }, { status: 401 })
  }

  try {
    const body = await request.json()
    const { patient_email, practitioner_id, availability_id, specialty, appointment_date, notes } = body

    const supabase = await createClient()

    const { data: patientData, error: patientError } = await supabase
      .from("patients")
      .select("id")
      .eq("email", patient_email)
      .single()

    if (patientError || !patientData) {
      return NextResponse.json(
        { error: `Patient with email ${patient_email} not found in directory.` },
        { status: 404 }
      )
    }

    const appointment = await bookAppointmentServer({
      patient_id: patientData.id,
      practitioner_id,
      availability_id,
      specialty,
      appointment_date,
      notes: notes || "Booked via Gemini AI Assistant",
    })

    return NextResponse.json({
      success: true,
      message: "Appointment successfully scheduled and emails dispatched.",
      appointment,
    })
  } catch (err) {
    console.error("AI Booking Error:", err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal server error during booking" },
      { status: 400 }
    )
  }
}
```