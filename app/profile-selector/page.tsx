/**
 * @file app/profile-selector/page.tsx
 * @description Aesthetic profile selector ("I am...") before unified sign-in at /login.
 */

import { SiteHeader } from "@/components/layout/site-header"
import { SiteFooter } from "@/components/layout/site-footer"
import { PlatformAccessPreview } from "@/components/landing/platform-access-preview"

export default function ProfileSelectorPage() {
  return (
    <div className="flex min-h-svh flex-col bg-background text-foreground">
      <SiteHeader />

      <main className="flex flex-1 items-center bg-linear-to-b from-emerald-500/4 via-background to-muted/30">
        <div className="mx-auto w-full max-w-360 px-4 py-12 sm:px-6 lg:px-10">
          <PlatformAccessPreview />
        </div>
      </main>

      <SiteFooter variant="compact" />
    </div>
  )
}
