/**
 * @file middleware.ts
 * @description Refreshes Supabase auth session cookies and enforces route protection
 * while keeping public routes ("/", "/login", "/auth", "/consulting") accessible.
 */

import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"

function isPublicPath(pathname: string): boolean {
  if (
    pathname === "/" ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/auth") ||
    pathname === "/consulting" ||
    pathname.startsWith("/consulting/")
  ) {
    return true
  }

  // Support optional locale prefixes (/es, /en) if present in URL
  if (/^\/(es|en)(\/|$)/.test(pathname)) {
    const withoutLocale = pathname.replace(/^\/(es|en)/, "") || "/"
    return (
      withoutLocale === "/" ||
      withoutLocale.startsWith("/login") ||
      withoutLocale.startsWith("/auth") ||
      withoutLocale === "/consulting" ||
      withoutLocale.startsWith("/consulting/")
    )
  }

  return false
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({
            request,
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const {
    data: { user },
  } = await supabase.auth.getUser()

  const { pathname } = request.nextUrl

  if (!user && !isPublicPath(pathname)) {
    const url = request.nextUrl.clone()
    url.pathname = "/login"
    url.searchParams.set("next", pathname)
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}
