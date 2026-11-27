/**
 * @file middleware.ts
 * @description Refreshes Supabase auth session cookies and enforces route protection
 * while keeping public routes ("/", "/profile-selector", "/login", "/forgot-password",
 * "/auth", "/consulting") accessible.
 */

import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"
import { sanitizeNextPath } from "@/lib/auth/redirect-utils"

function stripOptionalLocalePrefix(pathname: string): string {
  if (/^\/(es|en)(\/|$)/.test(pathname)) {
    return pathname.replace(/^\/(es|en)/, "") || "/"
  }
  return pathname
}

function matchesPublicRoute(path: string): boolean {
  return (
    path === "/" ||
    path === "/profile-selector" ||
    path.startsWith("/profile-selector/") ||
    path.startsWith("/login") ||
    path.startsWith("/forgot-password") ||
    path.startsWith("/auth") ||
    path === "/consulting" ||
    path.startsWith("/consulting/")
  )
}

function isPublicPath(pathname: string): boolean {
  return matchesPublicRoute(stripOptionalLocalePrefix(pathname))
}

function isLoginPath(pathname: string): boolean {
  const normalized = stripOptionalLocalePrefix(pathname)
  return normalized === "/login" || normalized.startsWith("/login/")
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
    const originalPathWithSearch = `${pathname}${request.nextUrl.search}`
    url.pathname = "/login"
    url.search = ""
    url.searchParams.set(
      "next",
      sanitizeNextPath(originalPathWithSearch, "/dashboard")
    )
    return NextResponse.redirect(url)
  }

  // Reverse guard: bounce already-authenticated active users away from /login
  // (skipped when `?error=` is present so error messages remain visible without looping)
  if (user && isLoginPath(pathname) && !request.nextUrl.searchParams.has("error")) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("is_active")
      .eq("id", user.id)
      .maybeSingle()

    if (profile?.is_active) {
      const targetPath = sanitizeNextPath(
        request.nextUrl.searchParams.get("next"),
        "/dashboard"
      )
      return NextResponse.redirect(new URL(targetPath, request.url))
    }
  }

  return supabaseResponse
}
