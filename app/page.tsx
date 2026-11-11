// app/page.tsx
import { SiteHeader } from "@/components/layout/site-header"
import { SiteFooter } from "@/components/layout/site-footer"
import { HeroSection } from "@/components/landing/hero-section"
import { FeaturesSection } from "@/components/landing/features-section"
import { HealthServicesHighlightSection } from "@/components/landing/health-services-highlight-section"
import { ServicesSection } from "@/components/landing/services-section"

export default function LandingPage() {
  return (
    <div className="flex min-h-svh flex-col bg-background">
      <SiteHeader />

      <main className="flex-1 md:h-[calc(100svh-var(--header-height))] md:snap-y md:snap-mandatory md:overflow-y-scroll">
        <section className="flex min-h-[calc(100svh-var(--header-height))] items-center md:snap-start md:snap-always">
          <div className="mx-auto w-full max-w-7xl px-4 py-12 md:px-6 lg:px-8">
            <HeroSection />
          </div>
        </section>

        <section className="flex min-h-[calc(100svh-var(--header-height))] items-center md:snap-start md:snap-always">
          <div className="mx-auto w-full max-w-7xl px-4 py-12 md:px-6 lg:px-8">
            <FeaturesSection />
          </div>
        </section>

        <section className="flex min-h-[calc(100svh-var(--header-height))] items-center md:snap-start md:snap-always">
          <div className="mx-auto w-full max-w-7xl px-4 py-12 md:px-6 lg:px-8">
            <HealthServicesHighlightSection />
          </div>
        </section>

        <section className="flex min-h-[calc(100svh-var(--header-height))] items-center md:snap-start md:snap-always">
          <div className="mx-auto w-full max-w-7xl px-4 py-12 md:px-6 lg:px-8">
            <ServicesSection />
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
