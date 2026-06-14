/**
 * =====================================================
 * FILE: middleware.ts
 * PURPOSE: Edge middleware — enforces authentication on all routes
 * =====================================================
 *
 * Public paths (no auth required):
 *   /login, /api/auth/*
 *
 * For unauthenticated requests:
 *   - Page routes → redirect to /login
 *   - API routes  → 401 JSON (so fetch() callers get a parseable error,
 *                   not an HTML redirect page)
 *
 * Last Updated: 2026-06-14
 * =====================================================
 */

import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";

const PUBLIC_PATHS = ["/login", "/api/auth"];

export default auth(function middleware(req) {
  const { pathname } = req.nextUrl;

  const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p));
  if (isPublic) return NextResponse.next();

  if (!req.auth) {
    // API callers expect JSON, not an HTML login page redirect.
    if (pathname.startsWith("/api/")) {
      return Response.json(
        { error: "Unauthorized — please log in." },
        { status: 401 },
      );
    }

    const loginUrl = new URL("/login", req.url);
    loginUrl.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.svg$|.*\\.png$).*)",
  ],
};
