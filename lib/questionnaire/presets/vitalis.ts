/**
 * @file vitalis.ts
 * @description Bilingual (EN/ES) Vitalis Platform questionnaire presets covering
 * Satisfaction (CSAT), Interactive FAQ Triage, Complaints & Suggestions, and
 * Service / Doubt Inquiries with strict Zero-PHI separation.
 */

import type { QuestionnaireDefinition } from "@/lib/questionnaire/types"

const VITALIS_PRESETS_ES: QuestionnaireDefinition[] = [
  {
    id: "preset-vitalis-csat-es",
    projectKey: "vitalis",
    slug: "post-appointment-csat",
    purpose: "SATISFACTION",
    locale: "es",
    title: "Encuesta de Satisfacción Post-Consulta",
    subtitle:
      "Tu calificación nos ayuda a mejorar la calidad de atención clínica y la experiencia en el portal.",
    submitLabel: "Enviar calificación",
    privacyNotice:
      "Por tu privacidad, evitá incluir diagnósticos o datos médicos detallados en comentarios abiertos. Toda nota sensible se cifra con AES-256-GCM.",
    items: [
      {
        id: "csat-overall",
        name: "overall_experience",
        kind: "single",
        required: true,
        title: "¿Cómo calificarías tu experiencia general en la atención?",
        description: "Seleccioná la opción que mejor refleje tu consulta.",
        choices: [
          {
            id: "csat-5",
            value: "excellent",
            label: "Excelente",
            description: "Atención puntual, clara y de gran calidad",
            shortcut: "5",
            scoreWeight: 100,
          },
          {
            id: "csat-4",
            value: "good",
            label: "Muy buena",
            description: "Cumplió mis expectativas con pequeños detalles",
            shortcut: "4",
            scoreWeight: 80,
          },
          {
            id: "csat-3",
            value: "neutral",
            label: "Regular",
            description: "Hay aspectos claros que pueden mejorar",
            shortcut: "3",
            scoreWeight: 55,
          },
          {
            id: "csat-2",
            value: "poor",
            label: "Insatisfactoria",
            description: "Tuve inconvenientes relevantes en la atención",
            shortcut: "2",
            scoreWeight: 25,
            escalate: true,
          },
        ],
      },
      {
        id: "csat-clarity",
        name: "portal_and_billing_clarity",
        kind: "single",
        required: true,
        title:
          "¿Te resultó clara la información sobre turnos, presupuestos o consentimientos digitales?",
        choices: [
          {
            id: "clar-yes",
            value: "very_clear",
            label: "Sí, totalmente clara",
            shortcut: "A",
            scoreWeight: 100,
          },
          {
            id: "clar-partial",
            value: "somewhat_clear",
            label: "Parcialmente clara",
            shortcut: "B",
            scoreWeight: 65,
          },
          {
            id: "clar-no",
            value: "confusing",
            label: "No, necesité ayuda adicional",
            shortcut: "C",
            scoreWeight: 30,
          },
        ],
      },
      {
        id: "csat-low-detail",
        name: "improvement_note",
        kind: "freeform",
        required: false,
        title: "¿Qué podríamos mejorar para tu próxima visita?",
        description:
          "Tus comentarios llegan cifrados al equipo de Dirección Clínica.",
        input: {
          label: "Comentario o sugerencia (opcional)",
          placeholder: "Ej.: tiempo de espera, claridad del presupuesto...",
          maxLength: 800,
          isSensitive: true,
        },
      },
    ],
  },
  {
    id: "preset-vitalis-faq-es",
    projectKey: "vitalis",
    slug: "patient-portal-faq",
    purpose: "FAQ_TRIAGE",
    locale: "es",
    title: "Centro de Ayuda y Preguntas Frecuentes",
    subtitle:
      "Elegí tu consulta para obtener orientación inmediata sobre consentimientos, pagos y turnos.",
    submitLabel: "Ver orientación recomendada",
    items: [
      {
        id: "faq-topic",
        name: "faq_topic",
        kind: "multiple",
        required: true,
        title: "¿Sobre qué tema necesitás ayuda hoy?",
        description: "Podés seleccionar una o varias opciones.",
        choices: [
          {
            id: "faq-consent",
            value: "sha256_consent",
            label: "Cómo firmar mi consentimiento informado digital (SHA-256)",
            description: "Validez legal, sello criptográfico y revocación",
            shortcut: "A",
            faqAnswer:
              "Ingresá a la pestaña Consentimientos en tu Portal del Paciente, abrí el documento pendiente con 'Revisar y Firmar', verificá tu nombre y documento, y confirmá. El sistema genera un sello SHA-256 verificable y podés revocarlo cuando lo necesites.",
          },
          {
            id: "faq-payments",
            value: "currencies_payments",
            label: "Monedas aceptadas, pagos y comprobantes",
            description: "USD, USDT, USDC, ARS, VES, COP y convenios",
            shortcut: "B",
            faqAnswer:
              "Vitalis admite pagos en USD, USDT, USDC, ARS, VES y COP (efectivo, transferencia bancaria, Binance Pay o convenio corporativo). Cuando tu pago se registra o se emite una factura, recibís una alerta en tiempo real y el comprobante queda disponible en Facturas.",
          },
          {
            id: "faq-cancel",
            value: "cancel_reschedule",
            label: "Cancelación y reprogramación de turnos",
            description: "Impacto en saldos pendientes y avisos al profesional",
            shortcut: "C",
            faqAnswer:
              "Al cancelar un turno desde el portal, tu profesional recibe una notificación inmediata y el importe del turno se restablece automáticamente a 0,00 para no computar en saldos ni pagos pendientes.",
          },
        ],
      },
    ],
  },
  {
    id: "preset-vitalis-complaint-es",
    projectKey: "vitalis",
    slug: "patient-complaints-and-suggestions",
    purpose: "COMPLAINT",
    locale: "es",
    title: "Reclamos, Sugerencias y Seguimiento",
    subtitle:
      "Reportá cualquier inconveniente con la atención, demoras o facturación. Los reclamos se escalan automáticamente.",
    submitLabel: "Enviar para seguimiento",
    privacyNotice:
      "Las alertas internas son 100% Zero-PHI. Tu descripción detallada se almacena cifrada con AES-256-GCM solo para personal autorizado.",
    items: [
      {
        id: "comp-area",
        name: "issue_area",
        kind: "single",
        required: true,
        title: "¿A qué área corresponde tu reclamo o sugerencia?",
        choices: [
          {
            id: "area-wait",
            value: "wait_time",
            label: "Demoras o coordinación de turnos",
            shortcut: "A",
            escalate: true,
          },
          {
            id: "area-billing",
            value: "billing_copay",
            label: "Facturación, presupuestos o coseguros",
            shortcut: "B",
            escalate: true,
          },
          {
            id: "area-care",
            value: "clinical_care",
            label: "Calidad de atención o comunicación",
            shortcut: "C",
            escalate: true,
          },
          {
            id: "area-portal",
            value: "portal_usability",
            label: "Uso del portal o firma de consentimientos",
            shortcut: "D",
          },
        ],
      },
      {
        id: "comp-detail",
        name: "complaint_details",
        kind: "freeform",
        required: true,
        title: "Contanos brevemente qué ocurrió",
        description: "Esta nota se cifra antes de guardarse en la base de datos.",
        input: {
          label: "Detalle del inconveniente",
          placeholder: "Describí fecha aproximada y situación...",
          maxLength: 1500,
          isSensitive: true,
        },
      },
    ],
  },
  {
    id: "preset-vitalis-service-es",
    projectKey: "vitalis",
    slug: "clinical-service-request",
    purpose: "SERVICE_REQUEST",
    locale: "es",
    title: "Solicitud de Turno, Presupuesto o Convenio",
    subtitle:
      "Indicá qué gestión necesitás para que el equipo clínico o administrativo te contacte.",
    submitLabel: "Enviar solicitud",
    items: [
      {
        id: "req-type",
        name: "request_type",
        kind: "single",
        required: true,
        title: "¿Qué tipo de solicitud deseás iniciar?",
        choices: [
          {
            id: "req-apt",
            value: "new_appointment",
            label: "Solicitar nuevo turno o reprogramación",
            shortcut: "A",
          },
          {
            id: "req-quote",
            value: "treatment_quote",
            label: "Consultar presupuesto odontológico o terapéutico",
            shortcut: "B",
          },
          {
            id: "req-partner",
            value: "partner_coverage",
            label: "Verificar cobertura de obra social o convenio corporativo",
            shortcut: "C",
          },
        ],
      },
      {
        id: "req-window",
        name: "preferred_window",
        kind: "single",
        required: false,
        title: "¿Cuál es tu franja horaria preferida?",
        condition: {
          dependsOnQuestionName: "request_type",
          operator: "equals",
          value: "new_appointment",
        },
        choices: [
          { id: "win-am", value: "morning", label: "Mañana (08:00 - 12:00)", shortcut: "1" },
          { id: "win-pm", value: "afternoon", label: "Tarde (13:00 - 18:00)", shortcut: "2" },
          { id: "win-any", value: "flexible", label: "Horario flexible", shortcut: "3" },
        ],
      },
      {
        id: "req-note",
        name: "request_note",
        kind: "freeform",
        required: false,
        title: "Aclaraciones adicionales (opcional)",
        input: {
          label: "Observaciones administrativas",
          placeholder: "Ej.: especialidad deseada o nombre del convenio...",
          maxLength: 800,
          isSensitive: true,
        },
      },
    ],
  },
]

const VITALIS_PRESETS_EN: QuestionnaireDefinition[] = [
  {
    id: "preset-vitalis-csat-en",
    projectKey: "vitalis",
    slug: "post-appointment-csat",
    purpose: "SATISFACTION",
    locale: "en",
    title: "Post-Consultation Satisfaction Survey",
    subtitle:
      "Your rating helps us improve clinical care quality and your patient portal experience.",
    submitLabel: "Submit rating",
    privacyNotice:
      "For your privacy, please avoid entering clinical diagnoses in open comments. Sensitive notes are encrypted with AES-256-GCM.",
    items: [
      {
        id: "csat-overall",
        name: "overall_experience",
        kind: "single",
        required: true,
        title: "How would you rate your overall care experience?",
        description: "Choose the option that best reflects your visit.",
        choices: [
          {
            id: "csat-5",
            value: "excellent",
            label: "Excellent",
            description: "On-time, clear, and high-quality care",
            shortcut: "5",
            scoreWeight: 100,
          },
          {
            id: "csat-4",
            value: "good",
            label: "Very good",
            description: "Met my expectations with minor details",
            shortcut: "4",
            scoreWeight: 80,
          },
          {
            id: "csat-3",
            value: "neutral",
            label: "Fair",
            description: "There are clear areas to improve",
            shortcut: "3",
            scoreWeight: 55,
          },
          {
            id: "csat-2",
            value: "poor",
            label: "Unsatisfactory",
            description: "I experienced significant issues during care",
            shortcut: "2",
            scoreWeight: 25,
            escalate: true,
          },
        ],
      },
      {
        id: "csat-clarity",
        name: "portal_and_billing_clarity",
        kind: "single",
        required: true,
        title:
          "Was information regarding appointments, quotes, or digital consents clear?",
        choices: [
          {
            id: "clar-yes",
            value: "very_clear",
            label: "Yes, completely clear",
            shortcut: "A",
            scoreWeight: 100,
          },
          {
            id: "clar-partial",
            value: "somewhat_clear",
            label: "Partially clear",
            shortcut: "B",
            scoreWeight: 65,
          },
          {
            id: "clar-no",
            value: "confusing",
            label: "No, I needed extra help",
            shortcut: "C",
            scoreWeight: 30,
          },
        ],
      },
      {
        id: "csat-low-detail",
        name: "improvement_note",
        kind: "freeform",
        required: false,
        title: "What could we improve for your next visit?",
        description:
          "Your comments are delivered encrypted to the Clinical Director team.",
        input: {
          label: "Comment or suggestion (optional)",
          placeholder: "e.g. waiting time, treatment quote clarity...",
          maxLength: 800,
          isSensitive: true,
        },
      },
    ],
  },
  {
    id: "preset-vitalis-faq-en",
    projectKey: "vitalis",
    slug: "patient-portal-faq",
    purpose: "FAQ_TRIAGE",
    locale: "en",
    title: "Help Center & Guided FAQ",
    subtitle:
      "Select your question for instant guidance on digital consents, payments, and appointments.",
    submitLabel: "Show recommended guidance",
    items: [
      {
        id: "faq-topic",
        name: "faq_topic",
        kind: "multiple",
        required: true,
        title: "What topic do you need help with today?",
        description: "You may select one or more options.",
        choices: [
          {
            id: "faq-consent",
            value: "sha256_consent",
            label: "How to sign my digital informed consent (SHA-256)",
            description: "Legal validity, cryptographic seal, and revocation",
            shortcut: "A",
            faqAnswer:
              "Open the Consents tab in your Patient Portal, click 'Review & Sign' on the pending form, confirm your name and ID, and submit. Vitalis seals it with a verifiable SHA-256 hash, and you retain the right to revoke it at any time.",
          },
          {
            id: "faq-payments",
            value: "currencies_payments",
            label: "Accepted currencies, payments & invoices",
            description: "USD, USDT, USDC, ARS, VES, COP & partner agreements",
            shortcut: "B",
            faqAnswer:
              "Vitalis supports USD, USDT, USDC, ARS, VES, and COP across cash, bank transfer, Binance Pay, and corporate partner agreements. Once settled or invoiced, you receive a real-time alert and can view the receipt under Invoices.",
          },
          {
            id: "faq-cancel",
            value: "cancel_reschedule",
            label: "Appointment cancellation & rescheduling",
            description: "Impact on pending balances and specialist alerts",
            shortcut: "C",
            faqAnswer:
              "When you cancel an appointment from the portal, your specialist is notified immediately and the appointment fee resets automatically to 0.00 so it never counts toward pending balances.",
          },
        ],
      },
    ],
  },
  {
    id: "preset-vitalis-complaint-en",
    projectKey: "vitalis",
    slug: "patient-complaints-and-suggestions",
    purpose: "COMPLAINT",
    locale: "en",
    title: "Complaints, Suggestions & Follow-Up",
    subtitle:
      "Report any issue regarding clinical care, scheduling delays, or billing. Complaints escalate automatically.",
    submitLabel: "Submit for follow-up",
    privacyNotice:
      "Internal alerts are 100% Zero-PHI. Your detailed description is encrypted with AES-256-GCM for authorized staff only.",
    items: [
      {
        id: "comp-area",
        name: "issue_area",
        kind: "single",
        required: true,
        title: "Which area does your complaint or suggestion relate to?",
        choices: [
          {
            id: "area-wait",
            value: "wait_time",
            label: "Wait times or appointment scheduling",
            shortcut: "A",
            escalate: true,
          },
          {
            id: "area-billing",
            value: "billing_copay",
            label: "Billing, quotes, or copays",
            shortcut: "B",
            escalate: true,
          },
          {
            id: "area-care",
            value: "clinical_care",
            label: "Quality of care or communication",
            shortcut: "C",
            escalate: true,
          },
          {
            id: "area-portal",
            value: "portal_usability",
            label: "Portal usability or consent signing",
            shortcut: "D",
          },
        ],
      },
      {
        id: "comp-detail",
        name: "complaint_details",
        kind: "freeform",
        required: true,
        title: "Briefly describe what happened",
        description: "This note is encrypted before being stored in the database.",
        input: {
          label: "Issue details",
          placeholder: "Include approximate date and situation...",
          maxLength: 1500,
          isSensitive: true,
        },
      },
    ],
  },
  {
    id: "preset-vitalis-service-en",
    projectKey: "vitalis",
    slug: "clinical-service-request",
    purpose: "SERVICE_REQUEST",
    locale: "en",
    title: "Appointment, Quote, or Partner Request",
    subtitle:
      "Tell us what you need so our clinical or administrative team can follow up.",
    submitLabel: "Submit request",
    items: [
      {
        id: "req-type",
        name: "request_type",
        kind: "single",
        required: true,
        title: "What type of request would you like to submit?",
        choices: [
          {
            id: "req-apt",
            value: "new_appointment",
            label: "Request a new appointment or reschedule",
            shortcut: "A",
          },
          {
            id: "req-quote",
            value: "treatment_quote",
            label: "Inquire about a dental or therapy quote",
            shortcut: "B",
          },
          {
            id: "req-partner",
            value: "partner_coverage",
            label: "Verify insurance or corporate partner coverage",
            shortcut: "C",
          },
        ],
      },
      {
        id: "req-window",
        name: "preferred_window",
        kind: "single",
        required: false,
        title: "What is your preferred time window?",
        condition: {
          dependsOnQuestionName: "request_type",
          operator: "equals",
          value: "new_appointment",
        },
        choices: [
          { id: "win-am", value: "morning", label: "Morning (08:00 - 12:00)", shortcut: "1" },
          { id: "win-pm", value: "afternoon", label: "Afternoon (13:00 - 18:00)", shortcut: "2" },
          { id: "win-any", value: "flexible", label: "Flexible schedule", shortcut: "3" },
        ],
      },
      {
        id: "req-note",
        name: "request_note",
        kind: "freeform",
        required: false,
        title: "Additional notes (optional)",
        input: {
          label: "Administrative observations",
          placeholder: "e.g. preferred specialty or partner name...",
          maxLength: 800,
          isSensitive: true,
        },
      },
    ],
  },
]

export function getVitalisQuestionnairePresets(
  locale: "es" | "en"
): QuestionnaireDefinition[] {
  return locale === "en" ? VITALIS_PRESETS_EN : VITALIS_PRESETS_ES
}
