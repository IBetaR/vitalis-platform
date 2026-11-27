import { ImageResponse } from "next/og"

export const alt =
  "Vitalis Platform — Clinical Governance & Comprehensive Health"
export const size = {
  width: 1200,
  height: 630,
}
export const contentType = "image/png"

const MODULE_PILLS = [
  { label: "Odontology & Orthodontics", color: "#34D399", bg: "rgba(5,150,105,0.16)" },
  { label: "Psychology & AES-256 Notes", color: "#C4B5FD", bg: "rgba(124,58,237,0.18)" },
  { label: "SHA-256 E-Consents", color: "#A78BFA", bg: "rgba(124,58,237,0.18)" },
  { label: "Clinic Inventory & 3D Scanners", color: "#5EEAD4", bg: "rgba(13,148,136,0.18)" },
  { label: "6-Currency Financial Ledger", color: "#A5B4FC", bg: "rgba(79,70,229,0.20)" },
  { label: "Patient Self-Service Portal", color: "#7DD3FC", bg: "rgba(2,132,199,0.18)" },
]

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 64px",
          backgroundColor: "#09090B",
          backgroundImage:
            "linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px)",
          backgroundSize: "40px 40px",
          color: "#FAFAFA",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        {/* Top brand lockup */}
        <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
          <div
            style={{
              width: "56px",
              height: "56px",
              borderRadius: "14px",
              background: "linear-gradient(135deg, #14B8A6 0%, #0F766E 100%)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <svg
              width="34"
              height="34"
              viewBox="0 0 64 64"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M8 34H19L25 16L35 50L43 28L48 34H56"
                stroke="#FFFFFF"
                strokeWidth="5.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: "28px", fontWeight: 700, letterSpacing: "-0.02em" }}>
              Vitalis Platform
            </span>
            <span
              style={{
                fontSize: "13px",
                color: "#A1A1AA",
                letterSpacing: "0.14em",
                textTransform: "uppercase",
              }}
            >
              CLINICAL GOVERNANCE &amp; COMPREHENSIVE HEALTH
            </span>
          </div>
        </div>

        {/* Center headline + module pills */}
        <div style={{ display: "flex", flexDirection: "column", gap: "24px", maxWidth: "1020px" }}>
          <div
            style={{
              fontSize: "48px",
              fontWeight: 700,
              lineHeight: 1.12,
              letterSpacing: "-0.03em",
              color: "#FFFFFF",
            }}
          >
            Multi-specialty clinical management, dynamic clinic inventory &amp; governed billing
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
            {MODULE_PILLS.map((pill) => (
              <div
                key={pill.label}
                style={{
                  display: "flex",
                  alignItems: "center",
                  padding: "8px 14px",
                  borderRadius: "999px",
                  backgroundColor: pill.bg,
                  border: `1px solid ${pill.color}44`,
                  color: pill.color,
                  fontSize: "16px",
                  fontWeight: 600,
                }}
              >
                {pill.label}
              </div>
            ))}
          </div>
        </div>

        {/* Bottom trust bar */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid rgba(255,255,255,0.12)",
            paddingTop: "20px",
            fontSize: "14px",
            color: "#A1A1AA",
            letterSpacing: "0.12em",
            textTransform: "uppercase",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div
              style={{
                width: "10px",
                height: "10px",
                borderRadius: "999px",
                backgroundColor: "#14B8A6",
              }}
            />
            <span>PostgreSQL RLS · AES-256 · RBAC · Audit Trail</span>
          </div>
          <span>USD · USDT · USDC · ARS · VES · COP</span>
        </div>
      </div>
    ),
    { ...size }
  )
}
