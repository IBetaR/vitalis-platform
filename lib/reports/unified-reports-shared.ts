/**
 * @file unified-reports-shared.ts
 * @description Shared types, role/specialty domain resolution, Zero-PHI external share
 * builders (Email, WhatsApp, Telegram), and standalone clinical printable HTML/text
 * exporters across Medical (`clinical_records`), Dental (`dental_reports`), and
 * Psychology (`psychology_reports`) domains.
 */

export type ReportDomain = "MEDICAL" | "DENTAL" | "PSYCHOLOGY"

export type ReportDomainTab = "ALL" | ReportDomain

export type ReportViewerKind = "PATIENT" | "SPECIALIST" | "EXECUTIVE"

export type ReportShareChannel =
  | "PRINT"
  | "DOWNLOAD_HTML"
  | "DOWNLOAD_JSON"
  | "DOWNLOAD_TXT"
  | "EMAIL"
  | "WHATSAPP"
  | "TELEGRAM"
  | "GOOGLE_DRIVE"
  | "PORTAL_NOTIFICATION"

export interface ReportsHubItem {
  id: string
  domain: ReportDomain
  href: string
  reportCode: string
  patientId: string
  patientName: string
  patientDocument: string | null
  practitionerId: string | null
  practitionerName: string
  practitionerSpecialty: string | null
  specialty: string
  recordCode: string | null
  sessionNumber: number
  reportType: string
  evaluationDate: string
  status: string
  isPaid: boolean
  price: number | null
  currency: string | null
  isSigned: boolean
}

export interface UnifiedReportKeyValue {
  labelEs: string
  labelEn: string
  value: string
}

export interface UnifiedReportSection {
  id: string
  titleEs: string
  titleEn: string
  content?: string | null
  items?: string[]
  keyValues?: UnifiedReportKeyValue[]
  badges?: string[]
}

export interface UnifiedReportDetail {
  id: string
  domain: ReportDomain
  href: string
  reportCode: string
  recordCode: string | null
  specialty: string
  reportType: string
  sessionNumber: number
  evaluationDate: string
  reportDate: string
  status: string
  countryCode: string | null
  regulatoryBody: string | null
  patient: {
    id: string
    fullName: string
    documentLabel: string | null
    ageLabel: string | null
    email: string | null
    phone: string | null
  }
  practitioner: {
    id: string | null
    fullName: string
    title: string | null
    licenseCode: string | null
    practiceLocation: string | null
  }
  billing: {
    isPaid: boolean
    price: number | null
    currency: string | null
  }
  signature: {
    isSigned: boolean
    signedAt: string | null
    signatureHash: string | null
  }
  sections: UnifiedReportSection[]
}

export interface ResolvedReportAccessProfile {
  viewerKind: ReportViewerKind
  domains: ReportDomain[]
  defaultDomainTab: ReportDomainTab
}

const DENTAL_ROLES = new Set(["DENTIST", "ORTHODONTIST", "ODONTOLOGIST"])
const DENTAL_SPECIALTIES = new Set([
  "DENTISTRY",
  "ODONTOLOGY",
  "ORTHODONTICS",
  "PERIODONTICS",
  "ENDODONTICS",
  "ORAL_SURGERY",
])

const PSYCHOLOGY_ROLES = new Set(["PSYCHOLOGIST", "PSYCHIATRIST"])
const PSYCHOLOGY_SPECIALTIES = new Set([
  "PSYCHOLOGY",
  "PSYCHIATRY",
  "NEURODEVELOPMENT",
])

const MEDICAL_ROLES = new Set(["PHYSICIAN"])
const EXECUTIVE_ROLES = new Set([
  "SYSTEM_ADMIN",
  "CLINICAL_DIRECTOR",
  "AUDITOR",
])
const PATIENT_ROLES = new Set(["PATIENT", "CLIENT_VIEWER"])

/**
 * Determines which report domains (`MEDICAL`, `DENTAL`, `PSYCHOLOGY`) a session actor
 * is permitted to view in `/dashboard/reports` and which tab should be active by default.
 */
export function resolveAccessibleReportDomains(actor: {
  role?: string | null
  specialty?: string | null
  specialties?: string[] | null
  is_department_head?: boolean | null
}): ResolvedReportAccessProfile {
  const roleUpper = String(actor.role ?? "")
    .trim()
    .toUpperCase()

  if (PATIENT_ROLES.has(roleUpper)) {
    return {
      viewerKind: "PATIENT",
      domains: ["MEDICAL", "DENTAL", "PSYCHOLOGY"],
      defaultDomainTab: "ALL",
    }
  }

  if (EXECUTIVE_ROLES.has(roleUpper) || Boolean(actor.is_department_head)) {
    return {
      viewerKind: "EXECUTIVE",
      domains: ["MEDICAL", "DENTAL", "PSYCHOLOGY"],
      defaultDomainTab: "ALL",
    }
  }

  const allSpecs = new Set<string>(
    [actor.specialty, ...(actor.specialties ?? [])]
      .map((s) =>
        String(s ?? "")
          .trim()
          .toUpperCase()
      )
      .filter(Boolean)
  )

  const domains: ReportDomain[] = []

  const hasDental =
    DENTAL_ROLES.has(roleUpper) ||
    Array.from(allSpecs).some((s) => DENTAL_SPECIALTIES.has(s))

  const hasPsychology =
    PSYCHOLOGY_ROLES.has(roleUpper) ||
    Array.from(allSpecs).some((s) => PSYCHOLOGY_SPECIALTIES.has(s))

  const hasNonMedicalOnlySpec =
    allSpecs.size > 0 &&
    Array.from(allSpecs).every(
      (s) => DENTAL_SPECIALTIES.has(s) || PSYCHOLOGY_SPECIALTIES.has(s)
    )

  const hasMedical =
    MEDICAL_ROLES.has(roleUpper) ||
    (!hasDental && !hasPsychology && roleUpper === "CLINICAL_ASSISTANT") ||
    (allSpecs.size > 0 && !hasNonMedicalOnlySpec)

  if (hasMedical) domains.push("MEDICAL")
  if (hasDental) domains.push("DENTAL")
  if (hasPsychology) domains.push("PSYCHOLOGY")

  if (domains.length === 0) {
    // Fallback for general clinical staff if unassigned specialty
    domains.push("MEDICAL")
  }

  return {
    viewerKind: "SPECIALIST",
    domains,
    defaultDomainTab: domains.length === 1 ? domains[0] : "ALL",
  }
}

export function getDomainLabel(domain: ReportDomain, isEs: boolean): string {
  if (domain === "DENTAL") {
    return isEs ? "Odontología y Ortodoncia" : "Dental & Orthodontics"
  }
  if (domain === "PSYCHOLOGY") {
    return isEs ? "Psicología y Salud Mental" : "Psychology & Mental Health"
  }
  return isEs ? "Medicina e Informe Clínico" : "Medical & Clinical"
}

export interface ZeroPhiShareLinks {
  portalUrl: string
  subject: string
  messageBody: string
  mailtoHref: string
  whatsappHref: string
  telegramHref: string
}

function sanitizePhoneDigits(rawPhone?: string | null): string {
  if (!rawPhone) return ""
  return rawPhone.replace(/[^\d]/g, "")
}

/**
 * Generates Zero-PHI external share URLs (Email, WhatsApp, Telegram).
 * Strictly omits diagnoses, clinical observations, treatment notes, and national IDs
 * so no PHI ever traverses URL query parameters or third-party chat servers.
 */
export function buildZeroPhiReportSharePayload(params: {
  reportCode: string
  domain: ReportDomain
  reportId: string
  evaluationDate: string
  practitionerName: string
  recipientEmail?: string | null
  recipientPhone?: string | null
  originUrl: string
  locale?: string
}): ZeroPhiShareLinks {
  const isEs = (params.locale ?? "es").startsWith("es")
  const cleanOrigin = params.originUrl.replace(/\/+$/, "")
  const portalPath = `/dashboard/reports?domain=${encodeURIComponent(
    params.domain
  )}&reportId=${encodeURIComponent(params.reportId)}`
  const portalUrl = cleanOrigin ? `${cleanOrigin}${portalPath}` : portalPath

  const domainLabel = getDomainLabel(params.domain, isEs)

  const subject = isEs
    ? `Vitalis · Informe disponible (${params.reportCode})`
    : `Vitalis · Clinical report available (${params.reportCode})`

  const messageBody = isEs
    ? [
        `Vitalis Platform — Notificación Segura (Zero-PHI)`,
        `Código de informe: ${params.reportCode}`,
        `Área clínica: ${domainLabel}`,
        `Fecha de evaluación: ${params.evaluationDate || "—"}`,
        `Especialista: ${params.practitionerName || "—"}`,
        ``,
        `Accede con tu sesión verificada para consultar o descargar el informe completo:`,
        portalUrl,
      ].join("\n")
    : [
        `Vitalis Platform — Secure Report Notice (Zero-PHI)`,
        `Report code: ${params.reportCode}`,
        `Clinical domain: ${domainLabel}`,
        `Evaluation date: ${params.evaluationDate || "—"}`,
        `Specialist: ${params.practitionerName || "—"}`,
        ``,
        `Sign in with your verified account to view or download the full report:`,
        portalUrl,
      ].join("\n")

  const cleanEmail = (params.recipientEmail ?? "").trim()
  const mailtoHref = `mailto:${encodeURIComponent(
    cleanEmail
  )}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(
    messageBody
  )}`

  const digits = sanitizePhoneDigits(params.recipientPhone)
  const whatsappBase = digits ? `https://wa.me/${digits}` : "https://wa.me/"
  const whatsappHref = `${whatsappBase}?text=${encodeURIComponent(messageBody)}`

  const telegramText = isEs
    ? `Vitalis · Informe ${params.reportCode} (${domainLabel}) — Especialista: ${params.practitionerName}`
    : `Vitalis · Report ${params.reportCode} (${domainLabel}) — Specialist: ${params.practitionerName}`

  const telegramHref = `https://t.me/share/url?url=${encodeURIComponent(
    portalUrl
  )}&text=${encodeURIComponent(telegramText)}`

  return {
    portalUrl,
    subject,
    messageBody,
    mailtoHref,
    whatsappHref,
    telegramHref,
  }
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

/**
 * Generates a sterile, high-contrast standalone HTML5 clinical report document
 * optimized for `@media print` / PDF export, local `.html` download, and Google Drive upload.
 */
export function buildPrintableReportHtmlDocument(
  detail: UnifiedReportDetail,
  locale = "es"
): string {
  const isEs = locale.startsWith("es")
  const domainLabel = getDomainLabel(detail.domain, isEs)

  const sectionsHtml = detail.sections
    .map((sec) => {
      const title = escapeHtml(isEs ? sec.titleEs : sec.titleEn)
      const badgesHtml =
        sec.badges && sec.badges.length > 0
          ? `<div class="badges">${sec.badges
              .map((b) => `<span class="badge">${escapeHtml(b)}</span>`)
              .join("")}</div>`
          : ""

      const contentHtml = sec.content
        ? `<p class="prose">${escapeHtml(sec.content).replace(/\n/g, "<br/>")}</p>`
        : ""

      const itemsHtml =
        sec.items && sec.items.length > 0
          ? `<ul class="list">${sec.items
              .map((it) => `<li>${escapeHtml(it)}</li>`)
              .join("")}</ul>`
          : ""

      const kvHtml =
        sec.keyValues && sec.keyValues.length > 0
          ? `<dl class="kv-grid">${sec.keyValues
              .map(
                (kv) =>
                  `<div class="kv-item"><dt>${escapeHtml(
                    isEs ? kv.labelEs : kv.labelEn
                  )}</dt><dd>${escapeHtml(kv.value).replace(/\n/g, "<br/>")}</dd></div>`
              )
              .join("")}</dl>`
          : ""

      return `<section class="section">
        <h2>${title}</h2>
        ${badgesHtml}
        ${contentHtml}
        ${kvHtml}
        ${itemsHtml}
      </section>`
    })
    .join("\n")

  const signatureBlock = detail.signature.signatureHash
    ? `<div class="seal">
        <div class="seal-title">${
          isEs
            ? "SELLO CRIPTOGRÁFICO DE INTEGRIDAD (SHA-256)"
            : "CRYPTOGRAPHIC INTEGRITY SEAL (SHA-256)"
        }</div>
        <div class="seal-hash">${escapeHtml(detail.signature.signatureHash)}</div>
        <div class="seal-meta">${
          isEs ? "Firmado el" : "Signed at"
        }: ${escapeHtml(detail.signature.signedAt ?? detail.reportDate)}</div>
      </div>`
    : `<div class="seal seal-draft">
        <div class="seal-title">${
          isEs
            ? "DOCUMENTO EN ESTADO: " + escapeHtml(detail.status)
            : "DOCUMENT STATUS: " + escapeHtml(detail.status)
        }</div>
      </div>`

  return `<!DOCTYPE html>
<html lang="${isEs ? "es" : "en"}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(detail.reportCode)} — ${escapeHtml(detail.patient.fullName)}</title>
  <style>
    :root {
      color-scheme: light;
    }
    * {
      box-sizing: border-box;
    }
    body {
      margin: 0;
      padding: 32px;
      background: #ffffff;
      color: #0f172a;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      font-size: 13px;
      line-height: 1.55;
    }
    .sheet {
      max-width: 820px;
      margin: 0 auto;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      border-bottom: 2px solid #0d9488;
      padding-bottom: 16px;
      margin-bottom: 20px;
    }
    .brand {
      font-size: 18px;
      font-weight: 700;
      letter-spacing: 0.03em;
      color: #0f766e;
      text-transform: uppercase;
    }
    .subtitle {
      font-size: 12px;
      color: #475569;
      margin-top: 2px;
    }
    .code-box {
      text-align: right;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 11.5px;
      color: #334155;
    }
    .code-pill {
      display: inline-block;
      padding: 3px 8px;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      font-weight: 700;
      color: #0f172a;
      background: #f8fafc;
      margin-bottom: 4px;
    }
    .meta-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 14px 16px;
      margin-bottom: 20px;
    }
    .meta-card h3 {
      margin: 0 0 6px 0;
      font-size: 10.5px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #64748b;
    }
    .meta-line {
      margin: 2px 0;
      font-size: 12.5px;
    }
    .meta-line strong {
      color: #0f172a;
    }
    .section {
      margin-bottom: 18px;
      page-break-inside: avoid;
    }
    .section h2 {
      margin: 0 0 8px 0;
      font-size: 13px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #0f766e;
      border-bottom: 1px solid #e2e8f0;
      padding-bottom: 4px;
    }
    .prose {
      margin: 6px 0;
      color: #1e293b;
      white-space: normal;
    }
    .badges {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-bottom: 8px;
    }
    .badge {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 11px;
      padding: 2px 7px;
      border-radius: 4px;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      color: #0f172a;
    }
    .list {
      margin: 6px 0;
      padding-left: 18px;
    }
    .list li {
      margin-bottom: 4px;
    }
    .kv-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px 14px;
      margin: 6px 0;
    }
    .kv-item {
      background: #fcfcfd;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 8px 10px;
    }
    .kv-item dt {
      font-size: 10.5px;
      font-weight: 600;
      text-transform: uppercase;
      color: #64748b;
      margin-bottom: 2px;
    }
    .kv-item dd {
      margin: 0;
      font-size: 12.5px;
      color: #0f172a;
    }
    .footer {
      margin-top: 28px;
      padding-top: 16px;
      border-top: 1px solid #cbd5e1;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 20px;
      page-break-inside: avoid;
    }
    .signer {
      font-size: 12.5px;
    }
    .signer-line {
      width: 220px;
      border-top: 1px solid #334155;
      padding-top: 6px;
      margin-top: 28px;
      font-weight: 600;
    }
    .seal {
      max-width: 380px;
      padding: 8px 10px;
      border-radius: 6px;
      border: 1px solid #99f6e4;
      background: #f0fdfa;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 10px;
      color: #115e59;
      word-break: break-all;
    }
    .seal-draft {
      border-color: #fde68a;
      background: #fffbeb;
      color: #92400e;
    }
    .seal-title {
      font-weight: 700;
      margin-bottom: 3px;
    }
    @media print {
      body {
        padding: 12mm;
      }
      @page {
        margin: 12mm;
      }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <header class="header">
      <div>
        <div class="brand">Vitalis Clinical Governance</div>
        <div class="subtitle">${escapeHtml(domainLabel)} · ${escapeHtml(
          detail.specialty
        )}</div>
      </div>
      <div class="code-box">
        <div class="code-pill">${escapeHtml(detail.reportCode)}</div>
        <div>${isEs ? "Evaluación" : "Evaluation"}: ${escapeHtml(
          detail.evaluationDate || "—"
        )}</div>
        <div>${isEs ? "Sesión" : "Session"} #${detail.sessionNumber} · ${escapeHtml(
          detail.status
        )}</div>
      </div>
    </header>

    <div class="meta-grid">
      <div class="meta-card">
        <h3>${isEs ? "Datos del Paciente" : "Patient Information"}</h3>
        <div class="meta-line"><strong>${escapeHtml(
          detail.patient.fullName
        )}</strong></div>
        ${
          detail.patient.documentLabel
            ? `<div class="meta-line">${escapeHtml(detail.patient.documentLabel)}</div>`
            : ""
        }
        ${
          detail.patient.ageLabel
            ? `<div class="meta-line">${isEs ? "Edad" : "Age"}: ${escapeHtml(
                detail.patient.ageLabel
              )}</div>`
            : ""
        }
      </div>
      <div class="meta-card">
        <h3>${isEs ? "Profesional Tratante" : "Attending Specialist"}</h3>
        <div class="meta-line"><strong>${escapeHtml(
          detail.practitioner.fullName
        )}</strong></div>
        ${
          detail.practitioner.title
            ? `<div class="meta-line">${escapeHtml(detail.practitioner.title)}</div>`
            : ""
        }
        ${
          detail.practitioner.licenseCode
            ? `<div class="meta-line">${
                isEs ? "Matrícula / Registro" : "License"
              }: ${escapeHtml(detail.practitioner.licenseCode)}${
                detail.regulatoryBody
                  ? ` (${escapeHtml(detail.regulatoryBody)})`
                  : ""
              }</div>`
            : ""
        }
      </div>
    </div>

    ${sectionsHtml}

    <footer class="footer">
      <div class="signer">
        <div class="signer-line">${escapeHtml(detail.practitioner.fullName)}</div>
        ${
          detail.practitioner.licenseCode
            ? `<div>${escapeHtml(detail.practitioner.licenseCode)}</div>`
            : ""
        }
        ${
          detail.practitioner.practiceLocation
            ? `<div>${escapeHtml(detail.practitioner.practiceLocation)}</div>`
            : ""
        }
      </div>
      ${signatureBlock}
    </footer>
  </div>
</body>
</html>`
}

/**
 * Generates a plain-text clinical report summary for lightweight `.txt` archival.
 */
export function buildPlainTextReportSummary(
  detail: UnifiedReportDetail,
  locale = "es"
): string {
  const isEs = locale.startsWith("es")
  const lines: string[] = [
    "================================================================",
    `VITALIS CLINICAL GOVERNANCE — ${getDomainLabel(detail.domain, isEs).toUpperCase()}`,
    "================================================================",
    `${isEs ? "Código" : "Report Code"}: ${detail.reportCode}`,
    `${isEs ? "Especialidad" : "Specialty"}: ${detail.specialty} (${detail.reportType})`,
    `${isEs ? "Fecha de Evaluación" : "Evaluation Date"}: ${detail.evaluationDate} | ${
      isEs ? "Sesión" : "Session"
    } #${detail.sessionNumber}`,
    `${isEs ? "Estado" : "Status"}: ${detail.status}`,
    "----------------------------------------------------------------",
    `${isEs ? "Paciente" : "Patient"}: ${detail.patient.fullName}${
      detail.patient.documentLabel ? ` (${detail.patient.documentLabel})` : ""
    }`,
    `${isEs ? "Especialista" : "Specialist"}: ${detail.practitioner.fullName}${
      detail.practitioner.licenseCode
        ? ` [${detail.practitioner.licenseCode}]`
        : ""
    }`,
    "----------------------------------------------------------------",
  ]

  for (const sec of detail.sections) {
    lines.push("")
    lines.push(`## ${isEs ? sec.titleEs : sec.titleEn}`)
    if (sec.badges && sec.badges.length > 0) {
      lines.push(`[${sec.badges.join(" | ")}]`)
    }
    if (sec.content) {
      lines.push(sec.content)
    }
    if (sec.keyValues && sec.keyValues.length > 0) {
      for (const kv of sec.keyValues) {
        lines.push(`- ${isEs ? kv.labelEs : kv.labelEn}: ${kv.value}`)
      }
    }
    if (sec.items && sec.items.length > 0) {
      for (const item of sec.items) {
        lines.push(`* ${item}`)
      }
    }
  }

  lines.push("")
  lines.push("----------------------------------------------------------------")
  if (detail.signature.signatureHash) {
    lines.push(`SHA-256: ${detail.signature.signatureHash}`)
    lines.push(
      `${isEs ? "Firmado" : "Signed"}: ${
        detail.signature.signedAt ?? detail.reportDate
      }`
    )
  }

  return lines.join("\n")
}
