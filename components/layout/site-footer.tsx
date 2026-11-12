import { getTranslations } from "next-intl/server"
import { BrandLogo } from "@/components/layout/brand-logo"
import { cn } from "@/lib/utils"
import { APP_VERSION } from "@/lib/config/version"

interface SiteFooterProps {
  className?: string
  hideCredit?: boolean
}

export async function SiteFooter({ className, hideCredit }: SiteFooterProps) {
  const t = await getTranslations("SiteFooter")
  const d = await getTranslations("DeveloperTeamData")
  const tBrand = await getTranslations("Brand")
  const currentYear = new Date().getFullYear()

  return (
    <footer
      className={cn("mt-auto shrink-0 border-t bg-background", className)}
    >
      <div className="container mx-auto flex flex-col items-center justify-between gap-3 px-4 py-6 text-xs text-muted-foreground sm:flex-row sm:py-4">
        <div className="flex items-center gap-2.5">
          <BrandLogo
            size="sm"
            showText={false}
            href={undefined}
            name={tBrand("name")}
            subtitle=""
          />
          <span>
            © {currentYear} {tBrand("name")}
          </span>
          <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
            v{APP_VERSION}
          </span>
        </div>

        <span className="text-center">{t("tagline")}</span>

        {!hideCredit && (
          <div className="flex items-center gap-1.5 font-medium text-foreground/80">
            <span>{t("developedBy")}</span>
            <span className="text-emerald-600 dark:text-emerald-400">
              {d("core")}
            </span>
          </div>
        )}
      </div>
    </footer>
  )
}
