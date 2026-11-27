/**
 * @file page.tsx
 * @description Public landing page for Vitalis Platform with full-viewport desktop
 * sections, subtle clinical grid atmosphere, and cohesive module accent hierarchy.
 */

import { SiteHeader } from "@/components/layout/site-header"
import { SiteFooter } from "@/components/layout/site-footer"
import { HeroSection } from "@/components/landing/hero-section"
import { FeaturesSection } from "@/components/landing/features-section"
import { HealthServicesHighlightSection } from "@/components/landing/health-services-highlight-section"
import { FinancialSection } from "@/components/landing/financial-section"
import { ServicesSection } from "@/components/landing/services-section"

export default function LandingPage() {
  return (
    <div className="flex min-h-svh flex-col bg-background text-foreground">
      <SiteHeader />

      <main className="flex-1">
        {/* Section 1: Hero */}
        <section className="relative flex min-h-[calc(100svh-4rem)] items-center overflow-hidden border-b border-border/50 bg-linear-to-b from-teal-500/6 via-background to-background">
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
          <div className="relative z-10 mx-auto w-full max-w-360 px-4 py-12 sm:px-6 lg:px-10 lg:py-8">
            <HeroSection />
          </div>
        </section>

        {/* Section 2: Core Capabilities */}
        <section className="flex min-h-[calc(100svh-4rem)] items-center border-b border-border/50 bg-background">
          <div className="mx-auto w-full max-w-360 px-4 py-12 sm:px-6 lg:px-10 lg:py-8">
            <FeaturesSection />
          </div>
        </section>

        {/* Section 3: Clinical & Consulting Fronts */}
        <section className="flex min-h-[calc(100svh-4rem)] items-center border-b border-border/50 bg-muted/30">
          <div className="mx-auto w-full max-w-360 px-4 py-12 sm:px-6 lg:px-10 lg:py-8">
            <HealthServicesHighlightSection />
          </div>
        </section>

        {/* Section 4: Financial & Ledger Governance */}
        <section className="flex min-h-[calc(100svh-4rem)] items-center border-b border-border/50 bg-background">
          <div className="mx-auto w-full max-w-360 px-4 py-12 sm:px-6 lg:px-10 lg:py-8">
            <FinancialSection />
          </div>
        </section>

        {/* Section 5: Governance & Scaling Workflow */}
        <section className="flex min-h-[calc(100svh-4rem)] items-center bg-muted/30">
          <div className="mx-auto w-full max-w-360 px-4 py-12 sm:px-6 lg:px-10 lg:py-8">
            <ServicesSection />
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
