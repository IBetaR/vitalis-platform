"use client"

import { useCallback, useTransition } from "react"
import { useLocale, useTranslations } from "next-intl"
import { useRouter } from "next/navigation"
import { Languages } from "lucide-react"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { LOCALES, LOCALE_COOKIE, type Locale } from "@/lib/i18n/config"
import { cn } from "@/lib/utils"

/** Write the locale preference to a cookie. Runs only on the client. */
function setLocaleCookie(locale: Locale) {
  if (typeof document === "undefined") return
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`
}

export function LanguageSwitcher() {
  const locale = useLocale() as Locale
  const t = useTranslations("LanguageSwitcher")
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  const handleLocaleChange = useCallback(
    (nextLocale: Locale) => {
      if (nextLocale === locale) return
      setLocaleCookie(nextLocale)
      startTransition(() => {
        router.refresh()
      })
    },
    [locale, router]
  )

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "inline-flex h-9 w-9 items-center justify-center rounded-md transition-colors outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring",
          isPending && "opacity-50"
        )}
        disabled={isPending}
        aria-label={t("label")}
      >
        <Languages className="h-4 w-4" />
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-40">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t("label")}</DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          {LOCALES.map((l) => (
            <DropdownMenuItem
              key={l}
              onClick={() => handleLocaleChange(l)}
              className={cn(
                "cursor-pointer",
                locale === l && "bg-accent text-accent-foreground"
              )}
            >
              <span className="flex-1">{t(l)}</span>
              {locale === l && <span className="text-xs">✓</span>}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
