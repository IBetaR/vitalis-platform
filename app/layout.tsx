import type { Metadata, Viewport } from "next"
import { Geist_Mono, Instrument_Sans, Oxanium } from "next/font/google"

import "./globals.css"
import { ThemeProvider } from "@/components/theme-provider"
import { RouteHistoryTracker } from "@/components/ui/route-history-tracker"
import { cn } from "@/lib/utils"
import { NextIntlClientProvider } from "next-intl"
import { getLocale, getMessages } from "next-intl/server"

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "") ||
  "http://localhost:3000"

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  applicationName: "Vitalis Platform",
  title: {
    default: "Vitalis Platform — Clinical Governance & Comprehensive Health",
    template: "%s | Vitalis Platform",
  },
  description:
    "Multi-specialty clinical management, interactive dental & psychology suites, SHA-256 digital informed consents, dynamic clinic inventory, and multi-currency financial governance.",
  keywords: [
    "Vitalis Platform",
    "clinical governance",
    "electronic health record",
    "odontogram",
    "orthodontics",
    "psychology workspace",
    "informed consent SHA-256",
    "patient portal",
    "multi-currency healthcare billing",
  ],
  manifest: "/manifest.webmanifest",
  openGraph: {
    type: "website",
    siteName: "Vitalis Platform",
    title: "Vitalis Platform — Clinical Governance & Comprehensive Health",
    description:
      "Multi-specialty clinical management, traceable reporting, clinic inventory, SHA-256 e-consents, and multi-currency financial governance.",
    locale: "en_US",
    alternateLocale: ["es_AR"],
  },
  twitter: {
    card: "summary_large_image",
    title: "Vitalis Platform — Clinical Governance & Comprehensive Health",
    description:
      "Multi-specialty clinical management, clinic inventory, SHA-256 e-consents, and governed multi-currency billing.",
  },
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FAFCFC" },
    { media: "(prefers-color-scheme: dark)", color: "#0D1117" },
  ],
}

/**
 * Geometric clinical-tech display face for headings, section titles, and KPI callouts.
 */
const oxaniumHeading = Oxanium({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-heading",
  display: "swap",
  fallback: [
    "system-ui",
    "-apple-system",
    "BlinkMacSystemFont",
    "Segoe UI",
    "sans-serif",
  ],
})

/**
 * High-legibility humanist sans-serif for clinical notes, patient consent disclosures,
 * odontogram forms, and long-shift EHR readability.
 */
const instrumentSans = Instrument_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
  fallback: [
    "system-ui",
    "-apple-system",
    "BlinkMacSystemFont",
    "Segoe UI",
    "Roboto",
    "sans-serif",
  ],
})

/**
 * Precision monospace for SHA-256 verification hashes, FDI tooth numbers,
 * voucher codes, credentials, and tabular multi-currency ledger figures.
 */
const fontMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
  fallback: [
    "ui-monospace",
    "SFMono-Regular",
    "Menlo",
    "Monaco",
    "Consolas",
    "monospace",
  ],
})

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const locale = await getLocale()
  const messages = await getMessages()

  return (
    <html
      lang={locale}
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={cn(
        "antialiased font-sans",
        instrumentSans.variable,
        oxaniumHeading.variable,
        fontMono.variable
      )}
    >
      <body className="min-h-svh bg-background text-foreground selection:bg-primary/20">
        <NextIntlClientProvider locale={locale} messages={messages}>
          <ThemeProvider>
            <RouteHistoryTracker />
            {children}
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  )
}
