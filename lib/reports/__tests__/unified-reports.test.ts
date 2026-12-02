import { describe, expect, it } from "vitest"
import {
  canViewNavItem,
  NAV_SECTIONS,
  resolveReportsNavMeta,
} from "@/lib/constants/navigation"
import {
  buildPlainTextReportSummary,
  buildPrintableReportHtmlDocument,
  buildZeroPhiReportSharePayload,
  resolveAccessibleReportDomains,
  type UnifiedReportDetail,
} from "@/lib/reports/unified-reports-shared"
import { sanitizeNotificationParams } from "@/lib/notifications/catalog"

describe("Unified Multi-Specialty Reports & Sidebar Navigation", () => {
  const reportsNavItem = NAV_SECTIONS.flatMap((s) => s.items).find(
    (item) => item.titleKey === "clinicalReports"
  )!

  it("allows PATIENT, specialists, directors, department heads, and auditors to see /dashboard/reports in sidebar", () => {
    expect(reportsNavItem).toBeDefined()

    for (const role of [
      "PATIENT",
      "CLIENT_VIEWER",
      "PHYSICIAN",
      "ODONTOLOGIST",
      "DENTIST",
      "ORTHODONTIST",
      "PSYCHOLOGIST",
      "PSYCHIATRIST",
      "CLINICAL_DIRECTOR",
      "SYSTEM_ADMIN",
      "AUDITOR",
    ]) {
      expect(
        canViewNavItem(reportsNavItem, {
          id: "u1",
          role,
          is_active: true,
          is_department_head: false,
        }),
        `Expected ${role} to view reports nav item`
      ).toBe(true)
    }
  })

  it("resolves specialty-matched icons and label keys in sidebar", () => {
    expect(resolveReportsNavMeta("PATIENT", null, false)).toEqual({
      iconName: "records",
      labelKey: "patientReports",
    })
    expect(resolveReportsNavMeta("ODONTOLOGIST", "ODONTOLOGY", false)).toEqual({
      iconName: "odontology",
      labelKey: "dentalReports",
    })
    expect(
      resolveReportsNavMeta("ORTHODONTIST", "ORTHODONTICS", false)
    ).toEqual({
      iconName: "orthodontics",
      labelKey: "dentalReports",
    })
    expect(resolveReportsNavMeta("PSYCHOLOGIST", "PSYCHOLOGY", false)).toEqual({
      iconName: "psychology",
      labelKey: "psychologyReports",
    })
    expect(resolveReportsNavMeta("PHYSICIAN", "CARDIOLOGY", false)).toEqual({
      iconName: "records",
      labelKey: "clinicalReports",
    })
    expect(resolveReportsNavMeta("PHYSICIAN", "CARDIOLOGY", true)).toEqual({
      iconName: "records",
      labelKey: "allSpecialtyReports",
    })
    expect(resolveReportsNavMeta("CLINICAL_DIRECTOR", null, false)).toEqual({
      iconName: "records",
      labelKey: "allSpecialtyReports",
    })
  })

  it("scopes accessible report domains accurately per viewer role and specialty", () => {
    const patientScope = resolveAccessibleReportDomains({ role: "PATIENT" })
    expect(patientScope).toEqual({
      viewerKind: "PATIENT",
      domains: ["MEDICAL", "DENTAL", "PSYCHOLOGY"],
      defaultDomainTab: "ALL",
    })

    const odontologistScope = resolveAccessibleReportDomains({
      role: "ODONTOLOGIST",
      specialty: "ODONTOLOGY",
    })
    expect(odontologistScope).toEqual({
      viewerKind: "SPECIALIST",
      domains: ["DENTAL"],
      defaultDomainTab: "DENTAL",
    })

    const psychScope = resolveAccessibleReportDomains({
      role: "PSYCHOLOGIST",
      specialty: "PSYCHOLOGY",
    })
    expect(psychScope).toEqual({
      viewerKind: "SPECIALIST",
      domains: ["PSYCHOLOGY"],
      defaultDomainTab: "PSYCHOLOGY",
    })

    const physicianScope = resolveAccessibleReportDomains({
      role: "PHYSICIAN",
      specialty: "INTERNAL_MEDICINE",
    })
    expect(physicianScope).toEqual({
      viewerKind: "SPECIALIST",
      domains: ["MEDICAL"],
      defaultDomainTab: "MEDICAL",
    })

    const directorScope = resolveAccessibleReportDomains({
      role: "CLINICAL_DIRECTOR",
    })
    expect(directorScope).toEqual({
      viewerKind: "EXECUTIVE",
      domains: ["MEDICAL", "DENTAL", "PSYCHOLOGY"],
      defaultDomainTab: "ALL",
    })
  })

  it("generates Zero-PHI external share URLs for Email, WhatsApp, and Telegram without leaking clinical content", () => {
    const share = buildZeroPhiReportSharePayload({
      reportCode: "DEN-2026-02-ABCD",
      domain: "DENTAL",
      reportId: "rep-123",
      evaluationDate: "2026-12-01",
      practitionerName: "Dra. Valeria Gómez",
      recipientEmail: "paciente@vitalis.test",
      recipientPhone: "+54 9 11 4444-5555",
      originUrl: "https://app.vitalis.health",
      locale: "es",
    })

    expect(share.portalUrl).toBe(
      "https://app.vitalis.health/dashboard/reports?domain=DENTAL&reportId=rep-123"
    )
    expect(share.mailtoHref).toContain("mailto:paciente%40vitalis.test")
    expect(share.whatsappHref).toContain("https://wa.me/5491144445555?text=")
    expect(share.telegramHref).toContain("https://t.me/share/url?url=")
    expect(share.messageBody).toContain("DEN-2026-02-ABCD")
    expect(share.messageBody).not.toContain("DNI")
  })

  it("renders standalone printable HTML and plain-text summaries with XSS escaping and SHA-256 seal", () => {
    const mockDetail: UnifiedReportDetail = {
      id: "rep-999",
      domain: "DENTAL",
      href: "/dashboard/patients/p-1",
      reportCode: "ORT-2026-01-EF01",
      recordCode: "DENT-01",
      specialty: "ORTHODONTICS",
      reportType: "ORTHODONTIC_PROGRESS",
      sessionNumber: 3,
      evaluationDate: "2026-12-01",
      reportDate: "2026-12-01",
      status: "FINALIZED",
      countryCode: "AR",
      regulatoryBody: "MN",
      patient: {
        id: "p-1",
        fullName: "Juan <script>alert(1)</script> Pérez",
        documentLabel: "DNI: 30111222",
        ageLabel: "34",
        email: "juan@example.com",
        phone: "+541100001111",
      },
      practitioner: {
        id: "doc-1",
        fullName: "Dra. Ana Morales",
        title: "Ortodoncista",
        licenseCode: "MN 55221",
        practiceLocation: "Consultorio Central",
      },
      billing: {
        isPaid: true,
        price: 85,
        currency: "USD",
      },
      signature: {
        isSigned: true,
        signedAt: "2026-12-01T18:30:00Z",
        signatureHash: "a1b2c3d4e5f600009999",
      },
      sections: [
        {
          id: "diagnosis",
          titleEs: "Diagnóstico Ortodóncico",
          titleEn: "Orthodontic Diagnosis",
          badges: ["FDI 11", "CIE-10: K07.2"],
          content: "Clase II subdivisión controlada.",
          items: ["Control mensual de arco NiTi"],
        },
      ],
    }

    const html = buildPrintableReportHtmlDocument(mockDetail, "es")
    expect(html).toContain("<!DOCTYPE html>")
    expect(html).toContain("ORT-2026-01-EF01")
    expect(html).toContain("a1b2c3d4e5f600009999")
    expect(html).not.toContain("<script>alert(1)</script>")
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;")

    const txt = buildPlainTextReportSummary(mockDetail, "en")
    expect(txt).toContain("Report Code: ORT-2026-01-EF01")
    expect(txt).toContain("SHA-256: a1b2c3d4e5f600009999")
  })

  it("enforces Zero-PHI allowlist on CLINICAL_REPORT_SHARED notification events", () => {
    const safe = sanitizeNotificationParams("CLINICAL_REPORT_SHARED", {
      reportCode: "FPV-2026-01-AA11",
      practitionerName: "Lic. Martín Castro",
      domainLabel: "Psicología",
    })
    expect(safe).toEqual({
      reportCode: "FPV-2026-01-AA11",
      practitionerName: "Lic. Martín Castro",
      domainLabel: "Psicología",
    })

    expect(() =>
      sanitizeNotificationParams("CLINICAL_REPORT_SHARED", {
        reportCode: "FPV-2026-01-AA11",
        diagnosis: "Should be blocked",
      })
    ).toThrow(/Zero-PHI Guard/)
  })
})
