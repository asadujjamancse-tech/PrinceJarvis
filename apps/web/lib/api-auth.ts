/**
 * =====================================================
 * FILE: api-auth.ts
 * PURPOSE: Server-side auth guard for API route handlers.
 * =====================================================
 *
 * Usage in any route handler:
 *
 *   const authResult = await requireAuth();
 *   if (authResult instanceof Response) return authResult;  // 401
 *   // authResult.userId is now available
 *
 * Why both middleware AND route-level auth?
 * - Middleware is the first gate but runs on the Edge runtime and can be
 *   bypassed in test environments or misconfigured deploys.
 * - Route-level auth provides defense-in-depth and gives handlers access
 *   to the session (userId) without a second round-trip.
 *
 * Last Updated: 2026-06-14
 * =====================================================
 */

import { auth } from "@/lib/auth";

export interface AuthSession {
  userId: string;
  email: string;
  name?: string;
}

/**
 * Call at the top of any API route handler.
 *
 * Returns either:
 * - `{ userId, email, name }` — caller is authenticated, proceed normally
 * - `Response` (401) — caller is not authenticated, return this directly
 */
export async function requireAuth(): Promise<AuthSession | Response> {
  const session = await auth();

  if (!session?.user?.id) {
    return Response.json(
      { error: "Unauthorized — please log in." },
      { status: 401 },
    );
  }

  return {
    userId: session.user.id,
    email: session.user.email ?? "",
    name: session.user.name ?? undefined,
  };
}
