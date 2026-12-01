/**
 * @file page.tsx
 * @description Public multi-professional SaaS landing page for Vitalis Platform
 * showcasing clinical suites, Zero-PHI notifications, privacy & encryption
 * architecture, multi-currency financial governance, SaaS plans, and retention.
 */

import { SiteHeader } from "@/components/layout/site-header"
import { SiteFooter } from "@/components/layout/site-footer"
import { HeroSection } from "@/components/landing/hero-section"
import { FeaturesSection } from "@/components/landing/features-section"
import { HealthServicesHighlightSection } from "@/components/landing/health-services-highlight-section"
import { SecurityGovernanceSection } from "@/components/landing/security-governance-section"
import { FinancialSection } from "@/components/landing/financial-section"
import { SaasPlansSection } from "@/components/landing/saas-plans-section"
import { ServicesSection } from "@/components/landing/services-section"

export default function LandingPage() {
  return (
    <div className="flex min-h-svh flex-col bg-background text-foreground">
      <SiteHeader />

      <main className="flex-1">
        {/* Section 1: SaaS Multi-Professional Hero */}
        <section className="relative flex items-center overflow-hidden border-b border-border/50 bg-linear-to-b from-primary/8 via-background to-background py-10 sm:py-12 lg:min-h-[calc(100svh-4rem)] lg:py-8">
          {/* Subtle Vitalis 40px architectural hairline grid */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-[0.035]"
            style={{
              backgroundImage:
                "linear-gradient(currentColor 1px, transparent 1px), linear-gradient(90deg, currentColor 1px, transparent 1px)",
              backgroundSize: "40px 40px",
            }}
          />
          <div className="relative z-10 mx-auto w-full max-w-360 px-4 sm:px-6 lg:px-10">
            <HeroSection />
          </div>
        </section>

        {/* Section 2: Core SaaS Capabilities */}
        <section className="border-b border-border/50 bg-background py-10 sm:py-12 lg:flex lg:min-h-[calc(100svh-4rem)] lg:items-center lg:py-8">
          <div className="mx-auto w-full max-w-360 px-4 sm:px-6 lg:px-10">
            <FeaturesSection />
          </div>
        </section>

        {/* Section 3: Multi-Professional Specialty Fronts */}
        <section className="border-b border-border/50 bg-muted/30 py-10 sm:py-12 lg:flex lg:min-h-[calc(100svh-4rem)] lg:items-center lg:py-8">
          <div className="mx-auto w-full max-w-360 px-4 sm:px-6 lg:px-10">
            <HealthServicesHighlightSection />
          </div>
        </section>

        {/* Section 4: Privacy, Encryption & Zero-PHI Governance */}
        <section className="border-b border-border/50 bg-background py-10 sm:py-12 lg:flex lg:min-h-[calc(100svh-4rem)] lg:items-center lg:py-8">
          <div className="mx-auto w-full max-w-360 px-4 sm:px-6 lg:px-10">
            <SecurityGovernanceSection />
          </div>
        </section>

        {/* Section 5: Multi-Currency Billing, Inventory & Loyalty Vouchers */}
        <section className="border-b border-border/50 bg-muted/30 py-10 sm:py-12 lg:flex lg:min-h-[calc(100svh-4rem)] lg:items-center lg:py-8">
          <div className="mx-auto w-full max-w-360 px-4 sm:px-6 lg:px-10">
            <FinancialSection />
          </div>
        </section>

        {/* Section 6: Multi-Professional SaaS Plans */}
        <section className="border-b border-border/50 bg-background py-10 sm:py-12 lg:flex lg:min-h-[calc(100svh-4rem)] lg:items-center lg:py-8">
          <div className="mx-auto w-full max-w-360 px-4 sm:px-6 lg:px-10">
            <SaasPlansSection />
          </div>
        </section>

        {/* Section 7: End-to-End Lifecycle & Retention Loop */}
        <section className="bg-muted/30 py-10 sm:py-12 lg:flex lg:min-h-[calc(100svh-4rem)] lg:items-center lg:py-8">
          <div className="mx-auto w-full max-w-360 px-4 sm:px-6 lg:px-10">
            <ServicesSection />
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
